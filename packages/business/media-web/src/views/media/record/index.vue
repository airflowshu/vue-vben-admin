<script lang="ts" setup>
import type { Dayjs } from 'dayjs';

import type { EchartsUIType } from '@vben/plugins/echarts';

import type {
  MediaRecordFile,
  MediaServer,
  RecordAccessResponse,
  RecordStorageBucket,
  RecordStorageStats,
} from '../../../api/media/types';

import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';

import { AccessControl } from '@vben/access';
import { Page } from '@vben/common-ui';
import { $t, i18n } from '@vben/locales';
import { EchartsUI, useEcharts } from '@vben/plugins/echarts';

import {
  Alert,
  Button,
  DatePicker,
  Descriptions,
  Empty,
  Input,
  message,
  Modal,
  Popconfirm,
  Progress,
  Segmented,
  Select,
  Space,
  Spin,
  Table,
  Tabs,
  Tag,
} from 'ant-design-vue';

import {
  deleteMediaRecord,
  getMediaRecordPage,
  getMediaRecordStats,
  getRecordAccess,
  syncZlmRecords,
} from '../../../api/media/record';
import { getMediaServerList } from '../../../api/media/server';
import MediaServerHealthAlert from '../../../components/MediaServerHealthAlert.vue';

defineOptions({ name: 'MediaRecordPage' });

const OTHER_BUCKET_ID = '__OTHER__';

const activeTab = ref<'list' | 'stats'>('stats');
const loading = ref(false);
const statsLoading = ref(false);
const syncing = ref(false);
const playerOpen = ref(false);
const playError = ref(false);
const activeRecord = ref<MediaRecordFile | null>(null);
const activeAccess = ref<null | RecordAccessResponse>(null);
const stats = ref<null | RecordStorageStats>(null);
const chartDimension = ref<'channel' | 'server' | 'type'>('channel');

const chartRef = ref<EchartsUIType>();
const { renderEcharts } = useEcharts(chartRef);

const filters = reactive({
  channelId: undefined as string | undefined,
  keyword: '',
  range: undefined as [Dayjs, Dayjs] | undefined,
  recordType: undefined as string | undefined,
  serverId: undefined as string | undefined,
});
const pagination = reactive({ current: 1, pageSize: 15, total: 0 });
const rows = ref<MediaRecordFile[]>([]);
const serverOptions = ref<MediaServer[]>([]);

const recordTypeOptions = computed(() => [
  { label: $t('media.record.typeManual'), value: 'MANUAL' },
  { label: $t('media.record.typeSchedule'), value: 'SCHEDULE' },
]);

const dimensionOptions = computed(() => [
  { label: $t('media.record.dimChannel'), value: 'channel' },
  { label: $t('media.record.dimType'), value: 'type' },
  { label: $t('media.record.dimServer'), value: 'server' },
]);

const serverSelectOptions = computed(() =>
  serverOptions.value
    .filter((item) => Boolean(item.id))
    .map((item) => ({
      label: item.serverName || item.baseUrl || item.id || '',
      value: item.id as string,
    })),
);

const columns = computed(() => [
  { dataIndex: 'deviceName', title: $t('media.record.deviceName'), width: 150 },
  {
    dataIndex: 'channelName',
    title: $t('media.record.channelName'),
    width: 150,
  },
  { dataIndex: 'recordType', title: $t('media.record.recordType'), width: 96 },
  { dataIndex: 'startTime', title: $t('media.record.startTime'), width: 165 },
  { dataIndex: 'endTime', title: $t('media.record.endTime'), width: 165 },
  {
    dataIndex: 'durationSeconds',
    title: $t('media.record.duration'),
    width: 96,
  },
  { dataIndex: 'fileSize', title: $t('media.record.fileSize'), width: 100 },
  { dataIndex: 'expireTime', title: $t('media.record.expireTime'), width: 165 },
  {
    dataIndex: 'fileName',
    ellipsis: true,
    title: $t('media.record.fileName'),
  },
  {
    fixed: 'right' as const,
    key: 'action',
    title: $t('media.common.action'),
    width: 170,
  },
]);

const channelRanking = computed(() => stats.value?.byChannel ?? []);

const hasChartData = computed(() => {
  const s = stats.value;
  if (!s) return false;
  return s.totalBytes > 0 || s.totalCount > 0;
});

const selectedChannelLabel = computed(() => {
  if (!filters.channelId) return '';
  const hit = channelRanking.value.find(
    (item) => item.id === filters.channelId,
  );
  return hit ? getBucketLabel(hit) : filters.channelId;
});

function getBucketLabel(bucket: RecordStorageBucket): string {
  if (bucket.id === OTHER_BUCKET_ID) {
    return $t('media.record.otherChannels');
  }
  return bucket.name || bucket.id;
}

function getUsageColor(percent: number): string {
  if (percent >= 85) return '#ef4444';
  if (percent >= 70) return '#f59e0b';
  return '#22c55e';
}

function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '-';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  }
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function buildChartItems(): Array<{
  bytes: number;
  count: number;
  name: string;
  value: number;
}> {
  const s = stats.value;
  if (!s) return [];
  const useCount = s.totalBytes <= 0;

  if (chartDimension.value === 'type') {
    const items = [
      {
        bytes: s.manualBytes,
        count: s.manualCount,
        name: $t('media.record.typeManual'),
        value: useCount ? s.manualCount : s.manualBytes,
      },
      {
        bytes: s.scheduleBytes,
        count: s.scheduleCount,
        name: $t('media.record.typeSchedule'),
        value: useCount ? s.scheduleCount : s.scheduleBytes,
      },
    ];
    return items.filter((item) => item.value > 0);
  }

  const buckets = chartDimension.value === 'server' ? s.byServer : s.byChannel;
  return buckets
    .map((bucket) => ({
      bytes: bucket.bytes,
      count: bucket.count,
      name: getBucketLabel(bucket),
      value: useCount ? bucket.count : bucket.bytes,
    }))
    .filter((item) => item.value > 0);
}

async function refreshChart() {
  if (activeTab.value !== 'stats' || !hasChartData.value) return;
  await nextTick();
  const s = stats.value;
  if (!s) return;
  const chartItems = buildChartItems();
  const centerValue =
    s.totalBytes > 0
      ? formatSize(s.totalBytes)
      : $t('media.record.fileCountValue', { count: s.totalCount });

  await renderEcharts({
    graphic: [
      {
        left: 'center',
        style: {
          align: 'center',
          fill: '#64748b',
          fontSize: 12,
          text: $t('media.record.totalUsed'),
        },
        top: '36%',
        type: 'text',
      },
      {
        left: 'center',
        style: {
          align: 'center',
          fill: '#0f172a',
          fontSize: 16,
          fontWeight: 600,
          text: centerValue,
        },
        top: '45%',
        type: 'text',
      },
    ],
    legend: {
      bottom: 0,
      type: 'scroll',
    },
    series: [
      {
        avoidLabelOverlap: true,
        center: ['50%', '43%'],
        data: chartItems,
        itemStyle: {
          borderColor: 'rgba(255,255,255,0.85)',
          borderRadius: 4,
          borderWidth: 2,
        },
        label: {
          show: false,
        },
        name: $t('media.record.statsTitle'),
        radius: ['50%', '72%'],
        type: 'pie',
      },
    ],
    tooltip: {
      formatter: (params: unknown) => {
        const p = params as {
          data?: { bytes?: number; count?: number };
          name?: string;
          percent?: number;
        };
        const bytesText = formatSize(p.data?.bytes ?? 0);
        const countText = $t('media.record.fileCountValue', {
          count: p.data?.count ?? 0,
        });
        return `${p.name ?? ''}<br/>${bytesText} (${countText}) · ${p.percent ?? 0}%`;
      },
      trigger: 'item',
    },
  });
}

async function loadServers() {
  try {
    serverOptions.value =
      (await getMediaServerList({ pageNumber: 1, pageSize: 100 })) ?? [];
  } catch (error) {
    console.error(error);
  }
}

async function loadStats() {
  statsLoading.value = true;
  try {
    stats.value = await getMediaRecordStats(filters.serverId);
    await refreshChart();
  } catch (error) {
    console.error(error);
  } finally {
    statsLoading.value = false;
  }
}

async function loadRows() {
  loading.value = true;
  try {
    const result = await getMediaRecordPage({
      channelId: filters.channelId,
      endTime: filters.range?.[1]?.format('YYYY-MM-DD HH:mm:ss'),
      keyword: filters.keyword.trim() || undefined,
      pageNumber: pagination.current,
      pageSize: pagination.pageSize,
      recordType: filters.recordType,
      serverId: filters.serverId,
      startTime: filters.range?.[0]?.format('YYYY-MM-DD HH:mm:ss'),
    });
    rows.value = result?.records ?? [];
    pagination.total = result?.totalRow ?? 0;
  } catch (error) {
    console.error(error);
    message.error($t('media.record.loadFailed'));
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  pagination.current = 1;
  void loadRows();
}

function handleServerChange() {
  filters.channelId = undefined;
  pagination.current = 1;
  void loadStats();
  void loadRows();
}

function handleChannelBucketClick(bucket: RecordStorageBucket) {
  if (bucket.id === OTHER_BUCKET_ID) return;
  filters.channelId = bucket.id;
  activeTab.value = 'list';
  handleSearch();
}

function clearChannelFilter() {
  filters.channelId = undefined;
  handleSearch();
}

function handleReset() {
  filters.keyword = '';
  filters.serverId = undefined;
  filters.channelId = undefined;
  filters.recordType = undefined;
  filters.range = undefined;
  void loadStats();
  handleSearch();
}

function handleTableChange(page: { current?: number; pageSize?: number }) {
  pagination.current = page.current ?? 1;
  pagination.pageSize = page.pageSize ?? 15;
  void loadRows();
}

async function handleSync() {
  syncing.value = true;
  try {
    const period = filters.range?.[0]?.format('YYYY-MM-DD');
    const result = await syncZlmRecords({
      channelId: filters.channelId,
      period,
      serverId: filters.serverId,
    });
    message.success(
      $t('media.record.syncSuccess', {
        imported: result?.importedCount ?? 0,
        scanned: result?.scannedCount ?? 0,
      }),
    );
    await Promise.all([loadStats(), loadRows()]);
  } catch (error) {
    console.error(error);
    message.error($t('media.record.syncFailed'));
  } finally {
    syncing.value = false;
  }
}

async function openPlayer(row: MediaRecordFile) {
  if (!row.id) return;
  try {
    playError.value = false;
    activeRecord.value = row;
    activeAccess.value = await getRecordAccess(row.id);
    playerOpen.value = true;
  } catch (error) {
    console.error(error);
    message.error($t('media.record.accessFailed'));
  }
}

function closePlayer() {
  playerOpen.value = false;
  playError.value = false;
  activeAccess.value = null;
  activeRecord.value = null;
}

async function downloadRecord(row: MediaRecordFile) {
  if (!row.id) return;
  try {
    const access = await getRecordAccess(row.id);
    window.open(access.downloadUrl, '_blank', 'noopener,noreferrer');
  } catch (error) {
    console.error(error);
    message.error($t('media.record.accessFailed'));
  }
}

async function removeRecord(row: MediaRecordFile) {
  if (!row.id) return;
  try {
    await deleteMediaRecord(row.id);
    message.success($t('media.common.deleteSuccess'));
    await Promise.all([loadStats(), loadRows()]);
  } catch (error) {
    console.error(error);
    message.error($t('media.record.deleteFailed'));
  }
}

watch([activeTab, chartDimension, () => i18n.global.locale.value], () => {
  void refreshChart();
});

onMounted(() => {
  void loadServers();
  void loadStats();
  void loadRows();
});
</script>

<template>
  <Page
    :description="$t('media.record.description')"
    :title="$t('media.record.title')"
  >
    <div class="flex flex-col gap-3">
      <MediaServerHealthAlert />

      <div class="rounded-xl border border-border bg-card px-4 py-2">
        <Tabs v-model:active-key="activeTab">
          <!-- Tab 1：默认展示 ZLM 存储占用统计 -->
          <Tabs.TabPane key="stats" :tab="$t('media.record.tabStats')">
            <div class="flex flex-col gap-3 pb-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <Select
                    v-model:value="filters.serverId"
                    allow-clear
                    :options="serverSelectOptions"
                    :placeholder="$t('media.record.serverFilter')"
                    style="width: 190px"
                    @change="handleServerChange"
                  />
                  <Tag v-if="stats && stats.volumeDetected" color="processing">
                    {{ $t('media.record.volumeModeShared') }}
                  </Tag>
                  <Tag v-else-if="stats && stats.quotaBytes > 0" color="blue">
                    {{ $t('media.record.volumeModeQuota') }}
                  </Tag>
                  <Tag v-else color="default">
                    {{ $t('media.record.volumeModeIndex') }}
                  </Tag>
                </div>
                <Space>
                  <Button :loading="statsLoading" @click="loadStats">
                    {{ $t('media.record.refreshStats') }}
                  </Button>
                  <AccessControl type="code" :codes="['media:record:sync']">
                    <Button
                      :loading="syncing"
                      type="primary"
                      @click="handleSync"
                    >
                      {{ $t('media.record.sync') }}
                    </Button>
                  </AccessControl>
                </Space>
              </div>

              <Spin :spinning="statsLoading">
                <div class="flex flex-col gap-3">
                  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div class="rounded-lg bg-muted/40 p-3.5">
                      <div class="text-xs text-muted-foreground">
                        {{ $t('media.record.totalUsed') }}
                      </div>
                      <div class="mt-1.5 text-xl font-semibold">
                        {{ formatSize(stats?.totalBytes) }}
                      </div>
                    </div>
                    <div class="rounded-lg bg-muted/40 p-3.5">
                      <div class="text-xs text-muted-foreground">
                        {{ $t('media.record.totalFiles') }}
                      </div>
                      <div class="mt-1.5 text-xl font-semibold">
                        {{ stats?.totalCount ?? 0 }}
                      </div>
                    </div>
                    <div class="rounded-lg bg-muted/40 p-3.5">
                      <div class="text-xs text-muted-foreground">
                        {{ $t('media.record.totalDuration') }}
                      </div>
                      <div class="mt-1.5 text-lg font-semibold">
                        {{ formatDuration(stats?.totalDurationSeconds) }}
                      </div>
                    </div>
                    <div class="rounded-lg bg-muted/40 p-3.5">
                      <div class="text-xs text-muted-foreground">
                        {{ $t('media.record.expiringSoon') }}
                      </div>
                      <div class="mt-1.5 text-lg font-semibold">
                        {{ formatSize(stats?.expiringSoonBytes) }}
                        <span class="text-xs font-normal text-muted-foreground">
                          ({{ stats?.expiringSoonCount ?? 0 }})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    v-if="stats?.volumeDetected"
                    class="rounded-lg border border-border/70 p-3"
                  >
                    <div
                      class="mb-1.5 flex items-center justify-between text-xs"
                    >
                      <span class="font-medium">
                        {{ $t('media.record.volumeUsageLabel') }}
                      </span>
                      <span class="font-medium">
                        {{ formatSize(stats.volumeUsedBytes) }} /
                        {{ formatSize(stats.volumeTotalBytes) }}
                      </span>
                    </div>
                    <Progress
                      :percent="stats.volumeUsagePercent ?? 0"
                      :stroke-color="
                        getUsageColor(stats.volumeUsagePercent ?? 0)
                      "
                    />
                    <div
                      class="mt-1 flex items-center justify-between text-xs text-muted-foreground"
                    >
                      <span class="truncate">{{ stats.volumePath }}</span>
                      <span class="shrink-0 pl-2">
                        {{
                          $t('media.record.volumeFreeText', {
                            size: formatSize(stats.volumeFreeBytes),
                          })
                        }}
                      </span>
                    </div>
                  </div>
                  <div
                    v-else-if="stats && stats.quotaBytes > 0"
                    class="rounded-lg border border-border/70 p-3"
                  >
                    <div
                      class="mb-1.5 flex items-center justify-between text-xs"
                    >
                      <span class="font-medium">
                        {{ $t('media.record.quotaUsageLabel') }}
                      </span>
                      <span class="font-medium">
                        {{ formatSize(stats.totalBytes) }} /
                        {{ formatSize(stats.quotaBytes) }}
                      </span>
                    </div>
                    <Progress
                      :percent="Math.min(100, stats.quotaUsagePercent ?? 0)"
                      :stroke-color="
                        getUsageColor(stats.quotaUsagePercent ?? 0)
                      "
                    />
                  </div>
                  <div
                    v-else
                    class="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground"
                  >
                    {{ $t('media.record.remoteVolumeTip') }}
                  </div>

                  <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div
                      class="flex flex-col gap-3 rounded-lg border border-border/70 p-3 lg:col-span-6"
                    >
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-sm font-medium">
                          {{ $t('media.record.distributionTitle') }}
                        </span>
                        <Segmented
                          v-model:value="chartDimension"
                          :options="dimensionOptions"
                          size="small"
                        />
                      </div>
                      <div
                        class="relative flex h-[300px] items-center justify-center"
                      >
                        <EchartsUI
                          v-show="hasChartData"
                          ref="chartRef"
                          class="h-full w-full"
                        />
                        <Empty
                          v-if="!hasChartData"
                          :description="$t('media.record.statsEmpty')"
                          :image="Empty.PRESENTED_IMAGE_SIMPLE"
                        />
                      </div>
                    </div>

                    <div
                      class="flex flex-col gap-3 rounded-lg border border-border/70 p-3 lg:col-span-6"
                    >
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-sm font-medium">
                          {{ $t('media.record.channelRankingTitle') }}
                        </span>
                        <Button
                          size="small"
                          type="link"
                          @click="activeTab = 'list'"
                        >
                          {{ $t('media.record.tabList') }}
                        </Button>
                      </div>
                      <div
                        v-if="channelRanking.length === 0"
                        class="flex h-[300px] items-center justify-center"
                      >
                        <Empty
                          :description="$t('media.record.statsEmpty')"
                          :image="Empty.PRESENTED_IMAGE_SIMPLE"
                        />
                      </div>
                      <div
                        v-else
                        class="flex max-h-[300px] flex-col gap-2 overflow-y-auto pr-1"
                      >
                        <button
                          v-for="bucket in channelRanking"
                          :key="bucket.id"
                          class="record-rank-row"
                          :class="{
                            'record-rank-row--active':
                              filters.channelId === bucket.id,
                            'record-rank-row--static':
                              bucket.id === OTHER_BUCKET_ID,
                          }"
                          type="button"
                          @click="handleChannelBucketClick(bucket)"
                        >
                          <div
                            class="flex items-center justify-between gap-2 text-xs"
                          >
                            <span class="truncate font-medium">
                              {{ getBucketLabel(bucket) }}
                              <span
                                v-if="bucket.subName"
                                class="font-normal text-muted-foreground"
                              >
                                · {{ bucket.subName }}
                              </span>
                            </span>
                            <span class="shrink-0 text-muted-foreground">
                              {{ formatSize(bucket.bytes) }} ·
                              {{
                                $t('media.record.fileCountValue', {
                                  count: bucket.count,
                                })
                              }}
                              · {{ bucket.ratio.toFixed(1) }}%
                            </span>
                          </div>
                          <Progress
                            :percent="bucket.ratio"
                            :show-info="false"
                            size="small"
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </Spin>
            </div>
          </Tabs.TabPane>

          <!-- Tab 2：录像文件列表表格 -->
          <Tabs.TabPane key="list" :tab="$t('media.record.tabList')">
            <div class="flex flex-col gap-3 pb-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <Space wrap>
                  <Input
                    v-model:value="filters.keyword"
                    allow-clear
                    :placeholder="$t('media.record.searchPlaceholder')"
                    style="width: 220px"
                    @press-enter="handleSearch"
                  />
                  <Select
                    v-model:value="filters.serverId"
                    allow-clear
                    :options="serverSelectOptions"
                    :placeholder="$t('media.record.serverFilter')"
                    style="width: 170px"
                    @change="handleServerChange"
                  />
                  <Select
                    v-model:value="filters.recordType"
                    allow-clear
                    :options="recordTypeOptions"
                    :placeholder="$t('media.record.recordType')"
                    style="width: 130px"
                  />
                  <DatePicker.RangePicker
                    v-model:value="filters.range"
                    format="YYYY-MM-DD HH:mm:ss"
                    show-time
                  />
                  <Tag
                    v-if="filters.channelId"
                    closable
                    color="blue"
                    @close="clearChannelFilter"
                  >
                    {{
                      $t('media.record.channelFilterTag', {
                        name: selectedChannelLabel,
                      })
                    }}
                  </Tag>
                  <Button type="primary" @click="handleSearch">
                    {{ $t('media.common.search') }}
                  </Button>
                  <Button @click="handleReset">
                    {{ $t('media.common.reset') }}
                  </Button>
                </Space>

                <AccessControl type="code" :codes="['media:record:sync']">
                  <Button :loading="syncing" @click="handleSync">
                    {{ $t('media.record.sync') }}
                  </Button>
                </AccessControl>
              </div>

              <Table
                :columns="columns"
                :data-source="rows"
                :loading="loading"
                :pagination="{
                  current: pagination.current,
                  pageSize: pagination.pageSize,
                  showSizeChanger: true,
                  total: pagination.total,
                }"
                row-key="id"
                :scroll="{ x: 1300 }"
                size="small"
                @change="handleTableChange"
              >
                <template #bodyCell="{ column, record }">
                  <template v-if="column.dataIndex === 'recordType'">
                    <Tag
                      :color="
                        record.recordType === 'SCHEDULE' ? 'blue' : 'green'
                      "
                    >
                      {{
                        record.recordType === 'SCHEDULE'
                          ? $t('media.record.typeSchedule')
                          : $t('media.record.typeManual')
                      }}
                    </Tag>
                  </template>
                  <template v-else-if="column.dataIndex === 'durationSeconds'">
                    {{ formatDuration(record.durationSeconds) }}
                  </template>
                  <template v-else-if="column.dataIndex === 'fileSize'">
                    {{ formatSize(record.fileSize) }}
                  </template>
                  <template v-else-if="column.dataIndex === 'expireTime'">
                    {{ record.expireTime || $t('media.record.neverExpire') }}
                  </template>
                  <template v-else-if="column.key === 'action'">
                    <Space :size="2">
                      <Button
                        size="small"
                        type="link"
                        @click="openPlayer(record)"
                      >
                        {{ $t('media.record.play') }}
                      </Button>
                      <Button
                        size="small"
                        type="link"
                        @click="downloadRecord(record)"
                      >
                        {{ $t('media.record.download') }}
                      </Button>
                      <AccessControl
                        type="code"
                        :codes="['media:record:delete']"
                      >
                        <Popconfirm
                          :title="$t('media.common.deleteConfirm')"
                          @confirm="removeRecord(record)"
                        >
                          <Button danger size="small" type="link">
                            {{ $t('common.delete') }}
                          </Button>
                        </Popconfirm>
                      </AccessControl>
                    </Space>
                  </template>
                </template>
              </Table>
            </div>
          </Tabs.TabPane>
        </Tabs>
      </div>

      <Modal
        v-model:open="playerOpen"
        :footer="null"
        :title="activeRecord?.fileName || $t('media.record.playerTitle')"
        width="880px"
        @cancel="closePlayer"
      >
        <div v-if="activeAccess && activeRecord" class="flex flex-col gap-3">
          <Alert
            v-if="playError"
            :message="$t('media.record.playFailed')"
            show-icon
            type="error"
          />
          <video
            :src="activeAccess.playUrl"
            autoplay
            class="record-modal-video"
            controls
            playsinline
            @error="playError = true"
            @loadeddata="playError = false"
          ></video>
          <Descriptions :column="2" bordered size="small">
            <Descriptions.Item :label="$t('media.record.deviceName')">
              {{ activeRecord.deviceName || '-' }}
            </Descriptions.Item>
            <Descriptions.Item :label="$t('media.record.channelName')">
              {{ activeRecord.channelName || '-' }}
            </Descriptions.Item>
            <Descriptions.Item :label="$t('media.record.startTime')">
              {{ activeRecord.startTime || '-' }}
            </Descriptions.Item>
            <Descriptions.Item :label="$t('media.record.duration')">
              {{ formatDuration(activeRecord.durationSeconds) }}
            </Descriptions.Item>
            <Descriptions.Item :label="$t('media.record.fileSize')">
              {{ formatSize(activeRecord.fileSize) }}
            </Descriptions.Item>
            <Descriptions.Item :label="$t('media.record.expireTime')">
              {{ activeRecord.expireTime || $t('media.record.neverExpire') }}
            </Descriptions.Item>
          </Descriptions>
          <div class="flex justify-end gap-2">
            <Button type="primary" @click="downloadRecord(activeRecord)">
              {{ $t('media.record.download') }}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  </Page>
</template>

<style scoped>
.record-modal-video {
  width: 100%;
  max-height: 460px;
  background: #05070d;
  border-radius: 8px;
}

.record-rank-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 6px 10px;
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.record-rank-row:hover {
  background: hsl(var(--muted) / 60%);
}

.record-rank-row--active {
  background: hsl(var(--primary) / 10%);
  border-color: hsl(var(--primary) / 40%);
}

.record-rank-row--static {
  cursor: default;
}
</style>
