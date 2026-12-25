<script setup lang="ts">
import type {
  CacheKeyDetail,
  CacheOverview,
  MaintenanceStatus,
  TableVersionItem,
} from '../../../api/devops/cache';

import { computed, onMounted, reactive, ref } from 'vue';

import { AccessControl } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';
import { $t } from '@vben/locales';

import {
  Alert,
  Button,
  Empty,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Space,
  Spin,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import {
  bumpTableVersion,
  deleteAllBusinessCaches,
  deleteCacheKey,
  deleteCacheNamespace,
  getCacheKeys,
  getCacheNamespaces,
  getMaintenanceStatus,
  updateMaintenanceMode,
} from '../../../api/devops/cache';

const activeTab = ref<'keys' | 'maintenance' | 'versions'>('keys');

// 维护模式状态
const loadingMaintenance = ref(false);
const savingMaintenance = ref(false);
const maintenanceStatus = ref<MaintenanceStatus>({
  blockReads: false,
  enabled: false,
  message: '',
});
const maintenanceForm = reactive({
  blockReads: false,
  enabled: false,
  message: '',
});

// 缓存命名空间与表版本
const loadingOverview = ref(false);
const clearingAll = ref(false);
const busyNamespace = ref('');
const busyTable = ref('');
const tableFilterKeyword = ref('');
const overview = ref<CacheOverview>({
  namespaces: [],
  tableVersions: [],
});

// 缓存键扫描
const loadingKeys = ref(false);
const activeNamespace = ref<string>('');
const searchKeyword = ref('');
const scanLimit = ref(100);
const keyList = ref<CacheKeyDetail[]>([]);

// 缓存值预览弹窗
const previewOpen = ref(false);
const previewTarget = ref<CacheKeyDetail | null>(null);

const maintenancePresets = computed(() => [
  $t('devops.cache.presetUpgrade10m'),
  $t('devops.cache.presetDbMaint'),
]);

const filteredTableVersions = computed(() => {
  const kw = tableFilterKeyword.value.trim().toLowerCase();
  const list = overview.value.tableVersions || [];
  if (!kw) return list;
  return list.filter(
    (item) =>
      item.tableName.toLowerCase().includes(kw) ||
      (item.key || '').toLowerCase().includes(kw),
  );
});

const formattedPreviewValue = computed(() => {
  const raw = previewTarget.value?.valuePreview ?? '';
  if (!raw) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
});

const tableVersionColumns = computed<any[]>(() => [
  {
    title: $t('devops.cache.colTableName'),
    dataIndex: 'tableName',
    key: 'tableName',
    minWidth: 220,
  },
  {
    title: $t('devops.cache.colKey'),
    dataIndex: 'key',
    key: 'key',
    minWidth: 260,
  },
  {
    title: $t('devops.cache.colVersion'),
    dataIndex: 'version',
    key: 'version',
    width: 120,
  },
  {
    title: $t('devops.cache.colAction'),
    key: 'action',
    width: 160,
    align: 'right',
  },
]);

const keyColumns = computed<any[]>(() => [
  {
    title: $t('devops.cache.colKey'),
    dataIndex: 'key',
    key: 'key',
    minWidth: 340,
    ellipsis: true,
  },
  {
    title: $t('devops.cache.colType'),
    dataIndex: 'dataType',
    key: 'dataType',
    width: 100,
  },
  {
    title: $t('devops.cache.colTtl'),
    dataIndex: 'ttlSeconds',
    key: 'ttlSeconds',
    width: 130,
  },
  {
    title: $t('devops.cache.colAction'),
    key: 'action',
    width: 150,
    align: 'right',
  },
]);

function formatTime(value?: null | string): string {
  if (!value) return '-';
  const d = dayjs(value);
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : value;
}

function formatTtl(ttl?: number): string {
  if (ttl === undefined || ttl === null) return '-';
  if (ttl === -1) return $t('devops.cache.ttlPermanent');
  if (ttl === -2) return $t('devops.cache.ttlExpired');
  if (ttl >= 86_400) {
    return `${Math.floor(ttl / 86_400)}d ${Math.floor((ttl % 86_400) / 3600)}h`;
  }
  if (ttl >= 3600) {
    return `${Math.floor(ttl / 3600)}h ${Math.floor((ttl % 3600) / 60)}m`;
  }
  if (ttl >= 60) {
    return `${Math.floor(ttl / 60)}m ${ttl % 60}s`;
  }
  return `${ttl}s`;
}

async function fetchMaintenance() {
  loadingMaintenance.value = true;
  try {
    const data = await getMaintenanceStatus();
    maintenanceStatus.value = data;
    maintenanceForm.enabled = !!data.enabled;
    maintenanceForm.blockReads = !!data.blockReads;
    maintenanceForm.message = data.message || '';
  } catch (error) {
    console.error(error);
  } finally {
    loadingMaintenance.value = false;
  }
}

function handleToggleMaintenanceSwitch(checked: boolean) {
  Modal.confirm({
    title: checked
      ? $t('devops.cache.maintenanceConfirmEnable')
      : $t('devops.cache.maintenanceConfirmDisable'),
    onOk: () => {
      maintenanceForm.enabled = checked;
    },
  });
}

async function handleSaveMaintenance() {
  savingMaintenance.value = true;
  try {
    const updated = await updateMaintenanceMode({
      blockReads: maintenanceForm.blockReads,
      enabled: maintenanceForm.enabled,
      message: maintenanceForm.message.trim(),
    });
    maintenanceStatus.value = updated;
    maintenanceForm.enabled = !!updated.enabled;
    maintenanceForm.blockReads = !!updated.blockReads;
    maintenanceForm.message = updated.message || '';
    message.success($t('devops.cache.maintenanceSaveSuccess'));
  } catch (error) {
    console.error(error);
  } finally {
    savingMaintenance.value = false;
  }
}

async function fetchOverview() {
  loadingOverview.value = true;
  try {
    const data = await getCacheNamespaces();
    overview.value = {
      available: data.available,
      namespaces: data.namespaces || [],
      tableVersions: data.tableVersions || [],
      totalScannedKeys: data.totalScannedKeys,
      truncated: data.truncated,
    };
  } catch (error) {
    console.error(error);
  } finally {
    loadingOverview.value = false;
  }
}

async function fetchKeys() {
  loadingKeys.value = true;
  try {
    const list = await getCacheKeys({
      keyword: searchKeyword.value.trim() || undefined,
      limit: scanLimit.value || 100,
      namespace: activeNamespace.value || undefined,
    });
    keyList.value = list || [];
  } catch (error) {
    console.error(error);
  } finally {
    loadingKeys.value = false;
  }
}

async function refreshAll() {
  await Promise.all([fetchMaintenance(), fetchOverview(), fetchKeys()]);
}

function selectNamespace(namespace: string) {
  activeNamespace.value = activeNamespace.value === namespace ? '' : namespace;
  void fetchKeys();
}

async function handleClearNamespace(namespace: string) {
  busyNamespace.value = namespace;
  try {
    const count = await deleteCacheNamespace(namespace);
    message.success(
      $t('devops.cache.clearNamespaceSuccess', {
        count: count ?? 0,
        name: namespace,
      }),
    );
    await Promise.all([fetchOverview(), fetchKeys()]);
  } catch (error) {
    console.error(error);
  } finally {
    busyNamespace.value = '';
  }
}

async function handleClearAllBusiness() {
  clearingAll.value = true;
  try {
    const count = await deleteAllBusinessCaches();
    message.success($t('devops.cache.clearAllSuccess', { count: count ?? 0 }));
    await Promise.all([fetchOverview(), fetchKeys()]);
  } catch (error) {
    console.error(error);
  } finally {
    clearingAll.value = false;
  }
}

async function handleBumpTableVersion(item: TableVersionItem) {
  busyTable.value = item.tableName;
  try {
    const res = await bumpTableVersion(item.tableName);
    message.success(
      $t('devops.cache.bumpVersionSuccess', {
        table: item.tableName,
        version: res?.version ?? '-',
      }),
    );
    await fetchOverview();
  } catch (error) {
    console.error(error);
  } finally {
    busyTable.value = '';
  }
}

function openPreview(item: CacheKeyDetail) {
  previewTarget.value = item;
  previewOpen.value = true;
}

async function handleDeleteKey(key: string) {
  try {
    await deleteCacheKey(key);
    message.success($t('devops.cache.deleteKeySuccess'));
    await Promise.all([fetchOverview(), fetchKeys()]);
  } catch (error) {
    console.error(error);
  }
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
              <IconifyIcon icon="lucide:zap" />
            </span>
            <div>
              <div class="ops-brand-title">{{ $t('devops.cache.title') }}</div>
            </div>
          </div>

          <div class="ops-kpi-strip">
            <button
              type="button"
              class="ops-kpi-chip cursor-pointer transition-opacity hover:opacity-85"
              @click="activeTab = 'maintenance'"
            >
              <span
                class="ops-status-dot"
                :class="maintenanceStatus.enabled ? 'is-err' : 'is-ok'"
              ></span>
              <span class="ops-kpi-label">{{
                $t('devops.cache.tabMaintenance')
              }}</span>
              <span class="ops-kpi-value">
                {{
                  maintenanceStatus.enabled
                    ? $t('devops.backup.autoEnabled')
                    : $t('devops.backup.autoDisabled')
                }}
              </span>
            </button>

            <div class="ops-kpi-chip">
              <span class="ops-kpi-label">Redis SCAN</span>
              <span class="ops-kpi-value">{{
                overview.totalScannedKeys ?? 0
              }}</span>
            </div>

            <div class="ops-kpi-chip">
              <span class="ops-kpi-label">{{
                $t('devops.cache.namespacesTitle')
              }}</span>
              <span class="ops-kpi-value">{{
                overview.namespaces.length
              }}</span>
            </div>

            <div class="ops-kpi-chip">
              <span class="ops-kpi-label">cache:ver:*</span>
              <span class="ops-kpi-value">{{
                overview.tableVersions.length
              }}</span>
            </div>
          </div>
        </div>

        <div class="ops-topbar-actions">
          <AccessControl type="code" :codes="['sys:cache:evict']">
            <Popconfirm
              :title="$t('devops.cache.clearAllConfirm')"
              @confirm="handleClearAllBusiness"
            >
              <Button
                danger
                size="small"
                :loading="clearingAll"
                :disabled="overview.available === false"
              >
                <template #icon>
                  <IconifyIcon icon="lucide:trash-2" />
                </template>
                {{ $t('devops.cache.clearAllBusiness') }}
              </Button>
            </Popconfirm>
          </AccessControl>

          <Button
            size="small"
            :loading="loadingOverview || loadingKeys || loadingMaintenance"
            @click="refreshAll"
          >
            <template #icon>
              <IconifyIcon icon="lucide:refresh-cw" />
            </template>
            {{ $t('devops.cache.refresh') }}
          </Button>
        </div>
      </div>

      <!-- 仅在维护模式激活时出现的单行高醒目提示带 -->
      <div v-if="maintenanceStatus.enabled" class="ops-inline-banner is-danger">
        <div class="flex items-center gap-2 font-medium">
          <IconifyIcon icon="lucide:shield-alert" class="text-sm" />
          <span>{{ $t('devops.cache.maintenanceActiveBanner') }}</span>
        </div>
        <Button
          type="link"
          size="small"
          danger
          class="!p-0"
          @click="activeTab = 'maintenance'"
        >
          {{ $t('devops.cache.tabMaintenance') }} →
        </Button>
      </div>

      <!-- 多页签内容区 -->
      <Tabs v-model:active-key="activeTab" class="ops-tabs">
        <!-- Tab 1: 业务缓存与键检索 -->
        <Tabs.TabPane key="keys">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:database" />
              <span>{{ $t('devops.cache.tabKeys') }}</span>
              <span class="ops-tab-badge">{{ keyList.length }}</span>
            </span>
          </template>

          <Spin :spinning="loadingOverview">
            <!-- 横向紧凑缓存域选择条 -->
            <div class="ops-domain-strip">
              <div
                class="ops-domain-chip"
                :class="activeNamespace === '' ? 'is-active' : ''"
                @click="
                  activeNamespace = '';
                  fetchKeys();
                "
              >
                <div class="ops-domain-meta">
                  <div class="ops-domain-name">
                    <span>{{ $t('devops.cache.allNamespaces') }}</span>
                  </div>
                  <div class="ops-domain-pattern">*</div>
                </div>
                <Tag color="blue" class="!m-0 font-mono">
                  {{ overview.totalScannedKeys ?? 0 }}
                </Tag>
              </div>

              <div
                v-for="ns in overview.namespaces"
                :key="ns.namespace"
                class="ops-domain-chip"
                :class="activeNamespace === ns.namespace ? 'is-active' : ''"
                @click="selectNamespace(ns.namespace)"
              >
                <div class="ops-domain-meta">
                  <div class="ops-domain-name">
                    <span class="truncate">{{ ns.label || ns.namespace }}</span>
                    <Tag
                      v-if="ns.evictable === false"
                      color="gold"
                      class="!m-0 !px-1 !text-[10px]"
                    >
                      {{ $t('devops.cache.protectedTag') }}
                    </Tag>
                  </div>
                  <div class="ops-domain-pattern" :title="ns.pattern">
                    {{ ns.pattern }}
                  </div>
                </div>

                <div class="flex shrink-0 items-center gap-1" @click.stop>
                  <Tag
                    :color="(ns.keyCount ?? 0) > 0 ? 'blue' : 'default'"
                    class="!m-0 font-mono"
                  >
                    {{ ns.keyCount ?? 0 }}
                  </Tag>
                  <AccessControl
                    v-if="ns.evictable !== false && (ns.keyCount ?? 0) > 0"
                    type="code"
                    :codes="['sys:cache:evict']"
                  >
                    <Popconfirm
                      :title="
                        $t('devops.cache.clearNamespaceConfirm', {
                          name: ns.label || ns.namespace,
                        })
                      "
                      @confirm="handleClearNamespace(ns.namespace)"
                    >
                      <Tooltip :title="$t('devops.cache.clearNamespace')">
                        <Button
                          type="text"
                          size="small"
                          danger
                          class="!px-1"
                          :loading="busyNamespace === ns.namespace"
                        >
                          <template #icon>
                            <IconifyIcon icon="lucide:trash-2" />
                          </template>
                        </Button>
                      </Tooltip>
                    </Popconfirm>
                  </AccessControl>
                </div>
              </div>
            </div>
          </Spin>

          <!-- 过滤与扫描工具栏 -->
          <div class="ops-toolbar">
            <div class="ops-toolbar-left text-muted-foreground text-xs">
              <span>
                {{
                  $t('devops.cache.scannedHint', {
                    scanned: overview.totalScannedKeys ?? 0,
                  })
                }}
              </span>
              <Tag
                v-if="activeNamespace"
                closable
                color="processing"
                class="!m-0 font-mono"
                @close="
                  activeNamespace = '';
                  fetchKeys();
                "
              >
                {{ activeNamespace }}
              </Tag>
              <Tag v-if="overview.truncated" color="warning" class="!m-0">
                {{ $t('devops.cache.truncatedWarning') }}
              </Tag>
            </div>

            <div class="ops-toolbar-right">
              <Input
                v-model:value="searchKeyword"
                allow-clear
                size="small"
                style="width: 240px"
                :placeholder="$t('devops.cache.searchKeyPlaceholder')"
                @press-enter="fetchKeys"
              >
                <template #prefix>
                  <IconifyIcon icon="lucide:search" />
                </template>
              </Input>
              <InputNumber
                v-model:value="scanLimit"
                size="small"
                :min="20"
                :max="500"
                :step="50"
                style="width: 88px"
              />
              <Button
                size="small"
                type="primary"
                ghost
                :loading="loadingKeys"
                @click="fetchKeys"
              >
                <template #icon>
                  <IconifyIcon icon="lucide:search" />
                </template>
                {{ $t('devops.cache.refresh') }}
              </Button>
            </div>
          </div>

          <!-- 全宽缓存键明细表 -->
          <Table
            :columns="keyColumns"
            :data-source="keyList"
            :loading="loadingKeys"
            :pagination="{
              pageSize: 12,
              size: 'small',
              showSizeChanger: true,
            }"
            row-key="key"
            size="small"
          >
            <template #emptyText>
              <Empty
                :image="Empty.PRESENTED_IMAGE_SIMPLE"
                :description="$t('devops.cache.noKeysFound')"
              />
            </template>
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'key'">
                <div class="flex items-center gap-1.5">
                  <span class="truncate font-mono text-xs" :title="record.key">
                    {{ record.key }}
                  </span>
                  <Tag
                    v-if="record.protectedKey"
                    color="gold"
                    class="!m-0 shrink-0"
                  >
                    {{ $t('devops.cache.protectedTag') }}
                  </Tag>
                </div>
              </template>
              <template v-else-if="column.key === 'dataType'">
                <Tag class="!m-0 font-mono text-[11px]">
                  {{ (record.dataType || 'STRING').toUpperCase() }}
                </Tag>
              </template>
              <template v-else-if="column.key === 'ttlSeconds'">
                <span class="font-mono text-xs">
                  {{ formatTtl(record.ttlSeconds) }}
                </span>
              </template>
              <template v-else-if="column.key === 'action'">
                <Space :size="4">
                  <Button
                    type="link"
                    size="small"
                    class="!px-1.5"
                    @click="openPreview(record as CacheKeyDetail)"
                  >
                    {{ $t('devops.cache.previewValue') }}
                  </Button>
                  <AccessControl type="code" :codes="['sys:cache:evict']">
                    <Popconfirm
                      :title="
                        $t('devops.cache.deleteKeyConfirm', {
                          key: record.key,
                        })
                      "
                      @confirm="handleDeleteKey(record.key)"
                    >
                      <Button
                        type="link"
                        size="small"
                        danger
                        class="!px-1.5"
                        :disabled="record.protectedKey"
                      >
                        {{ $t('devops.cache.deleteKey') }}
                      </Button>
                    </Popconfirm>
                  </AccessControl>
                </Space>
              </template>
            </template>
          </Table>
        </Tabs.TabPane>

        <!-- Tab 2: 表级缓存版本控制 -->
        <Tabs.TabPane key="versions">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:layers" />
              <span>{{ $t('devops.cache.tabTableVersions') }}</span>
              <span class="ops-tab-badge">{{
                overview.tableVersions.length
              }}</span>
            </span>
          </template>

          <div class="ops-toolbar">
            <div
              class="ops-toolbar-left text-muted-foreground max-w-3xl text-xs"
            >
              <IconifyIcon icon="lucide:info" class="text-primary shrink-0" />
              <span>{{ $t('devops.cache.tableVersionDesc') }}</span>
            </div>
            <div class="ops-toolbar-right">
              <Input
                v-model:value="tableFilterKeyword"
                allow-clear
                size="small"
                style="width: 240px"
                :placeholder="$t('devops.cache.filterTablePlaceholder')"
              >
                <template #prefix>
                  <IconifyIcon icon="lucide:search" />
                </template>
              </Input>
            </div>
          </div>

          <Table
            :columns="tableVersionColumns"
            :data-source="filteredTableVersions"
            :loading="loadingOverview"
            :pagination="{
              pageSize: 12,
              size: 'small',
              showSizeChanger: true,
            }"
            row-key="tableName"
            size="small"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'tableName'">
                <span class="font-mono text-xs font-semibold">
                  {{ record.tableName }}
                </span>
              </template>
              <template v-else-if="column.key === 'key'">
                <span class="text-muted-foreground font-mono text-xs">
                  {{ record.key || `cache:ver:${record.tableName}` }}
                </span>
              </template>
              <template v-else-if="column.key === 'version'">
                <Tag color="cyan" class="!m-0 font-mono">
                  v{{ record.version }}
                </Tag>
              </template>
              <template v-else-if="column.key === 'action'">
                <AccessControl type="code" :codes="['sys:cache:evict']">
                  <Popconfirm
                    :title="
                      $t('devops.cache.bumpVersionConfirm', {
                        table: record.tableName,
                      })
                    "
                    @confirm="
                      handleBumpTableVersion(record as TableVersionItem)
                    "
                  >
                    <Button
                      type="link"
                      size="small"
                      class="!px-1"
                      :loading="busyTable === record.tableName"
                    >
                      {{ $t('devops.cache.bumpVersion') }}
                    </Button>
                  </Popconfirm>
                </AccessControl>
              </template>
            </template>
          </Table>
        </Tabs.TabPane>

        <!-- Tab 3: 系统升级维护模式 -->
        <Tabs.TabPane key="maintenance">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:shield-alert" />
              <span>{{ $t('devops.cache.tabMaintenance') }}</span>
              <span
                class="ops-status-dot"
                :class="maintenanceStatus.enabled ? 'is-err' : 'is-ok'"
              ></span>
            </span>
          </template>

          <Spin :spinning="loadingMaintenance">
            <div class="grid grid-cols-1 gap-3.5 xl:grid-cols-[1.35fr_1fr]">
              <!-- 左栏：结构化开关与维护文案设置 -->
              <div class="ops-panel">
                <div class="ops-panel-header">
                  <span class="ops-panel-title">
                    <IconifyIcon
                      icon="lucide:sliders-horizontal"
                      class="text-primary"
                    />
                    <span>{{ $t('devops.cache.maintenanceTitle') }}</span>
                  </span>
                  <span
                    v-if="maintenanceStatus.updatedAt"
                    class="text-muted-foreground text-xs"
                  >
                    {{
                      $t('devops.cache.maintenanceUpdatedBy', {
                        time: formatTime(maintenanceStatus.updatedAt),
                        user: maintenanceStatus.updatedBy || '-',
                      })
                    }}
                  </span>
                </div>

                <div class="ops-panel-body">
                  <div class="ops-setting-list">
                    <div class="ops-setting-row">
                      <div class="ops-setting-info">
                        <div class="ops-setting-label">
                          {{ $t('devops.cache.maintenanceEnabled') }}
                        </div>
                        <div class="ops-setting-desc">
                          {{
                            maintenanceForm.enabled
                              ? $t('devops.cache.maintenanceActiveBanner')
                              : $t('devops.cache.maintenanceInactiveBanner')
                          }}
                        </div>
                      </div>
                      <AccessControl
                        type="code"
                        :codes="['sys:maintenance:manage']"
                      >
                        <Switch
                          :checked="maintenanceForm.enabled"
                          @change="
                            (checked) =>
                              handleToggleMaintenanceSwitch(Boolean(checked))
                          "
                        />
                      </AccessControl>
                    </div>

                    <div
                      class="ops-setting-row !flex-col !items-stretch !gap-2"
                    >
                      <div class="ops-setting-label">
                        {{ $t('devops.cache.blockReads') }}
                      </div>
                      <div class="ops-mode-grid">
                        <div
                          class="ops-mode-card"
                          :class="
                            !maintenanceForm.blockReads ? 'is-selected' : ''
                          "
                          @click="maintenanceForm.blockReads = false"
                        >
                          <div class="flex items-center justify-between">
                            <span class="text-xs font-semibold">
                              {{ $t('devops.cache.modeReadOnlyTitle') }}
                            </span>
                            <IconifyIcon
                              v-if="!maintenanceForm.blockReads"
                              icon="lucide:check-circle-2"
                              class="text-primary text-sm"
                            />
                          </div>
                          <div class="text-muted-foreground mt-1 text-xs">
                            {{ $t('devops.cache.modeReadOnlyDesc') }}
                          </div>
                        </div>

                        <div
                          class="ops-mode-card"
                          :class="
                            maintenanceForm.blockReads ? 'is-selected' : ''
                          "
                          @click="maintenanceForm.blockReads = true"
                        >
                          <div class="flex items-center justify-between">
                            <span class="text-xs font-semibold">
                              {{ $t('devops.cache.modeFullBlockTitle') }}
                            </span>
                            <IconifyIcon
                              v-if="maintenanceForm.blockReads"
                              icon="lucide:check-circle-2"
                              class="text-primary text-sm"
                            />
                          </div>
                          <div class="text-muted-foreground mt-1 text-xs">
                            {{ $t('devops.cache.modeFullBlockDesc') }}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div
                      class="ops-setting-row !flex-col !items-stretch !gap-2"
                    >
                      <div class="ops-setting-label">
                        {{ $t('devops.cache.maintenanceMessage') }}
                      </div>
                      <Input.TextArea
                        v-model:value="maintenanceForm.message"
                        :rows="2"
                        :maxlength="200"
                        show-count
                        :placeholder="
                          $t('devops.cache.maintenanceMessagePlaceholder')
                        "
                      />
                      <div class="flex flex-wrap gap-1.5">
                        <Tag
                          v-for="preset in maintenancePresets"
                          :key="preset"
                          class="!m-0 cursor-pointer text-xs"
                          @click="maintenanceForm.message = preset"
                        >
                          {{ preset }}
                        </Tag>
                      </div>
                    </div>
                  </div>

                  <div class="mt-3 flex justify-end">
                    <AccessControl
                      type="code"
                      :codes="['sys:maintenance:manage']"
                    >
                      <Button
                        type="primary"
                        :danger="maintenanceForm.enabled"
                        :loading="savingMaintenance"
                        @click="handleSaveMaintenance"
                      >
                        <template #icon>
                          <IconifyIcon icon="lucide:save" />
                        </template>
                        {{ $t('devops.cache.saveMaintenance') }}
                      </Button>
                    </AccessControl>
                  </div>
                </div>
              </div>

              <!-- 右栏：实时生效规则与客户端响应预览 -->
              <div class="ops-panel">
                <div class="ops-panel-header">
                  <span class="ops-panel-title">
                    <IconifyIcon icon="lucide:eye" class="text-primary" />
                    <span>{{ $t('devops.cache.previewRuleTitle') }}</span>
                  </span>
                  <Tag
                    :color="maintenanceForm.enabled ? 'error' : 'success'"
                    class="!m-0"
                  >
                    {{
                      maintenanceForm.enabled ? 'HTTP 503 ACTIVE' : 'NORMAL 200'
                    }}
                  </Tag>
                </div>

                <div class="ops-panel-body flex flex-col gap-3">
                  <Alert
                    :type="maintenanceForm.enabled ? 'error' : 'success'"
                    show-icon
                    :message="
                      maintenanceForm.enabled
                        ? maintenanceForm.message ||
                          $t('devops.cache.maintenanceActiveBanner')
                        : $t('devops.cache.maintenanceInactiveBanner')
                    "
                  />

                  <div class="ops-setting-list text-xs">
                    <div class="ops-setting-row !py-2">
                      <span>{{ $t('devops.cache.ruleSuperAdmin') }}</span>
                      <Tag color="success" class="!m-0">ALLOW</Tag>
                    </div>
                    <div class="ops-setting-row !py-2">
                      <span>{{ $t('devops.cache.ruleAuthStatus') }}</span>
                      <Tag color="success" class="!m-0">ALLOW</Tag>
                    </div>
                    <div class="ops-setting-row !py-2">
                      <span>
                        {{
                          maintenanceForm.enabled && maintenanceForm.blockReads
                            ? $t('devops.cache.ruleNormalReadBlocked')
                            : $t('devops.cache.ruleNormalReadAllowed')
                        }}
                      </span>
                      <Tag
                        :color="
                          maintenanceForm.enabled && maintenanceForm.blockReads
                            ? 'error'
                            : 'success'
                        "
                        class="!m-0"
                      >
                        {{
                          maintenanceForm.enabled && maintenanceForm.blockReads
                            ? '503'
                            : 'ALLOW'
                        }}
                      </Tag>
                    </div>
                    <div class="ops-setting-row !py-2">
                      <span>{{
                        $t('devops.cache.ruleNormalWriteBlocked')
                      }}</span>
                      <Tag
                        :color="maintenanceForm.enabled ? 'error' : 'success'"
                        class="!m-0"
                      >
                        {{ maintenanceForm.enabled ? '503' : 'ALLOW' }}
                      </Tag>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Spin>
        </Tabs.TabPane>
      </Tabs>

      <!-- 缓存值预览弹窗 -->
      <Modal
        v-model:open="previewOpen"
        :title="$t('devops.cache.previewModalTitle')"
        :footer="null"
        :width="680"
      >
        <template v-if="previewTarget">
          <div class="mb-2 flex flex-wrap items-center gap-2">
            <span class="font-mono text-xs font-semibold">{{
              previewTarget.key
            }}</span>
            <Tag>{{ previewTarget.dataType || 'string' }}</Tag>
            <Tag color="blue">{{ formatTtl(previewTarget.ttlSeconds) }}</Tag>
          </div>
          <pre
            class="border-border bg-muted/40 max-h-96 overflow-auto rounded border p-3 font-mono text-xs break-all whitespace-pre-wrap"
            >{{ formattedPreviewValue }}</pre>
        </template>
      </Modal>
    </div>
  </Page>
</template>

<style scoped lang="scss">
@use '../../../styles/ops-workbench.scss';
</style>
