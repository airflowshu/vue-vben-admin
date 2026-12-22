<script lang="ts" setup>
import type { CmsTag } from '../../../../api/cms/tag';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenForm, z } from '@flexboot4/web-kit/adapter/form';
import { message } from 'ant-design-vue';

import { createTag, updateTag } from '../../../../api/cms/tag';

interface DrawerData {
  mode: 'create' | 'edit';
  record?: CmsTag;
}

const emit = defineEmits<{ success: [] }>();

const mode = ref<'create' | 'edit'>('create');
const currentRecord = ref<CmsTag | null>(null);
const drawerTitle = computed(() =>
  mode.value === 'create' ? $t('cms.tag.create') : $t('cms.tag.edit'),
);

const DEFAULT_TAG_COLOR = '#1677ff';

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  schema: [
    {
      component: 'Input',
      fieldName: 'tagName',
      label: $t('cms.tag.tagName'),
      rules: 'required',
    },
    {
      component: 'ColorPicker',
      fieldName: 'tagColor',
      label: $t('cms.tag.tagColor'),
      defaultValue: DEFAULT_TAG_COLOR,
      rules: z
        .string()
        .min(1, $t('cms.tag.tagColorRequired'))
        .max(20, $t('cms.tag.tagColorMaxLength')),
      componentProps: {
        format: 'hex',
        showText: true,
      },
    },
    {
      component: 'Textarea',
      fieldName: 'remark',
      label: $t('cms.common.remark'),
      componentProps: {
        rows: 3,
      },
    },
  ],
});

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  onConfirm: async () => {
    try {
      await formApi.validate();
      const values = await formApi.getValues();

      if (mode.value === 'create') {
        await createTag(values);
        message.success($t('cms.tag.createSuccess'));
      } else if (currentRecord.value?.id) {
        await updateTag(currentRecord.value.id, values);
        message.success($t('cms.tag.updateSuccess'));
      }

      emit('success');
      drawerApi.close();
    } catch (error) {
      console.error(error);
    }
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }

    const data = drawerApi.getData();
    mode.value = data?.mode ?? 'create';
    currentRecord.value = data?.record ?? null;

    if (mode.value === 'edit' && currentRecord.value) {
      formApi.setValues({
        remark: currentRecord.value.remark || '',
        tagColor: currentRecord.value.tagColor || DEFAULT_TAG_COLOR,
        tagName: currentRecord.value.tagName,
      });
    } else {
      formApi.resetForm();
      formApi.setValues({ tagColor: DEFAULT_TAG_COLOR });
    }
  },
});
</script>

<template>
  <Drawer :title="drawerTitle">
    <Form />
  </Drawer>
</template>
