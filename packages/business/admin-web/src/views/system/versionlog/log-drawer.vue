<script lang="ts" setup>
import type { SysVersionLog } from '../../../api/system/versionlog';

import { ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenForm, z } from '@flexboot4/web-kit/adapter/form';
import { message } from 'ant-design-vue';
import dayjs from 'dayjs';

import {
  createVersionLog,
  updateVersionLog,
} from '../../../api/system/versionlog';

const emit = defineEmits<{
  (e: 'success'): void;
}>();

const isUpdate = ref(false);
const recordId = ref<null | string>(null);

function splitLines(value: null | string | undefined) {
  if (!value) {
    return [];
  }
  return value
    .split('\n')
    .map((item) => item.trim())
    .filter((item) => !!item);
}

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  commonConfig: {
    colon: true,
    componentProps: {
      class: 'w-full',
    },
  },
  handleSubmit: onSubmit,
  layout: 'vertical',
  // 禁用表单内部的按钮，只使用抽屉底部的按钮
  schema: [
    {
      component: 'Input',
      componentProps: {
        placeholder: $t('system.versionlog.versionNoPlaceholder'),
      },
      fieldName: 'versionNo',
      label: $t('system.versionlog.versionNo'),
      rules: z
        .string()
        .min(
          1,
          $t('ui.formRules.required', [$t('system.versionlog.versionNo')]),
        ),
    },
    {
      component: 'DatePicker',
      componentProps: {
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: $t('ui.formRules.selectRequired', [
          $t('system.versionlog.releaseDate'),
        ]),
        showTime: true,
        valueFormat: 'YYYY-MM-DDTHH:mm:ss',
      },
      fieldName: 'releaseDate',
      label: $t('system.versionlog.releaseDate'),
      rules: z
        .string()
        .min(
          1,
          $t('ui.formRules.selectRequired', [
            $t('system.versionlog.releaseDate'),
          ]),
        ),
    },
    {
      component: 'Select',
      componentProps: {
        options: [
          { label: $t('system.versionlog.typeMajorOption'), value: 'major' },
          { label: $t('system.versionlog.typeMinorOption'), value: 'minor' },
          { label: $t('system.versionlog.typePatchOption'), value: 'patch' },
        ],
        placeholder: $t('ui.formRules.selectRequired', [
          $t('system.versionlog.updateType'),
        ]),
      },
      fieldName: 'type',
      label: $t('system.versionlog.updateType'),
      rules: z
        .string()
        .min(
          1,
          $t('ui.formRules.selectRequired', [
            $t('system.versionlog.updateType'),
          ]),
        ),
    },
    {
      component: 'Input',
      componentProps: {
        placeholder: $t('system.versionlog.logTitlePlaceholder'),
      },
      fieldName: 'title',
      label: $t('system.versionlog.logTitle'),
      rules: z
        .string()
        .min(
          1,
          $t('ui.formRules.required', [$t('system.versionlog.logTitle')]),
        ),
    },
    {
      component: 'Textarea',
      componentProps: {
        placeholder: $t('system.versionlog.descriptionPlaceholder'),
        rows: 3,
      },
      fieldName: 'description',
      label: $t('system.versionlog.description'),
    },
    {
      component: 'Textarea',
      componentProps: {
        placeholder: $t('system.versionlog.featuresPlaceholder'),
        rows: 4,
      },
      fieldName: 'features',
      label: $t('system.versionlog.featuresLabel'),
    },
    {
      component: 'Textarea',
      componentProps: {
        placeholder: $t('system.versionlog.fixesPlaceholder'),
        rows: 4,
      },
      fieldName: 'fixes',
      label: $t('system.versionlog.fixesLabel'),
    },
    {
      component: 'RadioGroup',
      componentProps: {
        options: [
          { label: $t('system.versionlog.statusDraft'), value: 0 },
          { label: $t('system.versionlog.statusPublished'), value: 1 },
        ],
      },
      defaultValue: 1,
      fieldName: 'status',
      label: $t('system.versionlog.status'),
    },
  ],
});

const [Drawer, drawerApi] = useVbenDrawer<{ record?: SysVersionLog }>({
  onCancel() {
    drawerApi.close();
  },
  onConfirm: async () => {
    await formApi.validate();
    await formApi.submitForm();
  },
  onOpenChange(isOpen: boolean) {
    if (isOpen) {
      const { record } = drawerApi.getData() || {};
      if (record) {
        isUpdate.value = true;
        recordId.value = record.id || null;
        drawerApi.setState({ title: $t('system.versionlog.editVersion') });

        // Transform arrays to strings for Textarea
        const featuresStr = Array.isArray(record.features)
          ? record.features.join('\n')
          : record.features || '';
        const fixesStr = Array.isArray(record.fixes)
          ? record.fixes.join('\n')
          : record.fixes || '';

        formApi.setValues({
          ...record,
          releaseDate: record.releaseDate
            ? dayjs(record.releaseDate).format('YYYY-MM-DDTHH:mm:ss')
            : undefined,
          features: featuresStr,
          fixes: fixesStr,
        });
      } else {
        isUpdate.value = false;
        recordId.value = null;
        drawerApi.setState({ title: $t('system.versionlog.createVersion') });
        formApi.resetForm();
        // Set default values if needed
        formApi.setValues({
          status: 1,
          type: 'minor',
          releaseDate: dayjs().format('YYYY-MM-DDTHH:mm:ss'),
        });
      }
    }
  },
});

async function onSubmit(values: Record<string, any>) {
  try {
    drawerApi.setState({ confirmLoading: true });

    const payload = {
      ...values,
      features: splitLines(values.features),
      fixes: splitLines(values.fixes),
    };

    if (isUpdate.value && recordId.value) {
      await updateVersionLog(recordId.value, payload);
      message.success($t('system.versionlog.updateSuccess'));
    } else {
      await createVersionLog(payload);
      message.success($t('system.versionlog.createSuccess'));
    }
    emit('success');
    await drawerApi.close();
  } catch (error) {
    console.error(error);
  } finally {
    drawerApi.setState({ confirmLoading: false });
  }
}
</script>

<template>
  <Drawer>
    <Form />
  </Drawer>
</template>
