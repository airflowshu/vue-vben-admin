<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';
import type { FilePreviewTarget } from '@flexboot4/web-kit/file-preview';

import type { CmsArticle } from '../../../api/cms/article';
import type { CmsArticleFile } from '../../../api/cms/article-file';

import { onMounted, reactive, ref } from 'vue';

import { AccessControl } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import {
  FilePreviewModal,
  openWithKkFileView,
  shouldUseKkFileViewByDefault,
} from '@flexboot4/web-kit/file-preview';
import { Button, message, Modal, Select } from 'ant-design-vue';

import { getArticleList } from '../../../api/cms/article';
import {
  deleteArticleFile,
  getArticleFilePage,
} from '../../../api/cms/article-file';
import { getCmsPublicMediaUrl } from '../../../api/cms/upload';
import FileLinkDrawer from './components/file-link-drawer.vue';

defineOptions({ name: 'CmsArticleFilePage' });

const filters = reactive({
  articleId: undefined as string | undefined,
});
const articleOptions = ref<CmsArticle[]>([]);
const previewModalOpen = ref(false);
const previewTarget = ref<FilePreviewTarget | null>(null);

const [LinkDrawer, linkDrawerApi] = useVbenDrawer({
  connectedComponent: FileLinkDrawer,
});

const gridOptions: VxeGridProps<CmsArticleFile> = {
  columns: [
    {
      field: 'article',
      title: $t('cms.article.articleTitle'),
      minWidth: 240,
      formatter: ({ row }) => row.article?.title || row.articleId,
    },
    {
      field: 'file',
      title: $t('cms.articleFile.fileName'),
      minWidth: 220,
      formatter: ({ row }) => row.file?.fileName || row.fileId,
    },
    { field: 'fileId', title: $t('cms.articleFile.fileId'), minWidth: 180 },
    { field: 'sortOrder', title: $t('cms.common.sortOrder'), width: 80 },
    { field: 'createTime', title: $t('cms.common.createTime'), width: 180 },
    {
      field: 'action',
      title: $t('cms.common.action'),
      fixed: 'right',
      width: 210,
      slots: { default: 'action' },
    },
  ],
  pagerConfig: { enabled: true },
  proxyConfig: {
    ajax: {
      query: async ({ page }) => {
        const items = filters.articleId
          ? [
              {
                field: 'cmsArticleFile.articleId',
                op: 'eq',
                val: filters.articleId,
              },
            ]
          : [];

        const params: SearchRequest = {
          pageNumber: page.currentPage,
          pageSize: page.pageSize,
          logic: 'AND',
          items,
          orders: [{ column: 'cmsArticleFile.lastModifyTime', asc: false }],
        };
        const res = await getArticleFilePage(params);
        return { items: res.records, total: res.totalRow };
      },
    },
  },
  toolbarConfig: { custom: true, refresh: true, zoom: true },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });

async function loadArticles() {
  articleOptions.value = await getArticleList({
    pageNumber: 1,
    pageSize: 500,
    orders: [{ column: 'lastModifyTime', asc: false }],
  });
}

function handleSearch() {
  gridApi.reload();
}

function handleReset() {
  filters.articleId = undefined;
  gridApi.reload();
}

function handleCreate() {
  linkDrawerApi.open();
}

function handlePreview(row: CmsArticleFile) {
  const inlineUrl = getCmsPublicMediaUrl(row.fileId, false);
  if (!inlineUrl) {
    return;
  }
  const fileName = row.file?.fileName || row.fileId;
  if (shouldUseKkFileViewByDefault()) {
    openWithKkFileView(inlineUrl, fileName);
    return;
  }
  previewTarget.value = {
    downloadUrl: getCmsPublicMediaUrl(row.fileId, true),
    fileExt: row.file?.fileExt,
    fileName,
    fileSize: row.file?.fileSize,
    url: inlineUrl,
  };
  previewModalOpen.value = true;
}

function handleDownload(row: CmsArticleFile) {
  const url = getCmsPublicMediaUrl(row.fileId, true);
  if (url) {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

function handleDelete(row: CmsArticleFile) {
  Modal.confirm({
    title: $t('cms.common.confirmDelete'),
    content: $t('cms.articleFile.unlinkConfirm', [
      row.file?.fileName || row.id,
    ]),
    onOk: async () => {
      await deleteArticleFile(row.id);
      message.success($t('cms.common.deleteSuccess'));
      gridApi.reload();
    },
  });
}

function handleDrawerSuccess() {
  gridApi.reload();
}

onMounted(() => {
  void loadArticles();
});
</script>

<template>
  <Page auto-content-height>
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <Select
        v-model:value="filters.articleId"
        class="w-80"
        allow-clear
        show-search
        option-filter-prop="label"
        :placeholder="$t('cms.articleFile.filterArticlePlaceholder')"
        :options="
          articleOptions.map((item) => ({
            label: item.title,
            value: item.id,
          }))
        "
      />
      <Button type="primary" @click="handleSearch">
        {{ $t('common.search') }}
      </Button>
      <Button @click="handleReset">{{ $t('common.reset') }}</Button>
    </div>

    <Grid :table-title="$t('cms.articleFile.manageTitle')">
      <template #toolbar-tools>
        <AccessControl type="code" :codes="['cms:article:file:add']">
          <Button type="primary" @click="handleCreate">
            {{ $t('cms.articleFile.linkAttachment') }}
          </Button>
        </AccessControl>
      </template>

      <template #action="{ row }">
        <Button type="link" size="small" @click="handlePreview(row)">
          {{ $t('cms.articleFile.preview') }}
        </Button>
        <Button type="link" size="small" @click="handleDownload(row)">
          {{ $t('cms.article.downloadAttachment') }}
        </Button>
        <AccessControl type="code" :codes="['cms:article:file:delete']">
          <Button danger type="link" size="small" @click="handleDelete(row)">
            {{ $t('common.delete') }}
          </Button>
        </AccessControl>
      </template>
    </Grid>

    <LinkDrawer @success="handleDrawerSuccess" />
    <FilePreviewModal v-model:open="previewModalOpen" :target="previewTarget" />
  </Page>
</template>
