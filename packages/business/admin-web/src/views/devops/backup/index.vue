<script setup lang="ts">
import type { SearchRequest } from '@flexboot4/web-kit';
import type { TablePaginationConfig } from 'ant-design-vue';

import type {
  DbBackupEnvStatus,
  DbBackupPolicyReq,
  DbBackupRecord,
} from '../../../api/devops/backup';

import { computed, onMounted, reactive, ref } from 'vue';

import { AccessControl } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';
import { $t } from '@vben/locales';

import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Form,
  FormItem,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Progress,
  Select,
  Space,
  Spin,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import {
  deleteBackup,
  downloadBackup,
  executeBackup,
  getBackupEnv,
  getBackupPage,
  pinBackup,
  reconcileBackups,
  restoreBackup,
  updateBackupPolicy,
  verifyBackup,
} from '../../../api/devops/backup';

const { Paragraph } = Typography;

const activeTab = ref<'policy' | 'records'>('records');

const loadingEnv = ref(false);
const loadingTable = ref(false);
const executing = ref(false);
const reconciling = ref(false);
const savingPolicy = ref(false);
const restoring = ref(false);
const actionRowId = ref('');

// 列表过滤
const triggerFilter = ref<string>('');
const keywordFilter = ref<string>('');

const envStatus = ref<DbBackupEnvStatus>({
  autoEnabled: false,
  backupDir: '-',
  cron: '0 30 2 * * ?',
  diskFreeBytes: 0,
  diskTotalBytes: 0,
  keepDailyDays: 7,
  keepMonthlyMonths: 3,
  keepWeeklyWeeks: 4,
  onlineRestoreEnabled: false,
  pgDumpAvailable: false,
  syncMinio: false,
  totalBackupCount: 0,
  totalBackupSizeBytes: 0,
});

const records = ref<DbBackupRecord[]>([]);
const pagination = ref<TablePaginationConfig>({
  current: 1,
  pageSize: 12,
  size: 'small',
  total: 0,
  showSizeChanger: true,
  showQuickJumper: true,
  showTotal: (total: number) => $t('devops.backup.totalRecords', { total }),
});

// 立即备份弹窗
const createModalOpen = ref(false);
const createForm = reactive({
  pinned: false,
  remark: '',
});

// 自动备份策略表单（直接内嵌在第二页签）
const policyForm = reactive<DbBackupPolicyReq>({
  autoEnabled: true,
  cron: '0 30 2 * * ?',
  keepDailyDays: 7,
  keepMonthlyMonths: 3,
  keepWeeklyWeeks: 4,
  syncMinio: false,
});

// 在线恢复弹窗
const restoreModalOpen = ref(false);
const restoreTarget = ref<DbBackupRecord | null>(null);
const restoreForm = reactive({
  confirmFileName: '',
  remark: '',
});

const triggerOptions = computed(() => [
  { label: $t('devops.backup.filterAll'), value: '' },
  { label: $t('devops.backup.triggerScheduled'), value: 'SCHEDULED' },
  { label: $t('devops.backup.triggerManual'), value: 'MANUAL' },
  { label: $t('devops.backup.triggerPreUpgrade'), value: 'PRE_UPGRADE' },
  { label: $t('devops.backup.triggerPreRestore'), value: 'PRE_RESTORE' },
  { label: $t('devops.backup.triggerCli'), value: 'CLI' },
]);

const cronPresets = computed(() => [
  { label: $t('devops.backup.presetDaily0230'), value: '0 30 2 * * ?' },
  { label: $t('devops.backup.presetDaily0400'), value: '0 0 4 * * ?' },
  { label: $t('devops.backup.presetEvery12h'), value: '0 0 */12 * * ?' },
  { label: $t('devops.backup.presetWeeklySun'), value: '0 0 3 ? * SUN' },
]);

const diskUsedBytes = computed(() => {
  return Math.max(
    0,
    (envStatus.value.diskTotalBytes || 0) -
      (envStatus.value.diskFreeBytes || 0),
  );
});

const diskUsagePercent = computed(() => {
  const total = envStatus.value.diskTotalBytes || 0;
  if (total <= 0) return 0;
  return Math.min(100, Math.round((diskUsedBytes.value / total) * 1000) / 10);
});

const diskProgressColor = computed(() => {
  if (diskUsagePercent.value >= 85) return '#ef4444';
  if (diskUsagePercent.value >= 70) return '#f97316';
  return '#22c55e';
});

const restoreConfirmMatched = computed(() => {
  if (!restoreTarget.value) return false;
  return (
    restoreForm.confirmFileName.trim() === restoreTarget.value.fileName.trim()
  );
});

const columns = computed<any[]>(() => [
  {
    title: $t('devops.backup.colFileName'),
    dataIndex: 'fileName',
    key: 'fileName',
    minWidth: 260,
    ellipsis: true,
  },
  {
    title: $t('devops.backup.colTriggerType'),
    dataIndex: 'triggerType',
    key: 'triggerType',
    width: 105,
  },
  {
    title: $t('devops.backup.colRetentionTier'),
    dataIndex: 'retentionTier',
    key: 'retentionTier',
    width: 90,
  },
  {
    title: $t('devops.backup.colFileSize'),
    dataIndex: 'fileSize',
    key: 'fileSize',
    width: 100,
  },
  {
    title: $t('devops.backup.colSha256'),
    dataIndex: 'sha256',
    key: 'sha256',
    width: 135,
  },
  {
    title: $t('devops.backup.colVerifyStatus'),
    dataIndex: 'verifyStatus',
    key: 'verifyStatus',
    width: 105,
  },
  {
    title: $t('devops.backup.colMinioSync'),
    dataIndex: 'minioObjectKey',
    key: 'minioSynced',
    width: 95,
  },
  {
    title: $t('devops.backup.colCost'),
    dataIndex: 'costMillis',
    key: 'costMillis',
    width: 80,
  },
  {
    title: $t('devops.backup.colCreateTime'),
    dataIndex: 'createTime',
    key: 'createTime',
    width: 160,
  },
  {
    title: $t('devops.backup.colAction'),
    key: 'action',
    width: 255,
    fixed: 'right',
  },
]);

function formatBytes(bytes?: null | number): string {
  if (bytes === undefined || bytes === null || Number.isNaN(bytes)) return '-';
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[idx]}`;
}

function formatTime(value?: null | string): string {
  if (!value) return '-';
  const d = dayjs(value);
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : value;
}

function formatCost(ms?: null | number): string {
  if (ms === undefined || ms === null) return '-';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${ms}ms`;
}

function shortHash(hash?: null | string): string {
  if (!hash) return '-';
  return hash.length > 12 ? `${hash.slice(0, 12)}...` : hash;
}

function getTriggerMeta(type?: null | string) {
  switch ((type || '').toUpperCase()) {
    case 'CLI': {
      return { color: 'cyan', label: $t('devops.backup.triggerCli') };
    }
    case 'MANUAL': {
      return { color: 'blue', label: $t('devops.backup.triggerManual') };
    }
    case 'PRE_RESTORE': {
      return { color: 'volcano', label: $t('devops.backup.triggerPreRestore') };
    }
    case 'PRE_UPGRADE': {
      return { color: 'purple', label: $t('devops.backup.triggerPreUpgrade') };
    }
    case 'SCHEDULED': {
      return { color: 'green', label: $t('devops.backup.triggerScheduled') };
    }
    default: {
      return { color: 'default', label: type || '-' };
    }
  }
}

function getTierMeta(tier?: null | string, pinned?: boolean) {
  const effective = pinned ? 'PINNED' : (tier || '').toUpperCase();
  switch (effective) {
    case 'DAILY': {
      return { color: 'blue', label: $t('devops.backup.tierDaily') };
    }
    case 'MONTHLY': {
      return { color: 'purple', label: $t('devops.backup.tierMonthly') };
    }
    case 'PINNED': {
      return { color: 'gold', label: $t('devops.backup.tierPinned') };
    }
    case 'WEEKLY': {
      return { color: 'cyan', label: $t('devops.backup.tierWeekly') };
    }
    default: {
      return { color: 'default', label: tier || '-' };
    }
  }
}

function getVerifyBadge(record: DbBackupRecord): {
  status: 'default' | 'error' | 'success' | 'warning';
  text: string;
} {
  if ((record.status || '').toUpperCase() === 'FILE_MISSING') {
    return { status: 'error', text: $t('devops.backup.fileMissing') };
  }
  const verify = (record.verifyStatus || '').toUpperCase();
  if (verify === 'PASSED' || verify === 'VERIFIED' || verify === 'OK') {
    return { status: 'success', text: $t('devops.backup.verifyPassed') };
  }
  if (verify === 'CORRUPTED' || verify === 'ERROR' || verify === 'FAILED') {
    return { status: 'error', text: $t('devops.backup.verifyFailed') };
  }
  return { status: 'default', text: $t('devops.backup.verifyPending') };
}

function syncPolicyFormFromEnv(data: DbBackupEnvStatus) {
  policyForm.autoEnabled = !!data.autoEnabled;
  policyForm.cron = data.cron || '0 30 2 * * ?';
  policyForm.keepDailyDays = data.keepDailyDays ?? 7;
  policyForm.keepWeeklyWeeks = data.keepWeeklyWeeks ?? 4;
  policyForm.keepMonthlyMonths = data.keepMonthlyMonths ?? 3;
  policyForm.syncMinio = !!data.syncMinio;
}

async function fetchEnv() {
  loadingEnv.value = true;
  try {
    const data = await getBackupEnv();
    envStatus.value = data;
    syncPolicyFormFromEnv(data);
  } catch (error) {
    console.error(error);
  } finally {
    loadingEnv.value = false;
  }
}

async function fetchPage() {
  loadingTable.value = true;
  try {
    const items: NonNullable<SearchRequest['items']> = [];
    if (triggerFilter.value) {
      items.push({
        field: 'triggerType',
        op: 'eq',
        val: triggerFilter.value,
      });
    }
    const kw = keywordFilter.value.trim();
    if (kw) {
      items.push({
        field: 'fileName',
        op: 'like',
        val: kw,
      });
    }
    const params: SearchRequest = {
      pageNumber: pagination.value.current || 1,
      pageSize: pagination.value.pageSize || 12,
      logic: 'AND',
      items: items.length > 0 ? items : undefined,
      orders: [{ column: 'createTime', asc: false }],
    };
    const resp = await getBackupPage(params);
    records.value = resp.records || [];
    pagination.value = {
      ...pagination.value,
      current: resp.pageNumber || pagination.value.current,
      pageSize: resp.pageSize || pagination.value.pageSize,
      total: resp.totalRow || 0,
    };
  } catch (error) {
    console.error(error);
  } finally {
    loadingTable.value = false;
  }
}

async function refreshAll() {
  await Promise.all([fetchEnv(), fetchPage()]);
}

function handleFilterChange() {
  pagination.value = { ...pagination.value, current: 1 };
  void fetchPage();
}

function handleTableChange(page: TablePaginationConfig) {
  pagination.value = {
    ...pagination.value,
    current: page.current || 1,
    pageSize: page.pageSize || 12,
  };
  void fetchPage();
}

function openCreateModal() {
  createForm.remark = '';
  createForm.pinned = false;
  createModalOpen.value = true;
}

async function handleExecuteBackup() {
  executing.value = true;
  try {
    await executeBackup({
      remark: createForm.remark.trim() || undefined,
      pinned: createForm.pinned,
    });
    message.success($t('devops.backup.executeSuccess'));
    createModalOpen.value = false;
    activeTab.value = 'records';
    await refreshAll();
  } catch (error) {
    console.error(error);
  } finally {
    executing.value = false;
  }
}

async function handleSavePolicy() {
  savingPolicy.value = true;
  try {
    const updated = await updateBackupPolicy({ ...policyForm });
    envStatus.value = updated;
    syncPolicyFormFromEnv(updated);
    message.success($t('devops.backup.policySaveSuccess'));
  } catch (error) {
    console.error(error);
  } finally {
    savingPolicy.value = false;
  }
}

async function handleReconcile() {
  reconciling.value = true;
  try {
    const res = await reconcileBackups();
    message.success(
      $t('devops.backup.reconcileSuccess', {
        added: res.importedCount ?? 0,
        missing: res.markedMissingCount ?? 0,
        scanned: res.scannedFiles ?? 0,
      }),
    );
    await refreshAll();
  } catch (error) {
    console.error(error);
  } finally {
    reconciling.value = false;
  }
}

async function handleVerify(record: DbBackupRecord) {
  actionRowId.value = record.id;
  try {
    await verifyBackup(record.id);
    message.success($t('devops.backup.verifySuccess'));
    await fetchPage();
  } catch (error) {
    console.error(error);
  } finally {
    actionRowId.value = '';
  }
}

async function handleTogglePin(record: DbBackupRecord) {
  const nextPinned = !(
    record.pinned || (record.retentionTier || '').toUpperCase() === 'PINNED'
  );
  actionRowId.value = record.id;
  try {
    await pinBackup(record.id, nextPinned);
    message.success(
      nextPinned
        ? $t('devops.backup.pinSuccess')
        : $t('devops.backup.unpinSuccess'),
    );
    await fetchPage();
  } catch (error) {
    console.error(error);
  } finally {
    actionRowId.value = '';
  }
}

async function handleDownload(record: DbBackupRecord) {
  actionRowId.value = record.id;
  try {
    const blob = await downloadBackup(record.id);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = record.fileName;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    message.success($t('devops.backup.downloadSuccess'));
  } catch (error) {
    console.error(error);
  } finally {
    actionRowId.value = '';
  }
}

async function handleDelete(record: DbBackupRecord) {
  actionRowId.value = record.id;
  try {
    await deleteBackup(record.id);
    message.success($t('devops.backup.deleteSuccess'));
    await refreshAll();
  } catch (error) {
    console.error(error);
  } finally {
    actionRowId.value = '';
  }
}

function openRestoreModal(record: DbBackupRecord) {
  if (!envStatus.value.onlineRestoreEnabled) return;
  restoreTarget.value = record;
  restoreForm.confirmFileName = '';
  restoreForm.remark = '';
  restoreModalOpen.value = true;
}

async function handleRestore() {
  if (!restoreTarget.value) return;
  if (!restoreConfirmMatched.value) {
    message.warning($t('devops.backup.restoreMismatch'));
    return;
  }
  restoring.value = true;
  try {
    await restoreBackup(restoreTarget.value.id, {
      confirmFileName: restoreForm.confirmFileName.trim(),
      remark: restoreForm.remark.trim() || undefined,
    });
    message.success($t('devops.backup.restoreSuccess'));
    restoreModalOpen.value = false;
    await refreshAll();
  } catch (error) {
    console.error(error);
  } finally {
    restoring.value = false;
  }
}

async function copySha256(hash?: string) {
  if (!hash) return;
  try {
    await navigator.clipboard.writeText(hash);
    message.success($t('devops.backup.copied'));
  } catch (error) {
    console.error(error);
  }
}

function isRecordPinned(record: DbBackupRecord): boolean {
  return (
    !!record.pinned || (record.retentionTier || '').toUpperCase() === 'PINNED'
  );
}

onMounted(() => {
  void refreshAll();
});
</script>

<template>
  <Page>
    <div class="ops-workbench">
      <!-- 顶部紧凑状态与关键指标条 -->
      <div class="ops-topbar">
        <div class="ops-topbar-main">
          <div class="ops-brand">
            <span class="ops-brand-icon">
              <IconifyIcon icon="lucide:database-backup" />
            </span>
            <div>
              <div class="ops-brand-title">{{ $t('devops.backup.title') }}</div>
            </div>
          </div>

          <div class="ops-kpi-strip">
            <div class="ops-kpi-chip">
              <span
                class="ops-status-dot"
                :class="envStatus.pgDumpAvailable ? 'is-ok' : 'is-err'"
              ></span>
              <span class="ops-kpi-label">PG</span>
              <span class="ops-kpi-value">{{
                envStatus.pgVersion || '-'
              }}</span>
            </div>

            <div class="ops-kpi-chip">
              <span class="ops-kpi-label">{{
                $t('devops.backup.diskUsage')
              }}</span>
              <span class="ops-kpi-value">{{ diskUsagePercent }}%</span>
              <span class="text-muted-foreground text-[11px]">
                ({{
                  $t('devops.backup.diskFree', {
                    free: formatBytes(envStatus.diskFreeBytes),
                  })
                }})
              </span>
            </div>

            <button
              type="button"
              class="ops-kpi-chip cursor-pointer transition-opacity hover:opacity-85"
              @click="activeTab = 'policy'"
            >
              <span
                class="ops-status-dot"
                :class="envStatus.autoEnabled ? 'is-ok' : 'is-idle'"
              ></span>
              <span class="ops-kpi-label">{{
                $t('devops.backup.autoSchedule')
              }}</span>
              <span class="ops-kpi-value">{{ envStatus.cron || '-' }}</span>
            </button>

            <div class="ops-kpi-chip">
              <span class="ops-kpi-label">{{
                $t('devops.backup.totalBackups')
              }}</span>
              <span class="ops-kpi-value">
                {{ envStatus.totalBackupCount ?? 0 }} ·
                {{ formatBytes(envStatus.totalBackupSizeBytes) }}
              </span>
            </div>
          </div>
        </div>

        <div class="ops-topbar-actions">
          <AccessControl type="code" :codes="['sys:backup:execute']">
            <Button type="primary" size="small" @click="openCreateModal">
              <template #icon>
                <IconifyIcon icon="lucide:database-backup" />
              </template>
              {{ $t('devops.backup.executeNow') }}
            </Button>
          </AccessControl>

          <AccessControl type="code" :codes="['sys:backup:list']">
            <Button
              size="small"
              :loading="reconciling"
              @click="handleReconcile"
            >
              <template #icon>
                <IconifyIcon icon="lucide:folder-sync" />
              </template>
              {{ $t('devops.backup.reconcile') }}
            </Button>
          </AccessControl>

          <Button
            size="small"
            :loading="loadingEnv || loadingTable"
            @click="refreshAll"
          >
            <template #icon>
              <IconifyIcon icon="lucide:refresh-cw" />
            </template>
            {{ $t('devops.backup.refresh') }}
          </Button>
        </div>
      </div>

      <!-- 多页签内容区 -->
      <Tabs v-model:active-key="activeTab" class="ops-tabs">
        <!-- Tab 1: 备份归档列表 -->
        <Tabs.TabPane key="records">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:archive" />
              <span>{{ $t('devops.backup.tabRecords') }}</span>
              <span class="ops-tab-badge">{{ pagination.total ?? 0 }}</span>
            </span>
          </template>

          <div class="ops-toolbar">
            <div class="ops-toolbar-left">
              <Select
                v-model:value="triggerFilter"
                size="small"
                style="width: 150px"
                :options="triggerOptions"
                @change="handleFilterChange"
              />
              <Input
                v-model:value="keywordFilter"
                allow-clear
                size="small"
                style="width: 240px"
                :placeholder="$t('devops.backup.colFileName')"
                @press-enter="handleFilterChange"
              >
                <template #prefix>
                  <IconifyIcon icon="lucide:search" />
                </template>
              </Input>
            </div>

            <div class="ops-toolbar-right text-muted-foreground text-xs">
              <span>
                {{
                  $t('devops.backup.latestBackup', {
                    time: formatTime(envStatus.lastBackupTime),
                  })
                }}
              </span>
              <Tag color="blue" class="!m-0 font-mono">
                {{
                  $t('devops.backup.gfsRule', {
                    daily: envStatus.keepDailyDays ?? 7,
                    weekly: envStatus.keepWeeklyWeeks ?? 4,
                    monthly: envStatus.keepMonthlyMonths ?? 3,
                  })
                }}
              </Tag>
            </div>
          </div>

          <Table
            :columns="columns"
            :data-source="records"
            :loading="loadingTable"
            :pagination="pagination"
            :scroll="{ x: 1280 }"
            row-key="id"
            size="small"
            @change="handleTableChange"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'fileName'">
                <div>
                  <div class="font-mono text-xs font-medium">
                    {{ record.fileName }}
                  </div>
                  <div
                    v-if="record.remark"
                    class="text-muted-foreground truncate text-[11px]"
                    :title="record.remark"
                  >
                    {{ record.remark }}
                  </div>
                </div>
              </template>

              <template v-else-if="column.key === 'triggerType'">
                <Tag
                  :color="getTriggerMeta(record.triggerType).color"
                  class="!m-0"
                >
                  {{ getTriggerMeta(record.triggerType).label }}
                </Tag>
              </template>

              <template v-else-if="column.key === 'retentionTier'">
                <Tag
                  :color="
                    getTierMeta(record.retentionTier, record.pinned).color
                  "
                  class="!m-0"
                >
                  {{ getTierMeta(record.retentionTier, record.pinned).label }}
                </Tag>
              </template>

              <template v-else-if="column.key === 'fileSize'">
                <span class="font-mono text-xs">
                  {{ formatBytes(record.fileSize) }}
                </span>
              </template>

              <template v-else-if="column.key === 'sha256'">
                <div
                  v-if="record.sha256"
                  class="flex items-center gap-1 font-mono text-xs"
                >
                  <Tooltip :title="record.sha256">
                    <span>{{ shortHash(record.sha256) }}</span>
                  </Tooltip>
                  <Button
                    type="text"
                    size="small"
                    class="!px-1"
                    @click="copySha256(record.sha256)"
                  >
                    <template #icon>
                      <IconifyIcon icon="lucide:copy" />
                    </template>
                  </Button>
                </div>
                <span v-else>-</span>
              </template>

              <template v-else-if="column.key === 'verifyStatus'">
                <Tooltip :title="record.errorMsg || undefined">
                  <Badge
                    :status="getVerifyBadge(record as DbBackupRecord).status"
                    :text="getVerifyBadge(record as DbBackupRecord).text"
                  />
                </Tooltip>
              </template>

              <template v-else-if="column.key === 'minioSynced'">
                <Tag
                  :color="record.minioObjectKey ? 'blue' : 'default'"
                  class="!m-0"
                >
                  {{
                    record.minioObjectKey
                      ? $t('devops.backup.minioSynced')
                      : $t('devops.backup.minioLocal')
                  }}
                </Tag>
              </template>

              <template v-else-if="column.key === 'costMillis'">
                <span class="font-mono text-xs">
                  {{ formatCost(record.costMillis) }}
                </span>
              </template>

              <template v-else-if="column.key === 'createTime'">
                <span class="font-mono text-xs">
                  {{ formatTime(record.createTime) }}
                </span>
              </template>

              <template v-else-if="column.key === 'action'">
                <Space :size="2" wrap>
                  <AccessControl type="code" :codes="['sys:backup:verify']">
                    <Button
                      type="link"
                      size="small"
                      class="!px-1.5"
                      :loading="actionRowId === record.id"
                      @click="handleVerify(record as DbBackupRecord)"
                    >
                      {{ $t('devops.backup.actionVerify') }}
                    </Button>
                  </AccessControl>
                  <AccessControl type="code" :codes="['sys:backup:config']">
                    <Button
                      type="link"
                      size="small"
                      class="!px-1.5"
                      :loading="actionRowId === record.id"
                      @click="handleTogglePin(record as DbBackupRecord)"
                    >
                      {{
                        isRecordPinned(record as DbBackupRecord)
                          ? $t('devops.backup.actionUnpin')
                          : $t('devops.backup.actionPin')
                      }}
                    </Button>
                  </AccessControl>
                  <AccessControl type="code" :codes="['sys:backup:download']">
                    <Button
                      type="link"
                      size="small"
                      class="!px-1.5"
                      :loading="actionRowId === record.id"
                      @click="handleDownload(record as DbBackupRecord)"
                    >
                      {{ $t('devops.backup.actionDownload') }}
                    </Button>
                  </AccessControl>
                  <AccessControl type="code" :codes="['sys:backup:restore']">
                    <Tooltip
                      :title="
                        envStatus.onlineRestoreEnabled
                          ? undefined
                          : $t('devops.backup.restoreDisabledTip')
                      "
                    >
                      <span>
                        <Button
                          type="link"
                          size="small"
                          danger
                          class="!px-1.5"
                          :disabled="!envStatus.onlineRestoreEnabled"
                          @click="openRestoreModal(record as DbBackupRecord)"
                        >
                          {{ $t('devops.backup.actionRestore') }}
                        </Button>
                      </span>
                    </Tooltip>
                  </AccessControl>
                  <AccessControl type="code" :codes="['sys:backup:delete']">
                    <Popconfirm
                      :title="
                        $t('devops.backup.deleteConfirmContent', {
                          name: record.fileName,
                        })
                      "
                      @confirm="handleDelete(record as DbBackupRecord)"
                    >
                      <Button
                        type="link"
                        size="small"
                        danger
                        class="!px-1.5"
                        :loading="actionRowId === record.id"
                      >
                        {{ $t('devops.backup.actionDelete') }}
                      </Button>
                    </Popconfirm>
                  </AccessControl>
                </Space>
              </template>
            </template>
          </Table>
        </Tabs.TabPane>

        <!-- Tab 2: 自动备份策略与环境诊断 -->
        <Tabs.TabPane key="policy">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:settings-2" />
              <span>{{ $t('devops.backup.tabPolicyEnv') }}</span>
            </span>
          </template>

          <Spin :spinning="loadingEnv">
            <div class="grid grid-cols-1 gap-3.5 xl:grid-cols-[1.3fr_1fr]">
              <!-- 左栏：定时策略与 GFS 三级保留窗口 -->
              <div class="ops-panel">
                <div class="ops-panel-header">
                  <span class="ops-panel-title">
                    <IconifyIcon icon="lucide:clock" class="text-primary" />
                    <span>{{ $t('devops.backup.policyDrawerTitle') }}</span>
                  </span>
                  <Tag
                    :color="policyForm.autoEnabled ? 'success' : 'default'"
                    class="!m-0"
                  >
                    {{
                      policyForm.autoEnabled
                        ? $t('devops.backup.autoEnabled')
                        : $t('devops.backup.autoDisabled')
                    }}
                  </Tag>
                </div>

                <div class="ops-panel-body">
                  <div class="ops-setting-list">
                    <div class="ops-setting-row">
                      <div class="ops-setting-info">
                        <div class="ops-setting-label">
                          {{ $t('devops.backup.policyAutoEnabled') }}
                        </div>
                        <div class="ops-setting-desc">
                          {{ $t('devops.backup.createModalHint') }}
                        </div>
                      </div>
                      <Switch v-model:checked="policyForm.autoEnabled" />
                    </div>

                    <div
                      class="ops-setting-row !flex-col !items-stretch !gap-2"
                    >
                      <div class="ops-setting-label">
                        {{ $t('devops.backup.policyCron') }}
                      </div>
                      <Input
                        v-model:value="policyForm.cron"
                        class="font-mono"
                        size="middle"
                      />
                      <div class="flex flex-wrap gap-1.5">
                        <Tag
                          v-for="preset in cronPresets"
                          :key="preset.value"
                          :color="
                            policyForm.cron === preset.value
                              ? 'blue'
                              : 'default'
                          "
                          class="!m-0 cursor-pointer"
                          @click="policyForm.cron = preset.value"
                        >
                          {{ preset.label }} ({{ preset.value }})
                        </Tag>
                      </div>
                    </div>

                    <div
                      class="ops-setting-row !flex-col !items-stretch !gap-2"
                    >
                      <div class="ops-setting-label">
                        {{
                          $t('devops.backup.gfsRule', {
                            daily: policyForm.keepDailyDays,
                            weekly: policyForm.keepWeeklyWeeks,
                            monthly: policyForm.keepMonthlyMonths,
                          })
                        }}
                      </div>
                      <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        <div class="ops-kv-item">
                          <span class="ops-kv-label">{{
                            $t('devops.backup.policyKeepDaily')
                          }}</span>
                          <InputNumber
                            v-model:value="policyForm.keepDailyDays"
                            :min="1"
                            :max="365"
                            size="small"
                            class="mt-1 !w-full"
                          />
                        </div>
                        <div class="ops-kv-item">
                          <span class="ops-kv-label">{{
                            $t('devops.backup.policyKeepWeekly')
                          }}</span>
                          <InputNumber
                            v-model:value="policyForm.keepWeeklyWeeks"
                            :min="0"
                            :max="104"
                            size="small"
                            class="mt-1 !w-full"
                          />
                        </div>
                        <div class="ops-kv-item">
                          <span class="ops-kv-label">{{
                            $t('devops.backup.policyKeepMonthly')
                          }}</span>
                          <InputNumber
                            v-model:value="policyForm.keepMonthlyMonths"
                            :min="0"
                            :max="60"
                            size="small"
                            class="mt-1 !w-full"
                          />
                        </div>
                      </div>
                    </div>

                    <div class="ops-setting-row">
                      <div class="ops-setting-info">
                        <div class="ops-setting-label">
                          {{ $t('devops.backup.policySyncMinio') }}
                        </div>
                        <div class="ops-setting-desc">
                          {{
                            policyForm.syncMinio
                              ? $t('devops.backup.minioSyncOn')
                              : $t('devops.backup.minioSyncOff')
                          }}
                        </div>
                      </div>
                      <Switch v-model:checked="policyForm.syncMinio" />
                    </div>
                  </div>

                  <div class="mt-3 flex justify-end">
                    <AccessControl type="code" :codes="['sys:backup:config']">
                      <Button
                        type="primary"
                        :loading="savingPolicy"
                        @click="handleSavePolicy"
                      >
                        <template #icon>
                          <IconifyIcon icon="lucide:save" />
                        </template>
                        {{ $t('devops.backup.policySave') }}
                      </Button>
                    </AccessControl>
                  </div>
                </div>
              </div>

              <!-- 右栏：备份运行环境与安全门禁诊断 -->
              <div class="ops-panel">
                <div class="ops-panel-header">
                  <span class="ops-panel-title">
                    <IconifyIcon
                      icon="lucide:shield-check"
                      class="text-primary"
                    />
                    <span>{{ $t('devops.backup.envDiagnosisTitle') }}</span>
                  </span>
                  <Tag
                    :color="envStatus.pgDumpAvailable ? 'success' : 'error'"
                    class="!m-0"
                  >
                    {{
                      envStatus.pgDumpAvailable
                        ? $t('devops.backup.pgDumpReady')
                        : $t('devops.backup.pgDumpMissing')
                    }}
                  </Tag>
                </div>

                <div class="ops-panel-body flex flex-col gap-3">
                  <div class="ops-kv-grid">
                    <div class="ops-kv-item">
                      <span class="ops-kv-label">{{
                        $t('devops.backup.pgVersion')
                      }}</span>
                      <span class="ops-kv-value">
                        PG {{ envStatus.pgVersion || '-' }}
                      </span>
                    </div>
                    <div class="ops-kv-item">
                      <span class="ops-kv-label">pg_dump / pg_restore</span>
                      <span class="ops-kv-value">
                        {{ envStatus.pgDumpAvailable ? 'READY' : 'MISSING' }} /
                        {{ envStatus.pgRestoreAvailable ? 'READY' : 'MISSING' }}
                      </span>
                    </div>
                    <div class="ops-kv-item col-span-full">
                      <span class="ops-kv-label">{{
                        $t('devops.backup.backupDir')
                      }}</span>
                      <span class="ops-kv-value" :title="envStatus.backupDir">
                        {{ envStatus.backupDir || '-' }}
                      </span>
                    </div>
                  </div>

                  <div class="ops-kv-item">
                    <div class="flex items-center justify-between text-xs">
                      <span class="ops-kv-label">{{
                        $t('devops.backup.diskUsage')
                      }}</span>
                      <span class="font-mono font-semibold">
                        {{ diskUsagePercent }}% ({{
                          $t('devops.backup.diskFree', {
                            free: formatBytes(envStatus.diskFreeBytes),
                          })
                        }}
                        /
                        {{
                          $t('devops.backup.diskTotal', {
                            total: formatBytes(envStatus.diskTotalBytes),
                          })
                        }})
                      </span>
                    </div>
                    <Progress
                      :percent="diskUsagePercent"
                      :show-info="false"
                      :stroke-color="diskProgressColor"
                      size="small"
                      class="!my-1"
                    />
                  </div>

                  <Alert
                    :type="envStatus.onlineRestoreEnabled ? 'warning' : 'info'"
                    show-icon
                    :message="$t('devops.backup.onlineRestoreGate')"
                    :description="
                      envStatus.onlineRestoreEnabled
                        ? $t('devops.backup.onlineRestoreGateOpen')
                        : $t('devops.backup.restoreDisabledTip')
                    "
                  />
                </div>
              </div>
            </div>
          </Spin>
        </Tabs.TabPane>
      </Tabs>

      <!-- 立即全量备份弹窗 -->
      <Modal
        v-model:open="createModalOpen"
        :title="$t('devops.backup.createModalTitle')"
        :confirm-loading="executing"
        @ok="handleExecuteBackup"
      >
        <Alert
          type="info"
          show-icon
          class="mb-4"
          :message="$t('devops.backup.createModalHint')"
        />
        <Form layout="vertical">
          <FormItem :label="$t('devops.backup.remark')">
            <Input.TextArea
              v-model:value="createForm.remark"
              :rows="3"
              :placeholder="$t('devops.backup.remarkPlaceholder')"
              :maxlength="200"
              show-count
            />
          </FormItem>
          <FormItem class="!mb-0">
            <Checkbox v-model:checked="createForm.pinned">
              {{ $t('devops.backup.pinBackup') }}
            </Checkbox>
          </FormItem>
        </Form>
      </Modal>

      <!-- 高危在线恢复弹窗 -->
      <Modal
        v-model:open="restoreModalOpen"
        :title="$t('devops.backup.restoreModalTitle')"
        :confirm-loading="restoring"
        :ok-button-props="{ danger: true, disabled: !restoreConfirmMatched }"
        :ok-text="$t('devops.backup.restoreSubmit')"
        @ok="handleRestore"
      >
        <Alert
          type="error"
          show-icon
          class="mb-4"
          :message="$t('devops.backup.restoreWarningTitle')"
          :description="$t('devops.backup.restoreWarningDesc')"
        />
        <div v-if="restoreTarget" class="mb-3">
          <div class="text-muted-foreground mb-1 text-xs">
            {{ $t('devops.backup.restoreConfirmLabel') }}
          </div>
          <Paragraph copyable class="!mb-2 font-mono text-sm font-semibold">
            {{ restoreTarget.fileName }}
          </Paragraph>
        </div>
        <Form layout="vertical">
          <FormItem>
            <Input
              v-model:value="restoreForm.confirmFileName"
              class="font-mono"
              :placeholder="
                $t('devops.backup.restoreConfirmPlaceholder', {
                  name: restoreTarget?.fileName || '',
                })
              "
            />
          </FormItem>
          <FormItem :label="$t('devops.backup.restoreRemark')" class="!mb-0">
            <Input
              v-model:value="restoreForm.remark"
              :placeholder="$t('devops.backup.remarkPlaceholder')"
            />
          </FormItem>
        </Form>
      </Modal>
    </div>
  </Page>
</template>

<style scoped lang="scss">
@use '../../../styles/ops-workbench.scss';
</style>
