<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';
import type { Dayjs } from 'dayjs';

import type { EchartsUIType } from '@vben/plugins/echarts';

import type { SmsSendLog, SmsSendLogStats } from '../../../api/sms';

import { computed, onMounted, reactive, ref, watch } from 'vue';

import { AccessControl } from '@vben/access';
import { Page } from '@vben/common-ui';
import { $t, i18n } from '@vben/locales';
import { EchartsUI, useEcharts } from '@vben/plugins/echarts';
import { downloadFileFromBlob } from '@vben/utils';

import {
  DownloadOutlined,
  ReloadOutlined,
  SearchOutlined,
  StopOutlined,
} from '@ant-design/icons-vue';
import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import {
  Button,
  Card,
  DatePicker,
  Descriptions,
  DescriptionsItem,
  Drawer,
  Input,
  message,
  Modal,
  Segmented,
  Select,
  Tag,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import {
  createSmsBlacklist,
  exportSmsSendLogs,
  getSmsSendLogDetail,
  getSmsSendLogPage,
  getSmsSendLogStats,
} from '../../../api/sms';
import { getSupplierDisplayLabel } from '../config/constants';

defineOptions({ name: 'SmsSendLogPage' });

const RangePicker = DatePicker.RangePicker;

const statDays = ref<number>(7);
const stats = ref<null | SmsSendLogStats>(null);
const statsLoading = ref(false);
const exporting = ref(false);

const detailOpen = ref(false);
const detailLoading = ref(false);
const activeLog = ref<null | SmsSendLog>(null);

const chartRef = ref<EchartsUIType>();
const { isActive: chartActive, renderEcharts } = useEcharts(chartRef);

function createDefaultRange(): [Dayjs, Dayjs] {
  return [dayjs().subtract(6, 'day').startOf('day'), dayjs().endOf('day')];
}

const filters = reactive<{
  bizType?: string;
  phone: string;
  range: [Dayjs, Dayjs] | undefined;
  status?: string;
  supplierType: string;
}>({
  bizType: undefined,
  phone: '',
  range: createDefaultRange(),
  status: undefined,
  supplierType: '',
});

const bizTypeOptions = computed(() => [
  { label: $t('sms.log.bizTypes.LOGIN'), value: 'LOGIN' },
  { label: $t('sms.log.bizTypes.BIND_PHONE'), value: 'BIND_PHONE' },
  { label: $t('sms.log.bizTypes.TEST'), value: 'TEST' },
  { label: $t('sms.log.bizTypes.CUSTOM'), value: 'CUSTOM' },
]);

const statusOptions = computed(() => [
  { label: $t('sms.log.statuses.SUCCESS'), value: 'SUCCESS' },
  { label: $t('sms.log.statuses.FAILED'), value: 'FAILED' },
  { label: $t('sms.log.statuses.BLOCKED'), value: 'BLOCKED' },
]);

const statDaysOptions = computed(() => [
  { label: $t('sms.log.statDays7'), value: 7 },
  { label: $t('sms.log.statDays14'), value: 14 },
  { label: $t('sms.log.statDays30'), value: 30 },
]);

function getStatusColor(status?: string) {
  if (status === 'SUCCESS') return 'green';
  if (status === 'FAILED') return 'red';
  if (status === 'BLOCKED') return 'orange';
  return 'default';
}

function getStatusLabel(status?: string) {
  if (!status) return '-';
  const key = `sms.log.statuses.${status}`;
  const translated = $t(key);
  return translated === key ? status : translated;
}

function getBizTypeLabel(bizType?: string) {
  if (!bizType) return '-';
  const key = `sms.log.bizTypes.${bizType}`;
  const translated = $t(key);
  return translated === key ? bizType : translated;
}

function buildSearchItems(): SearchRequest['items'] {
  const items: NonNullable<SearchRequest['items']> = [];

  if (filters.range && filters.range.length === 2) {
    const [start, end] = filters.range;
    if (end.diff(start, 'day') > 93) {
      throw new Error($t('sms.log.rangeLimitError'));
    }
    items.push({
      logic: 'AND',
      children: [
        {
          field: 'createTime',
          op: 'ge',
          val: start.format('YYYY-MM-DD HH:mm:ss'),
        },
        {
          field: 'createTime',
          op: 'le',
          val: end.format('YYYY-MM-DD HH:mm:ss'),
        },
      ],
    });
  }

  if (filters.phone.trim()) {
    items.push({ field: 'phone', op: 'eq', val: filters.phone.trim() });
  }
  if (filters.bizType) {
    items.push({ field: 'bizType', op: 'eq', val: filters.bizType });
  }
  if (filters.status) {
    items.push({ field: 'status', op: 'eq', val: filters.status });
  }
  if (filters.supplierType.trim()) {
    items.push({
      field: 'supplierType',
      op: 'eq',
      val: filters.supplierType.trim().toLowerCase(),
    });
  }

  return items;
}

function createColumns(): NonNullable<VxeGridProps<SmsSendLog>['columns']> {
  return [
    { field: 'createTime', title: $t('sms.log.createTime'), width: 170 },
    {
      field: 'bizType',
      title: $t('sms.log.bizType'),
      width: 115,
      slots: { default: 'bizType' },
    },
    {
      field: 'supplierType',
      title: $t('sms.log.supplierType'),
      width: 120,
      slots: { default: 'supplierType' },
    },
    {
      field: 'configName',
      title: $t('sms.log.configName'),
      minWidth: 130,
    },
    { field: 'phone', title: $t('sms.log.phone'), width: 135 },
    { field: 'templateId', title: $t('sms.log.templateId'), width: 110 },
    {
      field: 'status',
      title: $t('sms.log.status'),
      width: 96,
      slots: { default: 'status' },
    },
    { field: 'blockReason', title: $t('sms.log.blockReason'), width: 140 },
    { field: 'responseCode', title: $t('sms.log.responseCode'), width: 110 },
    { field: 'durationMs', title: $t('sms.log.durationMs'), width: 95 },
    { field: 'clientIp', title: $t('sms.log.clientIp'), width: 135 },
    {
      field: 'action',
      title: $t('sms.log.action'),
      width: 170,
      fixed: 'right',
      slots: { default: 'action' },
    },
  ];
}

const gridOptions: VxeGridProps<SmsSendLog> = {
  columns: createColumns(),
  height: 480,
  pagerConfig: {
    enabled: true,
    pageSize: 20,
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }) => {
        try {
          const items = buildSearchItems();
          const params: SearchRequest = {
            pageNumber: page.currentPage,
            pageSize: page.pageSize,
            logic: 'AND',
            items,
            orders: [{ column: 'createTime', asc: false }],
          };
          const resp = await getSmsSendLogPage(params);
          return {
            items: resp.records ?? [],
            total: resp.totalRow ?? 0,
          };
        } catch (error: any) {
          message.error(error?.message || $t('sms.log.loadStatsFailed'));
          return { items: [], total: 0 };
        }
      },
    },
  },
  stripe: true,
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });

function renderTrendChart() {
  if (!chartActive.value) return;
  const trend = stats.value?.dailyTrend ?? [];
  void renderEcharts({
    tooltip: {
      trigger: 'axis',
    },
    legend: {
      top: 0,
      data: [
        $t('sms.log.statuses.SUCCESS'),
        $t('sms.log.statuses.FAILED'),
        $t('sms.log.statuses.BLOCKED'),
      ],
    },
    grid: {
      top: 34,
      right: 16,
      bottom: 8,
      left: 12,
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: trend.map((item) => item.date),
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
    },
    series: [
      {
        name: $t('sms.log.statuses.SUCCESS'),
        type: 'bar',
        stack: 'total',
        itemStyle: { color: '#52c41a' },
        data: trend.map((item) => item.success),
      },
      {
        name: $t('sms.log.statuses.FAILED'),
        type: 'bar',
        stack: 'total',
        itemStyle: { color: '#ff4d4f' },
        data: trend.map((item) => item.failed),
      },
      {
        name: $t('sms.log.statuses.BLOCKED'),
        type: 'bar',
        stack: 'total',
        itemStyle: { color: '#fa8c16' },
        data: trend.map((item) => item.blocked),
      },
    ],
  });
}

async function fetchStats() {
  statsLoading.value = true;
  try {
    stats.value = await getSmsSendLogStats(statDays.value);
    renderTrendChart();
  } catch (error) {
    console.error(error);
    message.error($t('sms.log.loadStatsFailed'));
  } finally {
    statsLoading.value = false;
  }
}

function handleSearch() {
  void gridApi.reload();
}

function handleReset() {
  filters.phone = '';
  filters.bizType = undefined;
  filters.status = undefined;
  filters.supplierType = '';
  filters.range = createDefaultRange();
  void gridApi.reload();
}

async function handleExport() {
  try {
    exporting.value = true;
    const items = buildSearchItems();
    const response = await exportSmsSendLogs({
      pageNumber: 1,
      pageSize: 20_000,
      logic: 'AND',
      items,
      orders: [{ column: 'createTime', asc: false }],
    });
    const blob = response instanceof Blob ? response : response.data;
    const headers = response instanceof Blob ? {} : (response.headers ?? {});
    const contentDisposition =
      headers['content-disposition'] || headers['Content-Disposition'] || '';
    const fileNameMatch = contentDisposition.match(
      /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/,
    );
    const fileName =
      fileNameMatch?.[1]?.replaceAll('"', '') || 'Sms4jSendLog.xlsx';
    downloadFileFromBlob({ fileName, source: blob });
  } catch (error: any) {
    console.error(error);
    message.error(error?.message || $t('sms.log.exportFailed'));
  } finally {
    exporting.value = false;
  }
}

async function handleViewDetail(row: SmsSendLog) {
  activeLog.value = row;
  detailOpen.value = true;
  detailLoading.value = true;
  try {
    const fresh = await getSmsSendLogDetail(row.id);
    if (fresh) {
      activeLog.value = fresh;
    }
  } catch {
    // fallback to row snapshot
  } finally {
    detailLoading.value = false;
  }
}

function handleQuickBlacklist(
  targetType: 'IP' | 'PHONE',
  targetValue?: string,
) {
  if (!targetValue) return;
  const label =
    targetType === 'PHONE' ? $t('sms.log.blockPhone') : $t('sms.log.blockIp');
  Modal.confirm({
    title: label,
    content: `${targetType}: ${targetValue}`,
    onOk: async () => {
      await createSmsBlacklist({
        targetType,
        targetValue,
        reason: `Blocked from SMS send log`,
        status: 1,
      });
      message.success($t('sms.log.blockSuccess'));
    },
  });
}

watch(statDays, () => {
  void fetchStats();
});

watch(chartActive, (active) => {
  if (active && stats.value) {
    renderTrendChart();
  }
});

watch(
  () => i18n.global.locale.value,
  () => {
    gridApi.setGridOptions({ columns: createColumns() });
    renderTrendChart();
  },
);

onMounted(() => {
  void fetchStats();
});
</script>

<template>
  <Page class="sms-log-page">
    <div class="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card size="small" :loading="statsLoading">
        <div class="stat-card-label">{{ $t('sms.log.todayTotal') }}</div>
        <div class="stat-card-value">{{ stats?.todayTotal ?? 0 }}</div>
      </Card>
      <Card size="small" :loading="statsLoading">
        <div class="stat-card-label">{{ $t('sms.log.todaySuccessRate') }}</div>
        <div class="stat-card-value text-green-600">
          {{ stats?.todaySuccessRate ?? 0 }}%
        </div>
      </Card>
      <Card size="small" :loading="statsLoading">
        <div class="stat-card-label">{{ $t('sms.log.todayBlocked') }}</div>
        <div class="stat-card-value text-orange-500">
          {{ stats?.todayBlocked ?? 0 }}
        </div>
      </Card>
      <Card size="small" :loading="statsLoading">
        <div class="stat-card-label">
          {{ $t('sms.log.periodTotal', { days: statDays }) }}
        </div>
        <div class="stat-card-value">{{ stats?.periodTotal ?? 0 }}</div>
      </Card>
    </div>

    <div class="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card size="small" class="lg:col-span-2">
        <template #title>{{ $t('sms.log.trendTitle') }}</template>
        <template #extra>
          <Segmented
            v-model:value="statDays"
            size="small"
            :options="statDaysOptions"
          />
        </template>
        <EchartsUI ref="chartRef" class="h-60 w-full" />
      </Card>

      <Card size="small" :loading="statsLoading">
        <template #title>{{ $t('sms.log.topBlockReasonsTitle') }}</template>
        <div class="flex flex-col gap-2">
          <div
            v-for="item in stats?.topBlockReasons ?? []"
            :key="item.reason"
            class="flex items-center justify-between rounded bg-slate-500/5 px-3 py-1.5 text-xs"
          >
            <span class="font-mono font-semibold">{{ item.reason }}</span>
            <Tag color="orange" class="m-0">{{ item.count }}</Tag>
          </div>
          <div
            v-if="(stats?.topBlockReasons?.length ?? 0) === 0"
            class="py-6 text-center text-xs text-slate-400"
          >
            -
          </div>
        </div>

        <div class="mt-4 border-t border-slate-500/15 pt-3">
          <div class="mb-2 text-xs font-semibold">
            {{ $t('sms.log.supplierStatsTitle') }}
          </div>
          <div class="flex flex-col gap-1.5">
            <div
              v-for="item in stats?.supplierStats ?? []"
              :key="item.supplierType"
              class="flex items-center justify-between text-xs"
            >
              <span>{{ getSupplierDisplayLabel(item.supplierType) }}</span>
              <span>
                {{ item.success }}/{{ item.total }} ({{ item.successRate }}%)
              </span>
            </div>
          </div>
        </div>
      </Card>
    </div>

    <Card size="small" class="log-filter-card mb-4">
      <div class="log-filter-bar">
        <RangePicker
          v-model:value="filters.range"
          class="log-filter-range"
          show-time
          format="YYYY-MM-DD HH:mm:ss"
          :allow-clear="false"
          @change="handleSearch"
        />
        <Input
          v-model:value="filters.phone"
          class="log-filter-phone"
          allow-clear
          :placeholder="$t('sms.log.phonePlaceholder')"
          @press-enter="handleSearch"
        />
        <Select
          v-model:value="filters.bizType"
          class="log-filter-biz"
          allow-clear
          :options="bizTypeOptions"
          :placeholder="$t('sms.log.bizType')"
          @change="handleSearch"
        />
        <Select
          v-model:value="filters.status"
          class="log-filter-status"
          allow-clear
          :options="statusOptions"
          :placeholder="$t('sms.log.status')"
          @change="handleSearch"
        />
        <Input
          v-model:value="filters.supplierType"
          class="log-filter-supplier"
          allow-clear
          :placeholder="$t('sms.log.supplierType')"
          @press-enter="handleSearch"
        />
        <div class="log-filter-actions">
          <Button type="primary" @click="handleSearch">
            <template #icon>
              <SearchOutlined />
            </template>
            {{ $t('common.search') }}
          </Button>
          <Button @click="handleReset">
            <template #icon>
              <ReloadOutlined />
            </template>
            {{ $t('common.reset') }}
          </Button>
        </div>
      </div>
    </Card>

    <Grid :table-title="$t('sms.log.title')">
      <template #toolbar-tools>
        <AccessControl type="code" :codes="['sms4j:log:export']">
          <Button :loading="exporting" @click="handleExport">
            <template #icon>
              <DownloadOutlined />
            </template>
            {{ $t('sms.log.export') }}
          </Button>
        </AccessControl>
      </template>

      <template #bizType="{ row }">
        <Tag color="blue">{{ getBizTypeLabel(row.bizType) }}</Tag>
      </template>

      <template #supplierType="{ row }">
        <span>{{ getSupplierDisplayLabel(row.supplierType) }}</span>
      </template>

      <template #status="{ row }">
        <Tag :color="getStatusColor(row.status)">
          {{ getStatusLabel(row.status) }}
        </Tag>
      </template>

      <template #action="{ row }">
        <div class="flex items-center gap-1">
          <Button type="link" size="small" @click="handleViewDetail(row)">
            {{ $t('sms.log.detail') }}
          </Button>
          <AccessControl type="code" :codes="['sms4j:blacklist:add']">
            <Button
              v-if="row.phone"
              type="link"
              size="small"
              danger
              @click="handleQuickBlacklist('PHONE', row.phone)"
            >
              <template #icon>
                <StopOutlined />
              </template>
              {{ $t('sms.log.blockPhone') }}
            </Button>
          </AccessControl>
        </div>
      </template>
    </Grid>

    <Drawer
      v-model:open="detailOpen"
      :title="$t('sms.log.detailTitle')"
      width="560"
    >
      <Descriptions v-if="activeLog" bordered :column="1" size="small">
        <DescriptionsItem :label="$t('sms.log.requestId')">
          <span class="font-mono text-xs">{{
            activeLog.requestId || '-'
          }}</span>
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.createTime')">
          {{ activeLog.createTime }}
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.bizType')">
          {{ getBizTypeLabel(activeLog.bizType) }}
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.status')">
          <Tag :color="getStatusColor(activeLog.status)">
            {{ getStatusLabel(activeLog.status) }}
          </Tag>
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.blockReason')">
          {{ activeLog.blockReason || '-' }}
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.supplierType')">
          {{ getSupplierDisplayLabel(activeLog.supplierType) }}
          ({{ activeLog.supplierType || '-' }})
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.configId')">
          {{ activeLog.configName || '-' }} / {{ activeLog.configId || '-' }}
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.phone')">
          {{ activeLog.phone }}
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.templateId')">
          {{ activeLog.templateId || '-' }}
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.templateParams')">
          <pre class="m-0 whitespace-pre-wrap break-all text-xs">{{
            activeLog.templateParams
              ? JSON.stringify(activeLog.templateParams, null, 2)
              : '-'
          }}</pre>
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.responseCode')">
          {{ activeLog.responseCode || '-' }}
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.responseMsg')">
          <div class="break-all text-xs">
            {{ activeLog.responseMsg || '-' }}
          </div>
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.durationMs')">
          {{ activeLog.durationMs ?? 0 }} ms
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.clientIp')">
          <div class="flex items-center justify-between gap-2">
            <span>{{ activeLog.clientIp || '-' }}</span>
            <AccessControl type="code" :codes="['sms4j:blacklist:add']">
              <Button
                v-if="activeLog.clientIp"
                size="small"
                danger
                @click="handleQuickBlacklist('IP', activeLog.clientIp)"
              >
                {{ $t('sms.log.blockIp') }}
              </Button>
            </AccessControl>
          </div>
        </DescriptionsItem>
        <DescriptionsItem :label="$t('sms.log.operatorId')">
          {{ activeLog.operatorId || '-' }}
        </DescriptionsItem>
      </Descriptions>
    </Drawer>
  </Page>
</template>

<style scoped lang="scss">
.stat-card-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.stat-card-value {
  margin-top: 6px;
  font-size: 24px;
  font-weight: 700;
  color: var(--text-primary);
}

.log-filter-card {
  border-radius: 10px;
}

.log-filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.log-filter-range {
  flex: 0 0 auto;
  width: 326px !important;
  max-width: 100%;
}

.log-filter-phone {
  flex: 0 0 auto;
  width: 148px !important;
}

.log-filter-biz {
  flex: 0 0 auto;
  width: 116px;
}

.log-filter-status {
  flex: 0 0 auto;
  width: 96px;
}

.log-filter-supplier {
  flex: 0 0 auto;
  width: 112px !important;
}

.log-filter-actions {
  display: inline-flex;
  flex-shrink: 0;
  gap: 8px;
  align-items: center;
}

@media (max-width: 639px) {
  .log-filter-range,
  .log-filter-phone,
  .log-filter-biz,
  .log-filter-status,
  .log-filter-supplier {
    width: 100% !important;
  }
}
</style>
