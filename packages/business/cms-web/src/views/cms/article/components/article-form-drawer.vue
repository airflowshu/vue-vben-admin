<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { FormInstance } from 'ant-design-vue';

import type { CmsArticle } from '../../../../api/cms/article';
import type { CmsCategory } from '../../../../api/cms/category';
import type { CmsTag } from '../../../../api/cms/tag';

import { reactive, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import {
  Button,
  Form,
  Input,
  InputNumber,
  message,
  Select,
} from 'ant-design-vue';

import {
  createArticle,
  getArticleById,
  updateArticle,
} from '../../../../api/cms/article';
import {
  createArticleTag,
  deleteArticleTag,
  getArticleTagList,
} from '../../../../api/cms/article-tag';
import { getCategoryList } from '../../../../api/cms/category';
import { getTagList } from '../../../../api/cms/tag';
import {
  getCmsFileAccessUrl,
  uploadCmsFileApi,
} from '../../../../api/cms/upload';

interface DrawerData {
  mode: 'create' | 'edit';
  record?: CmsArticle;
}

interface ArticleFormModel {
  author: string;
  categoryId: string;
  content: string;
  coverFileId: string;
  sortOrder: number;
  status: 'DRAFT' | 'PENDING' | 'PUBLISHED' | 'REJECTED';
  summary: string;
  tagIds: string[];
  title: string;
}

const emit = defineEmits<{
  success: [];
}>();

const mode = ref<'create' | 'edit'>('create');
const articleId = ref('');
const categoryOptions = ref<CmsCategory[]>([]);
const tagOptions = ref<CmsTag[]>([]);
const coverPreviewUrl = ref('');
const uploadLoading = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

const model = reactive<ArticleFormModel>({
  author: '',
  categoryId: '',
  content: '',
  coverFileId: '',
  sortOrder: 0,
  status: 'DRAFT',
  summary: '',
  tagIds: [],
  title: '',
});

const formRef = ref<FormInstance>();

function resetModel() {
  model.author = '';
  model.categoryId = '';
  model.content = '';
  model.coverFileId = '';
  model.sortOrder = 0;
  model.status = 'DRAFT';
  model.summary = '';
  model.tagIds = [];
  model.title = '';
  coverPreviewUrl.value = '';
}

async function loadOptions() {
  const listParams: SearchRequest = {
    pageNumber: 1,
    pageSize: 500,
    orders: [{ column: 'sortOrder', asc: true }],
  };
  categoryOptions.value = await getCategoryList(listParams);
  tagOptions.value = await getTagList({
    pageNumber: 1,
    pageSize: 500,
    orders: [{ column: 'tagName', asc: true }],
  });
}

async function loadTagIds(currentArticleId: string) {
  const rels = await getArticleTagList({
    pageNumber: 1,
    pageSize: 500,
    items: [{ field: 'articleId', op: 'eq', val: currentArticleId }],
    logic: 'AND',
  });
  model.tagIds = rels.map((item) => item.tagId);
}

async function syncArticleTags(currentArticleId: string) {
  const rels = await getArticleTagList({
    pageNumber: 1,
    pageSize: 500,
    items: [{ field: 'articleId', op: 'eq', val: currentArticleId }],
    logic: 'AND',
  });

  const currentTagIds = new Set(rels.map((item) => item.tagId));
  const selectedTagIds = new Set(model.tagIds);

  const removeTargets = rels.filter((item) => !selectedTagIds.has(item.tagId));
  for (const item of removeTargets) {
    await deleteArticleTag(item.id);
  }

  for (const tagId of model.tagIds) {
    if (!currentTagIds.has(tagId)) {
      await createArticleTag({ articleId: currentArticleId, tagId });
    }
  }
}

async function getFileUrl(fileId?: string) {
  if (!fileId) return '';
  const result = await getCmsFileAccessUrl(fileId, 3600, false);
  return result.url || '';
}

function triggerCoverUpload() {
  fileInputRef.value?.click();
}

async function handleCoverChange(event: Event) {
  const files = (event.target as HTMLInputElement).files;
  if (!files?.length) return;

  const file = files[0] as File;
  try {
    uploadLoading.value = true;
    const fileData = await uploadCmsFileApi(file, {
      bizId: articleId.value || undefined,
      tenantId: '1',
    });
    model.coverFileId = fileData.id || '';
    coverPreviewUrl.value = await getFileUrl(fileData.id);
    message.success($t('cms.article.coverUploadSuccess'));
  } catch (error) {
    console.error(error);
    message.error($t('cms.article.coverUploadFailed'));
  } finally {
    uploadLoading.value = false;
    if (fileInputRef.value) {
      fileInputRef.value.value = '';
    }
  }
}

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  onConfirm: async () => {
    try {
      await formRef.value?.validate();

      const payload = {
        title: model.title,
        categoryId: model.categoryId,
        author: model.author,
        coverFileId: model.coverFileId || undefined,
        summary: model.summary,
        content: model.content,
        status: model.status,
        sortOrder: model.sortOrder,
      };

      if (mode.value === 'create') {
        await createArticle(payload);
        message.success($t('cms.article.createSuccess'));
      } else if (articleId.value) {
        await updateArticle(articleId.value, payload);
        await syncArticleTags(articleId.value);
        message.success($t('cms.article.updateSuccess'));
      }

      emit('success');
      drawerApi.close();
    } catch (error) {
      console.error(error);
    }
  },
  onOpenChange: async (open) => {
    if (!open) return;

    const data = drawerApi.getData();
    mode.value = data?.mode ?? 'create';
    resetModel();
    await loadOptions();

    if (mode.value === 'edit' && data?.record?.id) {
      articleId.value = data.record.id;
      const detail = await getArticleById(data.record.id);
      model.title = detail.title;
      model.categoryId = detail.categoryId;
      model.author = detail.author || '';
      model.coverFileId = detail.coverFileId || '';
      model.summary = detail.summary || '';
      model.content = detail.content || '';
      model.status = detail.status || 'DRAFT';
      model.sortOrder = detail.sortOrder ?? 0;
      coverPreviewUrl.value = await getFileUrl(detail.coverFileId);
      await loadTagIds(data.record.id);
    } else {
      articleId.value = '';
    }
  },
});
</script>

<template>
  <Drawer
    :title="
      mode === 'create' ? $t('cms.article.create') : $t('cms.article.edit')
    "
    :fullscreen="true"
  >
    <Form ref="formRef" :model="model" layout="vertical">
      <Form.Item
        :label="$t('cms.article.articleTitle')"
        name="title"
        :rules="[
          { required: true, message: $t('cms.article.titlePlaceholder') },
        ]"
      >
        <Input
          v-model:value="model.title"
          :placeholder="$t('cms.article.titlePlaceholder')"
        />
      </Form.Item>

      <Form.Item
        :label="$t('cms.article.category')"
        name="categoryId"
        :rules="[
          { required: true, message: $t('cms.article.categoryPlaceholder') },
        ]"
      >
        <Select
          v-model:value="model.categoryId"
          :placeholder="$t('cms.article.categoryPlaceholder')"
          :options="
            categoryOptions.map((item) => ({
              value: item.id,
              label: item.categoryName,
            }))
          "
        />
      </Form.Item>

      <Form.Item :label="$t('cms.article.author')" name="author">
        <Input
          v-model:value="model.author"
          :placeholder="$t('cms.article.authorPlaceholder')"
        />
      </Form.Item>

      <Form.Item :label="$t('cms.article.tags')" name="tagIds">
        <Select
          v-model:value="model.tagIds"
          mode="multiple"
          :placeholder="$t('cms.article.tagsPlaceholder')"
          :options="
            tagOptions.map((item) => ({ value: item.id, label: item.tagName }))
          "
        />
      </Form.Item>

      <Form.Item :label="$t('cms.article.coverFileId')" name="coverFileId">
        <div class="flex items-center gap-2">
          <Input
            v-model:value="model.coverFileId"
            :placeholder="$t('cms.article.coverFileIdPlaceholder')"
          />
          <input
            ref="fileInputRef"
            type="file"
            class="hidden"
            accept="image/*"
            @change="handleCoverChange"
          />
          <Button :loading="uploadLoading" @click="triggerCoverUpload">
            {{ $t('cms.article.uploadCover') }}
          </Button>
        </div>
        <a v-if="coverPreviewUrl" :href="coverPreviewUrl" target="_blank">
          {{ $t('cms.article.previewCover') }}
        </a>
      </Form.Item>

      <Form.Item :label="$t('cms.article.summary')" name="summary">
        <Input.TextArea v-model:value="model.summary" :rows="3" />
      </Form.Item>

      <Form.Item :label="$t('cms.article.content')" name="content">
        <Input.TextArea v-model:value="model.content" :rows="12" />
      </Form.Item>

      <Form.Item :label="$t('cms.common.status')" name="status">
        <Select
          v-model:value="model.status"
          :options="[
            { value: 'DRAFT', label: $t('cms.article.status.draft') },
            { value: 'PENDING', label: $t('cms.article.status.pending') },
            { value: 'PUBLISHED', label: $t('cms.article.status.published') },
            { value: 'REJECTED', label: $t('cms.article.status.rejected') },
          ]"
        />
      </Form.Item>

      <Form.Item :label="$t('cms.common.sortOrder')" name="sortOrder">
        <InputNumber v-model:value="model.sortOrder" :min="0" />
      </Form.Item>
    </Form>
  </Drawer>
</template>
