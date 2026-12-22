<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';
import type { Dayjs } from 'dayjs';

import type { SmsBlacklist, SmsGuardConfig } from '../../../api/sms';

import { computed, onMounted, reactive, ref, watch } from 'vue';

import { AccessControl } from '@vben/access';
import { Page } from '@vben/common-ui';
import { $t, i18n } from '@vben/locales';

import {
  DeleteOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons-vue';
import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import {
  Form as AForm,
  FormItem as AFormItem,
  Button,
  Card,
  Checkbox,
  DatePicker,
  Input,
  InputNumber,
  message,
  Modal,
  Select,
  Switch,
  Tag,
  Tooltip,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import {
  createSmsBlacklist,
  deleteSmsBlacklist,
  getSmsBlacklistPage,
  getSmsGuardConfig,
  updateSmsBlacklist,
  updateSmsGuardConfig,
} from '../../../api/sms';

defineOptions({ name: 'SmsGuardPage' });

interface BizLimitRow {
  bizType: string;
  limit: number;
}

const policyLoading = ref(false);
const policySaving = ref(false);

const policyForm = reactive<SmsGuardConfig>({
  allowInternational: 0,
  enabled: 1,
  globalMinuteLimit: 200,
  ipDailyLimit: 100,
  ipHourlyLimit: 30,
  logRetentionDays: 180,
  phoneCooldownSeconds: 60,
  phoneDailyLimit: 10,
  phoneHourlyLimit: 5,
  remark: '',
  testDailyLimit: 30,
  testMinuteLimit: 3,
});

const bizLimitRows = ref<BizLimitRow[]>([]);

const blacklistFilter = reactive<{
  targetType?: string;
  targetValue: string;
}>({
  targetType: undefined,
  targetValue: '',
});

const blacklistModalOpen = ref(false);
const blacklistSubmitting = ref(false);
const editingBlacklistId = ref<null | string>(null);
const blacklistForm = reactive<{
  clearExpireTime: boolean;
  expireTime?: Dayjs;
  reason: string;
  remark: string;
  status: number;
  targetType: 'IP' | 'PHONE';
  targetValue: string;
}>({
  clearExpireTime: false,
  expireTime: undefined,
  reason: '',
  remark: '',
  status: 1,
  targetType: 'PHONE',
  targetValue: '',
});

const targetTypeOptions = computed(() => [
  { label: $t('sms.guard.targetTypes.PHONE'), value: 'PHONE' },
  { label: $t('sms.guard.targetTypes.IP'), value: 'IP' },
]);

async function fetchPolicyConfig() {
  policyLoading.value = true;
  try {
    const data = await getSmsGuardConfig();
    Object.assign(policyForm, data);
    const limits = data.bizDailyLimits ?? {};
    bizLimitRows.value = Object.entries(limits).map(([bizType, limit]) => ({
      bizType,
      limit: Number(limit),
    }));
  } catch (error) {
    console.error(error);
    message.error($t('sms.guard.policyLoadFailed'));
  } finally {
    policyLoading.value = false;
  }
}

function addBizLimitRow() {
  bizLimitRows.value.push({ bizType: '', limit: 10 });
}

function removeBizLimitRow(index: number) {
  bizLimitRows.value.splice(index, 1);
}

async function handleSavePolicy() {
  const bizDailyLimits: Record<string, number> = {};
  for (const row of bizLimitRows.value) {
    const code = row.bizType.trim().toUpperCase();
    if (!code) continue;
    bizDailyLimits[code] = Math.max(1, Number(row.limit) || 1);
  }

  policySaving.value = true;
  try {
    const updated = await updateSmsGuardConfig({
      allowInternational: policyForm.allowInternational,
      bizDailyLimits,
      enabled: policyForm.enabled,
      globalMinuteLimit: policyForm.globalMinuteLimit,
      ipDailyLimit: policyForm.ipDailyLimit,
      ipHourlyLimit: policyForm.ipHourlyLimit,
      logRetentionDays: policyForm.logRetentionDays,
      phoneCooldownSeconds: policyForm.phoneCooldownSeconds,
      phoneDailyLimit: policyForm.phoneDailyLimit,
      phoneHourlyLimit: policyForm.phoneHourlyLimit,
      remark: policyForm.remark,
      testDailyLimit: policyForm.testDailyLimit,
      testMinuteLimit: policyForm.testMinuteLimit,
    });
    Object.assign(policyForm, updated);
    message.success($t('sms.guard.policySaveSuccess'));
  } catch (error: any) {
    console.error(error);
    message.error(error?.message || $t('sms.config.saveFailedRetry'));
  } finally {
    policySaving.value = false;
  }
}

function createBlacklistColumns(): NonNullable<
  VxeGridProps<SmsBlacklist>['columns']
> {
  return [
    {
      field: 'targetType',
      title: $t('sms.guard.targetType'),
      width: 110,
      slots: { default: 'targetType' },
    },
    { field: 'targetValue', title: $t('sms.guard.targetValue'), minWidth: 160 },
    { field: 'reason', title: $t('sms.guard.reason'), minWidth: 180 },
    {
      field: 'expireTime',
      title: $t('sms.guard.expireTime'),
      width: 180,
      slots: { default: 'expireTime' },
    },
    {
      field: 'status',
      title: $t('sms.guard.status'),
      width: 100,
      slots: { default: 'status' },
    },
    { field: 'createTime', title: $t('sms.guard.createTime'), width: 170 },
    {
      field: 'action',
      title: $t('sms.log.action'),
      width: 150,
      fixed: 'right',
      slots: { default: 'action' },
    },
  ];
}

const gridOptions: VxeGridProps<SmsBlacklist> = {
  columns: createBlacklistColumns(),
  height: 400,
  pagerConfig: {
    enabled: true,
    pageSize: 10,
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }) => {
        const items: NonNullable<SearchRequest['items']> = [];
        if (blacklistFilter.targetType) {
          items.push({
            field: 'targetType',
            op: 'eq',
            val: blacklistFilter.targetType,
          });
        }
        if (blacklistFilter.targetValue.trim()) {
          items.push({
            field: 'targetValue',
            op: 'like',
            val: blacklistFilter.targetValue.trim(),
          });
        }
        const params: SearchRequest = {
          pageNumber: page.currentPage,
          pageSize: page.pageSize,
          logic: 'AND',
          items,
          orders: [{ column: 'createTime', asc: false }],
        };
        const resp = await getSmsBlacklistPage(params);
        return {
          items: resp.records ?? [],
          total: resp.totalRow ?? 0,
        };
      },
    },
  },
  stripe: true,
  toolbarConfig: {
    refresh: true,
    zoom: true,
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });

function handleSearchBlacklist() {
  void gridApi.reload();
}

function handleResetBlacklistFilter() {
  blacklistFilter.targetType = undefined;
  blacklistFilter.targetValue = '';
  void gridApi.reload();
}

function openCreateBlacklist() {
  editingBlacklistId.value = null;
  blacklistForm.targetType = 'PHONE';
  blacklistForm.targetValue = '';
  blacklistForm.reason = '';
  blacklistForm.expireTime = undefined;
  blacklistForm.clearExpireTime = false;
  blacklistForm.status = 1;
  blacklistForm.remark = '';
  blacklistModalOpen.value = true;
}

function openEditBlacklist(row: SmsBlacklist) {
  editingBlacklistId.value = row.id;
  blacklistForm.targetType = (row.targetType === 'IP' ? 'IP' : 'PHONE') as
    | 'IP'
    | 'PHONE';
  blacklistForm.targetValue = row.targetValue;
  blacklistForm.reason = row.reason ?? '';
  blacklistForm.expireTime = row.expireTime ? dayjs(row.expireTime) : undefined;
  blacklistForm.clearExpireTime = false;
  blacklistForm.status = row.status;
  blacklistForm.remark = row.remark ?? '';
  blacklistModalOpen.value = true;
}

async function handleSubmitBlacklist() {
  blacklistSubmitting.value = true;
  try {
    const expireStr = blacklistForm.expireTime
      ? blacklistForm.expireTime.format('YYYY-MM-DD HH:mm:ss')
      : null;
    await (editingBlacklistId.value
      ? updateSmsBlacklist(editingBlacklistId.value, {
          clearExpireTime: blacklistForm.clearExpireTime || !expireStr,
          expireTime: expireStr,
          reason: blacklistForm.reason,
          remark: blacklistForm.remark,
          status: blacklistForm.status,
        })
      : createSmsBlacklist({
          expireTime: expireStr,
          reason: blacklistForm.reason,
          remark: blacklistForm.remark,
          status: blacklistForm.status,
          targetType: blacklistForm.targetType,
          targetValue: blacklistForm.targetValue,
        }));
    blacklistModalOpen.value = false;
    message.success($t('common.saveSuccess'));
    void gridApi.reload();
  } catch (error: any) {
    console.error(error);
    message.error(error?.message || $t('sms.config.saveFailedRetry'));
  } finally {
    blacklistSubmitting.value = false;
  }
}

async function handleToggleBlacklistStatus(
  checked: boolean,
  row: SmsBlacklist,
) {
  const nextStatus = checked ? 1 : 0;
  await updateSmsBlacklist(row.id, { status: nextStatus });
  row.status = nextStatus;
  message.success($t('common.saveSuccess'));
}

function handleDeleteBlacklist(row: SmsBlacklist) {
  Modal.confirm({
    title: $t('sms.guard.blacklistDeleteAction'),
    content: $t('sms.guard.blacklistDeleteConfirm', {
      value: row.targetValue,
    }),
    okButtonProps: { danger: true },
    onOk: async () => {
      await deleteSmsBlacklist(row.id);
      message.success($t('sms.config.deleteSuccess'));
      void gridApi.reload();
    },
  });
}

watch(
  () => i18n.global.locale.value,
  () => {
    gridApi.setGridOptions({ columns: createBlacklistColumns() });
  },
);

onMounted(() => {
  void fetchPolicyConfig();
});
</script>

<template>
  <Page class="sms-guard-page">
    <Card :loading="policyLoading" size="small" class="guard-card mb-4">
      <template #title>
        <div class="card-title-row">
          <span>{{ $t('sms.guard.configSectionTitle') }}</span>
          <Tag :color="policyForm.enabled === 1 ? 'success' : 'default'">
            {{
              policyForm.enabled === 1
                ? $t('sms.config.enableOption')
                : $t('sms.config.disableOption')
            }}
          </Tag>
        </div>
      </template>
      <template #extra>
        <AccessControl type="code" :codes="['sms4j:guard:edit']">
          <Button
            type="primary"
            size="small"
            :loading="policySaving"
            @click="handleSavePolicy"
          >
            {{ $t('sms.guard.savePolicy') }}
          </Button>
        </AccessControl>
      </template>

      <div class="policy-grid">
        <div class="policy-item">
          <span class="policy-label">{{ $t('sms.guard.enabled') }}</span>
          <div class="policy-control">
            <Switch
              :checked="policyForm.enabled === 1"
              @change="(checked: any) => (policyForm.enabled = checked ? 1 : 0)"
            />
          </div>
        </div>

        <div class="policy-item">
          <span class="policy-label">
            <span>{{ $t('sms.guard.allowInternational') }}</span>
            <Tooltip :title="$t('sms.guard.allowInternationalDesc')">
              <QuestionCircleOutlined class="policy-help-icon" />
            </Tooltip>
          </span>
          <div class="policy-control">
            <Switch
              :checked="policyForm.allowInternational === 1"
              @change="
                (checked: any) =>
                  (policyForm.allowInternational = checked ? 1 : 0)
              "
            />
          </div>
        </div>

        <div class="policy-item">
          <span class="policy-label">
            {{ $t('sms.guard.phoneCooldownSeconds') }}
          </span>
          <div class="policy-control">
            <InputNumber
              v-model:value="policyForm.phoneCooldownSeconds"
              :min="1"
              size="small"
              class="policy-number-input"
            />
          </div>
        </div>

        <div class="policy-item">
          <span class="policy-label">
            {{ $t('sms.guard.logRetentionDays') }}
          </span>
          <div class="policy-control">
            <InputNumber
              v-model:value="policyForm.logRetentionDays"
              :min="7"
              :max="3650"
              size="small"
              class="policy-number-input"
            />
          </div>
        </div>

        <div class="policy-item">
          <span class="policy-label">
            {{ $t('sms.guard.phoneHourlyLimit') }}
          </span>
          <div class="policy-control">
            <InputNumber
              v-model:value="policyForm.phoneHourlyLimit"
              :min="1"
              size="small"
              class="policy-number-input"
            />
          </div>
        </div>

        <div class="policy-item">
          <span class="policy-label">
            {{ $t('sms.guard.phoneDailyLimit') }}
          </span>
          <div class="policy-control">
            <InputNumber
              v-model:value="policyForm.phoneDailyLimit"
              :min="1"
              size="small"
              class="policy-number-input"
            />
          </div>
        </div>

        <div class="policy-item">
          <span class="policy-label">{{ $t('sms.guard.ipHourlyLimit') }}</span>
          <div class="policy-control">
            <InputNumber
              v-model:value="policyForm.ipHourlyLimit"
              :min="1"
              size="small"
              class="policy-number-input"
            />
          </div>
        </div>

        <div class="policy-item">
          <span class="policy-label">{{ $t('sms.guard.ipDailyLimit') }}</span>
          <div class="policy-control">
            <InputNumber
              v-model:value="policyForm.ipDailyLimit"
              :min="1"
              size="small"
              class="policy-number-input"
            />
          </div>
        </div>

        <div class="policy-item">
          <span class="policy-label">
            {{ $t('sms.guard.globalMinuteLimit') }}
          </span>
          <div class="policy-control">
            <InputNumber
              v-model:value="policyForm.globalMinuteLimit"
              :min="1"
              size="small"
              class="policy-number-input"
            />
          </div>
        </div>

        <div class="policy-item">
          <span class="policy-label">
            {{ $t('sms.guard.testMinuteLimit') }}
          </span>
          <div class="policy-control">
            <InputNumber
              v-model:value="policyForm.testMinuteLimit"
              :min="1"
              size="small"
              class="policy-number-input"
            />
          </div>
        </div>

        <div class="policy-item">
          <span class="policy-label">{{ $t('sms.guard.testDailyLimit') }}</span>
          <div class="policy-control">
            <InputNumber
              v-model:value="policyForm.testDailyLimit"
              :min="1"
              size="small"
              class="policy-number-input"
            />
          </div>
        </div>

        <div class="policy-item policy-item--remark">
          <span class="policy-label">{{ $t('sms.guard.remark') }}</span>
          <Input
            v-model:value="policyForm.remark"
            size="small"
            class="policy-remark-input"
            :placeholder="$t('sms.config.remarkOptionalPlaceholder')"
          />
        </div>
      </div>

      <div class="policy-biz-row">
        <span class="policy-biz-label">
          <span>{{ $t('sms.guard.bizDailyLimits') }}</span>
          <Tooltip :title="$t('sms.guard.bizDailyLimitsDesc')">
            <QuestionCircleOutlined class="policy-help-icon" />
          </Tooltip>
        </span>

        <div class="policy-biz-list">
          <div
            v-for="(row, index) in bizLimitRows"
            :key="index"
            class="biz-limit-chip"
          >
            <Input
              v-model:value="row.bizType"
              size="small"
              class="biz-type-input"
              :placeholder="$t('sms.guard.bizTypePlaceholder')"
            />
            <InputNumber
              v-model:value="row.limit"
              size="small"
              :min="1"
              class="biz-limit-input"
            />
            <Button
              size="small"
              type="text"
              danger
              class="biz-delete-btn"
              @click="removeBizLimitRow(index)"
            >
              <template #icon>
                <DeleteOutlined />
              </template>
            </Button>
          </div>

          <Button size="small" type="dashed" @click="addBizLimitRow">
            <template #icon>
              <PlusOutlined />
            </template>
            {{ $t('sms.guard.bizDailyLimitsAdd') }}
          </Button>
        </div>
      </div>
    </Card>

    <Card size="small" class="guard-card">
      <div class="blacklist-filter-bar">
        <div class="filter-item">
          <span class="filter-label">{{ $t('sms.guard.targetType') }}</span>
          <Select
            v-model:value="blacklistFilter.targetType"
            class="filter-select"
            allow-clear
            :options="targetTypeOptions"
            :placeholder="$t('sms.guard.targetType')"
            @change="handleSearchBlacklist"
          />
        </div>

        <div class="filter-item">
          <span class="filter-label">{{ $t('sms.guard.targetValue') }}</span>
          <Input
            v-model:value="blacklistFilter.targetValue"
            class="filter-input"
            allow-clear
            :placeholder="$t('sms.guard.targetValuePlaceholder')"
            @press-enter="handleSearchBlacklist"
          />
        </div>

        <div class="filter-actions">
          <Button type="primary" @click="handleSearchBlacklist">
            <template #icon>
              <SearchOutlined />
            </template>
            {{ $t('common.search') }}
          </Button>
          <Button @click="handleResetBlacklistFilter">
            <template #icon>
              <ReloadOutlined />
            </template>
            {{ $t('common.reset') }}
          </Button>
        </div>
      </div>

      <Grid :table-title="$t('sms.guard.blacklistSectionTitle')">
        <template #toolbar-tools>
          <AccessControl type="code" :codes="['sms4j:blacklist:add']">
            <Button type="primary" @click="openCreateBlacklist">
              <template #icon>
                <PlusOutlined />
              </template>
              {{ $t('sms.guard.addBlacklist') }}
            </Button>
          </AccessControl>
        </template>

        <template #targetType="{ row }">
          <Tag :color="row.targetType === 'PHONE' ? 'blue' : 'purple'">
            {{
              row.targetType === 'PHONE'
                ? $t('sms.guard.targetTypes.PHONE')
                : $t('sms.guard.targetTypes.IP')
            }}
          </Tag>
        </template>

        <template #expireTime="{ row }">
          <span>{{ row.expireTime || $t('sms.guard.permanent') }}</span>
        </template>

        <template #status="{ row }">
          <AccessControl type="code" :codes="['sms4j:blacklist:edit']">
            <Switch
              :checked="row.status === 1"
              size="small"
              @change="
                (checked: any) =>
                  handleToggleBlacklistStatus(Boolean(checked), row)
              "
            />
          </AccessControl>
        </template>

        <template #action="{ row }">
          <div class="flex items-center gap-1">
            <AccessControl type="code" :codes="['sms4j:blacklist:edit']">
              <Button type="link" size="small" @click="openEditBlacklist(row)">
                {{ $t('common.edit') }}
              </Button>
            </AccessControl>
            <AccessControl type="code" :codes="['sms4j:blacklist:delete']">
              <Button
                type="link"
                size="small"
                danger
                @click="handleDeleteBlacklist(row)"
              >
                {{ $t('common.delete') }}
              </Button>
            </AccessControl>
          </div>
        </template>
      </Grid>
    </Card>

    <Modal
      v-model:open="blacklistModalOpen"
      :title="
        editingBlacklistId
          ? $t('sms.guard.editBlacklist')
          : $t('sms.guard.addBlacklist')
      "
      :confirm-loading="blacklistSubmitting"
      @ok="handleSubmitBlacklist"
    >
      <AForm layout="vertical" class="mt-3">
        <AFormItem :label="$t('sms.guard.targetType')">
          <Select
            v-model:value="blacklistForm.targetType"
            :disabled="Boolean(editingBlacklistId)"
            :options="targetTypeOptions"
          />
        </AFormItem>
        <AFormItem :label="$t('sms.guard.targetValue')" required>
          <Input
            v-model:value="blacklistForm.targetValue"
            :disabled="Boolean(editingBlacklistId)"
            :placeholder="$t('sms.guard.targetValuePlaceholder')"
          />
        </AFormItem>
        <AFormItem :label="$t('sms.guard.reason')">
          <Input
            v-model:value="blacklistForm.reason"
            :placeholder="$t('sms.guard.reasonPlaceholder')"
          />
        </AFormItem>
        <AFormItem :label="$t('sms.guard.expireTime')">
          <DatePicker
            v-model:value="blacklistForm.expireTime"
            show-time
            format="YYYY-MM-DD HH:mm:ss"
            class="w-full"
            :placeholder="$t('sms.guard.expireTimePlaceholder')"
          />
          <Checkbox
            v-if="editingBlacklistId"
            v-model:checked="blacklistForm.clearExpireTime"
            class="mt-2"
          >
            {{ $t('sms.guard.clearExpireTime') }}
          </Checkbox>
        </AFormItem>
        <AFormItem :label="$t('sms.guard.status')">
          <Switch
            :checked="blacklistForm.status === 1"
            @change="(checked: any) => (blacklistForm.status = checked ? 1 : 0)"
          />
        </AFormItem>
      </AForm>
    </Modal>
  </Page>
</template>

<style scoped lang="scss">
.sms-guard-page {
  --guard-item-bg: rgb(15 23 42 / 2.5%);
  --guard-item-border: rgb(148 163 184 / 20%);
  --guard-item-hover-border: rgb(22 119 255 / 38%);
  --guard-divider: rgb(148 163 184 / 16%);
}

:global(.dark .sms-guard-page) {
  --guard-item-bg: rgb(255 255 255 / 3.5%);
  --guard-item-border: rgb(148 163 184 / 18%);
  --guard-item-hover-border: rgb(64 150 255 / 45%);
  --guard-divider: rgb(148 163 184 / 16%);
}

.guard-card {
  border-radius: 10px;
}

.card-title-row {
  display: inline-flex;
  gap: 8px;
  align-items: center;
}

.policy-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px 12px;
}

.policy-item {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  min-height: 42px;
  padding: 6px 12px;
  background: var(--guard-item-bg);
  border: 1px solid var(--guard-item-border);
  border-radius: 8px;
  transition: border-color 0.2s ease;

  &:hover {
    border-color: var(--guard-item-hover-border);
  }
}

.policy-item--remark {
  justify-content: flex-start;
}

.policy-label {
  display: inline-flex;
  flex-shrink: 1;
  gap: 5px;
  align-items: center;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 13px;
  color: var(--text-primary);
  white-space: nowrap;
}

.policy-help-icon {
  flex-shrink: 0;
  font-size: 13px;
  color: var(--text-secondary);
  cursor: help;
}

.policy-control {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: flex-end;
}

.policy-number-input {
  width: 88px;
}

.policy-remark-input {
  flex: 1;
  width: auto !important;
  min-width: 0;
}

.policy-biz-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
  align-items: center;
  padding-top: 12px;
  margin-top: 12px;
  border-top: 1px solid var(--guard-divider);
}

.policy-biz-label {
  display: inline-flex;
  flex-shrink: 0;
  gap: 5px;
  align-items: center;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
}

.policy-biz-list {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.biz-limit-chip {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  padding: 3px 6px;
  background: var(--guard-item-bg);
  border: 1px solid var(--guard-item-border);
  border-radius: 6px;
}

.biz-type-input {
  width: 132px !important;
}

.biz-limit-input {
  width: 76px;
}

.biz-delete-btn {
  padding-inline: 4px;
}

.blacklist-filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;
  align-items: center;
  padding-bottom: 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--guard-divider);
}

.filter-item {
  display: inline-flex;
  flex-shrink: 0;
  gap: 8px;
  align-items: center;
}

.filter-label {
  font-size: 13px;
  color: var(--text-secondary);
  white-space: nowrap;
}

.filter-select {
  width: 140px;
}

.filter-input {
  width: 240px !important;
}

.filter-actions {
  display: inline-flex;
  flex-shrink: 0;
  gap: 8px;
  align-items: center;
}

@media (max-width: 1439px) {
  .policy-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 959px) {
  .policy-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 639px) {
  .policy-grid {
    grid-template-columns: 1fr;
  }

  .filter-item,
  .filter-select,
  .filter-input {
    width: 100% !important;
  }
}
</style>
