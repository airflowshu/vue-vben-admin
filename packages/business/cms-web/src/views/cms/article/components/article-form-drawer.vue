<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { FilePreviewTarget } from '@flexboot4/web-kit/file-preview';
import type { FormInstance } from 'ant-design-vue';

import type { ImageUploadOptions } from '@vben/plugins/tiptap';

import type { CmsArticle, CmsArticleStatus } from '../../../../api/cms/article';
import type { CmsArticleFile } from '../../../../api/cms/article-file';
import type { CmsCategory } from '../../../../api/cms/category';
import type { CmsTag } from '../../../../api/cms/tag';

import { computed, reactive, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';
import { VbenTiptap } from '@vben/plugins/tiptap';

import {
  FilePreviewModal,
  openWithKkFileView,
  shouldUseKkFileViewByDefault,
} from '@flexboot4/web-kit/file-preview';
import {
  Button,
  Col,
  Form,
  Input,
  InputNumber,
  message,
  RadioGroup,
  Row,
  Select,
  Switch,
  Tag,
} from 'ant-design-vue';

import {
  createArticle,
  getArticleById,
  updateArticle,
} from '../../../../api/cms/article';
import {
  createArticleFile,
  deleteArticleFile,
  getArticleFilePage,
} from '../../../../api/cms/article-file';
import { getArticleTagList } from '../../../../api/cms/article-tag';
import { getCategoryList } from '../../../../api/cms/category';
import { getTagList } from '../../../../api/cms/tag';
import {
  getCmsPublicMediaUrl,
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
  isRecommend: boolean;
  isTop: boolean;
  seoDescription: string;
  seoKeywords: string;
  slug: string;
  sortOrder: number;
  source: string;
  summary: string;
  tagIds: string[];
  title: string;
}

const emit = defineEmits<{
  success: [];
}>();

const mode = ref<'create' | 'edit'>('create');
const articleId = ref('');
const currentStatus = ref<CmsArticleStatus>('DRAFT');
const categoryOptions = ref<CmsCategory[]>([]);
const tagOptions = ref<CmsTag[]>([]);
const attachments = ref<CmsArticleFile[]>([]);
const editorMode = ref<'rich' | 'source'>('rich');
const uploadLoading = ref(false);
const attachmentLoading = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);
const attachmentInputRef = ref<HTMLInputElement | null>(null);

const model = reactive<ArticleFormModel>({
  author: '',
  categoryId: '',
  content: '',
  coverFileId: '',
  isRecommend: false,
  isTop: false,
  seoDescription: '',
  seoKeywords: '',
  slug: '',
  sortOrder: 0,
  source: '',
  summary: '',
  tagIds: [],
  title: '',
});

const formRef = ref<FormInstance>();

const coverPreviewUrl = computed(() =>
  model.coverFileId ? getCmsPublicMediaUrl(model.coverFileId) : '',
);

const tiptapImageUpload: ImageUploadOptions = {
  accept: 'image/jpeg,image/png,image/gif,image/webp,image/svg+xml',
  maxSize: 10 * 1024 * 1024,
  onUploadError: (error) => {
    console.error(error);
    message.error($t('cms.article.coverUploadFailed'));
  },
  upload: async (file, onProgress) => {
    onProgress?.(20);
    const uploaded = await uploadCmsFileApi(file, {
      bizId: articleId.value || undefined,
      tenantId: '1',
    });
    onProgress?.(100);
    return getCmsPublicMediaUrl(uploaded.id);
  },
};

function resetModel() {
  model.author = '';
  model.categoryId = '';
  model.content = '';
  model.coverFileId = '';
  model.isRecommend = false;
  model.isTop = false;
  model.seoDescription = '';
  model.seoKeywords = '';
  model.slug = '';
  model.sortOrder = 0;
  model.source = '';
  model.summary = '';
  model.tagIds = [];
  model.title = '';
  currentStatus.value = 'DRAFT';
  attachments.value = [];
  editorMode.value = 'rich';
}

async function loadOptions() {
  const listParams: SearchRequest = {
    pageNumber: 1,
    pageSize: 500,
    orders: [{ column: 'sortOrder', asc: true }],
  };
  const [cats, tags] = await Promise.all([
    getCategoryList(listParams),
    getTagList({
      pageNumber: 1,
      pageSize: 500,
      orders: [{ column: 'tagName', asc: true }],
    }),
  ]);
  categoryOptions.value = cats;
  tagOptions.value = tags;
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

async function loadAttachments(currentArticleId: string) {
  const res = await getArticleFilePage({
    pageNumber: 1,
    pageSize: 100,
    items: [
      { field: 'cmsArticleFile.articleId', op: 'eq', val: currentArticleId },
    ],
    logic: 'AND',
    orders: [{ column: 'cmsArticleFile.sortOrder', asc: true }],
  });
  attachments.value = res.records;
}

function triggerCoverUpload() {
  fileInputRef.value?.click();
}

function triggerAttachmentUpload() {
  attachmentInputRef.value?.click();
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

async function handleAttachmentChange(event: Event) {
  const files = (event.target as HTMLInputElement).files;
  if (!files?.length || !articleId.value) return;

  const file = files[0] as File;
  try {
    attachmentLoading.value = true;
    const uploaded = await uploadCmsFileApi(file, {
      bizId: articleId.value,
      tenantId: '1',
    });
    if (uploaded.id) {
      await createArticleFile({
        articleId: articleId.value,
        fileId: uploaded.id,
        sortOrder: attachments.value.length + 1,
      });
      await loadAttachments(articleId.value);
      message.success($t('cms.articleFile.linkSuccess'));
    }
  } catch (error) {
    console.error(error);
    message.error($t('cms.articleFile.uploadFailed'));
  } finally {
    attachmentLoading.value = false;
    if (attachmentInputRef.value) {
      attachmentInputRef.value.value = '';
    }
  }
}

const attachmentPreviewOpen = ref(false);
const attachmentPreviewTarget = ref<FilePreviewTarget | null>(null);

function handlePreviewAttachment(item: CmsArticleFile) {
  const inlineUrl = getCmsPublicMediaUrl(item.fileId, false);
  if (!inlineUrl) {
    return;
  }
  const fileName = item.file?.fileName || item.fileId;
  if (shouldUseKkFileViewByDefault()) {
    openWithKkFileView(inlineUrl, fileName);
    return;
  }
  attachmentPreviewTarget.value = {
    downloadUrl: getCmsPublicMediaUrl(item.fileId, true),
    fileExt: item.file?.fileExt,
    fileName,
    fileSize: item.file?.fileSize,
    url: inlineUrl,
  };
  attachmentPreviewOpen.value = true;
}

async function handleRemoveAttachment(item: CmsArticleFile) {
  await deleteArticleFile(item.id);
  message.success($t('cms.common.deleteSuccess'));
  if (articleId.value) {
    await loadAttachments(articleId.value);
  }
}

function statusLabel(status: CmsArticleStatus) {
  switch (status) {
    case 'OFFLINE': {
      return $t('cms.article.status.offline');
    }
    case 'PENDING': {
      return $t('cms.article.status.pending');
    }
    case 'PUBLISHED': {
      return $t('cms.article.status.published');
    }
    case 'REJECTED': {
      return $t('cms.article.status.rejected');
    }
    default: {
      return $t('cms.article.status.draft');
    }
  }
}

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  onConfirm: async () => {
    try {
      await formRef.value?.validate();

      const payload: Partial<CmsArticle> = {
        author: model.author,
        categoryId: model.categoryId,
        content: model.content,
        coverFileId: model.coverFileId,
        isRecommend: model.isRecommend,
        isTop: model.isTop,
        seoDescription: model.seoDescription,
        seoKeywords: model.seoKeywords,
        slug: model.slug,
        sortOrder: model.sortOrder,
        source: model.source,
        summary: model.summary,
        tagIds: model.tagIds,
        title: model.title,
      };

      if (mode.value === 'create') {
        await createArticle(payload);
        message.success($t('cms.article.createSuccess'));
      } else if (articleId.value) {
        await updateArticle(articleId.value, payload);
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
      model.slug = detail.slug || '';
      model.categoryId = detail.categoryId;
      model.author = detail.author || '';
      model.source = detail.source || '';
      model.coverFileId = detail.coverFileId || '';
      model.summary = detail.summary || '';
      model.content = detail.content || '';
      model.seoKeywords = detail.seoKeywords || '';
      model.seoDescription = detail.seoDescription || '';
      model.isTop = Boolean(detail.isTop);
      model.isRecommend = Boolean(detail.isRecommend);
      model.sortOrder = detail.sortOrder ?? 0;
      currentStatus.value = detail.status || 'DRAFT';
      await Promise.all([
        loadTagIds(data.record.id),
        loadAttachments(data.record.id),
      ]);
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
      <Row :gutter="16">
        <Col :xs="24" :md="14">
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
        </Col>
        <Col :xs="24" :md="6">
          <Form.Item
            :label="$t('cms.article.slug')"
            name="slug"
            :rules="[
              {
                pattern: /^$|^[a-zA-Z0-9_-]+$/,
                message: $t('cms.article.slugPlaceholder'),
              },
            ]"
          >
            <Input
              v-model:value="model.slug"
              :placeholder="$t('cms.article.slugPlaceholder')"
            />
          </Form.Item>
        </Col>
        <Col :xs="24" :md="4">
          <Form.Item :label="$t('cms.common.status')">
            <div class="pt-1">
              <Tag color="processing">{{ statusLabel(currentStatus) }}</Tag>
            </div>
          </Form.Item>
        </Col>
      </Row>

      <Row :gutter="16">
        <Col :xs="24" :md="6">
          <Form.Item
            :label="$t('cms.article.category')"
            name="categoryId"
            :rules="[
              {
                required: true,
                message: $t('cms.article.categoryPlaceholder'),
              },
            ]"
          >
            <Select
              v-model:value="model.categoryId"
              show-search
              option-filter-prop="label"
              :placeholder="$t('cms.article.categoryPlaceholder')"
              :options="
                categoryOptions.map((item) => ({
                  value: item.id,
                  label: item.categoryName,
                }))
              "
            />
          </Form.Item>
        </Col>
        <Col :xs="24" :md="6">
          <Form.Item :label="$t('cms.article.author')" name="author">
            <Input
              v-model:value="model.author"
              :placeholder="$t('cms.article.authorPlaceholder')"
            />
          </Form.Item>
        </Col>
        <Col :xs="24" :md="6">
          <Form.Item :label="$t('cms.article.source')" name="source">
            <Input
              v-model:value="model.source"
              :placeholder="$t('cms.article.sourcePlaceholder')"
            />
          </Form.Item>
        </Col>
        <Col :xs="24" :md="6">
          <Form.Item :label="$t('cms.common.sortOrder')" name="sortOrder">
            <InputNumber
              v-model:value="model.sortOrder"
              class="w-full"
              :min="0"
            />
          </Form.Item>
        </Col>
      </Row>

      <Row :gutter="16">
        <Col :xs="24" :md="12">
          <Form.Item :label="$t('cms.article.tags')" name="tagIds">
            <Select
              v-model:value="model.tagIds"
              mode="multiple"
              allow-clear
              :placeholder="$t('cms.article.tagsPlaceholder')"
              :options="
                tagOptions.map((item) => ({
                  value: item.id,
                  label: item.tagName,
                }))
              "
            />
          </Form.Item>
        </Col>
        <Col :xs="12" :md="6">
          <Form.Item :label="$t('cms.article.isTop')" name="isTop">
            <Switch v-model:checked="model.isTop" />
          </Form.Item>
        </Col>
        <Col :xs="12" :md="6">
          <Form.Item :label="$t('cms.article.isRecommend')" name="isRecommend">
            <Switch v-model:checked="model.isRecommend" />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item :label="$t('cms.article.coverFileId')" name="coverFileId">
        <div class="flex flex-wrap items-center gap-2">
          <Input
            v-model:value="model.coverFileId"
            class="max-w-md flex-1"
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
          <Button v-if="model.coverFileId" @click="model.coverFileId = ''">
            {{ $t('cms.article.clearCover') }}
          </Button>
        </div>
        <div v-if="coverPreviewUrl" class="mt-2">
          <img
            :src="coverPreviewUrl"
            alt="cover"
            class="h-28 rounded-lg border border-border object-cover"
          />
        </div>
      </Form.Item>

      <Form.Item :label="$t('cms.article.summary')" name="summary">
        <Input.TextArea v-model:value="model.summary" :rows="3" />
      </Form.Item>

      <Form.Item name="content">
        <template #label>
          <div class="flex w-full items-center justify-between gap-4">
            <span>{{ $t('cms.article.content') }}</span>
            <RadioGroup
              v-model:value="editorMode"
              size="small"
              option-type="button"
              :options="[
                { label: $t('cms.article.richTextMode'), value: 'rich' },
                { label: $t('cms.article.sourceMode'), value: 'source' },
              ]"
            />
          </div>
        </template>
        <VbenTiptap
          v-if="editorMode === 'rich'"
          v-model="model.content"
          :image-upload="tiptapImageUpload"
          :min-height="320"
          :max-height="600"
        />
        <Input.TextArea
          v-else
          v-model:value="model.content"
          :rows="16"
          class="font-mono text-xs"
        />
      </Form.Item>

      <Row :gutter="16">
        <Col :xs="24" :md="12">
          <Form.Item :label="$t('cms.article.seoKeywords')" name="seoKeywords">
            <Input v-model:value="model.seoKeywords" />
          </Form.Item>
        </Col>
        <Col :xs="24" :md="12">
          <Form.Item
            :label="$t('cms.article.seoDescription')"
            name="seoDescription"
          >
            <Input v-model:value="model.seoDescription" />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item :label="$t('cms.article.attachments')">
        <div v-if="mode === 'create'" class="text-xs text-muted-foreground">
          {{ $t('cms.article.attachmentsSaveFirstHint') }}
        </div>
        <div v-else class="flex flex-col gap-2">
          <div>
            <input
              ref="attachmentInputRef"
              type="file"
              class="hidden"
              @change="handleAttachmentChange"
            />
            <Button
              size="small"
              :loading="attachmentLoading"
              @click="triggerAttachmentUpload"
            >
              {{ $t('cms.article.addAttachment') }}
            </Button>
          </div>
          <div
            v-for="item in attachments"
            :key="item.id"
            class="flex items-center justify-between rounded border border-border px-3 py-2 text-sm"
          >
            <span class="truncate">{{
              item.file?.fileName || item.fileId
            }}</span>
            <div class="flex shrink-0 items-center gap-2">
              <Button
                size="small"
                type="link"
                @click="handlePreviewAttachment(item)"
              >
                {{ $t('cms.article.previewAttachment') }}
              </Button>
              <a
                :href="getCmsPublicMediaUrl(item.fileId, true)"
                target="_blank"
                rel="noopener noreferrer"
                class="text-primary"
              >
                {{ $t('cms.article.downloadAttachment') }}
              </a>
              <Button
                danger
                size="small"
                type="link"
                @click="handleRemoveAttachment(item)"
              >
                {{ $t('cms.article.unlinkAttachment') }}
              </Button>
            </div>
          </div>
        </div>
      </Form.Item>
    </Form>

    <FilePreviewModal
      v-model:open="attachmentPreviewOpen"
      :target="attachmentPreviewTarget"
    />
  </Drawer>
</template>
