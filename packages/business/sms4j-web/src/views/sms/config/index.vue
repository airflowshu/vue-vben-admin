<script setup lang="ts">
import type { SmsConfig, SmsSupplierMeta } from '@flexboot4/sms4j-web/api/sms';
import type { SearchRequest } from '@flexboot4/web-kit';

import type { Component } from 'vue';

import { computed, nextTick, reactive, ref, watch } from 'vue';

import { AccessControl } from '@vben/access';
import { Page } from '@vben/common-ui';
import { $t } from '@vben/locales';

import {
  ApiOutlined,
  CloudServerOutlined,
  DeleteOutlined,
  EditOutlined,
  MessageOutlined,
  NotificationOutlined,
  PlusOutlined,
  ReloadOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons-vue';
import {
  deleteSmsConfig,
  getSmsConfigList,
  getSmsSupplierCatalog,
  updateSmsConfig,
} from '@flexboot4/sms4j-web/api/sms';
import {
  Button,
  message,
  Modal,
  Select,
  Skeleton,
  Switch,
  Tag,
  Tooltip,
} from 'ant-design-vue';

import CreateConfigModal from './components/create-config-modal.vue';
import TestConfigModal from './components/test-config-modal.vue';
import {
  buildFallbackSupplierPreset,
  getSmsSupplierPresets,
  getSupplierDisplayLabel,
  RECOMMENDED_SUPPLIER_TYPES,
} from './constants';

interface SupplierCardView {
  accent: string;
  accentSoft: string;
  available: boolean;
  config?: SmsConfig;
  configCount: number;
  configs: SmsConfig[];
  description: string;
  emptyTip: string;
  fieldHints: string[];
  hasConfig: boolean;
  icon: Component;
  label: string;
  originalIndex: number;
  recommended: boolean;
  supplierType: string;
}

const configs = ref<SmsConfig[]>([]);
const supplierCatalog = ref<SmsSupplierMeta[]>([]);
const loading = ref(false);
const refreshing = ref(false);
const showCreateModal = ref(false);
const showTestModal = ref(false);
const selectedSupplierType = ref('');
const selectedConfig = ref<null | SmsConfig>(null);
const selectedTestConfig = ref<null | SmsConfig>(null);
const otherSupplierType = ref<string | undefined>(undefined);

const switchingMap = reactive<Record<string, boolean>>({});
const deletingMap = reactive<Record<string, boolean>>({});

const supplierIconMap: Record<string, Component> = {
  alibaba: CloudServerOutlined,
  cloopen: NotificationOutlined,
  ctyun: ThunderboltOutlined,
  emay: RocketOutlined,
  huawei: SafetyCertificateOutlined,
  montnets: ApiOutlined,
  tencent: ThunderboltOutlined,
  yunpian: MessageOutlined,
};

const queryParams: SearchRequest = {
  pageNumber: 1,
  pageSize: 200,
  logic: 'AND',
  orders: [
    { column: 'isDefault', asc: false },
    { column: 'weight', asc: false },
    { column: 'createTime', asc: false },
  ],
};

function getShortConfigId(value?: string) {
  if (!value) return '-';
  return value.length > 14
    ? `${value.slice(0, 6)}...${value.slice(-4)}`
    : value;
}

async function openCreateModal(supplierType: string, config?: SmsConfig) {
  selectedSupplierType.value = supplierType;
  selectedConfig.value = config ?? null;

  if (showCreateModal.value) {
    return;
  }

  await nextTick();
  showCreateModal.value = true;
}

async function openTestModal(config: SmsConfig) {
  selectedTestConfig.value = config;

  if (showTestModal.value) {
    return;
  }

  await nextTick();
  showTestModal.value = true;
}

function getTestBadgeClass(status?: string) {
  if (status === 'PASSED') return 'is-test-passed';
  if (status === 'FAILED') return 'is-test-failed';
  return 'is-test-pending';
}

function getTestBadgeLabel(status?: string) {
  if (status === 'PASSED') return $t('sms.config.testPassedBadge');
  if (status === 'FAILED') return $t('sms.config.testFailedBadge');
  return $t('sms.config.untested');
}

function getTestTooltip(config: SmsConfig) {
  if (config.testStatus === 'PASSED') {
    return config.lastTestTime
      ? $t('sms.config.lastPassedAt', { time: config.lastTestTime })
      : $t('sms.config.lastTestPassed');
  }
  if (config.testStatus === 'FAILED') {
    return (
      config.lastTestMessage ||
      (config.lastTestTime
        ? $t('sms.config.lastFailedAt', { time: config.lastTestTime })
        : $t('sms.config.lastTestFailed'))
    );
  }
  return config.lastTestMessage || $t('sms.config.testNotPassedYet');
}

function getSortScore(config?: SmsConfig) {
  if (!config) return 0;
  return (
    1000 +
    (config.status === 1 ? 200 : 0) +
    (config.isDefault === 1 ? 60 : 0) +
    (config.weight ?? 0)
  );
}

const availableCatalogCount = computed(
  () => supplierCatalog.value.filter((item) => item.available).length,
);

const otherSupplierOptions = computed(() =>
  supplierCatalog.value
    .filter((item) => item.available)
    .map((item) => ({
      label: `${getSupplierDisplayLabel(item.supplierType)} (${item.supplierType})`,
      value: item.supplierType,
    })),
);

const supplierCards = computed<SupplierCardView[]>(() => {
  const configGroupMap = new Map<string, SmsConfig[]>();

  for (const config of configs.value) {
    const supplierType = config.supplierType?.trim().toLowerCase();
    if (!supplierType) continue;
    const list = configGroupMap.get(supplierType) ?? [];
    list.push(config);
    configGroupMap.set(supplierType, list);
  }

  const presets = getSmsSupplierPresets();
  const presetMap = new Map(presets.map((p) => [p.supplierType, p]));
  const recommendedSet = new Set(RECOMMENDED_SUPPLIER_TYPES);

  const extraSuppliers = [...configGroupMap.keys()]
    .filter((type) => !recommendedSet.has(type))
    .toSorted();

  const mergedPresets = [
    ...presets,
    ...extraSuppliers.map(
      (type) => presetMap.get(type) ?? buildFallbackSupplierPreset(type),
    ),
  ];

  const catalogAvailabilityMap = new Map(
    supplierCatalog.value.map((item) => [
      item.supplierType.toLowerCase(),
      item.available,
    ]),
  );

  return mergedPresets
    .map((preset, index) => {
      const matchedConfigs = configGroupMap.get(preset.supplierType) ?? [];
      const primaryConfig = matchedConfigs[0];
      const available =
        catalogAvailabilityMap.size === 0
          ? true
          : (catalogAvailabilityMap.get(preset.supplierType) ?? true);
      return {
        ...preset,
        available,
        config: primaryConfig,
        configCount: matchedConfigs.length,
        configs: matchedConfigs,
        hasConfig: Boolean(primaryConfig),
        icon: supplierIconMap[preset.supplierType] ?? CloudServerOutlined,
        originalIndex: index,
      };
    })
    .toSorted((left, right) => {
      const scoreDiff = getSortScore(right.config) - getSortScore(left.config);
      if (scoreDiff !== 0) {
        return scoreDiff;
      }
      return left.originalIndex - right.originalIndex;
    });
});

const configuredCount = computed(
  () => supplierCards.value.filter((item) => item.hasConfig).length,
);

const enabledCount = computed(
  () => configs.value.filter((item) => item.status === 1).length,
);

watch(showCreateModal, (open) => {
  if (!open) {
    selectedSupplierType.value = '';
    selectedConfig.value = null;
  }
});

watch(showTestModal, (open) => {
  if (!open) {
    selectedTestConfig.value = null;
  }
});

async function fetchData(withRefresh = false) {
  if (withRefresh) {
    refreshing.value = true;
  } else {
    loading.value = true;
  }

  try {
    const [list, catalog] = await Promise.all([
      getSmsConfigList(queryParams),
      getSmsSupplierCatalog().catch(() => [] as SmsSupplierMeta[]),
    ]);
    configs.value = list ?? [];
    supplierCatalog.value = catalog ?? [];
  } catch (error) {
    console.error(error);
    message.error($t('sms.config.loadFailed'));
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
}

async function handleSwitchStatus(checked: boolean, config: SmsConfig) {
  const nextStatus = checked ? 1 : 0;
  switchingMap[config.id] = true;

  try {
    await updateSmsConfig(config.id, { status: nextStatus });
    config.status = nextStatus;
    message.success(
      nextStatus === 1
        ? $t('sms.config.enableSuccess')
        : $t('sms.config.disableSuccess'),
    );
  } catch (error) {
    console.error(error);
    message.error($t('sms.config.toggleStatusFailed'));
  } finally {
    switchingMap[config.id] = false;
  }
}

function handleDeleteConfig(config: SmsConfig) {
  Modal.confirm({
    title: $t('sms.config.deleteConfirmTitle'),
    content: $t('sms.config.deleteConfirmContent', {
      name: config.configName || config.configId,
    }),
    okButtonProps: { danger: true },
    onOk: async () => {
      deletingMap[config.id] = true;
      try {
        await deleteSmsConfig(config.id);
        message.success($t('sms.config.deleteSuccess'));
        await fetchData(true);
      } finally {
        deletingMap[config.id] = false;
      }
    },
  });
}

function handleOpenOtherSupplier() {
  if (!otherSupplierType.value) {
    message.warning($t('sms.config.selectSupplierRequired'));
    return;
  }
  void openCreateModal(otherSupplierType.value);
}

function handleCreateSuccess() {
  void fetchData(true);
}

function handleTestSuccess() {
  void fetchData(true);
}

void fetchData();
</script>

<template>
  <Page auto-content-height class="sms-page">
    <section class="sms-hero">
      <div class="hero-copy">
        <span class="hero-eyebrow">{{ $t('sms.config.heroEyebrow') }}</span>
        <h2 class="sms-title">{{ $t('sms.config.heroTitle') }}</h2>
        <p class="sms-subtitle">
          {{
            $t('sms.config.heroSubtitle', {
              count: RECOMMENDED_SUPPLIER_TYPES.length,
              catalogCount: availableCatalogCount || 25,
            })
          }}
        </p>
        <div class="hero-stats">
          <div class="hero-stat">
            <span class="stat-label">{{ $t('sms.config.statConnected') }}</span>
            <strong class="stat-value">
              {{ configuredCount }}/{{ supplierCards.length }}
            </strong>
          </div>
          <div class="hero-stat">
            <span class="stat-label">{{ $t('sms.config.statEnabled') }}</span>
            <strong class="stat-value">{{ enabledCount }}</strong>
          </div>
          <div class="hero-stat">
            <span class="stat-label">{{ $t('sms.config.statTotal') }}</span>
            <strong class="stat-value">{{ configs.length }}</strong>
          </div>
          <div class="hero-stat">
            <span class="stat-label">{{ $t('sms.config.statCatalog') }}</span>
            <strong class="stat-value">
              {{ availableCatalogCount || '-' }}
            </strong>
          </div>
        </div>
      </div>

      <div class="header-actions">
        <Select
          v-model:value="otherSupplierType"
          allow-clear
          show-search
          class="other-supplier-select"
          :options="otherSupplierOptions"
          :placeholder="$t('sms.config.otherSupplierPlaceholder')"
        />
        <AccessControl type="code" :codes="['sms4j:config:add']">
          <Button type="primary" @click="handleOpenOtherSupplier">
            <template #icon>
              <PlusOutlined />
            </template>
            {{ $t('sms.config.addOtherSupplier') }}
          </Button>
        </AccessControl>
        <Button :loading="refreshing" @click="fetchData(true)">
          <template #icon>
            <ReloadOutlined />
          </template>
        </Button>
      </div>
    </section>

    <div v-if="loading" class="skeleton-grid">
      <div v-for="item in 8" :key="item" class="skeleton-card">
        <Skeleton active :paragraph="{ rows: 5 }" />
      </div>
    </div>

    <div v-else class="cards-grid">
      <section
        v-for="card in supplierCards"
        :key="card.supplierType"
        class="supplier-card"
        :class="{
          'is-configured': card.hasConfig,
          'is-offline': card.config?.status === 0,
        }"
        :style="{
          '--card-accent': card.accent,
          '--card-accent-soft': card.accentSoft,
        }"
      >
        <div class="card-top">
          <div class="card-brand">
            <div class="brand-icon">
              <component :is="card.icon" />
            </div>
            <div class="brand-content">
              <div class="brand-row">
                <h3 class="brand-name">{{ card.label }}</h3>
                <span
                  class="status-chip"
                  :class="[card.hasConfig ? 'is-connected' : 'is-pending']"
                >
                  {{
                    card.hasConfig
                      ? $t('sms.config.connected')
                      : $t('sms.config.pending')
                  }}
                </span>
                <span
                  v-if="card.config?.isDefault === 1"
                  class="status-chip is-default"
                >
                  {{ $t('sms.config.defaultBadge') }}
                </span>
                <Tag v-if="!card.available" color="warning" class="m-0">
                  {{ $t('sms.config.sdkRequiredBadge') }}
                </Tag>
              </div>
              <p class="brand-description">{{ card.description }}</p>
            </div>
          </div>

          <Tag class="type-tag" color="blue">
            {{ card.supplierType }}
          </Tag>
        </div>

        <div class="summary-pills">
          <span class="summary-pill">
            {{ $t('sms.config.configCountPill', { count: card.configCount }) }}
          </span>
          <span v-if="card.config" class="summary-pill">
            {{
              $t('sms.config.weightPill', {
                weight: card.config.weight ?? '-',
              })
            }}
          </span>
          <Tooltip v-if="card.config" :title="getTestTooltip(card.config)">
            <span
              class="status-chip summary-status-tag"
              :class="getTestBadgeClass(card.config.testStatus)"
            >
              {{ getTestBadgeLabel(card.config.testStatus) }}
            </span>
          </Tooltip>
          <span v-else class="summary-pill summary-pill--ghost">
            {{ $t('sms.config.unconfigured') }}
          </span>
        </div>

        <div v-if="card.config" class="overview-shell">
          <div class="overview-main">
            <span class="overview-label">
              {{ $t('sms.config.primaryConfig') }}
            </span>
            <strong class="overview-title">
              {{
                card.config.configName ||
                $t('sms.config.supplierConfigFallback', {
                  supplier: card.label,
                })
              }}
            </strong>
          </div>
          <div class="overview-grid">
            <div class="overview-item">
              <span class="overview-item-label">
                {{ $t('sms.config.configId') }}
              </span>
              <strong class="overview-item-value mono">
                {{ getShortConfigId(card.config.configId) }}
              </strong>
            </div>
            <div class="overview-item">
              <span class="overview-item-label">
                {{ $t('sms.config.accessKeyId') }}
              </span>
              <strong class="overview-item-value">
                {{ card.config.accessKeyId || '-' }}
              </strong>
            </div>
            <div class="overview-item">
              <span class="overview-item-label">
                {{ $t('sms.config.signature') }}
              </span>
              <strong class="overview-item-value">
                {{ card.config.signature || '-' }}
              </strong>
            </div>
            <div class="overview-item">
              <span class="overview-item-label">
                {{ $t('sms.config.templateId') }}
              </span>
              <strong class="overview-item-value">
                {{ card.config.templateId || '-' }}
              </strong>
            </div>
          </div>

          <div class="channel-list">
            <div class="channel-list-title">
              {{ $t('sms.config.configListTitle') }}
            </div>
            <div
              v-for="item in card.configs"
              :key="item.id"
              class="channel-row"
            >
              <div class="channel-row-main">
                <span class="channel-name">{{ item.configName }}</span>
                <Tag v-if="item.isDefault === 1" color="gold" class="m-0">
                  {{ $t('sms.config.defaultBadge') }}
                </Tag>
                <Tooltip :title="getTestTooltip(item)">
                  <span
                    class="status-chip channel-test-chip"
                    :class="getTestBadgeClass(item.testStatus)"
                  >
                    {{ getTestBadgeLabel(item.testStatus) }}
                  </span>
                </Tooltip>
              </div>
              <div class="channel-row-actions">
                <AccessControl type="code" :codes="['sms4j:config:edit']">
                  <Switch
                    :checked="item.status === 1"
                    :loading="switchingMap[item.id]"
                    size="small"
                    :checked-children="$t('sms.config.switchOn')"
                    :un-checked-children="$t('sms.config.switchOff')"
                    @change="
                      (checked: any) =>
                        handleSwitchStatus(Boolean(checked), item)
                    "
                  />
                </AccessControl>
                <AccessControl type="code" :codes="['sms4j:config:test']">
                  <Button
                    size="small"
                    class="test-action-btn"
                    @click="openTestModal(item)"
                  >
                    {{ $t('sms.config.test') }}
                  </Button>
                </AccessControl>
                <AccessControl type="code" :codes="['sms4j:config:edit']">
                  <Button
                    size="small"
                    @click="openCreateModal(card.supplierType, item)"
                  >
                    <template #icon>
                      <EditOutlined />
                    </template>
                  </Button>
                </AccessControl>
                <AccessControl type="code" :codes="['sms4j:config:delete']">
                  <Button
                    size="small"
                    danger
                    :loading="deletingMap[item.id]"
                    @click="handleDeleteConfig(item)"
                  >
                    <template #icon>
                      <DeleteOutlined />
                    </template>
                  </Button>
                </AccessControl>
              </div>
            </div>
          </div>
        </div>

        <div v-else class="empty-shell">
          <p class="empty-title">
            {{ $t('sms.config.emptyTitle', { supplier: card.label }) }}
          </p>
          <p class="empty-tip">{{ card.emptyTip }}</p>
          <div class="field-hints">
            <span
              v-for="field in card.fieldHints"
              :key="field"
              class="field-chip"
            >
              {{ field }}
            </span>
          </div>
        </div>

        <div class="card-actions">
          <div class="action-side">
            <span class="empty-action-tip">
              {{
                card.hasConfig
                  ? $t('sms.config.overviewTip')
                  : $t('sms.config.emptyActionTip')
              }}
            </span>
          </div>

          <div class="action-buttons">
            <AccessControl type="code" :codes="['sms4j:config:add']">
              <Button
                type="default"
                size="middle"
                class="config-action-btn"
                @click="openCreateModal(card.supplierType)"
              >
                <template #icon>
                  <PlusOutlined />
                </template>
                {{
                  card.hasConfig
                    ? $t('sms.config.addSameSupplierConfig')
                    : $t('sms.config.configureAction')
                }}
              </Button>
            </AccessControl>
          </div>
        </div>
      </section>
    </div>

    <CreateConfigModal
      v-model:open="showCreateModal"
      :default-supplier-type="selectedSupplierType"
      :initial-config="selectedConfig"
      :supplier-catalog="supplierCatalog"
      @success="handleCreateSuccess"
    />

    <TestConfigModal
      v-model:open="showTestModal"
      :config="selectedTestConfig"
      @success="handleTestSuccess"
    />
  </Page>
</template>

<style scoped lang="scss">
.sms-page {
  --sms-card-bg: var(--bg-container);
  --sms-card-border: rgb(148 163 184 / 18%);
  --sms-card-shadow: 0 18px 36px rgb(15 23 42 / 6%);
  --sms-card-hover-shadow: 0 24px 48px rgb(15 23 42 / 10%);
  --sms-card-overlay: linear-gradient(
    180deg,
    rgb(255 255 255 / 3%),
    transparent
  );
  --sms-hero-stat-bg: rgb(255 255 255 / 66%);
  --sms-subtle-bg: rgb(15 23 42 / 5%);
  --sms-subtle-bg-strong: rgb(255 255 255 / 66%);
  --sms-subtle-border: rgb(148 163 184 / 14%);
  --sms-icon-border: rgb(255 255 255 / 50%);
  --sms-overview-bg:
    linear-gradient(135deg, rgb(15 23 42 / 3%), transparent), rgb(15 23 42 / 2%);
  --sms-pending-color: #595959;
  --sms-pending-bg: #fafafa;
  --sms-pending-border: #d9d9d9;
  --sms-default-color: #ad6800;
  --sms-default-bg: #fff7e6;
  --sms-default-border: #ffd591;
  --sms-test-color: #237804;
  --sms-test-bg: #f6ffed;
  --sms-test-border: #b7eb8f;
  --sms-failed-color: #cf1322;
  --sms-failed-bg: #fff1f0;
  --sms-failed-border: #ffa39e;
  --sms-config-btn-color: #1677ff;
  --sms-config-btn-bg: linear-gradient(180deg, #f7fbff 0%, #edf4ff 100%);
  --sms-config-btn-hover-color: #0958d9;
  --sms-config-btn-hover-bg: linear-gradient(180deg, #eef6ff 0%, #e3efff 100%);

  padding: 8px;
}

:global(.dark .sms-page) {
  --sms-card-bg:
    linear-gradient(180deg, rgb(255 255 255 / 3%), rgb(255 255 255 / 1%)),
    var(--bg-container);
  --sms-card-border: rgb(148 163 184 / 22%);
  --sms-card-shadow: 0 18px 36px rgb(0 0 0 / 18%);
  --sms-card-hover-shadow: 0 24px 48px rgb(0 0 0 / 24%);
  --sms-card-overlay: linear-gradient(
    180deg,
    rgb(255 255 255 / 2%),
    transparent
  );
  --sms-hero-stat-bg: linear-gradient(
    180deg,
    rgb(255 255 255 / 8%),
    rgb(255 255 255 / 4%)
  );
  --sms-subtle-bg: rgb(255 255 255 / 6%);
  --sms-subtle-bg-strong: rgb(255 255 255 / 7%);
  --sms-subtle-border: rgb(148 163 184 / 20%);
  --sms-icon-border: rgb(148 163 184 / 24%);
  --sms-overview-bg: linear-gradient(
    135deg,
    rgb(255 255 255 / 6%),
    rgb(255 255 255 / 2%)
  );
  --sms-pending-color: rgb(203 213 225);
  --sms-pending-bg: rgb(148 163 184 / 12%);
  --sms-pending-border: rgb(148 163 184 / 22%);
  --sms-default-color: #ffd666;
  --sms-default-bg: rgb(250 173 20 / 12%);
  --sms-default-border: rgb(250 173 20 / 28%);
  --sms-test-color: #b7eb8f;
  --sms-test-bg: rgb(82 196 26 / 12%);
  --sms-test-border: rgb(82 196 26 / 28%);
  --sms-failed-color: #ff7875;
  --sms-failed-bg: rgb(255 77 79 / 12%);
  --sms-failed-border: rgb(255 77 79 / 28%);
  --sms-config-btn-color: #69b1ff;
  --sms-config-btn-bg: linear-gradient(
    180deg,
    rgb(22 119 255 / 16%) 0%,
    rgb(22 119 255 / 9%) 100%
  );
  --sms-config-btn-hover-color: #91caff;
  --sms-config-btn-hover-bg: linear-gradient(
    180deg,
    rgb(22 119 255 / 22%) 0%,
    rgb(22 119 255 / 13%) 100%
  );
}

.sms-hero {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
  justify-content: space-between;
  padding: 28px;
  margin-bottom: 20px;
  overflow: hidden;
  background:
    radial-gradient(
      circle at top right,
      rgb(22 119 255 / 14%),
      transparent 34%
    ),
    radial-gradient(
      circle at left bottom,
      rgb(82 196 26 / 12%),
      transparent 30%
    ),
    var(--bg-container);
  border: 1px solid rgb(22 119 255 / 10%);
  border-radius: 24px;
  box-shadow: 0 18px 40px rgb(15 23 42 / 8%);
}

.hero-copy {
  flex: 1;
  min-width: 280px;
}

.hero-eyebrow {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  margin-bottom: 14px;
  font-size: 12px;
  font-weight: 600;
  color: var(--primary-color);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  background: rgb(22 119 255 / 10%);
  border-radius: 999px;
}

.sms-title {
  margin: 0;
  font-size: 28px;
  font-weight: 700;
  line-height: 1.15;
  color: var(--text-primary);
}

.sms-subtitle {
  max-width: 720px;
  margin: 12px 0 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.hero-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 20px;
}

.hero-stat {
  min-width: 136px;
  padding: 14px 16px;
  background: var(--sms-hero-stat-bg);
  border: 1px solid var(--sms-subtle-border);
  border-radius: 16px;
  backdrop-filter: blur(8px);
}

.stat-label {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--text-secondary);
}

.stat-value {
  font-size: 22px;
  font-weight: 700;
  color: var(--text-primary);
}

.header-actions {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.other-supplier-select {
  width: 240px;
}

.skeleton-grid,
.cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
  gap: 18px;
}

.skeleton-card {
  padding: 18px;
  background: var(--bg-container);
  border: 1px solid var(--border-color);
  border-radius: 22px;
}

.supplier-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 360px;
  padding: 22px;
  overflow: hidden;
  background: var(--sms-card-bg);
  border: 1px solid var(--sms-card-border);
  border-radius: 24px;
  box-shadow: var(--sms-card-shadow);
  transition:
    transform 0.24s ease,
    box-shadow 0.24s ease,
    border-color 0.24s ease;
}

.supplier-card::before {
  position: absolute;
  inset: 0;
  pointer-events: none;
  content: '';
  background:
    radial-gradient(
      circle at top right,
      var(--card-accent-soft),
      transparent 34%
    ),
    var(--sms-card-overlay);
}

.supplier-card:hover {
  border-color: rgb(22 119 255 / 18%);
  box-shadow: var(--sms-card-hover-shadow);
  transform: translateY(-4px);
}

.supplier-card.is-configured {
  border-color: rgb(22 119 255 / 16%);
}

.supplier-card.is-offline {
  border-color: rgb(250 173 20 / 24%);
}

.card-top,
.summary-pills,
.overview-shell,
.empty-shell,
.card-actions {
  position: relative;
  z-index: 1;
}

.card-top {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  justify-content: space-between;
}

.card-brand {
  display: flex;
  gap: 14px;
  align-items: flex-start;
  min-width: 0;
}

.brand-icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  font-size: 20px;
  color: var(--card-accent);
  background: var(--card-accent-soft);
  border: 1px solid var(--sms-icon-border);
  border-radius: 16px;
}

.brand-content {
  min-width: 0;
}

.brand-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.brand-name {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.2;
  color: var(--text-primary);
}

.brand-description {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.type-tag {
  flex-shrink: 0;
}

.summary-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.summary-pill {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
  background: var(--sms-subtle-bg);
  border-radius: 999px;
}

.summary-pill--ghost {
  color: var(--text-secondary);
  background: rgb(148 163 184 / 12%);
}

.status-chip {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  border: 1px solid transparent;
  border-radius: 999px;
}

.status-chip.is-connected {
  color: #1677ff;
  background: rgb(22 119 255 / 10%);
  border-color: rgb(22 119 255 / 18%);
}

.status-chip.is-pending {
  color: var(--sms-pending-color);
  background: var(--sms-pending-bg);
  border-color: var(--sms-pending-border);
}

.status-chip.is-default {
  color: var(--sms-default-color);
  background: var(--sms-default-bg);
  border-color: var(--sms-default-border);
}

.summary-status-tag,
.channel-test-chip {
  height: 26px;
  padding-inline: 10px;
}

.status-chip.is-test-passed,
.summary-status-tag.is-test-passed,
.channel-test-chip.is-test-passed {
  color: var(--sms-test-color);
  background: var(--sms-test-bg);
  border-color: var(--sms-test-border);
}

.status-chip.is-test-failed,
.summary-status-tag.is-test-failed,
.channel-test-chip.is-test-failed {
  color: var(--sms-failed-color);
  background: var(--sms-failed-bg);
  border-color: var(--sms-failed-border);
}

.summary-status-tag.is-test-pending,
.channel-test-chip.is-test-pending {
  color: var(--sms-pending-color);
  background: var(--sms-pending-bg);
  border-color: var(--sms-pending-border);
}

.overview-shell,
.empty-shell {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 148px;
  padding: 16px;
  background: var(--sms-overview-bg);
  border: 1px solid var(--sms-subtle-border);
  border-radius: 18px;
}

.overview-main {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.overview-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.overview-title {
  font-size: 17px;
  font-weight: 700;
  line-height: 1.4;
  color: var(--text-primary);
}

.overview-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.overview-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 8px 10px;
  background: var(--sms-subtle-bg-strong);
  border-radius: 12px;
}

.overview-item-label {
  font-size: 11px;
  color: var(--text-secondary);
}

.overview-item-value {
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--text-primary);
  word-break: break-all;
}

.channel-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  margin-top: 12px;
  border-top: 1px dashed var(--sms-subtle-border);
}

.channel-list-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
}

.channel-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  background: var(--sms-subtle-bg-strong);
  border: 1px solid var(--sms-subtle-border);
  border-radius: 12px;
}

.channel-row-main {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  min-width: 0;
}

.channel-name {
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
}

.channel-row-actions {
  display: flex;
  gap: 6px;
  align-items: center;
}

.empty-shell {
  justify-content: center;
  border-color: rgb(148 163 184 / 24%);
  border-style: dashed;
}

.empty-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
}

.empty-tip {
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.field-hints {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.field-chip {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  color: var(--text-secondary);
  background: var(--sms-subtle-bg-strong);
  border-radius: 999px;
}

.card-actions {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding-top: 12px;
  border-top: 1px solid var(--sms-subtle-border);
}

.action-side {
  display: flex;
  align-items: center;
  min-width: 0;
}

.empty-action-tip {
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.action-buttons {
  display: flex;
  gap: 8px;
  align-items: center;
}

.config-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 90px;
  font-weight: 600;
  color: var(--sms-config-btn-color);
  background: var(--sms-config-btn-bg);
  border-color: rgb(22 119 255 / 28%);
  border-radius: 10px;
}

.config-action-btn:hover,
.config-action-btn:focus {
  color: var(--sms-config-btn-hover-color);
  background: var(--sms-config-btn-hover-bg);
  border-color: #69b1ff;
}

.test-action-btn {
  font-weight: 600;
  color: var(--sms-test-color);
  background: var(--sms-test-bg);
  border-color: var(--sms-test-border);
}

.mono {
  font-family:
    ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono',
    'Courier New', monospace;
  font-size: 12px;
}

@media (max-width: 768px) {
  .sms-page {
    padding: 0;
  }

  .sms-hero {
    padding: 20px 16px;
    border-radius: 20px;
  }

  .other-supplier-select {
    width: 100%;
  }

  .cards-grid,
  .skeleton-grid,
  .overview-grid {
    grid-template-columns: 1fr;
  }
}
</style>
