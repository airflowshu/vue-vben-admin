<script lang="ts" setup>
import type { VbenFormSchema } from '@vben/common-ui';

import type { SmsConfig } from '../../../../api/sms';

import { computed, nextTick, reactive, ref, watch } from 'vue';

import { useVbenDrawer, useVbenForm, z } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { message } from 'ant-design-vue';

import { createSmsConfig, updateSmsConfig } from '../../../../api/sms';
import { getSmsSupplierPreset } from '../constants';

interface Props {
  defaultSupplierType?: string;
  initialConfig?: null | SmsConfig;
  open?: boolean;
}

defineOptions({ name: 'CreateSmsConfigModal' });

const props = withDefaults(defineProps<Props>(), {
  defaultSupplierType: '',
  initialConfig: null,
  open: false,
});

const emit = defineEmits<{
  success: [];
  'update:open': [open: boolean];
}>();

const loading = ref(false);

const currentSupplier = computed(() =>
  getSmsSupplierPreset(props.defaultSupplierType),
);

const isEditMode = computed(() => Boolean(props.initialConfig?.id));

const extParamsExample = '{"region":"cn-hangzhou"}';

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
      return [
        {
          component: 'Input',
          fieldName: 'supplierLabel',
          label: $t('sms.config.supplierType'),
          componentProps: {
            disabled: true,
            placeholder:
              supplier?.label ?? $t('sms.config.selectSupplierPlaceholder'),
          },
        },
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
            placeholder: $t('ui.formRules.required', [
              $t('sms.config.accessKeySecret'),
            ]),
          },
        },
        {
          component: 'Input',
          fieldName: 'signature',
          label: $t('sms.config.signature'),
          rules: z
            .string()
            .max(
              20,
              $t('ui.formRules.maxLength', [$t('sms.config.signature'), 20]),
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
            .max(50, $t('sms.config.maxChars', { max: 50 }))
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
            .max(50, $t('sms.config.maxChars', { max: 50 }))
            .optional(),
          componentProps: {
            placeholder:
              supplier?.supplierType === 'tencent'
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
          defaultValue: 0,
          componentProps: {
            options: [
              { label: $t('sms.config.enableOption'), value: 1 },
              { label: $t('sms.config.disableOption'), value: 0 },
            ],
          },
        },
        {
          component: 'Textarea',
          fieldName: 'extParams',
          label: $t('sms.config.extParams'),
          componentProps: {
            rows: 3,
            placeholder: $t('sms.config.extParamsPlaceholder', {
              example: extParamsExample,
            }),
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

async function applyFormValuesFromProps() {
  const supplier = currentSupplier.value;
  const current = props.initialConfig;

  await formApi.setValues({
    accessKeyId: current?.accessKeyId ?? '',
    accessKeySecret: current?.accessKeySecret ?? '',
    configName:
      current?.configName ??
      (supplier
        ? $t('sms.config.defaultConfigName', { supplier: supplier.label })
        : ''),
    extParams:
      current?.extParams && typeof current.extParams === 'object'
        ? JSON.stringify(current.extParams)
        : '',
    isDefault: current?.isDefault ?? 0,
    remark: current?.remark ?? '',
    sdkAppId: current?.sdkAppId ?? '',
    signature: current?.signature ?? '',
    status: current?.status ?? 0,
    supplierLabel: supplier?.label ?? '',
    templateId: current?.templateId ?? '',
    weight: current?.weight ?? 1,
  });
}

const [Drawer, drawerApi] = useVbenDrawer({
  onCancel() {
    drawerApi.close();
  },
  onConfirm: async () => {
    const supplier = currentSupplier.value;
    if (!supplier) {
      message.warning($t('sms.config.openFromCardTip'));
      return;
    }

    try {
      loading.value = true;
      await formApi.validate();
      const data = await formApi.getValues();

      const rawExtParams =
        typeof data.extParams === 'string' ? data.extParams.trim() : '';
      let extParams: null | Record<string, any> = null;
      if (rawExtParams) {
        try {
          extParams = JSON.parse(rawExtParams);
        } catch {
          message.error($t('sms.config.invalidExtParamsJson'));
          return;
        }
      }

      const payload: Partial<SmsConfig> = {
        accessKeyId: data.accessKeyId,
        accessKeySecret: data.accessKeySecret,
        configName: data.configName,
        extParams: extParams || null,
        isDefault: data.isDefault,
        remark: data.remark,
        sdkAppId: data.sdkAppId,
        signature: data.signature,
        status: data.status ?? 0,
        supplierType: supplier.supplierType,
        templateId: data.templateId,
        weight: data.weight,
      };

      if (isEditMode.value && props.initialConfig) {
        await updateSmsConfig(props.initialConfig.id, {
          ...props.initialConfig,
          ...payload,
        });
        message.success(
          $t('sms.config.updateSuccess', { supplier: supplier.label }),
        );
      } else {
        await createSmsConfig(payload);
        message.success(
          $t('sms.config.createSuccess', { supplier: supplier.label }),
        );
      }

      emit('success');
      await drawerApi.close();
    } catch (error) {
      console.error(error);
      message.error(
        isEditMode.value
          ? $t('sms.config.updateFailed')
          : $t('sms.config.createFailed'),
      );
    } finally {
      loading.value = false;
    }
  },
  onOpenChange: async (open) => {
    emit('update:open', open);

    if (!open) {
      return;
    }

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
  () => props.initialConfig,
  async () => {
    if (!props.open) return;
    await nextTick();
    await applyFormValuesFromProps();
  },
);

watch(
  () => props.defaultSupplierType,
  async () => {
    if (!props.open) return;
    await nextTick();
    await applyFormValuesFromProps();
  },
);

watch(
  () => currentSupplier.value?.label,
  (label) => {
    if (!props.open) return;
    void formApi.setFieldValue('supplierLabel', label ?? '');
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
</style>
