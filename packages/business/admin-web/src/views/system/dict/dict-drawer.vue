<script lang="ts" setup>
import { ref } from 'vue';

import { useVbenDrawer, useVbenForm } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { message } from 'ant-design-vue';

import { createDictType, updateDictType } from '../../../api/system/dict';

const emit = defineEmits(['success']);

const isUpdate = ref(false);
const recordId = ref('');

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  schema: [
    {
      component: 'Input',
      fieldName: 'name',
      label: $t('system.dict.dictName'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'code',
      label: $t('system.dict.dictCode'),
      rules: 'required',
      componentProps: {
        disabled: false, // Will be disabled in update mode if needed
      },
    },
    {
      component: 'InputNumber',
      fieldName: 'orderNo',
      label: $t('system.dict.orderNo'),
      defaultValue: 0,
    },
    {
      component: 'RadioGroup',
      fieldName: 'status',
      label: $t('system.dict.status'),
      defaultValue: 1,
      componentProps: {
        options: [
          { label: $t('common.enabled'), value: 1 },
          { label: $t('common.disabled'), value: 0 },
        ],
      },
    },
    {
      component: 'Textarea',
      fieldName: 'remark',
      label: $t('system.dict.remark'),
    },
  ],
});

const [Drawer, drawerApi] = useVbenDrawer<any>({
  onConfirm: async () => {
    try {
      await formApi.validate();
      const data = await formApi.getValues();

      if (isUpdate.value) {
        await updateDictType(recordId.value, data);
        message.success($t('system.dict.updateSuccess'));
      } else {
        await createDictType(data);
        message.success($t('system.dict.createSuccess'));
      }

      emit('success');
      drawerApi.close();
    } catch (error) {
      console.error(error);
    }
  },
  onOpenChange(isOpen) {
    if (isOpen) {
      const data = drawerApi.getData();
      isUpdate.value = !!data?.isUpdate;

      if (isUpdate.value && data?.record) {
        recordId.value = data.record.id;
        formApi.setValues(data.record);
        // Disable code editing in update mode if strictly required, but not specified.
        // formApi.updateSchema({ fieldName: 'code', componentProps: { disabled: true } });
      } else {
        recordId.value = '';
        formApi.resetForm();
      }
    }
  },
});
</script>

<template>
  <Drawer
    :title="
      isUpdate
        ? $t('system.dict.editDictType')
        : $t('system.dict.createDictType')
    "
  >
    <Form />
  </Drawer>
</template>
