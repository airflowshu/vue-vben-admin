<script lang="ts" setup>
import { ref } from 'vue';

import { useVbenDrawer, useVbenForm } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { message } from 'ant-design-vue';

import { createDictItem, updateDictItem } from '../../../api/system/dict';

const emit = defineEmits(['success']);

const isUpdate = ref(false);
const recordId = ref('');
const typeId = ref('');

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  schema: [
    {
      component: 'Input',
      fieldName: 'itemText',
      label: $t('system.dict.itemName'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'itemValue',
      label: $t('system.dict.itemValue'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'itemCode',
      label: $t('system.dict.itemCode'),
      // rules: 'required', // Optional based on json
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

      // Ensure typeId is included
      // Note: Backend might expect typeId or parentId.
      // Based on JSON `parentCode` exists but `typeCode` also exists.
      // We will assume `typeId` is needed for creation if it's a relational DB.
      // Or we send `typeCode` if we have it.
      // For now, we will assume standard CRUD.

      if (isUpdate.value) {
        await updateDictItem(recordId.value, data);
        message.success($t('system.dict.updateSuccess'));
      } else {
        await createDictItem({ ...data, typeId: typeId.value });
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
      typeId.value = data?.typeId;

      if (isUpdate.value && data?.record) {
        recordId.value = data.record.id;
        formApi.setValues(data.record);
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
      isUpdate ? $t('system.dict.editItem') : $t('system.dict.createItem')
    "
  >
    <Form />
  </Drawer>
</template>
