<script lang="ts" setup>
import type { SysConfig } from '@flexboot4/admin-web/api/devops/sysconfig';
import type { VbenFormProps } from '@flexboot4/web-kit/adapter/form';

import type { PropType } from 'vue';

import { computed, defineComponent, h, ref, watch } from 'vue';

import { useVbenDrawer, useVbenForm, z } from '@vben/common-ui';
import { $t, i18n } from '@vben/locales';

import { updateConfig } from '@flexboot4/admin-web/api/devops/sysconfig';
import { Button, message, Select, Space } from 'ant-design-vue';

import {
  formatStructuredConfigValue,
  getConfigTypeOptions,
  getConfigValueComponent,
  getConfigValueComponentProps,
  getConfigValueInvalidMessage,
  getConfigValueRules,
  isStructuredConfigValueType,
  normalizeConfigValueType,
  validateConfigValue,
} from './config-value';

interface Emits {
  (e: 'success'): void;
}

const emit = defineEmits<Emits>();

const loading = ref(false);
const currentConfigType = ref<string>('STRING');
const showStructuredValueTools = computed(() =>
  isStructuredConfigValueType(currentConfigType.value),
);

const detailData = computed<Partial<SysConfig>>(() => {
  return drawerApi.getData() || {};
});

// 根据配置类型更新配置值字段的校验规则
function updateValueRules(type: string) {
  const normalizedType = normalizeConfigValueType(type);
  currentConfigType.value = normalizedType;
  formApi.updateSchema([
    {
      component: getConfigValueComponent(normalizedType),
      fieldName: 'configValue',
      rules: getConfigValueRules(normalizedType, { required: false }),
      componentProps: getConfigValueComponentProps(normalizedType),
    },
  ]);
}

const ConfigTypeSelect = defineComponent({
  name: 'ConfigTypeSelect',
  props: {
    disabled: Boolean,
    options: {
      type: Array as PropType<Array<{ label: string; value: string }>>,
      default: () => getConfigTypeOptions(),
    },
    placeholder: {
      type: String,
      default: undefined,
    },
    value: {
      type: String,
      default: undefined,
    },
  },
  emits: ['change', 'update:value'],
  setup(props, { emit }) {
    return () =>
      h('div', { class: 'flex w-full items-center gap-2' }, [
        h(Select as any, {
          class: 'min-w-0 flex-1',
          disabled: props.disabled,
          options: props.options,
          placeholder: props.placeholder,
          value: props.value,
          onChange: (value: string) => emit('change', value),
          'onUpdate:value': (value: string) => emit('update:value', value),
        }),
        showStructuredValueTools.value
          ? h(Space, { size: 6 }, () =>
              [
                ['format', $t('devops.config.format')],
                ['compact', $t('devops.config.compact')],
                ['check', $t('devops.config.validate')],
              ].map(([action, label]) =>
                h(
                  Button,
                  {
                    size: 'small',
                    onClick: () =>
                      handleStructuredValueAction(
                        action as 'check' | 'compact' | 'format',
                      ),
                  },
                  () => label,
                ),
              ),
            )
          : null,
      ]);
  },
});

function createFormSchema(
  type = 'STRING',
): NonNullable<VbenFormProps['schema']> {
  const normalizedType = normalizeConfigValueType(type);
  return [
    {
      component: 'Input',
      fieldName: 'configKey',
      label: $t('devops.config.configKey'),
      rules: z
        .string()
        .min(1, $t('devops.config.configKeyRequired'))
        .max(
          100,
          $t('ui.formRules.maxLength', [$t('devops.config.configKey'), 100]),
        ),
      componentProps: {
        placeholder: $t('devops.config.configKeyPlaceholder'),
        disabled: true,
      },
    },
    {
      component: ConfigTypeSelect,
      fieldName: 'configType',
      label: $t('devops.config.configType'),
      modelPropName: 'value',
      rules: z.string().min(1, $t('devops.config.configTypeRequired')),
      componentProps: {
        placeholder: $t('devops.config.configTypeRequired'),
        options: getConfigTypeOptions(),
        onChange: (value: string) => updateValueRules(value),
      },
    },
    {
      component: getConfigValueComponent(normalizedType),
      fieldName: 'configValue',
      label: $t('devops.config.configValue'),
      rules: getConfigValueRules(normalizedType, { required: false }),
      componentProps: getConfigValueComponentProps(normalizedType),
    },
    {
      component: 'Input',
      fieldName: 'description',
      label: $t('devops.config.description'),
      componentProps: {
        placeholder: $t('devops.config.descriptionPlaceholder'),
      },
    },
    {
      component: 'RadioGroup',
      fieldName: 'status',
      label: $t('devops.config.status'),
      rules: z.union([z.literal(0), z.literal(1)]),
      componentProps: {
        options: [
          { value: 1, label: $t('common.enabled') },
          { value: 0, label: $t('common.disabled') },
        ],
      },
    },
    {
      component: 'Input',
      fieldName: 'remark',
      label: $t('devops.config.remark'),
      componentProps: {
        placeholder: $t('devops.config.remarkPlaceholder'),
      },
    },
  ];
}

const formOptions: VbenFormProps = {
  collapsed: false,
  showDefaultActions: false,
  schema: createFormSchema('STRING'),
  wrapperClass: 'grid-cols-1',
};

const [Form, formApi] = useVbenForm(formOptions);

watch(
  () => i18n.global.locale.value,
  () => {
    formApi.setState({ schema: createFormSchema(currentConfigType.value) });
  },
);

async function handleStructuredValueAction(
  action: 'check' | 'compact' | 'format',
) {
  const values = await formApi.getValues();
  const value = String(values.configValue ?? '');
  const result = formatStructuredConfigValue(
    value,
    currentConfigType.value,
    action === 'compact',
  );

  if (!result.success) {
    message.error(result.message);
    return;
  }

  if (action === 'check') {
    message.success($t('devops.config.formatValid'));
    return;
  }

  await formApi.setFieldValue('configValue', result.value);
  message.success(
    action === 'compact'
      ? $t('devops.config.compacted')
      : $t('devops.config.formatted'),
  );
}

const [Drawer, drawerApi] = useVbenDrawer<SysConfig>({
  connectedComponent: undefined,
  destroyOnClose: true,
  placement: 'right',
  onCancel() {
    drawerApi.close();
  },
  onConfirm: async () => {
    try {
      loading.value = true;
      const data = await formApi.getValues();

      // 手动校验配置值格式
      const isValid = validateConfigValue(data.configValue, data.configType, {
        required: false,
      });
      if (!isValid) {
        message.error(getConfigValueInvalidMessage(data.configType));
        return;
      }

      await formApi.validate();
      const row = detailData.value;
      if (row?.id) {
        await updateConfig(row.id, data);
        message.success($t('devops.config.updateSuccess'));
        await drawerApi.close();
        emit('success');
      }
    } catch (error) {
      console.error(error);
      message.error($t('devops.config.updateFailed'));
    } finally {
      loading.value = false;
    }
  },
  onOpenChange: async (open) => {
    if (open) {
      const data = detailData.value;
      if (data) {
        const normalizedType = normalizeConfigValueType(
          data.configType || 'STRING',
        );
        currentConfigType.value = normalizedType;
        formApi.setState({ schema: createFormSchema(normalizedType) });
        await formApi.setValues(data);
      }
    }
  },
});
</script>

<template>
  <Drawer :title="$t('devops.config.editTitle')" :loading="loading">
    <Form />
  </Drawer>
</template>
