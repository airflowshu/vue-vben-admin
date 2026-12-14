<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';

import type { CmsArticleFile } from '../../../api/cms/article-file';

import { reactive } from 'vue';

import { Page, useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import { Button, Input, message, Modal } from 'ant-design-vue';

import {
  deleteArticleFile,
  getArticleFilePage,
} from '../../../api/cms/article-file';
import FileLinkDrawer from './components/file-link-drawer.vue';

defineOptions({ name: 'CmsArticleFilePage' });

const filters = reactive({ articleId: '' });

const [LinkDrawer, linkDrawerApi] = useVbenDrawer({
  connectedComponent: FileLinkDrawer,
});

const gridOptions: VxeGridProps<CmsArticleFile> = {
  columns: [
    {
      field: 'articleId',
      title: $t('cms.articleFile.articleId'),
      minWidth: 180,
    },
    {
      field: 'article',
      title: $t('cms.article.articleTitle'),
      minWidth: 220,
      formatter: ({ row }) => row.article?.title || '-',
    },
    { field: 'fileId', title: $t('cms.articleFile.fileId'), minWidth: 180 },
    {
      field: 'file',
      title: $t('cms.articleFile.fileName'),
      minWidth: 220,
      formatter: ({ row }) => row.file?.fileName || '-',
    },
    { field: 'sortOrder', title: $t('cms.common.sortOrder'), width: 80 },
    { field: 'createTime', title: $t('cms.common.createTime'), width: 180 },
    {
      field: 'action',
      title: $t('cms.common.action'),
      fixed: 'right',
      width: 120,
      slots: { default: 'action' },
    },
  ],
  pagerConfig: { enabled: true },
  proxyConfig: {
    ajax: {
      query: async ({ page }) => {
        const items = filters.articleId
          ? [{ field: 'articleId', op: 'eq', val: filters.articleId }]
          : [];

        const params: SearchRequest = {
          pageNumber: page.currentPage,
          pageSize: page.pageSize,
          logic: 'AND',
          items,
          orders: [{ column: 'lastModifyTime', asc: false }],
        };
        const res = await getArticleFilePage(params);
        return { items: res.records, total: res.totalRow };
      },
    },
  },
  toolbarConfig: { custom: true, refresh: true, zoom: true },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });

function handleSearch() {
  gridApi.reload();
}

function handleReset() {
  filters.articleId = '';
  gridApi.reload();
}

function handleCreate() {
  linkDrawerApi.open();
}

function handleDelete(row: CmsArticleFile) {
  Modal.confirm({
    title: $t('cms.common.confirmDelete'),
    content: $t('cms.articleFile.unlinkConfirm', [row.id]),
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
</script>

<template>
  <Page auto-content-height>
    <div class="mb-3 flex items-center gap-2">
      <Input
        v-model:value="filters.articleId"
        class="w-72"
        allow-clear
        :placeholder="$t('cms.articleFile.filterArticleIdPlaceholder')"
        @press-enter="handleSearch"
      />
      <Button type="primary" @click="handleSearch">
        {{ $t('common.search') }}
      </Button>
      <Button @click="handleReset">{{ $t('common.reset') }}</Button>
    </div>

    <Grid :table-title="$t('cms.articleFile.manageTitle')">
      <template #toolbar-tools>
        <Button type="primary" @click="handleCreate">
          {{ $t('cms.articleFile.linkAttachment') }}
        </Button>
      </template>

      <template #action="{ row }">
        <Button danger type="link" size="small" @click="handleDelete(row)">
          {{ $t('common.delete') }}
        </Button>
      </template>
    </Grid>

    <LinkDrawer @success="handleDrawerSuccess" />
  </Page>
</template>
