<script setup lang="ts">
import type { OpsVersionOverview } from '../../../api/devops/version';

import { computed, onMounted, reactive, ref } from 'vue';

import { AccessControl } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';
import { $t } from '@vben/locales';

import {
  Alert,
  Button,
  Form,
  FormItem,
  Input,
  message,
  Modal,
  Select,
  Spin,
  Table,
  Tabs,
  Tag,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import { prepareUpgrade } from '../../../api/devops/backup';
import { loadActiveUpgradeSession } from '../../../api/devops/upgrade';
import { getVersionOverview } from '../../../api/devops/version';
import ReleaseNotesPage from '../../system/versionlog/index.vue';

const activeTab = ref<'migrations' | 'modules' | 'releases'>('modules');
const loadingOverview = ref(false);
const overview = ref<OpsVersionOverview>({
  appVersion: '-',
  javaVersion: '-',
  migrations: [],
  modules: [],
  springBootVersion: '-',
  uptimeSeconds: 0,
});

// 筛选条件
const filterModule = ref<string | undefined>(undefined);
const filterState = ref<string | undefined>(undefined);
const filterKeyword = ref('');

// 升级前一键准备弹窗
const prepareModalOpen = ref(false);
const preparing = ref(false);
const prepareForm = reactive({
  message: '',
  remark: '',
});

const loadedModuleCount = computed(
  () => (overview.value.modules || []).filter((m) => m.loaded).length,
);

const hasShrinkWarning = computed(
  () =>
    !!overview.value.hasModuleShrinkWarning ||
    (overview.value.missingHistoricalModules || []).length > 0,
);

const moduleOptions = computed(() => {
  const names = new Set<string>();
  for (const mod of overview.value.modules || []) {
    if (mod.module) names.add(mod.module);
  }
  for (const mig of overview.value.migrations || []) {
    if (mig.module) names.add(mig.module);
  }
  return [...names].toSorted().map((name) => ({ label: name, value: name }));
});

const filteredMigrations = computed(() => {
  const kw = filterKeyword.value.trim().toLowerCase();
  return (overview.value.migrations || []).filter((item) => {
    if (filterModule.value && item.module !== filterModule.value) return false;
    if (filterState.value === 'success' && item.success === false) return false;
    if (filterState.value === 'failed' && item.success !== false) return false;
    if (kw) {
      const hay =
        `${item.version || ''} ${item.description || ''} ${item.script || ''}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
});

const migrationColumns = computed<any[]>(() => [
  {
    title: $t('devops.versionlog.colRank'),
    dataIndex: 'installedRank',
    key: 'installedRank',
    width: 68,
  },
  {
    title: $t('devops.versionlog.colVersion'),
    dataIndex: 'version',
    key: 'version',
    width: 95,
  },
  {
    title: $t('devops.versionlog.colModule'),
    dataIndex: 'module',
    key: 'module',
    width: 95,
  },
  {
    title: $t('devops.versionlog.colDescription'),
    dataIndex: 'description',
    key: 'description',
    minWidth: 200,
  },
  {
    title: $t('devops.versionlog.colScript'),
    dataIndex: 'script',
    key: 'script',
    minWidth: 240,
    ellipsis: true,
  },
  {
    title: $t('devops.versionlog.colChecksum'),
    dataIndex: 'checksum',
    key: 'checksum',
    width: 115,
  },
  {
    title: $t('devops.versionlog.colExecutionTime'),
    dataIndex: 'executionTime',
    key: 'executionTime',
    width: 88,
  },
  {
    title: $t('devops.versionlog.colInstalledOn'),
    dataIndex: 'installedOn',
    key: 'installedOn',
    width: 165,
  },
  {
    title: $t('devops.versionlog.colState'),
    key: 'state',
    width: 100,
    fixed: 'right',
  },
]);

function formatUptime(seconds?: number): string {
  if (!seconds || seconds < 0) return '-';
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  parts.push(`${mins}m`);
  return parts.join(' ');
}

function formatTime(value?: null | string): string {
  if (!value) return '-';
  const d = dayjs(value);
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : value;
}

async function fetchOverview() {
  loadingOverview.value = true;
  try {
    overview.value = await getVersionOverview();
  } catch (error) {
    console.error(error);
  } finally {
    loadingOverview.value = false;
  }
}

function jumpToModuleMigrations(modName: string) {
  filterModule.value = modName;
  activeTab.value = 'migrations';
}

function openPrepareModal() {
  prepareForm.message = $t('devops.versionlog.prepareUpgradeDefaultMessage');
  prepareForm.remark = '';
  prepareModalOpen.value = true;
}

async function handlePrepareUpgrade() {
  preparing.value = true;
  try {
    const res = await prepareUpgrade({
      message: prepareForm.message.trim() || undefined,
      remark: prepareForm.remark.trim() || undefined,
    });
    const backupName =
      res.backupRecord?.fileName || res.backupRecord?.backupName || '-';
    message.success(
      $t('devops.versionlog.prepareUpgradeSuccess', { name: backupName }),
    );
    prepareModalOpen.value = false;
  } catch (error) {
    console.error(error);
  } finally {
    preparing.value = false;
  }
}

onMounted(() => {
  if (loadActiveUpgradeSession()) {
    activeTab.value = 'releases';
  }
  void fetchOverview();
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
              <IconifyIcon icon="lucide:git-branch" />
            </span>
            <div>
              <div class="ops-brand-title">
                {{ $t('devops.versionlog.title') }}
              </div>
            </div>
          </div>

          <div class="ops-kpi-strip">
            <div class="ops-kpi-chip">
              <span class="ops-status-dot is-ok"></span>
              <span class="ops-kpi-label">{{
                $t('devops.versionlog.appVersion')
              }}</span>
              <span class="ops-kpi-value">{{
                overview.appVersion || '-'
              }}</span>
            </div>

            <div class="ops-kpi-chip">
              <span class="ops-kpi-label">Spring Boot</span>
              <span class="ops-kpi-value">{{
                overview.springBootVersion || '-'
              }}</span>
            </div>

            <div class="ops-kpi-chip">
              <span class="ops-kpi-label">Java</span>
              <span class="ops-kpi-value">{{
                overview.javaVersion || '-'
              }}</span>
            </div>

            <div class="ops-kpi-chip">
              <span class="ops-kpi-label">{{
                $t('devops.versionlog.uptime')
              }}</span>
              <span class="ops-kpi-value">{{
                formatUptime(overview.uptimeSeconds)
              }}</span>
            </div>

            <div class="ops-kpi-chip">
              <span class="ops-kpi-label">Flyway</span>
              <span class="ops-kpi-value">
                {{
                  overview.appliedMigrations ?? overview.migrations?.length ?? 0
                }}
              </span>
            </div>
          </div>
        </div>

        <div class="ops-topbar-actions">
          <AccessControl type="code" :codes="['sys:maintenance:manage']">
            <Button type="primary" size="small" @click="openPrepareModal">
              <template #icon>
                <IconifyIcon icon="lucide:shield-alert" />
              </template>
              {{ $t('devops.versionlog.prepareUpgrade') }}
            </Button>
          </AccessControl>

          <Button
            size="small"
            :loading="loadingOverview"
            @click="fetchOverview"
          >
            <template #icon>
              <IconifyIcon icon="lucide:refresh-cw" />
            </template>
            {{ $t('devops.versionlog.refresh') }}
          </Button>
        </div>
      </div>

      <!-- 历史模块收缩警告带 -->
      <div v-if="hasShrinkWarning" class="ops-inline-banner is-warning">
        <div class="flex items-center gap-2">
          <IconifyIcon icon="lucide:alert-triangle" class="shrink-0 text-sm" />
          <span>
            <strong
              >{{ $t('devops.versionlog.moduleShrinkAlertTitle') }}：</strong
            >
            {{
              $t('devops.versionlog.moduleShrinkAlertDesc', {
                modules: (overview.missingHistoricalModules || []).join(', '),
              })
            }}
          </span>
        </div>
      </div>

      <!-- 三页签工作台 -->
      <Tabs v-model:active-key="activeTab" class="ops-tabs">
        <!-- Tab 1: 运行环境与模块装配矩阵 -->
        <Tabs.TabPane key="modules">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:boxes" />
              <span>{{ $t('devops.versionlog.tabModuleMatrix') }}</span>
              <span class="ops-tab-badge">
                {{ loadedModuleCount }}/{{ overview.modules?.length ?? 0 }}
              </span>
            </span>
          </template>

          <Spin :spinning="loadingOverview">
            <div class="flex flex-col gap-3">
              <!-- 运行与构建元信息紧凑网格 -->
              <div
                class="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6"
              >
                <div class="ops-kv-item">
                  <span class="ops-kv-label">{{
                    $t('devops.versionlog.appVersion')
                  }}</span>
                  <span class="ops-kv-value">{{
                    overview.appVersion || '-'
                  }}</span>
                </div>
                <div class="ops-kv-item">
                  <span class="ops-kv-label">{{
                    $t('devops.versionlog.buildTime')
                  }}</span>
                  <span class="ops-kv-value">{{
                    formatTime(overview.buildTime)
                  }}</span>
                </div>
                <div class="ops-kv-item">
                  <span class="ops-kv-label">{{
                    $t('devops.versionlog.springBootVersion')
                  }}</span>
                  <span class="ops-kv-value">{{
                    overview.springBootVersion || '-'
                  }}</span>
                </div>
                <div class="ops-kv-item">
                  <span class="ops-kv-label">{{
                    $t('devops.versionlog.javaVersion')
                  }}</span>
                  <span class="ops-kv-value">{{
                    overview.javaVersion || '-'
                  }}</span>
                </div>
                <div class="ops-kv-item">
                  <span class="ops-kv-label">{{
                    $t('devops.versionlog.startTime')
                  }}</span>
                  <span class="ops-kv-value">{{
                    formatTime(overview.startTime)
                  }}</span>
                </div>
                <div class="ops-kv-item">
                  <span class="ops-kv-label">{{
                    $t('devops.versionlog.uptime')
                  }}</span>
                  <span class="ops-kv-value">{{
                    formatUptime(overview.uptimeSeconds)
                  }}</span>
                </div>
              </div>

              <!-- 模块装配矩阵面板 -->
              <div class="ops-panel">
                <div class="ops-panel-header">
                  <span class="ops-panel-title">
                    <IconifyIcon icon="lucide:cpu" class="text-primary" />
                    <span>{{ $t('devops.versionlog.moduleMatrixTitle') }}</span>
                  </span>
                </div>
                <div class="ops-panel-body">
                  <div
                    class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
                  >
                    <div
                      v-for="mod in overview.modules"
                      :key="mod.module"
                      class="ops-mode-card flex flex-col justify-between gap-2"
                      :class="
                        mod.missingWarning
                          ? '!border-amber-500/70 !bg-amber-500/5'
                          : mod.loaded
                            ? 'is-selected'
                            : ''
                      "
                      @click="jumpToModuleMigrations(mod.module)"
                    >
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-mono text-sm font-semibold">
                          {{ mod.displayName || mod.module }}
                        </span>
                        <Tag
                          :color="
                            mod.loaded
                              ? 'success'
                              : mod.missingWarning
                                ? 'warning'
                                : 'default'
                          "
                          class="!m-0"
                        >
                          {{
                            mod.loaded
                              ? $t('devops.versionlog.moduleLoaded')
                              : mod.missingWarning
                                ? $t(
                                    'devops.versionlog.moduleMissingHistorical',
                                  )
                                : $t('devops.versionlog.moduleNotLoaded')
                          }}
                        </Tag>
                      </div>

                      <div class="flex items-center justify-between text-xs">
                        <span class="text-muted-foreground">
                          {{ $t('devops.versionlog.moduleMigrations') }}:
                          <strong class="text-foreground font-mono">
                            {{ mod.appliedCount ?? 0 }}
                          </strong>
                        </span>
                        <span class="text-muted-foreground">
                          {{ $t('devops.versionlog.moduleLatestVersion') }}:
                          <strong class="text-foreground font-mono">
                            {{ mod.latestVersion || '-' }}
                          </strong>
                        </span>
                      </div>

                      <div
                        v-if="mod.flywayLocation"
                        class="text-muted-foreground truncate font-mono text-[11px]"
                        :title="mod.flywayLocation"
                      >
                        {{ mod.flywayLocation }}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Spin>
        </Tabs.TabPane>

        <!-- Tab 2: Flyway 迁移历史明细 -->
        <Tabs.TabPane key="migrations">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:database" />
              <span>{{ $t('devops.versionlog.tabFlywayHistory') }}</span>
              <span class="ops-tab-badge">
                {{ overview.migrations?.length ?? 0 }}
              </span>
            </span>
          </template>

          <div class="ops-toolbar">
            <div class="ops-toolbar-left">
              <Input
                v-model:value="filterKeyword"
                allow-clear
                size="small"
                style="width: 240px"
                :placeholder="$t('devops.versionlog.filterKeywordPlaceholder')"
              >
                <template #prefix>
                  <IconifyIcon icon="lucide:search" />
                </template>
              </Input>
              <Select
                v-model:value="filterModule"
                allow-clear
                size="small"
                style="width: 145px"
                :placeholder="$t('devops.versionlog.filterModulePlaceholder')"
                :options="moduleOptions"
              />
              <Select
                v-model:value="filterState"
                allow-clear
                size="small"
                style="width: 130px"
                :placeholder="$t('devops.versionlog.filterStatePlaceholder')"
              >
                <Select.Option value="success">
                  {{ $t('devops.versionlog.stateSuccess') }}
                </Select.Option>
                <Select.Option value="failed">
                  {{ $t('devops.versionlog.stateFailed') }}
                </Select.Option>
              </Select>
            </div>

            <div class="ops-toolbar-right text-muted-foreground text-xs">
              <span>
                {{
                  $t('devops.versionlog.totalMigrations', {
                    total: filteredMigrations.length,
                  })
                }}
              </span>
            </div>
          </div>

          <Table
            :columns="migrationColumns"
            :data-source="filteredMigrations"
            :loading="loadingOverview"
            :pagination="{
              pageSize: 14,
              size: 'small',
              showSizeChanger: true,
              showTotal: (total: number) =>
                $t('devops.versionlog.totalMigrations', { total }),
            }"
            :scroll="{ x: 1120 }"
            :row-key="
              (r: any) => `${r.installedRank ?? ''}-${r.script ?? r.version}`
            "
            size="small"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'version'">
                <span class="font-mono text-xs font-semibold">{{
                  record.version || '-'
                }}</span>
              </template>
              <template v-else-if="column.key === 'module'">
                <Tag color="blue" class="!m-0">{{ record.module || '-' }}</Tag>
              </template>
              <template v-else-if="column.key === 'script'">
                <span class="font-mono text-xs">{{
                  record.script || '-'
                }}</span>
              </template>
              <template v-else-if="column.key === 'checksum'">
                <span class="font-mono text-xs">{{
                  record.checksum ?? '-'
                }}</span>
              </template>
              <template v-else-if="column.key === 'installedOn'">
                <span class="font-mono text-xs">{{
                  formatTime(record.installedOn)
                }}</span>
              </template>
              <template v-else-if="column.key === 'state'">
                <Tag
                  :color="record.success === false ? 'error' : 'success'"
                  class="!m-0"
                >
                  {{
                    record.state ||
                    (record.success === false
                      ? $t('devops.versionlog.stateFailed')
                      : $t('devops.versionlog.stateSuccess'))
                  }}
                </Tag>
              </template>
            </template>
          </Table>
        </Tabs.TabPane>

        <!-- Tab 3: 版本发布日志（内嵌紧凑无外框模式） -->
        <Tabs.TabPane key="releases">
          <template #tab>
            <span class="ops-tab-label">
              <IconifyIcon icon="lucide:history" />
              <span>{{ $t('devops.versionlog.tabReleaseNotes') }}</span>
            </span>
          </template>

          <ReleaseNotesPage embedded @upgrade-completed="fetchOverview" />
        </Tabs.TabPane>
      </Tabs>

      <!-- 升级前一键准备弹窗 -->
      <Modal
        v-model:open="prepareModalOpen"
        :title="$t('devops.versionlog.prepareUpgradeTitle')"
        :confirm-loading="preparing"
        @ok="handlePrepareUpgrade"
      >
        <Alert
          type="warning"
          show-icon
          class="mb-4"
          :message="$t('devops.versionlog.prepareUpgradeDesc')"
        />
        <Form layout="vertical">
          <FormItem :label="$t('devops.versionlog.prepareUpgradeMessage')">
            <Input.TextArea v-model:value="prepareForm.message" :rows="2" />
          </FormItem>
          <FormItem
            :label="$t('devops.versionlog.prepareUpgradeRemark')"
            class="!mb-0"
          >
            <Input
              v-model:value="prepareForm.remark"
              :placeholder="
                $t('devops.versionlog.prepareUpgradeRemarkPlaceholder')
              "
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
