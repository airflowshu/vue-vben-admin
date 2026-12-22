<script lang="ts" setup>
import type { VbenFormSchema } from '@vben/common-ui';

import type {
  SmsConfig,
  SmsConfigTestResult,
  SmsSupplierMeta,
} from '../../../../api/sms';

import { computed, nextTick, reactive, ref, watch } from 'vue';

import { useVbenDrawer, useVbenForm, z } from '@vben/common-ui';
import { $t } from '@vben/locales';

import {
  Form as AForm,
  FormItem as AFormItem,
  Alert,
  Button,
  Collapse,
  CollapsePanel,
  Input,
  InputNumber,
  message,
  Select,
  Tag,
  Textarea,
} from 'ant-design-vue';

import {
  createSmsConfig,
  testSmsDraftConfig,
  updateSmsConfig,
} from '../../../../api/sms';
import { getSmsSupplierPreset, getSupplierDisplayLabel } from '../constants';

interface Props {
  defaultSupplierType?: string;
  initialConfig?: null | SmsConfig;
  open?: boolean;
  supplierCatalog?: SmsSupplierMeta[];
}

defineOptions({ name: 'CreateSmsConfigModal' });

const props = withDefaults(defineProps<Props>(), {
  defaultSupplierType: '',
  initialConfig: null,
  open: false,
  supplierCatalog: () => [],
});

const emit = defineEmits<{
  success: [];
  'update:open': [open: boolean];
}>();

const LAST_TEST_PHONE_KEY = 'flexboot4:sms:last-test-phone';

const loading = ref(false);
const draftTesting = ref(false);
const showDraftTest = ref(false);
const draftTestPhone = ref('');
const draftTestTemplateId = ref('');
const draftTestParams = ref('{"code":"1234"}');
const draftTestResult = ref<null | SmsConfigTestResult>(null);

const selectedSupplier = ref('');
const extFieldValues = reactive<Record<string, any>>({});
const advancedExtJson = ref('');

const isEditMode = computed(() => Boolean(props.initialConfig?.id));
const isSupplierLocked = computed(
  () => isEditMode.value || Boolean(props.defaultSupplierType),
);

const effectiveSupplierType = computed(() =>
  (
    props.initialConfig?.supplierType ||
    props.defaultSupplierType ||
    selectedSupplier.value ||
    ''
  )
    .trim()
    .toLowerCase(),
);

const currentSupplier = computed(() =>
  getSmsSupplierPreset(effectiveSupplierType.value),
);

const currentCatalogMeta = computed(() =>
  props.supplierCatalog.find(
    (item) =>
      item.supplierType.toLowerCase() === effectiveSupplierType.value &&
      item.available,
  ),
);

const availableSupplierOptions = computed(() =>
  props.supplierCatalog
    .filter((item) => item.available)
    .map((item) => ({
      label: `${getSupplierDisplayLabel(item.supplierType)} (${item.supplierType})`,
      value: item.supplierType,
    })),
);

const extParamsExample = '{"regionId":"cn-hangzhou"}';

const drawerTitle = computed(() => {
  if (currentSupplier.value) {
    return isEditMode.value
      ? $t('sms.config.editSupplierTitle', {
          supplier: currentSupplier.value.label,
        })
      : $t('sms.config.createSupplierTitle', {
          supplier: currentSupplier.value.label,
        });
  }
  return isEditMode.value
    ? $t('sms.config.editTitle')
    : $t('sms.config.createTitle');
});

const [Form, formApi] = useVbenForm(
  reactive({
    showDefaultActions: false,
    commonConfig: {
      componentProps: {
        class: 'w-full',
      },
      labelClass: 'w-1/4',
    },
    layout: 'horizontal' as const,
    schema: computed<VbenFormSchema[]>(() => {
      const supplier = currentSupplier.value;
      const secretPlaceholder =
        isEditMode.value && props.initialConfig?.secretConfigured
          ? $t('sms.config.secretKeepTip')
          : $t('ui.formRules.required', [$t('sms.config.accessKeySecret')]);

      return [
        ...(isSupplierLocked.value
          ? [
              {
                component: 'Input',
                fieldName: 'supplierLabel',
                label: $t('sms.config.supplierType'),
                componentProps: {
                  disabled: true,
                  placeholder:
                    supplier?.label ??
                    $t('sms.config.selectSupplierPlaceholder'),
                },
              } as VbenFormSchema,
            ]
          : [
              {
                component: 'Select',
                fieldName: 'supplierTypeSelect',
                label: $t('sms.config.supplierType'),
                rules: 'required',
                componentProps: {
                  allowClear: false,
                  onChange: (val: string) => {
                    selectedSupplier.value = val || '';
                    resetExtFieldValues();
                    draftTestParams.value =
                      getSmsSupplierPreset(val)?.testParamsSample ??
                      '{"code":"1234"}';
                  },
                  options: availableSupplierOptions.value,
                  placeholder: $t('sms.config.selectSupplierPlaceholder'),
                  showSearch: true,
                },
              } as VbenFormSchema,
            ]),
        {
          component: 'Input',
          fieldName: 'configName',
          label: $t('sms.config.configName'),
          rules: z
            .string()
            .min(1, $t('ui.formRules.required', [$t('sms.config.configName')]))
            .max(
              50,
              $t('ui.formRules.maxLength', [$t('sms.config.configName'), 50]),
            ),
          componentProps: {
            placeholder: supplier
              ? $t('sms.config.configNameExampleWithSupplier', {
                  supplier: supplier.label,
                })
              : $t('sms.config.configNameExampleDefault'),
          },
        },
        {
          component: 'Input',
          fieldName: 'accessKeyId',
          label: $t('sms.config.accessKeyId'),
          rules: z
            .string()
            .max(100, $t('sms.config.maxChars', { max: 100 }))
            .optional(),
          componentProps: {
            placeholder: $t('ui.formRules.required', [
              $t('sms.config.accessKeyId'),
            ]),
          },
        },
        {
          component: 'InputPassword',
          fieldName: 'accessKeySecret',
          label: $t('sms.config.accessKeySecret'),
          rules: z
            .string()
            .max(200, $t('sms.config.maxChars', { max: 200 }))
            .optional(),
          componentProps: {
            placeholder: secretPlaceholder,
          },
        },
        {
          component: 'Input',
          fieldName: 'signature',
          label: $t('sms.config.signature'),
          rules: z
            .string()
            .max(
              50,
              $t('ui.formRules.maxLength', [$t('sms.config.signature'), 50]),
            )
            .optional(),
          componentProps: {
            placeholder: $t('sms.config.signaturePlaceholder'),
          },
        },
        {
          component: 'Input',
          fieldName: 'templateId',
          label: $t('sms.config.templateId'),
          rules: z
            .string()
            .max(100, $t('sms.config.maxChars', { max: 100 }))
            .optional(),
          componentProps: {
            placeholder: $t('ui.formRules.required', [
              $t('sms.config.templateId'),
            ]),
          },
        },
        {
          component: 'Input',
          fieldName: 'sdkAppId',
          label: $t('sms.config.sdkAppId'),
          rules: z
            .string()
            .max(100, $t('sms.config.maxChars', { max: 100 }))
            .optional(),
          componentProps: {
            placeholder:
              effectiveSupplierType.value === 'tencent'
                ? $t('sms.config.sdkAppIdTencentPlaceholder')
                : $t('sms.config.sdkAppIdPlaceholder'),
          },
        },
        {
          component: 'InputNumber',
          fieldName: 'weight',
          label: $t('sms.config.weight'),
          rules: 'required',
          componentProps: {
            min: 1,
            max: 100,
            placeholder: $t('sms.config.weightPlaceholder'),
          },
        },
        {
          component: 'RadioGroup',
          fieldName: 'isDefault',
          label: $t('sms.config.isDefault'),
          defaultValue: 0,
          componentProps: {
            options: [
              { label: $t('common.yes'), value: 1 },
              { label: $t('common.no'), value: 0 },
            ],
          },
        },
        {
          component: 'RadioGroup',
          fieldName: 'status',
          label: $t('sms.config.status'),
          defaultValue: 1,
          componentProps: {
            options: [
              { label: $t('sms.config.enableOption'), value: 1 },
              { label: $t('sms.config.disableOption'), value: 0 },
            ],
          },
        },
        {
          component: 'Textarea',
          fieldName: 'remark',
          label: $t('sms.config.remark'),
          componentProps: {
            rows: 2,
            maxlength: 200,
            showCount: true,
            placeholder: $t('sms.config.remarkPlaceholder'),
          },
        },
      ];
    }),
    wrapperClass: 'grid-cols-1',
  }),
);

function resetExtFieldValues() {
  for (const key of Object.keys(extFieldValues)) {
    Reflect.deleteProperty(extFieldValues, key);
  }
}

function isNumericField(javaType: string) {
  return ['int', 'Integer', 'Long', 'long'].includes(javaType);
}

function isBooleanField(javaType: string) {
  return ['Boolean', 'boolean'].includes(javaType);
}

function getSavedTestPhone() {
  try {
    return window.localStorage.getItem(LAST_TEST_PHONE_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveTestPhone(phone: string) {
  try {
    if (phone.trim()) {
      window.localStorage.setItem(LAST_TEST_PHONE_KEY, phone.trim());
    }
  } catch {
    // ignore
  }
}

function syncExtParamsFromConfig() {
  resetExtFieldValues();
  const rawExt = props.initialConfig?.extParams;
  if (!rawExt || typeof rawExt !== 'object') {
    advancedExtJson.value = '';
    return;
  }

  const knownFieldNames = new Set(
    (currentCatalogMeta.value?.extFields ?? []).map((f) => f.name),
  );
  const extraOnly: Record<string, any> = {};

  for (const [key, value] of Object.entries(rawExt)) {
    if (value === null || value === undefined) continue;
    if (knownFieldNames.has(key)) {
      extFieldValues[key] = typeof value === 'boolean' ? String(value) : value;
    } else {
      extraOnly[key] = value;
    }
  }
  advancedExtJson.value =
    Object.keys(extraOnly).length > 0 ? JSON.stringify(extraOnly, null, 2) : '';
}

function buildMergedExtParams(): null | Record<string, any> {
  const merged: Record<string, any> = {};
  const rawAdv = advancedExtJson.value.trim();
  if (rawAdv) {
    let parsed: any;
    try {
      parsed = JSON.parse(rawAdv);
    } catch {
      throw new Error($t('sms.config.invalidExtParamsJson'));
    }
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') {
      throw new Error($t('sms.config.invalidExtParamsJson'));
    }
    for (const [key, value] of Object.entries(parsed)) {
      if (
        key.trim() &&
        value !== null &&
        value !== undefined &&
        !(typeof value === 'string' && !value.trim())
      ) {
        merged[key.trim()] = value;
      }
    }
  }

  for (const field of currentCatalogMeta.value?.extFields ?? []) {
    const val = extFieldValues[field.name];
    if (val === null || val === undefined) continue;
    if (typeof val === 'string' && !val.trim()) continue;
    if (isBooleanField(field.javaType)) {
      merged[field.name] = val === true || val === 'true';
    } else {
      merged[field.name] = typeof val === 'string' ? val.trim() : val;
    }
  }

  return Object.keys(merged).length > 0 ? merged : null;
}

async function applyFormValuesFromProps() {
  selectedSupplier.value =
    props.initialConfig?.supplierType || props.defaultSupplierType || '';
  const supplier = currentSupplier.value;
  const current = props.initialConfig;

  await formApi.setValues({
    accessKeyId: current?.accessKeyId ?? '',
    accessKeySecret: '',
    configName:
      current?.configName ??
      (supplier
        ? $t('sms.config.defaultConfigName', { supplier: supplier.label })
        : ''),
    isDefault: current?.isDefault ?? 0,
    remark: current?.remark ?? '',
    sdkAppId: current?.sdkAppId ?? '',
    signature: current?.signature ?? '',
    status: current?.status ?? 1,
    supplierLabel: supplier?.label ?? '',
    supplierTypeSelect: selectedSupplier.value || undefined,
    templateId: current?.templateId ?? '',
    weight: current?.weight ?? 1,
  });

  syncExtParamsFromConfig();
  draftTestPhone.value = getSavedTestPhone();
  draftTestTemplateId.value = current?.templateId ?? '';
  draftTestParams.value = supplier?.testParamsSample ?? '{"code":"1234"}';
  draftTestResult.value = null;
}

async function handleTestDraft() {
  const supplierType = effectiveSupplierType.value;
  if (!supplierType) {
    message.warning($t('sms.config.selectSupplierRequired'));
    return;
  }
  if (!draftTestPhone.value.trim()) {
    message.warning($t('sms.config.testPhonePlaceholder'));
    return;
  }

  let extParams: null | Record<string, any>;
  try {
    extParams = buildMergedExtParams();
  } catch (error: any) {
    message.error(error?.message || $t('sms.config.invalidExtParamsJson'));
    return;
  }

  let templateParams: Record<string, string>;
  try {
    const raw = draftTestParams.value.trim();
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') {
      message.error($t('sms.config.templateParamsMustBeObject'));
      return;
    }
    templateParams = Object.fromEntries(
      Object.entries(parsed).map(([k, v]) => [k, String(v)]),
    );
  } catch {
    message.error($t('sms.config.templateParamsInvalidJson'));
    return;
  }

  try {
    draftTesting.value = true;
    await formApi.validate();
    const data = await formApi.getValues();
    saveTestPhone(draftTestPhone.value);

    const result = await testSmsDraftConfig({
      accessKeyId: data.accessKeyId,
      accessKeySecret: data.accessKeySecret || undefined,
      configName: data.configName,
      extParams,
      phone: draftTestPhone.value.trim(),
      sdkAppId: data.sdkAppId,
      signature: data.signature,
      sourceId: props.initialConfig?.id,
      supplierType,
      templateId: data.templateId,
      templateParams,
      testTemplateId: draftTestTemplateId.value.trim() || undefined,
    });
    draftTestResult.value = result;
    if (result.success) {
      message.success(result.message || $t('sms.config.testSendSuccess'));
    } else {
      message.warning(result.message || $t('sms.config.testSendFailed'));
    }
  } catch (error: any) {
    console.error(error);
    message.error(error?.message || $t('sms.config.testFailedRetry'));
  } finally {
    draftTesting.value = false;
  }
}

const [Drawer, drawerApi] = useVbenDrawer({
  onCancel() {
    drawerApi.close();
  },
  onConfirm: async () => {
    const supplierType = effectiveSupplierType.value;
    if (!supplierType) {
      message.warning($t('sms.config.openFromCardTip'));
      return;
    }

    let extParams: null | Record<string, any>;
    try {
      extParams = buildMergedExtParams();
    } catch (error: any) {
      message.error(error?.message || $t('sms.config.invalidExtParamsJson'));
      return;
    }

    try {
      loading.value = true;
      await formApi.validate();
      const data = await formApi.getValues();
      const supplierLabel =
        currentSupplier.value?.label || getSupplierDisplayLabel(supplierType);

      const secretValue =
        typeof data.accessKeySecret === 'string' && data.accessKeySecret.trim()
          ? data.accessKeySecret.trim()
          : undefined;

      const payload: Partial<SmsConfig> = {
        accessKeyId: data.accessKeyId,
        configName: data.configName,
        extParams,
        isDefault: data.isDefault,
        remark: data.remark,
        sdkAppId: data.sdkAppId,
        signature: data.signature,
        status: data.status ?? 1,
        supplierType,
        templateId: data.templateId,
        weight: data.weight,
      };
      if (secretValue !== undefined) {
        payload.accessKeySecret = secretValue;
      }

      if (isEditMode.value && props.initialConfig) {
        await updateSmsConfig(props.initialConfig.id, payload);
        message.success(
          $t('sms.config.updateSuccess', { supplier: supplierLabel }),
        );
      } else {
        await createSmsConfig(payload);
        message.success(
          $t('sms.config.createSuccess', { supplier: supplierLabel }),
        );
      }

      emit('success');
      await drawerApi.close();
    } catch (error: any) {
      console.error(error);
      message.error(
        error?.message ||
          (isEditMode.value
            ? $t('sms.config.updateFailed')
            : $t('sms.config.createFailed')),
      );
    } finally {
      loading.value = false;
    }
  },
  onOpenChange: async (open) => {
    emit('update:open', open);

    if (!open) {
      showDraftTest.value = false;
      draftTestResult.value = null;
      return;
    }

    showDraftTest.value = false;
    await formApi.resetForm();
    await nextTick();
    await applyFormValuesFromProps();
  },
});

watch(
  () => props.open,
  (open) => {
    if (open) {
      drawerApi.open();
      return;
    }
    drawerApi.close();
  },
  { immediate: true },
);

watch(
  () => [props.initialConfig, props.defaultSupplierType],
  async () => {
    if (!props.open) return;
    await nextTick();
    await applyFormValuesFromProps();
  },
);
</script>

<template>
  <Drawer :title="drawerTitle" :loading="loading">
    <div class="create-tip">
      <div class="tip-title">{{ $t('sms.config.singleSupplierTipTitle') }}</div>
      <div class="tip-description">
        {{ $t('sms.config.singleSupplierTipDesc') }}
      </div>
    </div>

    <Form />

    <div v-if="effectiveSupplierType" class="ext-section">
      <div class="section-header">
        <span class="section-title">{{
          $t('sms.config.extFieldsSection')
        }}</span>
        <Tag color="blue">{{ effectiveSupplierType }}</Tag>
      </div>

      <AForm
        v-if="currentCatalogMeta && currentCatalogMeta.extFields.length > 0"
        layout="vertical"
        size="small"
      >
        <div class="ext-grid">
          <AFormItem
            v-for="field in currentCatalogMeta.extFields"
            :key="field.name"
            :label="field.name"
          >
            <InputNumber
              v-if="isNumericField(field.javaType)"
              v-model:value="extFieldValues[field.name]"
              :placeholder="
                field.defaultValue !== null && field.defaultValue !== undefined
                  ? String(field.defaultValue)
                  : field.name
              "
              class="w-full"
            />
            <Select
              v-else-if="isBooleanField(field.javaType)"
              v-model:value="extFieldValues[field.name]"
              allow-clear
              :options="[
                { label: 'true', value: 'true' },
                { label: 'false', value: 'false' },
              ]"
              :placeholder="
                field.defaultValue !== null && field.defaultValue !== undefined
                  ? String(field.defaultValue)
                  : field.name
              "
            />
            <Input
              v-else
              v-model:value="extFieldValues[field.name]"
              allow-clear
              :placeholder="
                field.defaultValue !== null && field.defaultValue !== undefined
                  ? String(field.defaultValue)
                  : field.name
              "
            />
          </AFormItem>
        </div>
      </AForm>
      <p v-else class="ext-empty">{{ $t('sms.config.extFieldsEmpty') }}</p>

      <Collapse ghost size="small" class="mt-2">
        <CollapsePanel
          key="advanced"
          :header="$t('sms.config.advancedExtParams')"
        >
          <Textarea
            v-model:value="advancedExtJson"
            :rows="3"
            :placeholder="
              $t('sms.config.extParamsPlaceholder', {
                example: extParamsExample,
              })
            "
          />
        </CollapsePanel>
      </Collapse>
    </div>

    <div class="draft-test-box">
      <div class="draft-test-header">
        <div>
          <div class="section-title">{{ $t('sms.config.testBeforeSave') }}</div>
          <div class="draft-test-desc">
            {{ $t('sms.config.testBeforeSaveDesc') }}
          </div>
        </div>
        <Button size="small" @click="showDraftTest = !showDraftTest">
          {{ $t('sms.config.testBeforeSave') }}
        </Button>
      </div>

      <div v-if="showDraftTest" class="draft-test-body">
        <AForm layout="vertical" size="small">
          <div class="ext-grid">
            <AFormItem :label="$t('sms.config.testPhone')" required>
              <Input
                v-model:value="draftTestPhone"
                :placeholder="$t('sms.config.testPhonePlaceholder')"
              />
            </AFormItem>
            <AFormItem :label="$t('sms.config.templateId')">
              <Input
                v-model:value="draftTestTemplateId"
                :placeholder="$t('sms.config.testTemplateIdPlaceholder')"
              />
            </AFormItem>
          </div>
          <AFormItem :label="$t('sms.config.templateParams')">
            <Textarea v-model:value="draftTestParams" :rows="2" />
          </AFormItem>
        </AForm>

        <div class="flex justify-end">
          <Button
            type="primary"
            size="small"
            :loading="draftTesting"
            @click="handleTestDraft"
          >
            {{ $t('sms.config.sendTestNow') }}
          </Button>
        </div>

        <Alert
          v-if="draftTestResult"
          class="mt-3"
          show-icon
          :type="draftTestResult.success ? 'success' : 'error'"
          :message="
            draftTestResult.success
              ? $t('sms.config.testSendSuccess')
              : $t('sms.config.testSendFailed')
          "
        >
          <template #description>
            <div class="flex flex-wrap gap-2 mb-1">
              <Tag v-if="draftTestResult.responseCode" color="blue">
                {{ $t('sms.config.responseCode') }}:
                {{ draftTestResult.responseCode }}
              </Tag>
              <Tag v-if="draftTestResult.durationMs !== undefined">
                {{
                  $t('sms.config.durationMs', {
                    ms: draftTestResult.durationMs,
                  })
                }}
              </Tag>
            </div>
            <div class="text-xs break-all">{{ draftTestResult.message }}</div>
          </template>
        </Alert>
      </div>
    </div>
  </Drawer>
</template>

<style scoped lang="scss">
.create-tip {
  padding: 14px 16px;
  margin-bottom: 16px;
  background: rgb(22 119 255 / 6%);
  border: 1px solid rgb(22 119 255 / 16%);
  border-radius: 14px;
}

.tip-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.tip-description {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.ext-section,
.draft-test-box {
  padding: 14px 16px;
  margin-top: 14px;
  background: rgb(148 163 184 / 5%);
  border: 1px solid rgb(148 163 184 / 18%);
  border-radius: 14px;
}

.section-header,
.draft-test-header {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.section-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.draft-test-desc,
.ext-empty {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.ext-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 12px;
}

.draft-test-body {
  padding-top: 10px;
  margin-top: 8px;
  border-top: 1px dashed rgb(148 163 184 / 22%);
}
</style>
