<script setup lang="ts">
import type { SearchRequest } from '@flexboot4/web-kit';
import type { TablePaginationConfig } from 'ant-design-vue';

import type { OpsTaskLog, OpsTaskStatus } from '../../../api/devops/task';

import { computed, onMounted, ref, watch } from 'vue';

import { AccessControl } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';
import { $t } from '@vben/locales';

import {
  Button,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import {
  cleanTaskLogs,
  getTaskList,
  getTaskLogsPage,
  toggleTaskEnabled,
  triggerTask,
} from '../../../api/devops/task';

const activeTab = ref<'logs' | 'tasks'>('tasks');

const loadingTasks = ref(false);
const tasks = ref<OpsTaskStatus[]>([]);
const moduleFilter = ref<string | undefined>(undefined);
const busyTaskCode = ref('');

// 执行历史页签过滤
const logsInitialized = ref(false);
const selectedTaskCode = ref<string | undefined>(undefined);
const logStatusFilter = ref<string | undefined>(undefined);
const loadingLogs = ref(false);
const logRecords = ref<OpsTaskLog[]>([]);
const logPagination = ref<TablePaginationConfig>({
  current: 1,
  pageSize: 12,
  size: 'small',
  total: 0,
  showSizeChanger: true,
  showTotal: (total: number) => $t('devops.task.totalLogs', { total }),
});

// 清理日志弹窗
const cleanModalOpen = ref(false);
const cleanKeepDays = ref(30);
const cleaningLogs = ref(false);

const moduleOptions = computed(() => {
  const unique = [...new Set(tasks.value.map((t) => t.moduleName))].toSorted();
  return unique.map((mod) => ({ label: mod, value: mod }));
});

const taskSelectOptions = computed(() =>
  tasks.value.map((t) => ({
    label: `${t.taskName} (${t.taskCode})`,
    value: t.taskCode,
  })),
);

const filteredTasks = computed(() => {
  if (!moduleFilter.value) return tasks.value;
  return tasks.value.filter((t) => t.moduleName === moduleFilter.value);
});

const summary = computed(() => {
  const total = tasks.value.length;
  const enabled = tasks.value.filter((t) => t.enabled).length;
  const running = tasks.value.filter((t) => t.running).length;
  const failed24h = tasks.value.reduce(
    (sum, t) => sum + (t.failedCount24h ?? 0),
    0,
  );
  return { enabled, failed24h, running, total };
});

const taskColumns = computed<any[]>(() => [
  {
    title: $t('devops.task.colTaskName'),
    dataIndex: 'taskName',
    key: 'taskName',
  },
  {
    title: $t('devops.task.colModule'),
    dataIndex: 'moduleName',
    key: 'moduleName',
    width: 86,
    align: 'center',
  },
  {
    title: $t('devops.task.colSchedule'),
    dataIndex: 'scheduleExpression',
    key: 'scheduleExpression',
    width: 176,
    align: 'left',
  },
  {
    title: $t('devops.task.colEnabled'),
    dataIndex: 'enabled',
    key: 'enabled',
    width: 74,
    align: 'center',
  },
  {
    title: $t('devops.task.colRunning'),
    dataIndex: 'running',
    key: 'running',
    width: 88,
    align: 'center',
  },
  {
    title: $t('devops.task.colLastExecution'),
    key: 'lastExecution',
    width: 184,
    align: 'left',
  },
  {
    title: $t('devops.task.colStats24h'),
    key: 'stats24h',
    width: 126,
    align: 'center',
  },
  {
    title: $t('devops.task.colAction'),
    key: 'action',
    width: 146,
    align: 'center',
    fixed: 'right',
  },
]);

const logColumns = computed<any[]>(() => [
  {
    title: $t('devops.task.colTaskName'),
    key: 'taskInfo',
    width: 240,
  },
  {
    title: $t('devops.task.colTriggerType'),
    dataIndex: 'triggerType',
    key: 'triggerType',
    width: 96,
    align: 'center',
  },
  {
    title: $t('devops.task.colLastStatus'),
    dataIndex: 'status',
    key: 'status',
    width: 88,
    align: 'center',
  },
  {
    title: $t('devops.task.colStartTime'),
    dataIndex: 'startTime',
    key: 'startTime',
    width: 162,
    align: 'left',
  },
  {
    title: $t('devops.task.colLastCost'),
    dataIndex: 'costMillis',
    key: 'costMillis',
    width: 88,
    align: 'right',
  },
  {
    title: $t('devops.task.colOperator'),
    dataIndex: 'operatorName',
    key: 'operatorName',
    width: 104,
    align: 'center',
  },
  {
    title: $t('devops.task.colSummary'),
    key: 'summary',
    ellipsis: true,
  },
]);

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

function getStatusMeta(status?: null | string) {
  switch ((status || '').toUpperCase()) {
    case 'FAILED':
    case 'FAIL': {
      return { color: 'error', label: $t('devops.task.statusFailed') };
    }
    case 'SKIPPED': {
      return { color: 'warning', label: $t('devops.task.statusSkipped') };
    }
    case 'SUCCESS': {
      return { color: 'success', label: $t('devops.task.statusSuccess') };
    }
    default: {
      return {
        color: 'default',
        label: status || $t('devops.task.statusNone'),
      };
    }
  }
}

function getTriggerMeta(triggerType?: string) {
  switch ((triggerType || '').toUpperCase()) {
    case 'MANUAL': {
      return { color: 'geekblue', label: $t('devops.task.triggerManual') };
    }
    case 'SCHEDULED': {
      return { color: 'blue', label: $t('devops.task.triggerScheduled') };
    }
    default: {
      return { color: 'default', label: triggerType || '-' };
    }
  }
}

async function fetchTasks() {
  loadingTasks.value = true;
  try {
    tasks.value = (await getTaskList()) || [];
  } catch (error) {
    console.error(error);
  } finally {
    loadingTasks.value = false;
  }
}

async function handleToggleEnabled(task: OpsTaskStatus, checked: boolean) {
  busyTaskCode.value = task.taskCode;
  try {
    await toggleTaskEnabled(task.taskCode, checked);
    message.success($t('devops.task.toggleEnabledSuccess'));
    await fetchTasks();
  } catch (error) {
    console.error(error);
  } finally {
    busyTaskCode.value = '';
  }
}

async function handleTrigger(task: OpsTaskStatus) {
  busyTaskCode.value = task.taskCode;
  try {
    const log = await triggerTask(task.taskCode);
    message.success(
      $t('devops.task.triggerSuccess', {
        status: log?.status || $t('devops.task.statusSuccess'),
      }),
    );
    await fetchTasks();
    if (logsInitialized.value) {
      void fetchLogs();
    }
  } catch (error) {
    console.error(error);
  } finally {
    busyTaskCode.value = '';
  }
}

function openLogsTab(task?: OpsTaskStatus) {
  selectedTaskCode.value = task?.taskCode;
  logStatusFilter.value = undefined;
  logPagination.value = { ...logPagination.value, current: 1 };
  activeTab.value = 'logs';
  logsInitialized.value = true;
  void fetchLogs();
}

async function fetchLogs() {
  loadingLogs.value = true;
  try {
    const items: NonNullable<SearchRequest['items']> = [];
    if (selectedTaskCode.value) {
      items.push({
        field: 'taskCode',
        op: 'eq',
        val: selectedTaskCode.value,
      });
    }
    if (logStatusFilter.value) {
      items.push({
        field: 'status',
        op: 'eq',
        val: logStatusFilter.value,
      });
    }
    const params: SearchRequest = {
      pageNumber: logPagination.value.current || 1,
      pageSize: logPagination.value.pageSize || 12,
      logic: 'AND',
      items: items.length > 0 ? items : undefined,
      orders: [{ column: 'startTime', asc: false }],
    };
    const resp = await getTaskLogsPage(params);
    logRecords.value = resp.records || [];
    logPagination.value = {
      ...logPagination.value,
      current: resp.pageNumber || logPagination.value.current,
      pageSize: resp.pageSize || logPagination.value.pageSize,
      total: resp.totalRow || 0,
    };
  } catch (error) {
    console.error(error);
  } finally {
    loadingLogs.value = false;
  }
}

function handleLogTableChange(page: TablePaginationConfig) {
  logPagination.value = {
    ...logPagination.value,
    current: page.current || 1,
    pageSize: page.pageSize || 12,
  };
  void fetchLogs();
}

function handleLogFilterChange() {
  logPagination.value = { ...logPagination.value, current: 1 };
  void fetchLogs();
}

async function handleCleanLogs() {
  cleaningLogs.value = true;
  try {
    const deleted = await cleanTaskLogs(cleanKeepDays.value);
    message.success(
      $t('devops.task.cleanLogsSuccess', { count: deleted ?? 0 }),
    );
    cleanModalOpen.value = false;
    await Promise.all([fetchLogs(), fetchTasks()]);
  } catch (error) {
    console.error(error);
  } finally {
    cleaningLogs.value = false;
  }
}

async function refreshActive() {
  await (activeTab.value === 'logs'
    ? Promise.all([fetchTasks(), fetchLogs()])
    : fetchTasks());
}

watch(activeTab, (tab) => {
  if (tab === 'logs' && !logsInitialized.value) {
    logsInitialized.value = true;
    void fetchLogs();
  }
});

onMounted(() => {
  void fetchTasks();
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
              <IconifyIcon icon="lucide:clock" />
            </span>
            <div>
              <div class="ops-brand-title">{{ $t('devops.task.title') }}</div>
            </div>
          </div>

          <div class="ops-kpi-strip">
            <div class="ops-kpi-chip">
              <span class="ops-kpi-label">{{
                $t('devops.task.totalTasks')
              }}</span>
              <span class="ops-kpi-value">{{ summary.total }}</span>
            </div>

            <div class="ops-kpi-chip">
              <span class="ops-status-dot is-ok"></span>
              <span class="ops-kpi-label">{{
                $t('devops.task.enabledTasks')
              }}</span>
              <span class="ops-kpi-value">{{ summary.enabled }}</span>
            </div>

            <div class="ops-kpi-chip">
              <span
                class="ops-status-dot"
                :class="summary.running > 0 ? 'is-warn' : 'is-idle'"
              ></span>
              <span class="ops-kpi-label">{{
                $t('devops.task.runningTasks')
              }}</span>
              <span class="ops-kpi-value">{{ summary.running }}</span>
            </div>

            <div class="ops-kpi-chip">
              <span
                class="ops-status-dot"
                :class="summary.failed24h > 0 ? 'is-err' : 'is-ok'"
              ></span>
              <span class="ops-kpi-label">{{
                $t('devops.task.failed24h')
              }}</span>
              <span
                class="ops-kpi-value"
                :class="summary.failed24h > 0 ? '!text-red-500' : ''"
              >
                {{ summary.failed24h }}
              </span>
            </div>
          </div>
        </div>

        <div class="ops-topbar-actions">
          <Button
            size="small"
            :loading="loadingTasks || loadingLogs"
            @click="refreshActive"
          >
            <template #icon>
              <IconifyIcon icon="lucide:refresh-cw" />
            </template>
            {{ $t('devops.task.refresh') }}
          </Button>
        </div>
      </div>

      <!-- 双页签：受管任务列表 / 全宽执行历史日志 -->
      <Tabs v-model:active-key="activeTab" class="ops-tabs">
        <!-- Tab 1: 受管定时任务 -->
        <Tabs.TabPane key="tasks">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:list-checks" />
              <span>{{ $t('devops.task.tabTasks') }}</span>
              <span class="ops-tab-badge">{{ tasks.length }}</span>
            </span>
          </template>

          <div class="ops-toolbar">
            <div class="ops-toolbar-left">
              <Select
                v-model:value="moduleFilter"
                allow-clear
                size="small"
                style="width: 165px"
                :placeholder="$t('devops.task.filterModule')"
                :options="moduleOptions"
              />
            </div>

            <div class="ops-toolbar-right">
              <Button size="small" @click="openLogsTab()">
                <template #icon>
                  <IconifyIcon icon="lucide:history" />
                </template>
                {{ $t('devops.task.viewAllLogs') }}
              </Button>
            </div>
          </div>

          <Table
            class="ops-task-table"
            table-layout="fixed"
            :columns="taskColumns"
            :data-source="filteredTasks"
            :loading="loadingTasks"
            :pagination="false"
            :scroll="{ x: 1220 }"
            row-key="taskCode"
            size="small"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'taskName'">
                <div class="task-identity">
                  <div class="task-title-row">
                    <Tooltip :title="record.taskName" placement="topLeft">
                      <span class="task-title">{{ record.taskName }}</span>
                    </Tooltip>
                    <span class="task-code-pill">{{ record.taskCode }}</span>
                  </div>
                  <Tooltip
                    v-if="record.description"
                    :title="record.description"
                    placement="topLeft"
                  >
                    <div class="task-desc">{{ record.description }}</div>
                  </Tooltip>
                </div>
              </template>

              <template v-else-if="column.key === 'moduleName'">
                <Tag color="blue" class="!m-0">{{ record.moduleName }}</Tag>
              </template>

              <template v-else-if="column.key === 'scheduleExpression'">
                <Tooltip
                  :title="record.scheduleExpression || undefined"
                  placement="topLeft"
                >
                  <span class="task-cron-pill">
                    {{ record.scheduleExpression || '-' }}
                  </span>
                </Tooltip>
              </template>

              <template v-else-if="column.key === 'enabled'">
                <AccessControl type="code" :codes="['sys:task:toggle']">
                  <Switch
                    size="small"
                    :checked="record.enabled"
                    :loading="busyTaskCode === record.taskCode"
                    @change="
                      (checked) =>
                        handleToggleEnabled(
                          record as OpsTaskStatus,
                          Boolean(checked),
                        )
                    "
                  />
                </AccessControl>
              </template>

              <template v-else-if="column.key === 'running'">
                <span
                  class="task-state-pill"
                  :class="record.running ? 'is-running' : 'is-idle'"
                >
                  <span class="task-state-dot"></span>
                  <span>
                    {{
                      record.running
                        ? $t('devops.task.running')
                        : $t('devops.task.idle')
                    }}
                  </span>
                </span>
              </template>

              <template v-else-if="column.key === 'lastExecution'">
                <div
                  v-if="!record.lastRunTime && !record.lastStatus"
                  class="task-last-exec"
                >
                  <Tag color="default" class="!m-0">
                    {{ $t('devops.task.statusNone') }}
                  </Tag>
                </div>
                <Tooltip
                  v-else
                  :title="
                    record.lastErrorMsg || record.lastResultSummary || undefined
                  "
                  placement="topLeft"
                >
                  <div class="task-last-exec">
                    <div class="task-last-top">
                      <Tag
                        :color="getStatusMeta(record.lastStatus).color"
                        class="!m-0"
                      >
                        {{ getStatusMeta(record.lastStatus).label }}
                      </Tag>
                      <span
                        v-if="
                          record.lastCostMillis !== undefined &&
                          record.lastCostMillis !== null
                        "
                        class="task-cost-text"
                      >
                        {{ formatCost(record.lastCostMillis) }}
                      </span>
                    </div>
                    <div class="task-time-text">
                      {{ formatTime(record.lastRunTime) }}
                    </div>
                  </div>
                </Tooltip>
              </template>

              <template v-else-if="column.key === 'stats24h'">
                <div class="task-24h-pill">
                  <span class="task-24h-ok">
                    {{ record.successCount24h ?? 0 }}
                  </span>
                  <span class="task-24h-sep">/</span>
                  <span
                    :class="
                      (record.failedCount24h ?? 0) > 0
                        ? 'task-24h-fail'
                        : 'task-24h-zero'
                    "
                  >
                    {{ record.failedCount24h ?? 0 }}
                  </span>
                </div>
              </template>

              <template v-else-if="column.key === 'action'">
                <Space :size="2">
                  <AccessControl type="code" :codes="['sys:task:trigger']">
                    <Popconfirm
                      :title="
                        $t('devops.task.triggerConfirm', {
                          name: record.taskName,
                        })
                      "
                      @confirm="handleTrigger(record as OpsTaskStatus)"
                    >
                      <Button
                        type="link"
                        size="small"
                        class="!px-1.5"
                        :disabled="record.running"
                        :loading="busyTaskCode === record.taskCode"
                      >
                        {{ $t('devops.task.actionTrigger') }}
                      </Button>
                    </Popconfirm>
                  </AccessControl>
                  <Button
                    type="link"
                    size="small"
                    class="!px-1.5"
                    @click="openLogsTab(record as OpsTaskStatus)"
                  >
                    {{ $t('devops.task.actionLogs') }}
                  </Button>
                </Space>
              </template>
            </template>
          </Table>
        </Tabs.TabPane>

        <!-- Tab 2: 执行历史日志（独立全宽页签） -->
        <Tabs.TabPane key="logs">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:history" />
              <span>{{ $t('devops.task.tabLogs') }}</span>
              <span v-if="logPagination.total" class="ops-tab-badge">
                {{ logPagination.total }}
              </span>
            </span>
          </template>

          <div class="ops-toolbar">
            <div class="ops-toolbar-left">
              <Select
                v-model:value="selectedTaskCode"
                allow-clear
                size="small"
                style="width: 260px"
                :placeholder="$t('devops.task.filterTaskPlaceholder')"
                :options="taskSelectOptions"
                @change="handleLogFilterChange"
              />
              <Select
                v-model:value="logStatusFilter"
                allow-clear
                size="small"
                style="width: 145px"
                :placeholder="$t('devops.task.logsFilterStatus')"
                @change="handleLogFilterChange"
              >
                <Select.Option value="SUCCESS">
                  {{ $t('devops.task.statusSuccess') }}
                </Select.Option>
                <Select.Option value="FAILED">
                  {{ $t('devops.task.statusFailed') }}
                </Select.Option>
                <Select.Option value="SKIPPED">
                  {{ $t('devops.task.statusSkipped') }}
                </Select.Option>
              </Select>
            </div>

            <div class="ops-toolbar-right">
              <AccessControl type="code" :codes="['sys:task:log:clean']">
                <Button danger size="small" @click="cleanModalOpen = true">
                  <template #icon>
                    <IconifyIcon icon="lucide:trash-2" />
                  </template>
                  {{ $t('devops.task.cleanLogs') }}
                </Button>
              </AccessControl>
            </div>
          </div>

          <Table
            class="ops-task-table"
            table-layout="fixed"
            :columns="logColumns"
            :data-source="logRecords"
            :loading="loadingLogs"
            :pagination="logPagination"
            :scroll="{ x: 1080 }"
            row-key="id"
            size="small"
            @change="handleLogTableChange"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'taskInfo'">
                <div class="task-identity">
                  <template v-if="record.taskName">
                    <Tooltip :title="record.taskName" placement="topLeft">
                      <span class="task-title">{{ record.taskName }}</span>
                    </Tooltip>
                    <span class="task-code-sub">{{ record.taskCode }}</span>
                  </template>
                  <span v-else class="task-code-pill self-start">
                    {{ record.taskCode }}
                  </span>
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
              <template v-else-if="column.key === 'status'">
                <Tag :color="getStatusMeta(record.status).color" class="!m-0">
                  {{ getStatusMeta(record.status).label }}
                </Tag>
              </template>
              <template v-else-if="column.key === 'startTime'">
                <span class="task-time-text">{{
                  formatTime(record.startTime)
                }}</span>
              </template>
              <template v-else-if="column.key === 'costMillis'">
                <span class="task-cost-text">{{
                  formatCost(record.costMillis)
                }}</span>
              </template>
              <template v-else-if="column.key === 'operatorName'">
                <span v-if="record.operatorName" class="text-xs">
                  {{ record.operatorName }}
                </span>
                <span v-else class="task-muted-dash">—</span>
              </template>
              <template v-else-if="column.key === 'summary'">
                <Tooltip
                  :title="record.errorMsg || record.resultSummary || '-'"
                  placement="topLeft"
                >
                  <span
                    class="text-xs"
                    :class="record.errorMsg ? 'text-red-500' : ''"
                  >
                    {{ record.errorMsg || record.resultSummary || '—' }}
                  </span>
                </Tooltip>
              </template>
            </template>
          </Table>
        </Tabs.TabPane>
      </Tabs>

      <!-- 清理历史日志弹窗 -->
      <Modal
        v-model:open="cleanModalOpen"
        :title="$t('devops.task.cleanLogsTitle')"
        :confirm-loading="cleaningLogs"
        :ok-button-props="{ danger: true }"
        @ok="handleCleanLogs"
      >
        <div class="flex items-center gap-3 py-2">
          <span>{{ $t('devops.task.cleanLogsKeepDays') }}</span>
          <InputNumber v-model:value="cleanKeepDays" :min="1" :max="365" />
        </div>
      </Modal>
    </div>
  </Page>
</template>

<style scoped lang="scss">
@use '../../../styles/ops-workbench.scss';

.ops-task-table {
  :deep(.ant-table-thead > tr > th) {
    padding: 9px 12px;
    font-size: 12px;
    font-weight: 600;
    color: hsl(var(--muted-foreground));
    white-space: nowrap;
    background: hsl(var(--muted) / 32%);
  }

  :deep(.ant-table-tbody > tr > td) {
    padding: 10px 12px;
    vertical-align: middle;
  }

  :deep(.ant-table-tbody > tr:hover > td) {
    background: hsl(var(--muted) / 28%);
  }
}

.task-identity {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.task-title-row {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
}

.task-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.35;
  color: hsl(var(--foreground));
  white-space: nowrap;
}

.task-code-pill {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  max-width: 100%;
  padding: 1px 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family:
    ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace;
  font-size: 11px;
  line-height: 1.45;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
  background: hsl(var(--muted) / 55%);
  border: 1px solid hsl(var(--border) / 80%);
  border-radius: 4px;
}

.task-code-sub {
  overflow: hidden;
  text-overflow: ellipsis;
  font-family:
    ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace;
  font-size: 11px;
  line-height: 1.3;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}

.task-desc {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 11.5px;
  line-height: 1.35;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}

.task-cron-pill {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding: 2px 7px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family:
    ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
  color: hsl(var(--foreground) / 88%);
  white-space: nowrap;
  background: hsl(var(--muted) / 48%);
  border: 1px solid hsl(var(--border) / 80%);
  border-radius: 5px;
}

.task-state-pill {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  padding: 2px 8px;
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1.35;
  white-space: nowrap;
  border: 1px solid transparent;
  border-radius: 999px;

  &.is-running {
    color: #b45309;
    background: rgb(245 158 11 / 12%);
    border-color: rgb(245 158 11 / 28%);
  }

  &.is-idle {
    color: hsl(var(--muted-foreground));
    background: hsl(var(--muted) / 45%);
    border-color: hsl(var(--border) / 80%);
  }
}

.task-state-dot {
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  background-color: currentcolor;
  border-radius: 999px;
}

.task-last-exec {
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: flex-start;
  min-width: 0;
}

.task-last-top {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}

.task-cost-text {
  font-family:
    ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}

.task-time-text {
  font-family:
    ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  line-height: 1.35;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}

.task-24h-pill {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  padding: 2px 9px;
  font-family:
    ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.35;
  white-space: nowrap;
  background: hsl(var(--muted) / 40%);
  border: 1px solid hsl(var(--border) / 85%);
  border-radius: 6px;
}

.task-24h-ok {
  color: #15803d;
}

.task-24h-fail {
  color: #b91c1c;
}

.task-24h-zero,
.task-24h-sep,
.task-muted-dash {
  color: hsl(var(--muted-foreground) / 72%);
}

:global(.dark) {
  .task-state-pill.is-running {
    color: #fbbf24;
  }

  .task-24h-ok {
    color: #4ade80;
  }

  .task-24h-fail {
    color: #f87171;
  }
}
</style>
