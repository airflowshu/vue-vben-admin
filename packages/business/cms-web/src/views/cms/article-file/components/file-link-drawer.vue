<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { FormInstance } from 'ant-design-vue';

import type { CmsArticle } from '../../../../api/cms/article';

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

import { getArticleList } from '../../../../api/cms/article';
import { createArticleFile } from '../../../../api/cms/article-file';
import { uploadCmsFileApi } from '../../../../api/cms/upload';

const emit = defineEmits<{
  success: [];
}>();

const articleOptions = ref<CmsArticle[]>([]);
const fileInputRef = ref<HTMLInputElement | null>(null);
const uploadLoading = ref(false);
const formRef = ref<FormInstance>();

const model = reactive({
  articleId: '',
  fileId: '',
  sortOrder: 0,
});

async function loadArticles() {
  const params: SearchRequest = {
    pageNumber: 1,
    pageSize: 500,
    orders: [{ column: 'lastModifyTime', asc: false }],
  };
  articleOptions.value = await getArticleList(params);
}

function resetModel() {
  model.articleId = '';
  model.fileId = '';
  model.sortOrder = 0;
}

function triggerUpload() {
  fileInputRef.value?.click();
}

async function handleFileChange(event: Event) {
  const files = (event.target as HTMLInputElement).files;
  if (!files?.length) return;

  try {
    uploadLoading.value = true;
    const file = files[0] as File;
    const result = await uploadCmsFileApi(file, {
      bizId: model.articleId || undefined,
      tenantId: '1',
    });
    model.fileId = result.id || '';
    message.success($t('cms.articleFile.uploadSuccess'));
  } catch (error) {
    console.error(error);
    message.error($t('cms.articleFile.uploadFailed'));
  } finally {
    uploadLoading.value = false;
    if (fileInputRef.value) {
      fileInputRef.value.value = '';
    }
  }
}

const [Drawer, drawerApi] = useVbenDrawer({
  onConfirm: async () => {
    try {
      await formRef.value?.validate();
      await createArticleFile({
        articleId: model.articleId,
        fileId: model.fileId,
        sortOrder: model.sortOrder,
      });
      message.success($t('cms.articleFile.linkSuccess'));
      emit('success');
      drawerApi.close();
    } catch (error) {
      console.error(error);
    }
  },
  onOpenChange: async (open) => {
    if (!open) return;
    resetModel();
    await loadArticles();
  },
});
</script>

<template>
  <Drawer :title="$t('cms.articleFile.linkAttachment')">
    <Form ref="formRef" layout="vertical" :model="model">
      <Form.Item
        :label="$t('cms.articleFile.article')"
        name="articleId"
        :rules="[
          { required: true, message: $t('cms.articleFile.articlePlaceholder') },
        ]"
      >
        <Select
          v-model:value="model.articleId"
          show-search
          option-filter-prop="label"
          :placeholder="$t('cms.articleFile.articlePlaceholder')"
          :options="
            articleOptions.map((item) => ({
              value: item.id,
              label: item.title,
            }))
          "
        />
      </Form.Item>

      <Form.Item
        :label="$t('cms.articleFile.fileId')"
        name="fileId"
        :rules="[
          { required: true, message: $t('cms.articleFile.fileIdRequired') },
        ]"
      >
        <div class="flex items-center gap-2">
          <Input
            v-model:value="model.fileId"
            :placeholder="$t('cms.articleFile.fileId')"
          />
          <input
            ref="fileInputRef"
            type="file"
            class="hidden"
            @change="handleFileChange"
          />
          <Button :loading="uploadLoading" @click="triggerUpload">
            {{ $t('cms.articleFile.uploadFile') }}
          </Button>
        </div>
      </Form.Item>

      <Form.Item :label="$t('cms.common.sortOrder')" name="sortOrder">
        <InputNumber v-model:value="model.sortOrder" :min="0" />
      </Form.Item>
    </Form>
  </Drawer>
</template>
