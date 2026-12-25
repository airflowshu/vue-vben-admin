<script setup lang="ts">
import type { EchartsUIType } from '@vben/plugins/echarts';

import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';

import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';
import { $t, i18n } from '@vben/locales';
import { EchartsUI, useEcharts } from '@vben/plugins/echarts';

import { useFlexbootRequestClient } from '@flexboot4/web-kit';
import { Button, Progress, Spin, Tabs, Tag, Tooltip } from 'ant-design-vue';

// --- 接口返回数据类型 ---
interface CpuStats {
  cgroupVersion?: null | string;
  cores: number;
  frequency: string;
  physicalCores: number;
  quotaCores?: null | number;
  source?: string;
  usage: number;
  userUsage: string;
}

interface MemStats {
  available: string;
  cgroupVersion?: null | string;
  limit?: null | string;
  source?: string;
  total: string;
  usage: number;
  used: string;
}

interface JvmStats {
  heapTotal: string;
  heapUsed: string;
  nonHeapTotal: string;
  nonHeapUsed: string;
  source?: string;
  usage: number;
  vendor: string;
  version: string;
}

interface DiskStats {
  fsType: string;
  path: string;
  scope?: 'container-visible' | 'host-visible';
  source?: string;
  total: string;
  usage: number;
  used: string;
}

interface ThreadStats {
  active: number;
  peak: number;
  source?: string;
  states: {
    blocked: number;
    running: number;
    timedWaiting: number;
    waiting: number;
  };
}

interface RuntimeInfo {
  cgroupVersion?: null | string;
  containerId?: null | string;
  containerized: boolean;
  hostname: string;
  metricSources: {
    cpu?: string;
    disk?: string;
    jvm?: string;
    memory?: string;
    thread?: string;
  };
  note: string;
  runtimeType:
    | 'containerd'
    | 'docker'
    | 'host'
    | 'kubernetes'
    | 'podman'
    | 'unknown';
  scope: 'CONTAINER' | 'HOST_PROCESS';
}

interface PostgresMiddlewareStats {
  activeSessions?: null | number;
  databaseName?: null | string;
  databaseSizeBytes?: null | number;
  error?: null | string;
  pingMs?: null | number;
  pool?: null | {
    activeConnections?: number;
    idleConnections?: number;
    maxPoolSize?: number;
    poolName?: string;
    threadsAwaitingConnection?: number;
    totalConnections?: number;
  };
  serverVersion?: null | string;
  status?: string;
  totalSessions?: null | number;
}

interface RedisMiddlewareStats {
  connectedClients?: null | number;
  dbSize?: null | number;
  error?: null | string;
  hitRatePercent?: null | number;
  keyspaceHits?: null | number;
  keyspaceMisses?: null | number;
  pingMs?: null | number;
  redisVersion?: null | string;
  status?: string;
  uptimeSeconds?: null | number;
  usedMemoryBytes?: null | number;
  usedMemoryHuman?: null | string;
  usedMemoryPeakHuman?: null | string;
}

interface StorageMiddlewareStats {
  accessMode?: null | string;
  bucket?: null | string;
  endpoint?: null | string;
  error?: null | string;
  managedFileBytes?: null | number;
  managedFileCount?: null | number;
  pingMs?: null | number;
  publicBucket?: null | string;
  rootDir?: null | string;
  status?: string;
  storageType?: null | string;
  totalSpaceBytes?: null | number;
  usableSpaceBytes?: null | number;
}

interface MiddlewareStats {
  postgres?: PostgresMiddlewareStats;
  redis?: RedisMiddlewareStats;
  storage?: StorageMiddlewareStats;
}

interface MonitorStatsResponse {
  cpu: CpuStats;
  disks: DiskStats[];
  jvm: JvmStats;
  memory: MemStats;
  middlewares?: MiddlewareStats;
  runtime: RuntimeInfo;
  threads: ThreadStats;
}

const activeTab = ref<'compute' | 'jvm' | 'middlewares'>('middlewares');

// --- 状态数据 ---
const cpuInfo = ref<CpuStats>({
  usage: 0,
  cores: 0,
  physicalCores: 0,
  source: 'oshi',
  frequency: '-',
  userUsage: '-',
});

const memInfo = ref<MemStats>({
  usage: 0,
  source: 'oshi',
  total: '-',
  used: '-',
  available: '-',
});

const jvmInfo = ref<JvmStats>({
  usage: 0,
  heapUsed: '-',
  heapTotal: '-',
  nonHeapUsed: '-',
  nonHeapTotal: '-',
  source: 'jvm',
  version: '-',
  vendor: '-',
});

function defaultRuntimeInfo(): RuntimeInfo {
  return {
    cgroupVersion: '-',
    containerId: null,
    containerized: false,
    hostname: '-',
    metricSources: {},
    note: '',
    runtimeType: 'unknown',
    scope: 'HOST_PROCESS',
  };
}

const runtimeInfo = ref<RuntimeInfo>(defaultRuntimeInfo());
const isLegacyRuntime = ref(false);

const runtimeNote = computed(() => {
  if (loading.value) {
    return $t('devops.monitor.loadingRuntimeInfo');
  }
  if (isLegacyRuntime.value) {
    return $t('devops.monitor.legacyRuntimeNote');
  }
  return runtimeInfo.value.containerized
    ? $t('devops.monitor.containerNote')
    : $t('devops.monitor.hostNote');
});

const legacyRuntimeInfo = (): RuntimeInfo => ({
  cgroupVersion: '-',
  containerId: null,
  containerized: false,
  hostname: '-',
  metricSources: {
    cpu: cpuInfo.value.source,
    disk: 'oshi',
    jvm: jvmInfo.value.source,
    memory: memInfo.value.source,
    thread: threadInfo.value.source,
  },
  note: '',
  runtimeType: 'unknown',
  scope: 'HOST_PROCESS',
});

const diskInfo = ref<DiskStats[]>([]);
const middlewaresInfo = ref<MiddlewareStats | undefined>(undefined);
const threadInfo = ref<ThreadStats>({
  active: 0,
  peak: 0,
  states: {
    running: 0,
    waiting: 0,
    blocked: 0,
    timedWaiting: 0,
  },
  source: 'jvm',
});

const loading = ref(true);

const pgPoolPercent = computed(() => {
  const pool = middlewaresInfo.value?.postgres?.pool;
  if (!pool || !pool.maxPoolSize || pool.maxPoolSize <= 0) return 0;
  return Math.min(
    100,
    Math.round(((pool.activeConnections ?? 0) / pool.maxPoolSize) * 1000) / 10,
  );
});

// --- Chart Refs ---
const cpuChartRef = ref<EchartsUIType>();
const memChartRef = ref<EchartsUIType>();
const jvmChartRef = ref<EchartsUIType>();

const { renderEcharts: renderCpu } = useEcharts(cpuChartRef);
const { renderEcharts: renderMem } = useEcharts(memChartRef);
const { renderEcharts: renderJvm } = useEcharts(jvmChartRef);
type ChartOption = Parameters<typeof renderCpu>[0];

function getProgressColor(value: number): string {
  if (value >= 80) return '#ef4444';
  if (value >= 60) return '#f97316';
  return '#22c55e';
}

async function fetchMonitorStats() {
  try {
    const data = await useFlexbootRequestClient().get<MonitorStatsResponse>(
      '/admin/monitor/stats',
    );

    const runtime = data.runtime;
    cpuInfo.value = {
      ...data.cpu,
      source: data.cpu.source ?? runtime?.metricSources.cpu ?? 'oshi',
    };
    memInfo.value = {
      ...data.memory,
      source: data.memory.source ?? runtime?.metricSources.memory ?? 'oshi',
    };
    jvmInfo.value = {
      ...data.jvm,
      source: data.jvm.source ?? runtime?.metricSources.jvm ?? 'jvm',
    };
    diskInfo.value = (data.disks ?? []).map((disk) => ({
      ...disk,
      scope:
        disk.scope ??
        (runtime?.containerized ? 'container-visible' : 'host-visible'),
      source: disk.source ?? runtime?.metricSources.disk ?? 'oshi',
    }));
    threadInfo.value = {
      ...data.threads,
      source: data.threads.source ?? runtime?.metricSources.thread ?? 'jvm',
    };
    isLegacyRuntime.value = !runtime;
    runtimeInfo.value = runtime ?? legacyRuntimeInfo();
    middlewaresInfo.value = data.middlewares;

    const animation = isFirstLoad;
    await renderGauges(animation);

    if (isFirstLoad) {
      isFirstLoad = false;
    }
  } catch (error) {
    console.error('获取监控数据失败:', error);
  } finally {
    loading.value = false;
  }
}

async function renderGauges(animation: boolean) {
  if (activeTab.value === 'compute') {
    await Promise.all([
      renderCpu(
        getGaugeOption(
          $t('devops.monitor.cpuGauge'),
          cpuInfo.value.usage,
          animation,
        ),
      ),
      renderMem(
        getGaugeOption(
          $t('devops.monitor.memoryGauge'),
          memInfo.value.usage,
          animation,
        ),
      ),
    ]);
  } else if (activeTab.value === 'jvm') {
    await renderJvm(
      getGaugeOption(
        $t('devops.monitor.jvmGauge'),
        jvmInfo.value.usage,
        animation,
      ),
    );
  }
}

watch([() => i18n.global.locale.value, activeTab], async () => {
  await nextTick();
  if (!loading.value) {
    void renderGauges(false);
  }
});

let pollTimer: null | ReturnType<typeof setInterval> = null;
let isFirstLoad = true;

function getStatusColor(value: number): string {
  if (value >= 80) return '#ef4444';
  if (value >= 60) return '#f97316';
  return '#22c55e';
}

function getMiddlewareDotClass(status?: string): string {
  const upper = (status || '').toUpperCase();
  if (upper === 'UP') return 'is-ok';
  if (upper === 'DOWN') return 'is-err';
  return 'is-idle';
}

function formatSource(value?: null | string): string {
  if (!value) return '-';
  if (value === 'cgroup') return 'cgroup';
  if (value === 'oshi') return 'OSHI';
  if (value === 'mount-namespace') return 'mount namespace';
  if (value === 'jvm') return 'JVM';
  return value;
}

function getRuntimeLabel(runtimeType: RuntimeInfo['runtimeType']): string {
  const labels: Record<RuntimeInfo['runtimeType'], string> = {
    containerd: 'containerd',
    docker: 'Docker',
    host: $t('devops.monitor.runtimeHost'),
    kubernetes: 'Kubernetes',
    podman: 'Podman',
    unknown: $t('devops.monitor.runtimeUnknown'),
  };
  return labels[runtimeType];
}

function getScopeLabel(scope: RuntimeInfo['scope']): string {
  return scope === 'CONTAINER'
    ? $t('devops.monitor.scopeContainer')
    : $t('devops.monitor.scopeHost');
}

function shortContainerId(value?: null | string): string {
  if (!value) return '-';
  return value.length > 16
    ? `${value.slice(0, 12)}...${value.slice(-4)}`
    : value;
}

function threadPercent(value: number): number {
  if (!threadInfo.value.active) return 0;
  return Math.round((value / threadInfo.value.active) * 1000) / 10;
}

function formatMiddlewareBytes(bytes?: null | number): string {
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

function formatMiddlewareUptime(seconds?: null | number): string {
  if (seconds === undefined || seconds === null || seconds < 0) return '-';
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function getMiddlewareStatusColor(status?: string): string {
  const upper = (status || '').toUpperCase();
  if (upper === 'UP') return 'success';
  if (upper === 'DOWN') return 'error';
  return 'default';
}

function getMiddlewareStatusLabel(status?: string): string {
  const upper = (status || '').toUpperCase();
  if (upper === 'UP') return $t('devops.monitor.middlewareStatusUp');
  if (upper === 'DOWN') return $t('devops.monitor.middlewareStatusDown');
  return $t('devops.monitor.middlewareStatusUnknown');
}

function getGaugeOption(
  title: string,
  value: number,
  animation = true,
): ChartOption {
  const color = getStatusColor(value);
  return {
    tooltip: {
      formatter: '{a} <br/>{b} : {c}%',
    },
    animation,
    animationDuration: animation ? 800 : 0,
    series: [
      {
        name: title,
        type: 'gauge',
        radius: '90%',
        detail: {
          formatter: '{value}%',
          fontSize: 18,
          offsetCenter: [0, '68%'],
          valueAnimation: animation,
          color,
        },
        title: {
          offsetCenter: [0, '98%'],
          fontSize: 12,
          color: '#999',
        },
        data: [
          {
            value,
            name: title,
          },
        ],
        progress: {
          show: true,
          width: 10,
          itemStyle: {
            color,
          },
        },
        axisLine: {
          lineStyle: {
            width: 10,
            color: [
              [0.6, '#22c55e'],
              [0.8, '#f97316'],
              [1, '#ef4444'],
            ],
          },
        },
        axisTick: {
          show: false,
        },
        splitLine: {
          length: 4,
          lineStyle: {
            width: 1,
            color: '#999',
          },
        },
        axisLabel: {
          show: false,
        },
        pointer: {
          show: true,
          length: '58%',
          width: 3,
          itemStyle: {
            color,
          },
        },
        anchor: {
          show: true,
          size: 7,
          itemStyle: {
            color,
            borderWidth: 2,
            borderColor: '#fff',
          },
        },
      },
    ],
  } as ChartOption;
}

onMounted(() => {
  void fetchMonitorStats();
  pollTimer = setInterval(fetchMonitorStats, 5000);
});

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
});
</script>

<template>
  <Page>
    <div class="ops-workbench">
      <!-- 顶部紧凑状态与全局实时脉冲条 -->
      <div class="ops-topbar">
        <div class="ops-topbar-main">
          <div class="ops-brand">
            <span class="ops-brand-icon">
              <IconifyIcon icon="lucide:activity" />
            </span>
            <div>
              <div class="ops-brand-title">
                {{ $t('devops.monitor.title') }}
              </div>
              <div class="ops-brand-sub">
                {{ $t('devops.monitor.autoPollingHint') }}
              </div>
            </div>
          </div>

          <div class="ops-kpi-strip">
            <Tooltip :title="runtimeNote">
              <div class="ops-kpi-chip cursor-help">
                <span
                  class="ops-status-dot"
                  :class="runtimeInfo.containerized ? 'is-warn' : 'is-ok'"
                ></span>
                <span class="ops-kpi-label">{{
                  getRuntimeLabel(runtimeInfo.runtimeType)
                }}</span>
                <span class="ops-kpi-value">{{
                  getScopeLabel(runtimeInfo.scope)
                }}</span>
              </div>
            </Tooltip>

            <div v-if="middlewaresInfo?.postgres" class="ops-kpi-chip">
              <span
                class="ops-status-dot"
                :class="getMiddlewareDotClass(middlewaresInfo.postgres.status)"
              ></span>
              <span class="ops-kpi-label">PG</span>
              <span class="ops-kpi-value">
                {{
                  middlewaresInfo.postgres.pingMs === undefined ||
                  middlewaresInfo.postgres.pingMs === null
                    ? getMiddlewareStatusLabel(middlewaresInfo.postgres.status)
                    : `${middlewaresInfo.postgres.pingMs}ms`
                }}
              </span>
            </div>

            <div v-if="middlewaresInfo?.redis" class="ops-kpi-chip">
              <span
                class="ops-status-dot"
                :class="getMiddlewareDotClass(middlewaresInfo.redis.status)"
              ></span>
              <span class="ops-kpi-label">Redis</span>
              <span class="ops-kpi-value">
                {{
                  middlewaresInfo.redis.pingMs === undefined ||
                  middlewaresInfo.redis.pingMs === null
                    ? getMiddlewareStatusLabel(middlewaresInfo.redis.status)
                    : `${middlewaresInfo.redis.pingMs}ms`
                }}
              </span>
            </div>

            <button
              type="button"
              class="ops-kpi-chip cursor-pointer transition-opacity hover:opacity-85"
              @click="activeTab = 'compute'"
            >
              <span class="ops-kpi-label">CPU / MEM</span>
              <span class="ops-kpi-value">
                {{ cpuInfo.usage }}% / {{ memInfo.usage }}%
              </span>
            </button>

            <button
              type="button"
              class="ops-kpi-chip cursor-pointer transition-opacity hover:opacity-85"
              @click="activeTab = 'jvm'"
            >
              <span class="ops-kpi-label">JVM / Threads</span>
              <span class="ops-kpi-value">
                {{ jvmInfo.usage }}% / {{ threadInfo.active }}
              </span>
            </button>
          </div>
        </div>

        <div class="ops-topbar-actions">
          <Button size="small" :loading="loading" @click="fetchMonitorStats">
            <template #icon>
              <IconifyIcon icon="lucide:refresh-cw" />
            </template>
            {{ $t('devops.monitor.refreshNow') }}
          </Button>
        </div>
      </div>

      <!-- 三页签分类监控工作台 -->
      <Tabs v-model:active-key="activeTab" class="ops-tabs">
        <!-- Tab 1: 核心中间件与运行环境 -->
        <Tabs.TabPane key="middlewares">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:server" />
              <span>{{ $t('devops.monitor.tabMiddlewares') }}</span>
            </span>
          </template>

          <Spin :spinning="loading">
            <div class="flex flex-col gap-3">
              <div class="grid grid-cols-1 gap-3 lg:grid-cols-3">
                <!-- PostgreSQL & HikariCP -->
                <div class="ops-panel">
                  <div class="ops-panel-header">
                    <span class="ops-panel-title">
                      <IconifyIcon
                        icon="lucide:database"
                        class="text-primary"
                      />
                      <span>{{ $t('devops.monitor.middlewarePostgres') }}</span>
                    </span>
                    <div class="flex items-center gap-1.5">
                      <span
                        v-if="
                          middlewaresInfo?.postgres?.pingMs !== undefined &&
                          middlewaresInfo?.postgres?.pingMs !== null
                        "
                        class="text-muted-foreground font-mono text-xs"
                      >
                        {{ middlewaresInfo.postgres.pingMs }} ms
                      </span>
                      <Tag
                        :color="
                          getMiddlewareStatusColor(
                            middlewaresInfo?.postgres?.status,
                          )
                        "
                        class="!m-0"
                      >
                        {{
                          getMiddlewareStatusLabel(
                            middlewaresInfo?.postgres?.status,
                          )
                        }}
                      </Tag>
                    </div>
                  </div>

                  <div class="ops-panel-body flex flex-col gap-2.5">
                    <div class="ops-kv-grid">
                      <div class="ops-kv-item">
                        <span class="ops-kv-label">{{
                          $t('devops.monitor.middlewareDbName')
                        }}</span>
                        <span class="ops-kv-value">
                          {{ middlewaresInfo?.postgres?.databaseName || '-' }}
                        </span>
                      </div>
                      <div class="ops-kv-item">
                        <span class="ops-kv-label">{{
                          $t('devops.monitor.middlewareDbSize')
                        }}</span>
                        <span class="ops-kv-value">
                          {{
                            formatMiddlewareBytes(
                              middlewaresInfo?.postgres?.databaseSizeBytes,
                            )
                          }}
                        </span>
                      </div>
                      <div class="ops-kv-item">
                        <span class="ops-kv-label">{{
                          $t('devops.monitor.middlewareVersion')
                        }}</span>
                        <span
                          class="ops-kv-value"
                          :title="
                            middlewaresInfo?.postgres?.serverVersion || ''
                          "
                        >
                          {{ middlewaresInfo?.postgres?.serverVersion || '-' }}
                        </span>
                      </div>
                      <div class="ops-kv-item">
                        <span class="ops-kv-label">{{
                          $t('devops.monitor.middlewareSessions')
                        }}</span>
                        <span class="ops-kv-value">
                          {{ middlewaresInfo?.postgres?.activeSessions ?? '-' }}
                          /
                          {{ middlewaresInfo?.postgres?.totalSessions ?? '-' }}
                        </span>
                      </div>
                    </div>

                    <div
                      v-if="middlewaresInfo?.postgres?.pool"
                      class="ops-kv-item"
                    >
                      <div class="flex items-center justify-between text-xs">
                        <span class="ops-kv-label">{{
                          $t('devops.monitor.middlewarePool')
                        }}</span>
                        <span class="font-mono text-[11px]">
                          {{
                            $t('devops.monitor.middlewarePoolStats', {
                              active:
                                middlewaresInfo.postgres.pool
                                  .activeConnections ?? 0,
                              awaiting:
                                middlewaresInfo.postgres.pool
                                  .threadsAwaitingConnection ?? 0,
                              idle:
                                middlewaresInfo.postgres.pool.idleConnections ??
                                0,
                              max:
                                middlewaresInfo.postgres.pool.maxPoolSize ?? 0,
                            })
                          }}
                        </span>
                      </div>
                      <Progress
                        :percent="pgPoolPercent"
                        :show-info="false"
                        :stroke-color="getProgressColor(pgPoolPercent)"
                        size="small"
                        class="!my-0.5"
                      />
                    </div>

                    <div
                      v-if="middlewaresInfo?.postgres?.error"
                      class="rounded bg-red-500/10 px-2.5 py-1.5 text-xs text-red-500"
                    >
                      {{ middlewaresInfo.postgres.error }}
                    </div>
                  </div>
                </div>

                <!-- Redis -->
                <div class="ops-panel">
                  <div class="ops-panel-header">
                    <span class="ops-panel-title">
                      <IconifyIcon icon="lucide:zap" class="text-primary" />
                      <span>{{ $t('devops.monitor.middlewareRedis') }}</span>
                    </span>
                    <div class="flex items-center gap-1.5">
                      <span
                        v-if="
                          middlewaresInfo?.redis?.pingMs !== undefined &&
                          middlewaresInfo?.redis?.pingMs !== null
                        "
                        class="text-muted-foreground font-mono text-xs"
                      >
                        {{ middlewaresInfo.redis.pingMs }} ms
                      </span>
                      <Tag
                        :color="
                          getMiddlewareStatusColor(
                            middlewaresInfo?.redis?.status,
                          )
                        "
                        class="!m-0"
                      >
                        {{
                          getMiddlewareStatusLabel(
                            middlewaresInfo?.redis?.status,
                          )
                        }}
                      </Tag>
                    </div>
                  </div>

                  <div class="ops-panel-body flex flex-col gap-2.5">
                    <div class="ops-kv-grid">
                      <div class="ops-kv-item">
                        <span class="ops-kv-label">{{
                          $t('devops.monitor.middlewareMemory')
                        }}</span>
                        <span class="ops-kv-value">
                          {{
                            middlewaresInfo?.redis?.usedMemoryHuman ||
                            formatMiddlewareBytes(
                              middlewaresInfo?.redis?.usedMemoryBytes,
                            )
                          }}
                        </span>
                      </div>
                      <div class="ops-kv-item">
                        <span class="ops-kv-label">{{
                          $t('devops.monitor.middlewarePeakMemory')
                        }}</span>
                        <span class="ops-kv-value">
                          {{
                            middlewaresInfo?.redis?.usedMemoryPeakHuman || '-'
                          }}
                        </span>
                      </div>
                      <div class="ops-kv-item">
                        <span class="ops-kv-label">{{
                          $t('devops.monitor.middlewareDbKeys')
                        }}</span>
                        <span class="ops-kv-value">
                          {{ middlewaresInfo?.redis?.dbSize ?? '-' }}
                        </span>
                      </div>
                      <div class="ops-kv-item">
                        <span class="ops-kv-label">{{
                          $t('devops.monitor.middlewareClients')
                        }}</span>
                        <span class="ops-kv-value">
                          {{ middlewaresInfo?.redis?.connectedClients ?? '-' }}
                          · v{{ middlewaresInfo?.redis?.redisVersion || '-' }}
                        </span>
                      </div>
                    </div>

                    <div class="ops-kv-item">
                      <div class="flex items-center justify-between text-xs">
                        <span class="ops-kv-label">{{
                          $t('devops.monitor.middlewareHitRate')
                        }}</span>
                        <span class="font-mono font-semibold">
                          {{
                            middlewaresInfo?.redis?.hitRatePercent ===
                              undefined ||
                            middlewaresInfo?.redis?.hitRatePercent === null
                              ? '-'
                              : `${middlewaresInfo.redis.hitRatePercent}%`
                          }}
                          <span class="text-muted-foreground font-normal">
                            ({{
                              formatMiddlewareUptime(
                                middlewaresInfo?.redis?.uptimeSeconds,
                              )
                            }})
                          </span>
                        </span>
                      </div>
                      <Progress
                        :percent="middlewaresInfo?.redis?.hitRatePercent ?? 0"
                        :show-info="false"
                        stroke-color="#22c55e"
                        size="small"
                        class="!my-0.5"
                      />
                    </div>

                    <div
                      v-if="middlewaresInfo?.redis?.error"
                      class="rounded bg-red-500/10 px-2.5 py-1.5 text-xs text-red-500"
                    >
                      {{ middlewaresInfo.redis.error }}
                    </div>
                  </div>
                </div>

                <!-- Object / File Storage -->
                <div class="ops-panel">
                  <div class="ops-panel-header">
                    <span class="ops-panel-title">
                      <IconifyIcon
                        icon="lucide:hard-drive"
                        class="text-primary"
                      />
                      <span>{{ $t('devops.monitor.middlewareStorage') }}</span>
                    </span>
                    <div class="flex items-center gap-1.5">
                      <Tag
                        v-if="middlewaresInfo?.storage?.storageType"
                        color="blue"
                        class="!m-0"
                      >
                        {{ middlewaresInfo.storage.storageType }}
                      </Tag>
                      <Tag
                        :color="
                          getMiddlewareStatusColor(
                            middlewaresInfo?.storage?.status,
                          )
                        "
                        class="!m-0"
                      >
                        {{
                          getMiddlewareStatusLabel(
                            middlewaresInfo?.storage?.status,
                          )
                        }}
                      </Tag>
                    </div>
                  </div>

                  <div class="ops-panel-body flex flex-col gap-2.5">
                    <div class="ops-kv-grid">
                      <div class="ops-kv-item">
                        <span class="ops-kv-label">{{
                          $t('devops.monitor.middlewareAccessMode')
                        }}</span>
                        <span class="ops-kv-value">
                          {{ middlewaresInfo?.storage?.accessMode || '-' }}
                          <template
                            v-if="
                              middlewaresInfo?.storage?.pingMs !== undefined &&
                              middlewaresInfo?.storage?.pingMs !== null
                            "
                          >
                            · {{ middlewaresInfo.storage.pingMs }}ms
                          </template>
                        </span>
                      </div>
                      <div class="ops-kv-item">
                        <span class="ops-kv-label">{{
                          $t('devops.monitor.middlewareManagedFiles')
                        }}</span>
                        <span class="ops-kv-value">
                          {{ middlewaresInfo?.storage?.managedFileCount ?? 0 }}
                          ({{
                            formatMiddlewareBytes(
                              middlewaresInfo?.storage?.managedFileBytes,
                            )
                          }})
                        </span>
                      </div>
                      <div class="ops-kv-item">
                        <span class="ops-kv-label">
                          {{
                            middlewaresInfo?.storage?.bucket
                              ? $t('devops.monitor.middlewareBucket')
                              : $t('devops.monitor.middlewareSpace')
                          }}
                        </span>
                        <span class="ops-kv-value">
                          <template v-if="middlewaresInfo?.storage?.bucket">
                            {{ middlewaresInfo.storage.bucket }}
                          </template>
                          <template v-else>
                            {{
                              formatMiddlewareBytes(
                                middlewaresInfo?.storage?.usableSpaceBytes,
                              )
                            }}
                          </template>
                        </span>
                      </div>
                      <div class="ops-kv-item">
                        <span class="ops-kv-label">
                          {{
                            middlewaresInfo?.storage?.publicBucket
                              ? $t('devops.monitor.middlewarePublicBucket')
                              : $t('devops.monitor.middlewareEndpoint')
                          }}
                        </span>
                        <span
                          class="ops-kv-value"
                          :title="
                            middlewaresInfo?.storage?.publicBucket ||
                            middlewaresInfo?.storage?.endpoint ||
                            middlewaresInfo?.storage?.rootDir ||
                            ''
                          "
                        >
                          {{
                            middlewaresInfo?.storage?.publicBucket ||
                            middlewaresInfo?.storage?.endpoint ||
                            middlewaresInfo?.storage?.rootDir ||
                            '-'
                          }}
                        </span>
                      </div>
                    </div>

                    <div
                      v-if="
                        middlewaresInfo?.storage?.endpoint ||
                        middlewaresInfo?.storage?.rootDir
                      "
                      class="ops-kv-item"
                    >
                      <span class="ops-kv-label">
                        {{
                          middlewaresInfo?.storage?.endpoint
                            ? $t('devops.monitor.middlewareEndpoint')
                            : $t('devops.monitor.middlewareRootDir')
                        }}
                      </span>
                      <span class="ops-kv-value">
                        {{
                          middlewaresInfo?.storage?.endpoint ||
                          middlewaresInfo?.storage?.rootDir
                        }}
                      </span>
                    </div>

                    <div
                      v-if="middlewaresInfo?.storage?.error"
                      class="rounded bg-red-500/10 px-2.5 py-1.5 text-xs text-red-500"
                    >
                      {{ middlewaresInfo.storage.error }}
                    </div>
                  </div>
                </div>
              </div>

              <!-- 底部紧凑运行环境采集口径带 -->
              <div class="ops-panel">
                <div class="ops-panel-header">
                  <span class="ops-panel-title">
                    <IconifyIcon icon="lucide:terminal" class="text-primary" />
                    <span>{{ $t('devops.monitor.runtimeEnvironment') }}</span>
                  </span>
                  <span class="text-muted-foreground text-xs">
                    {{ runtimeNote }}
                  </span>
                </div>
                <div class="ops-panel-body">
                  <div
                    class="grid grid-cols-2 gap-2.5 md:grid-cols-4 xl:grid-cols-6"
                  >
                    <div class="ops-kv-item">
                      <span class="ops-kv-label">{{
                        $t('devops.monitor.hostname')
                      }}</span>
                      <span class="ops-kv-value">{{
                        runtimeInfo.hostname || '-'
                      }}</span>
                    </div>
                    <div class="ops-kv-item">
                      <span class="ops-kv-label">{{
                        $t('devops.monitor.containerId')
                      }}</span>
                      <span class="ops-kv-value">{{
                        shortContainerId(runtimeInfo.containerId)
                      }}</span>
                    </div>
                    <div class="ops-kv-item">
                      <span class="ops-kv-label">cgroup</span>
                      <span class="ops-kv-value">{{
                        runtimeInfo.cgroupVersion || '-'
                      }}</span>
                    </div>
                    <div class="ops-kv-item">
                      <span class="ops-kv-label">{{
                        $t('devops.monitor.cpuSource')
                      }}</span>
                      <span class="ops-kv-value">{{
                        formatSource(runtimeInfo.metricSources.cpu)
                      }}</span>
                    </div>
                    <div class="ops-kv-item">
                      <span class="ops-kv-label">{{
                        $t('devops.monitor.memorySource')
                      }}</span>
                      <span class="ops-kv-value">{{
                        formatSource(runtimeInfo.metricSources.memory)
                      }}</span>
                    </div>
                    <div class="ops-kv-item">
                      <span class="ops-kv-label">{{
                        $t('devops.monitor.diskSource')
                      }}</span>
                      <span class="ops-kv-value">{{
                        formatSource(runtimeInfo.metricSources.disk)
                      }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Spin>
        </Tabs.TabPane>

        <!-- Tab 2: 计算与存储资源 (CPU / 内存 / 磁盘) -->
        <Tabs.TabPane key="compute" :force-render="true">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:cpu" />
              <span>{{ $t('devops.monitor.tabComputeDisk') }}</span>
            </span>
          </template>

          <div class="grid grid-cols-1 gap-3 xl:grid-cols-[1fr_1fr_1.25fr]">
            <!-- CPU -->
            <div class="ops-panel">
              <div class="ops-panel-header">
                <span class="ops-panel-title">
                  <IconifyIcon icon="lucide:cpu" class="text-primary" />
                  <span>{{ $t('devops.monitor.cpuMonitor') }}</span>
                </span>
                <Tag color="purple" class="!m-0">
                  {{ formatSource(cpuInfo.source) }}
                </Tag>
              </div>
              <div class="ops-panel-body flex flex-col items-center gap-2">
                <EchartsUI ref="cpuChartRef" height="190px" />
                <div class="ops-kv-grid w-full">
                  <div class="ops-kv-item">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.cpuCores')
                    }}</span>
                    <span class="ops-kv-value">
                      {{
                        $t('devops.monitor.coreCount', {
                          count: cpuInfo.cores,
                        })
                      }}
                    </span>
                  </div>
                  <div class="ops-kv-item">
                    <span class="ops-kv-label">
                      {{
                        cpuInfo.quotaCores
                          ? $t('devops.monitor.containerQuota')
                          : $t('devops.monitor.physicalCores')
                      }}
                    </span>
                    <span class="ops-kv-value">
                      {{
                        cpuInfo.quotaCores
                          ? $t('devops.monitor.quotaCoreCount', {
                              count: cpuInfo.quotaCores,
                            })
                          : $t('devops.monitor.coreCount', {
                              count: cpuInfo.physicalCores,
                            })
                      }}
                    </span>
                  </div>
                  <div class="ops-kv-item">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.frequency')
                    }}</span>
                    <span class="ops-kv-value">{{ cpuInfo.frequency }}</span>
                  </div>
                  <div class="ops-kv-item">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.userUsage')
                    }}</span>
                    <span class="ops-kv-value">{{ cpuInfo.userUsage }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Memory -->
            <div class="ops-panel">
              <div class="ops-panel-header">
                <span class="ops-panel-title">
                  <IconifyIcon
                    icon="lucide:memory-stick"
                    class="text-primary"
                  />
                  <span>{{ $t('devops.monitor.memoryMonitor') }}</span>
                </span>
                <Tag color="purple" class="!m-0">
                  {{ formatSource(memInfo.source) }}
                </Tag>
              </div>
              <div class="ops-panel-body flex flex-col items-center gap-2">
                <EchartsUI ref="memChartRef" height="190px" />
                <div class="ops-kv-grid w-full">
                  <div class="ops-kv-item">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.totalMemory')
                    }}</span>
                    <span class="ops-kv-value">{{ memInfo.total }}</span>
                  </div>
                  <div class="ops-kv-item">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.used')
                    }}</span>
                    <span class="ops-kv-value">{{ memInfo.used }}</span>
                  </div>
                  <div class="ops-kv-item">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.available')
                    }}</span>
                    <span class="ops-kv-value">{{ memInfo.available }}</span>
                  </div>
                  <div class="ops-kv-item">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.memoryLimit')
                    }}</span>
                    <span class="ops-kv-value">
                      {{
                        memInfo.limit === 'limited'
                          ? $t('devops.monitor.containerLimited')
                          : $t('devops.monitor.unlimited')
                      }}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Disk / Mounts -->
            <div class="ops-panel">
              <div class="ops-panel-header">
                <span class="ops-panel-title">
                  <IconifyIcon icon="lucide:hard-drive" class="text-primary" />
                  <span>
                    {{
                      runtimeInfo.containerized
                        ? $t('devops.monitor.containerMounts')
                        : $t('devops.monitor.diskMonitor')
                    }}
                  </span>
                </span>
                <span class="ops-tab-badge">{{ diskInfo.length }}</span>
              </div>
              <div
                class="ops-panel-body flex max-h-[380px] flex-col gap-2.5 overflow-y-auto"
              >
                <div
                  v-for="disk in diskInfo"
                  :key="disk.path"
                  class="ops-kv-item"
                >
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex min-w-0 items-center gap-1.5">
                      <span
                        class="ops-status-dot"
                        :class="
                          disk.usage >= 80
                            ? 'is-err'
                            : disk.usage >= 60
                              ? 'is-warn'
                              : 'is-ok'
                        "
                      ></span>
                      <span
                        class="truncate font-mono text-xs font-semibold"
                        :title="disk.path"
                      >
                        {{ disk.path }}
                      </span>
                      <Tag color="blue" class="!m-0 shrink-0 !text-[10px]">
                        {{ disk.fsType }}
                      </Tag>
                    </div>
                    <span class="font-mono text-xs font-semibold">
                      {{ disk.usage }}%
                    </span>
                  </div>
                  <Progress
                    :percent="disk.usage"
                    :show-info="false"
                    :stroke-color="getProgressColor(disk.usage)"
                    size="small"
                    class="!my-0.5"
                  />
                  <div
                    class="text-muted-foreground flex justify-between text-[11px]"
                  >
                    <span>{{
                      $t('devops.monitor.totalSpace', { total: disk.total })
                    }}</span>
                    <span>{{
                      $t('devops.monitor.usedSpace', { used: disk.used })
                    }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Tabs.TabPane>

        <!-- Tab 3: JVM 与线程剖析 -->
        <Tabs.TabPane key="jvm" :force-render="true">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:gauge" />
              <span>{{ $t('devops.monitor.tabJvmThreads') }}</span>
            </span>
          </template>

          <div class="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <!-- JVM -->
            <div class="ops-panel">
              <div class="ops-panel-header">
                <span class="ops-panel-title">
                  <IconifyIcon icon="lucide:flame" class="text-primary" />
                  <span>{{ $t('devops.monitor.jvmMonitor') }}</span>
                </span>
                <Tag color="orange" class="!m-0 font-mono">
                  Java {{ jvmInfo.version }}
                </Tag>
              </div>
              <div class="ops-panel-body flex flex-col items-center gap-2">
                <EchartsUI ref="jvmChartRef" height="195px" />
                <div class="ops-kv-grid w-full">
                  <div class="ops-kv-item">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.heapMemory')
                    }}</span>
                    <span class="ops-kv-value">
                      {{ jvmInfo.heapUsed }} / {{ jvmInfo.heapTotal }}
                    </span>
                  </div>
                  <div class="ops-kv-item">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.nonHeapMemory')
                    }}</span>
                    <span class="ops-kv-value">
                      {{ jvmInfo.nonHeapUsed }} / {{ jvmInfo.nonHeapTotal }}
                    </span>
                  </div>
                  <div class="ops-kv-item">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.javaVersion')
                    }}</span>
                    <span class="ops-kv-value">{{ jvmInfo.version }}</span>
                  </div>
                  <div class="ops-kv-item">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.vendor')
                    }}</span>
                    <span class="ops-kv-value" :title="jvmInfo.vendor">
                      {{ jvmInfo.vendor }}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Threads -->
            <div class="ops-panel">
              <div class="ops-panel-header">
                <span class="ops-panel-title">
                  <IconifyIcon icon="lucide:git-fork" class="text-primary" />
                  <span>{{ $t('devops.monitor.threadMonitor') }}</span>
                </span>
                <span class="text-muted-foreground font-mono text-xs">
                  {{ $t('devops.monitor.activeThreads') }}:
                  <strong class="text-foreground">{{
                    threadInfo.active
                  }}</strong>
                </span>
              </div>
              <div class="ops-panel-body flex flex-col justify-between gap-4">
                <div class="grid grid-cols-2 gap-3">
                  <div class="ops-kv-item !py-3 text-center">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.activeThreads')
                    }}</span>
                    <span class="font-mono text-2xl font-bold text-blue-500">
                      {{ threadInfo.active }}
                    </span>
                  </div>
                  <div class="ops-kv-item !py-3 text-center">
                    <span class="ops-kv-label">{{
                      $t('devops.monitor.peakThreads')
                    }}</span>
                    <span class="font-mono text-2xl font-bold text-emerald-500">
                      {{ threadInfo.peak }}
                    </span>
                  </div>
                </div>

                <div class="flex flex-col gap-3">
                  <div class="text-xs font-semibold">
                    {{ $t('devops.monitor.threadStateDistribution') }}
                  </div>

                  <div class="ops-kv-item">
                    <div class="flex items-center justify-between text-xs">
                      <span class="flex items-center gap-1.5">
                        <span class="ops-status-dot is-ok"></span>
                        <span>{{ $t('devops.monitor.threadRunning') }}</span>
                      </span>
                      <span class="font-mono font-semibold">
                        {{ threadInfo.states.running }}
                      </span>
                    </div>
                    <Progress
                      :percent="threadPercent(threadInfo.states.running)"
                      :show-info="false"
                      stroke-color="#22c55e"
                      size="small"
                      class="!my-0.5"
                    />
                  </div>

                  <div class="ops-kv-item">
                    <div class="flex items-center justify-between text-xs">
                      <span class="flex items-center gap-1.5">
                        <span class="ops-status-dot is-warn"></span>
                        <span>{{ $t('devops.monitor.threadWaiting') }}</span>
                      </span>
                      <span class="font-mono font-semibold">
                        {{ threadInfo.states.waiting }}
                      </span>
                    </div>
                    <Progress
                      :percent="threadPercent(threadInfo.states.waiting)"
                      :show-info="false"
                      stroke-color="#f59e0b"
                      size="small"
                      class="!my-0.5"
                    />
                  </div>

                  <div class="ops-kv-item">
                    <div class="flex items-center justify-between text-xs">
                      <span class="flex items-center gap-1.5">
                        <span
                          class="inline-block h-[7px] w-[7px] rounded-full bg-blue-500"
                        ></span>
                        <span>{{
                          $t('devops.monitor.threadTimedWaiting')
                        }}</span>
                      </span>
                      <span class="font-mono font-semibold">
                        {{ threadInfo.states.timedWaiting }}
                      </span>
                    </div>
                    <Progress
                      :percent="threadPercent(threadInfo.states.timedWaiting)"
                      :show-info="false"
                      stroke-color="#3b82f6"
                      size="small"
                      class="!my-0.5"
                    />
                  </div>

                  <div class="ops-kv-item">
                    <div class="flex items-center justify-between text-xs">
                      <span class="flex items-center gap-1.5">
                        <span class="ops-status-dot is-err"></span>
                        <span>{{ $t('devops.monitor.threadBlocked') }}</span>
                      </span>
                      <span class="font-mono font-semibold">
                        {{ threadInfo.states.blocked }}
                      </span>
                    </div>
                    <Progress
                      :percent="threadPercent(threadInfo.states.blocked)"
                      :show-info="false"
                      stroke-color="#ef4444"
                      size="small"
                      class="!my-0.5"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Tabs.TabPane>
      </Tabs>
    </div>
  </Page>
</template>

<style scoped lang="scss">
@use '../../../styles/ops-workbench.scss';
</style>
