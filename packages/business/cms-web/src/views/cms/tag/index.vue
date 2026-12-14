<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';

import type { CmsTag } from '../../../api/cms/tag';

import { Page, useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import { Tag as ATag, Button, Modal } from 'ant-design-vue';

import { deleteTag, getTagPage } from '../../../api/cms/tag';
import TagFormDrawer from './components/tag-form-drawer.vue';

defineOptions({ name: 'CmsTagPage' });

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: TagFormDrawer,
});

const gridOptions: VxeGridProps<CmsTag> = {
  columns: [
    { field: 'tagName', title: $t('cms.tag.tagName'), minWidth: 160 },
    {
      field: 'tagColor',
      title: $t('cms.tag.tagColor'),
      width: 150,
      slots: { default: 'tagColor' },
    },
    { field: 'useCount', title: $t('cms.tag.useCount'), width: 100 },
    { field: 'createTime', title: $t('cms.common.createTime'), width: 180 },
    {
      field: 'action',
      title: $t('cms.common.action'),
      width: 160,
      fixed: 'right',
      slots: { default: 'action' },
    },
  ],
  pagerConfig: {
    enabled: true,
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }) => {
        const params: SearchRequest = {
          pageNumber: page.currentPage,
          pageSize: page.pageSize,
          orders: [{ column: 'lastModifyTime', asc: false }],
        };
        const res = await getTagPage(params);
        return {
          items: res.records,
          total: res.totalRow,
        };
      },
    },
  },
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });

function handleCreate() {
  formDrawerApi.setData({ mode: 'create' }).open();
}

function handleEdit(row: CmsTag) {
  formDrawerApi.setData({ mode: 'edit', record: row }).open();
}

function handleDelete(row: CmsTag) {
  Modal.confirm({
    title: $t('cms.common.confirmDelete'),
    content: $t('cms.tag.deleteConfirm', [row.tagName]),
    onOk: async () => {
      await deleteTag(row.id);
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
    <Grid :table-title="$t('cms.tag.title')">
      <template #toolbar-tools>
        <Button type="primary" @click="handleCreate">
          {{ $t('cms.tag.create') }}
        </Button>
      </template>

      <template #tagColor="{ row }">
        <ATag :color="row.tagColor || '#1677ff'">
          {{ row.tagColor || $t('cms.tag.defaultColor') }}
        </ATag>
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
