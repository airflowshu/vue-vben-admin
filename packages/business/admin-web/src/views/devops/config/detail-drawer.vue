<script lang="ts" setup>
import type { VbenFormProps } from '@flexboot4/web-kit/adapter/form';

import type { SysConfig } from '../../../api/devops/sysconfig';

import { computed, watch } from 'vue';

import { useVbenDrawer, useVbenForm } from '@vben/common-ui';
import { $t, i18n } from '@vben/locales';

import { getConfigTypeOptions } from './config-value';

defineOptions({ name: 'DetailDrawer' });

function createFormSchema(): NonNullable<VbenFormProps['schema']> {
  return [
    {
      component: 'Input',
      fieldName: 'configKey',
      label: $t('devops.config.configKey'),
    },
    {
      component: 'Input',
      fieldName: 'configValue',
      label: $t('devops.config.configValue'),
    },
    {
      component: 'Select',
      fieldName: 'configType',
      label: $t('devops.config.configType'),
      componentProps: {
        options: getConfigTypeOptions(),
      },
    },
    {
      component: 'Input',
      fieldName: 'description',
      label: $t('devops.config.description'),
    },
    {
      component: 'RadioGroup',
      fieldName: 'status',
      label: $t('devops.config.status'),
      componentProps: {
        options: [
          { value: 1, label: $t('common.enabled') },
          { value: 0, label: $t('common.disabled') },
        ],
      },
    },
    {
      component: 'Input',
      fieldName: 'createTime',
      label: $t('devops.config.createTime'),
    },
    {
      component: 'Input',
      fieldName: 'lastModifyTime',
      label: $t('devops.config.updateTime'),
    },
    {
      component: 'Input',
      fieldName: 'remark',
      label: $t('devops.config.remark'),
    },
  ];
}

const formOptions: VbenFormProps = {
  collapsed: false,
  showDefaultActions: false,
  commonConfig: {
    componentProps: {
      disabled: true,
    },
  },
  schema: createFormSchema(),
  wrapperClass: 'grid-cols-1',
};

const [Form, formApi] = useVbenForm(formOptions);

watch(
  () => i18n.global.locale.value,
  () => {
    formApi.setState({ schema: createFormSchema() });
  },
);

const detailData = computed<Partial<SysConfig>>(() => {
  return drawerApi.getData() || {};
});

const [Drawer, drawerApi] = useVbenDrawer<SysConfig>({
  connectedComponent: undefined,
  destroyOnClose: true,
  placement: 'right',
  showCancelButton: false,
  showConfirmButton: false,
  onOpenChange: async (open) => {
    if (open) {
      formApi.setState({ schema: createFormSchema() });
      await formApi.setValues(detailData.value);
    }
  },
});
</script>

<template>
  <Drawer :title="$t('devops.config.detailTitle')" class="w-[600px]">
    <Form />
  </Drawer>
</template>
