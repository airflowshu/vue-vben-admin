<script lang="ts" setup>
import type { RoleRecord } from '../../../api/system/role';

import { nextTick, ref } from 'vue';

import { useVbenDrawer, useVbenForm, z } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { message } from 'ant-design-vue';

import { createRole, updateRole } from '../../../api/system/role';

defineOptions({ name: 'RoleDrawer' });

const emit = defineEmits(['success']);

const isUpdate = ref(false);
const recordId = ref('');

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  commonConfig: {
    componentProps: {
      class: 'w-full',
    },
    labelClass: 'w-1/4',
  },
  layout: 'horizontal',
  schema: [
    {
      component: 'Input',
      fieldName: 'roleName',
      label: $t('system.role.roleName'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'roleValue',
      label: $t('system.role.roleValue'),
      rules: z
        .string()
        .min(1, $t('ui.formRules.required', [$t('system.role.roleValue')]))
        .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, $t('system.role.roleValuePattern')),
    },
    {
      component: 'RadioGroup',
      fieldName: 'status',
      label: $t('system.role.status'),
      rules: 'required',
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
      label: $t('system.role.remark'),
      componentProps: {
        rows: 3,
        maxlength: 200,
        showCount: true,
      },
    },
  ],
  wrapperClass: 'grid-cols-1',
});

const [Drawer, drawerApi] = useVbenDrawer<{
  isUpdate: boolean;
  record?: RoleRecord;
}>({
  onCancel() {
    drawerApi.close();
  },
  onConfirm: async () => {
    try {
      await formApi.validate();
      const data = await formApi.getValues();

      if (isUpdate.value) {
        await updateRole(recordId.value, data);
        message.success($t('system.role.updateSuccess'));
      } else {
        await createRole(data);
        message.success($t('system.role.createSuccess'));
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
      isUpdate.value = data?.isUpdate || false;

      nextTick(() => {
        if (isUpdate.value && data?.record) {
          recordId.value = data.record.id;
          formApi.setValues({
            roleName: data.record.roleName,
            roleValue: data.record.roleValue,
            status: data.record.status,
            remark: data.record.remark,
          });
        } else {
          recordId.value = '';
          formApi.resetForm();
        }
      });
    }
  },
});
</script>

<template>
  <Drawer
    :title="
      isUpdate ? $t('system.role.editRole') : $t('system.role.createRole')
    "
  >
    <Form />
  </Drawer>
</template>
