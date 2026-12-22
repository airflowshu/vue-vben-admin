<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';

import type { CmsCategory } from '../../../api/cms/category';

import { AccessControl } from '@vben/access';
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
      minWidth: 200,
      treeNode: true,
    },
    {
      field: 'categoryCode',
      title: $t('cms.category.categoryCode'),
      minWidth: 140,
    },
    {
      field: 'templateName',
      title: $t('cms.category.templateName'),
      width: 140,
      formatter: ({ row }) =>
        row.templateName === 'page.html'
          ? $t('cms.category.templatePage')
          : $t('cms.category.templateCategory'),
    },
    {
      field: 'showInNav',
      title: $t('cms.category.showInNav'),
      width: 100,
      slots: { default: 'showInNav' },
    },
    {
      field: 'description',
      title: $t('cms.category.description'),
      minWidth: 180,
    },
    { field: 'sortOrder', title: $t('cms.common.sortOrder'), width: 80 },
    {
      field: 'status',
      title: $t('cms.common.status'),
      width: 90,
      slots: { default: 'status' },
    },
    { field: 'createTime', title: $t('cms.common.createTime'), width: 175 },
    {
      field: 'action',
      title: $t('cms.common.action'),
      fixed: 'right',
      width: 240,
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
          orders:
            sorts.length > 0
              ? sorts.map((item) => ({
                  asc: item.order === 'asc',
                  column: item.field,
                }))
              : [{ column: 'sortOrder', asc: true }],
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

function handleCreate(parentId?: string) {
  formDrawerApi.setData({ mode: 'create', parentId }).open();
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
        <AccessControl type="code" :codes="['cms:category:add']">
          <Button type="primary" @click="handleCreate()">
            {{ $t('cms.category.create') }}
          </Button>
        </AccessControl>
      </template>

      <template #showInNav="{ row }">
        <Tag :color="row.showInNav === false ? 'default' : 'blue'">
          {{
            row.showInNav === false ? $t('cms.common.no') : $t('cms.common.yes')
          }}
        </Tag>
      </template>

      <template #status="{ row }">
        <Tag v-if="row.status === 1" color="success">
          {{ $t('common.enabled') }}
        </Tag>
        <Tag v-else color="error">{{ $t('common.disabled') }}</Tag>
      </template>

      <template #action="{ row }">
        <AccessControl type="code" :codes="['cms:category:add']">
          <Button type="link" size="small" @click="handleCreate(row.id)">
            {{ $t('cms.category.createChild') }}
          </Button>
        </AccessControl>
        <AccessControl type="code" :codes="['cms:category:edit']">
          <Button type="link" size="small" @click="handleEdit(row)">
            {{ $t('common.edit') }}
          </Button>
        </AccessControl>
        <AccessControl type="code" :codes="['cms:category:delete']">
          <Button danger type="link" size="small" @click="handleDelete(row)">
            {{ $t('common.delete') }}
          </Button>
        </AccessControl>
      </template>
    </Grid>

    <FormDrawer @success="handleSuccess" />
  </Page>
</template>
