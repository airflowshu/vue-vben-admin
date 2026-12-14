<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';

import type { CmsCategory } from '../../../../api/cms/category';

import { computed, ref } from 'vue';

import { useVbenDrawer, useVbenForm } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { message } from 'ant-design-vue';

import {
  createCategory,
  getCategoryList,
  updateCategory,
} from '../../../../api/cms/category';

interface DrawerData {
  mode: 'create' | 'edit';
  record?: CmsCategory;
}

const emit = defineEmits<{
  success: [];
}>();

const mode = ref<'create' | 'edit'>('create');
const currentRecord = ref<CmsCategory | null>(null);
const categoryOptions = ref<Array<{ label: string; value: string }>>([]);

const drawerTitle = computed(() =>
  mode.value === 'create' ? $t('cms.category.create') : $t('cms.category.edit'),
);

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  schema: [
    {
      component: 'Input',
      fieldName: 'categoryName',
      label: $t('cms.category.categoryName'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'categoryCode',
      label: $t('cms.category.categoryCode'),
      rules: 'required',
    },
    {
      component: 'Select',
      fieldName: 'parentId',
      label: $t('cms.category.parentCategory'),
      componentProps: {
        allowClear: true,
        options: [],
        placeholder: $t('cms.category.parentPlaceholder'),
      },
    },
    {
      component: 'Textarea',
      fieldName: 'description',
      label: $t('cms.category.description'),
      componentProps: {
        rows: 3,
      },
    },
    {
      component: 'InputNumber',
      fieldName: 'sortOrder',
      label: $t('cms.common.sortOrder'),
      defaultValue: 0,
      componentProps: {
        min: 0,
      },
    },
    {
      component: 'RadioGroup',
      fieldName: 'status',
      label: $t('cms.common.status'),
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
      label: $t('cms.common.remark'),
      componentProps: {
        rows: 2,
      },
    },
  ],
});

async function loadCategoryOptions(excludeId?: string) {
  const params: SearchRequest = {
    pageNumber: 1,
    pageSize: 500,
    orders: [{ column: 'sortOrder', asc: true }],
  };
  const list = await getCategoryList(params);
  categoryOptions.value = list
    .filter((item) => item.id !== excludeId)
    .map((item) => ({
      label: `${item.categoryName} (${item.categoryCode})`,
      value: item.id,
    }));

  formApi.updateSchema([
    {
      fieldName: 'parentId',
      componentProps: {
        allowClear: true,
        options: categoryOptions.value,
        placeholder: $t('cms.category.parentPlaceholder'),
      },
    },
  ]);
}

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  onConfirm: async () => {
    try {
      await formApi.validate();
      const values = await formApi.getValues();
      const payload = {
        ...values,
        parentId: values.parentId || undefined,
      };

      if (mode.value === 'create') {
        await createCategory(payload);
        message.success($t('cms.category.createSuccess'));
      } else if (currentRecord.value?.id) {
        await updateCategory(currentRecord.value.id, payload);
        message.success($t('cms.category.updateSuccess'));
      }

      emit('success');
      drawerApi.close();
    } catch (error) {
      console.error(error);
    }
  },
  onOpenChange: async (isOpen) => {
    if (!isOpen) return;

    const data = drawerApi.getData();
    mode.value = data?.mode ?? 'create';
    currentRecord.value = data?.record ?? null;

    await loadCategoryOptions(currentRecord.value?.id);

    if (mode.value === 'edit' && currentRecord.value) {
      formApi.setValues({
        categoryName: currentRecord.value.categoryName,
        categoryCode: currentRecord.value.categoryCode,
        parentId: currentRecord.value.parentId || undefined,
        description: currentRecord.value.description,
        sortOrder: currentRecord.value.sortOrder ?? 0,
        status: currentRecord.value.status ?? 1,
        remark: (currentRecord.value as { remark?: string }).remark,
      });
    } else {
      formApi.resetForm();
      formApi.setValues({
        status: 1,
        sortOrder: 0,
      });
    }
  },
});
</script>

<template>
  <Drawer :title="drawerTitle">
    <Form />
  </Drawer>
</template>
