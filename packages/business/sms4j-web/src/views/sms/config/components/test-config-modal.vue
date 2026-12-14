<script lang="ts" setup>
import type { VbenFormSchema } from '@vben/common-ui';

import type { SmsConfig } from '../../../../api/sms';

import { computed, nextTick, reactive, ref, watch } from 'vue';

import { useVbenDrawer, useVbenForm, z } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { message } from 'ant-design-vue';

import { testSmsConfig } from '../../../../api/sms';

interface Props {
  config?: null | SmsConfig;
  open?: boolean;
}

defineOptions({ name: 'TestSmsConfigModal' });

const props = withDefaults(defineProps<Props>(), {
  config: null,
  open: false,
});

const emit = defineEmits<{
  success: [];
  'update:open': [open: boolean];
}>();

const loading = ref(false);

const drawerTitle = computed(() =>
  props.config?.configName
    ? $t('sms.config.testNamedTitle', { name: props.config.configName })
    : $t('sms.config.testTitle'),
);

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
    schema: computed<VbenFormSchema[]>(() => [
      {
        component: 'Input',
        fieldName: 'phone',
        label: $t('sms.config.testPhone'),
        rules: z
          .string()
          .min(1, $t('ui.formRules.required', [$t('sms.config.testPhone')]))
          .max(
            30,
            $t('ui.formRules.maxLength', [$t('sms.config.testPhone'), 30]),
          ),
        componentProps: {
          placeholder: $t('sms.config.testPhonePlaceholder'),
        },
      },
      {
        component: 'Input',
        fieldName: 'templateId',
        label: $t('sms.config.templateId'),
        rules: z
          .string()
          .max(
            100,
            $t('ui.formRules.maxLength', [$t('sms.config.templateId'), 100]),
          )
          .optional(),
        componentProps: {
          placeholder: $t('sms.config.testTemplateIdPlaceholder'),
        },
      },
      {
        component: 'Textarea',
        fieldName: 'templateParams',
        label: $t('sms.config.templateParams'),
        rules: z.string().min(1, $t('sms.config.templateParamsRequired')),
        componentProps: {
          rows: 4,
          placeholder: '{"1":"1234","2":"5"}',
        },
      },
    ]),
    wrapperClass: 'grid-cols-1',
  }),
);

async function applyFormValuesFromConfig() {
  await formApi.setValues({
    phone: '',
    templateId: props.config?.templateId ?? '',
    templateParams: '{"1":"1234","2":"5"}',
  });
}

const [Drawer, drawerApi] = useVbenDrawer({
  onCancel() {
    drawerApi.close();
  },
  onConfirm: async () => {
    if (!props.config?.id) {
      message.warning($t('sms.config.testFromCardTip'));
      return;
    }

    try {
      loading.value = true;
      await formApi.validate();
      const data = await formApi.getValues();
      const rawTemplateParams =
        typeof data.templateParams === 'string'
          ? data.templateParams.trim()
          : '';
      let templateParams: Record<string, string> = {};
      try {
        const parsed = rawTemplateParams ? JSON.parse(rawTemplateParams) : {};
        if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') {
          message.error($t('sms.config.templateParamsMustBeObject'));
          return;
        }
        templateParams = Object.fromEntries(
          Object.entries(parsed).map(([key, value]) => [key, String(value)]),
        );
      } catch {
        message.error($t('sms.config.templateParamsInvalidJson'));
        return;
      }

      const result = await testSmsConfig(props.config.id, {
        phone: data.phone,
        templateId: data.templateId,
        templateParams,
      });

      if (result.success) {
        message.success(result.message || $t('sms.config.testSendSuccess'));
        emit('success');
        await drawerApi.close();
        return;
      }

      message.warning(result.message || $t('sms.config.testSendFailed'));
      emit('success');
    } catch (error) {
      console.error(error);
      message.error($t('sms.config.testFailedRetry'));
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
    await applyFormValuesFromConfig();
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
  () => props.config,
  async () => {
    if (!props.open) return;
    await nextTick();
    await applyFormValuesFromConfig();
  },
);
</script>

<template>
  <Drawer :title="drawerTitle" :loading="loading">
    <div class="test-tip">
      <div class="tip-title">{{ $t('sms.config.realSendTipTitle') }}</div>
      <div class="tip-description">
        {{ $t('sms.config.realSendTipDesc') }}
      </div>
    </div>
    <Form />
  </Drawer>
</template>

<style scoped lang="scss">
.test-tip {
  padding: 14px 16px;
  margin-bottom: 16px;
  background: rgb(82 196 26 / 8%);
  border: 1px solid rgb(82 196 26 / 18%);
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
