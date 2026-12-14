<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';

import type { CmsCategory } from '../../../api/cms/category';

import { Page, useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import { Button, message, Modal, Tag } from 'ant-design-vue';

import { deleteCategory, getCategoryList } from '../../../api/cms/category';
import CategoryFormDrawer from './components/category-form-drawer.vue';

defineOptions({ name: 'CmsCategoryPage' });

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: CategoryFormDrawer,
});

const gridOptions: VxeGridProps<CmsCategory> = {
  columns: [
    {
      field: 'categoryName',
      title: $t('cms.category.categoryName'),
      minWidth: 220,
      treeNode: true,
    },
    {
      field: 'categoryCode',
      title: $t('cms.category.categoryCode'),
      minWidth: 140,
    },
    {
      field: 'description',
      title: $t('cms.category.description'),
      minWidth: 160,
    },
    { field: 'sortOrder', title: $t('cms.common.sortOrder'), width: 80 },
    {
      field: 'status',
      title: $t('cms.common.status'),
      width: 100,
      slots: { default: 'status' },
    },
    { field: 'createTime', title: $t('cms.common.createTime'), width: 180 },
    {
      field: 'action',
      title: $t('cms.common.action'),
      fixed: 'right',
      width: 180,
      slots: { default: 'action' },
    },
  ],
  pagerConfig: {
    enabled: false,
  },
  proxyConfig: {
    ajax: {
      query: async ({ sorts }) => {
        const params: SearchRequest = {
          pageNumber: 1,
          pageSize: 1000,
          orders: sorts.map((item) => ({
            asc: item.order === 'asc',
            column: item.field,
          })),
        };
        const data = await getCategoryList(params);
        return {
          items: data.map((item) => ({
            ...item,
            parentId:
              item.parentId === '0' || (item.parentId as unknown) === 0
                ? null
                : item.parentId,
          })),
        };
      },
    },
  },
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
  treeConfig: {
    parentField: 'parentId',
    rowField: 'id',
    transform: true,
    expandAll: true,
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });

function handleCreate() {
  formDrawerApi.setData({ mode: 'create' }).open();
}

function handleEdit(row: CmsCategory) {
  formDrawerApi.setData({ mode: 'edit', record: row }).open();
}

function handleDelete(row: CmsCategory) {
  Modal.confirm({
    title: $t('cms.common.confirmDelete'),
    content: $t('cms.category.deleteConfirm', [row.categoryName]),
    onOk: async () => {
      await deleteCategory(row.id);
      message.success($t('cms.common.deleteSuccess'));
      gridApi.reload();
    },
  });
}

function handleSuccess() {
  gridApi.reload();
}
</script>

<template>
  <Page auto-content-height>
    <Grid :table-title="$t('cms.category.title')">
      <template #toolbar-tools>
        <Button type="primary" @click="handleCreate">
          {{ $t('cms.category.create') }}
        </Button>
      </template>

      <template #status="{ row }">
        <Tag v-if="row.status === 1" color="success">
          {{ $t('common.enabled') }}
        </Tag>
        <Tag v-else color="error">{{ $t('common.disabled') }}</Tag>
      </template>

      <template #action="{ row }">
        <Button type="link" size="small" @click="handleEdit(row)">
          {{ $t('common.edit') }}
        </Button>
        <Button danger type="link" size="small" @click="handleDelete(row)">
          {{ $t('common.delete') }}
        </Button>
      </template>
    </Grid>

    <FormDrawer @success="handleSuccess" />
  </Page>
</template>
