<script lang="ts" setup>
import type { VbenFormSchema } from '@vben/common-ui';

import type { SmsConfig, SmsConfigTestResult } from '../../../../api/sms';

import { computed, nextTick, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { useVbenDrawer, useVbenForm, z } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { Alert, Button, message, Tag } from 'ant-design-vue';

import { testSmsConfig } from '../../../../api/sms';
import { getSmsSupplierPreset } from '../constants';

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

const LAST_TEST_PHONE_KEY = 'flexboot4:sms:last-test-phone';

const router = useRouter();
const loading = ref(false);
const testResult = ref<null | SmsConfigTestResult>(null);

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
          placeholder:
            getSmsSupplierPreset(props.config?.supplierType)
              ?.testParamsSample ?? '{"code":"1234"}',
        },
      },
    ]),
    wrapperClass: 'grid-cols-1',
  }),
);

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
    // ignore storage failures
  }
}

async function applyFormValuesFromConfig() {
  const sample =
    getSmsSupplierPreset(props.config?.supplierType)?.testParamsSample ??
    '{"code":"1234"}';
  await formApi.setValues({
    phone: getSavedTestPhone(),
    templateId: props.config?.templateId ?? '',
    templateParams: sample,
  });
}

async function handleGoLogs() {
  await drawerApi.close();
  void router.push('/sms/log');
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

      saveTestPhone(String(data.phone || ''));

      const result = await testSmsConfig(props.config.id, {
        phone: data.phone,
        templateId: data.templateId,
        templateParams,
      });
      testResult.value = result;
      emit('success');

      if (result.success) {
        message.success(result.message || $t('sms.config.testSendSuccess'));
      } else {
        message.warning(result.message || $t('sms.config.testSendFailed'));
      }
    } catch (error: any) {
      console.error(error);
      const errMsg = error?.message || $t('sms.config.testFailedRetry');
      message.error(errMsg);
    } finally {
      loading.value = false;
    }
  },
  onOpenChange: async (open) => {
    emit('update:open', open);

    if (!open) {
      testResult.value = null;
      return;
    }

    testResult.value = null;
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
    testResult.value = null;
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

    <div v-if="testResult" class="result-card">
      <Alert
        :type="testResult.success ? 'success' : 'error'"
        :message="
          testResult.success
            ? $t('sms.config.testSendSuccess')
            : $t('sms.config.testSendFailed')
        "
        show-icon
      >
        <template #description>
          <div class="result-meta">
            <Tag :color="testResult.success ? 'green' : 'red'">
              {{ testResult.testStatus }}
            </Tag>
            <Tag v-if="testResult.responseCode" color="blue">
              {{ $t('sms.config.responseCode') }}: {{ testResult.responseCode }}
            </Tag>
            <Tag v-if="testResult.durationMs !== undefined">
              {{ $t('sms.config.durationMs', { ms: testResult.durationMs }) }}
            </Tag>
          </div>
          <p class="result-message">{{ testResult.message }}</p>
          <div class="result-actions">
            <Button size="small" type="link" class="px-0" @click="handleGoLogs">
              {{ $t('sms.config.viewSendLogs') }}
            </Button>
          </div>
        </template>
      </Alert>
    </div>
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

.result-card {
  margin-top: 16px;
}

.result-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}

.result-message {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  word-break: break-all;
}

.result-actions {
  margin-top: 6px;
}
</style>
