<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';

import type { CmsCategory } from '../../../../api/cms/category';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenForm, z } from '@flexboot4/web-kit/adapter/form';
import { Button, message } from 'ant-design-vue';

import {
  createCategory,
  getCategoryList,
  updateCategory,
} from '../../../../api/cms/category';
import {
  getCmsPublicMediaUrl,
  uploadCmsFileApi,
} from '../../../../api/cms/upload';

interface DrawerData {
  mode: 'create' | 'edit';
  parentId?: string;
  record?: CmsCategory;
}

const emit = defineEmits<{
  success: [];
}>();

const mode = ref<'create' | 'edit'>('create');
const currentRecord = ref<CmsCategory | null>(null);
const categoryOptions = ref<Array<{ label: string; value: string }>>([]);
const coverFileId = ref('');
const coverUploading = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

const drawerTitle = computed(() =>
  mode.value === 'create' ? $t('cms.category.create') : $t('cms.category.edit'),
);

const coverPreviewUrl = computed(() =>
  coverFileId.value ? getCmsPublicMediaUrl(coverFileId.value) : '',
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
      rules: z
        .string()
        .min(1, $t('cms.category.categoryCode'))
        .regex(/^[a-zA-Z0-9_-]+$/, $t('cms.category.categoryCodePatternHint')),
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
      component: 'Select',
      fieldName: 'templateName',
      label: $t('cms.category.templateName'),
      defaultValue: 'category.html',
      componentProps: {
        options: [
          {
            label: $t('cms.category.templateCategory'),
            value: 'category.html',
          },
          { label: $t('cms.category.templatePage'), value: 'page.html' },
        ],
      },
    },
    {
      component: 'Switch',
      fieldName: 'showInNav',
      label: $t('cms.category.showInNav'),
      defaultValue: true,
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

function collectExcludedIds(list: CmsCategory[], rootId?: string) {
  const excluded = new Set<string>();
  if (!rootId) return excluded;
  excluded.add(rootId);
  let added = true;
  while (added) {
    added = false;
    for (const item of list) {
      if (
        item.parentId &&
        excluded.has(item.parentId) &&
        !excluded.has(item.id)
      ) {
        excluded.add(item.id);
        added = true;
      }
    }
  }
  return excluded;
}

async function loadCategoryOptions(excludeRootId?: string) {
  const params: SearchRequest = {
    pageNumber: 1,
    pageSize: 500,
    orders: [{ column: 'sortOrder', asc: true }],
  };
  const list = await getCategoryList(params);
  const excluded = collectExcludedIds(list, excludeRootId);
  categoryOptions.value = list
    .filter((item) => !excluded.has(item.id))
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

async function handleCoverChange(event: Event) {
  const files = (event.target as HTMLInputElement).files;
  if (!files?.length) return;
  const file = files[0] as File;
  try {
    coverUploading.value = true;
    const uploaded = await uploadCmsFileApi(file, {
      bizId: currentRecord.value?.id || undefined,
      tenantId: '1',
    });
    coverFileId.value = uploaded.id || '';
  } finally {
    coverUploading.value = false;
    if (fileInputRef.value) {
      fileInputRef.value.value = '';
    }
  }
}

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  onConfirm: async () => {
    try {
      await formApi.validate();
      const values = await formApi.getValues();
      const payload = {
        ...values,
        coverFileId: coverFileId.value,
        parentId: values.parentId || '',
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
      coverFileId.value = currentRecord.value.coverFileId || '';
      formApi.setValues({
        categoryCode: currentRecord.value.categoryCode,
        categoryName: currentRecord.value.categoryName,
        description: currentRecord.value.description,
        parentId: currentRecord.value.parentId || undefined,
        remark: currentRecord.value.remark,
        showInNav: currentRecord.value.showInNav ?? true,
        sortOrder: currentRecord.value.sortOrder ?? 0,
        status: currentRecord.value.status ?? 1,
        templateName: currentRecord.value.templateName || 'category.html',
      });
    } else {
      coverFileId.value = '';
      formApi.resetForm();
      formApi.setValues({
        parentId: data?.parentId || undefined,
        showInNav: true,
        sortOrder: 0,
        status: 1,
        templateName: 'category.html',
      });
    }
  },
});
</script>

<template>
  <Drawer :title="drawerTitle">
    <Form />
    <div class="mt-3 px-2">
      <div class="mb-2 text-sm font-medium">
        {{ $t('cms.category.coverFileId') }}
      </div>
      <div class="flex items-center gap-2">
        <input
          ref="fileInputRef"
          type="file"
          accept="image/*"
          class="hidden"
          @change="handleCoverChange"
        />
        <Button :loading="coverUploading" @click="fileInputRef?.click()">
          {{ $t('cms.category.uploadCover') }}
        </Button>
        <Button v-if="coverFileId" @click="coverFileId = ''">
          {{ $t('cms.site.clearAsset') }}
        </Button>
      </div>
      <img
        v-if="coverPreviewUrl"
        :src="coverPreviewUrl"
        alt="category-cover"
        class="mt-2 h-24 rounded border border-border object-cover"
      />
    </div>
  </Drawer>
</template>
