<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';

import type { CmsTag } from '../../../api/cms/tag';

import { reactive } from 'vue';

import { AccessControl } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import { Tag as ATag, Button, Input, message, Modal } from 'ant-design-vue';

import { deleteTag, getTagPage } from '../../../api/cms/tag';
import TagFormDrawer from './components/tag-form-drawer.vue';

defineOptions({ name: 'CmsTagPage' });

const filters = reactive({
  keyword: '',
});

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
    { field: 'remark', title: $t('cms.common.remark'), minWidth: 180 },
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
        const items = filters.keyword
          ? [{ field: 'tagName', op: 'like', val: filters.keyword }]
          : [];
        const params: SearchRequest = {
          pageNumber: page.currentPage,
          pageSize: page.pageSize,
          logic: 'AND',
          items,
          orders: [
            { column: 'useCount', asc: false },
            { column: 'lastModifyTime', asc: false },
          ],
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

function handleSearch() {
  gridApi.reload();
}

function handleReset() {
  filters.keyword = '';
  gridApi.reload();
}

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
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <Input
        v-model:value="filters.keyword"
        class="w-64"
        allow-clear
        :placeholder="$t('cms.tag.searchPlaceholder')"
        @press-enter="handleSearch"
      />
      <Button type="primary" @click="handleSearch">
        {{ $t('common.search') }}
      </Button>
      <Button @click="handleReset">{{ $t('common.reset') }}</Button>
    </div>

    <Grid :table-title="$t('cms.tag.title')">
      <template #toolbar-tools>
        <AccessControl type="code" :codes="['cms:tag:add']">
          <Button type="primary" @click="handleCreate">
            {{ $t('cms.tag.create') }}
          </Button>
        </AccessControl>
      </template>

      <template #tagColor="{ row }">
        <ATag :color="row.tagColor || '#1677ff'">
          {{ row.tagColor || $t('cms.tag.defaultColor') }}
        </ATag>
      </template>

      <template #action="{ row }">
        <AccessControl type="code" :codes="['cms:tag:edit']">
          <Button type="link" size="small" @click="handleEdit(row)">
            {{ $t('common.edit') }}
          </Button>
        </AccessControl>
        <AccessControl type="code" :codes="['cms:tag:delete']">
          <Button danger type="link" size="small" @click="handleDelete(row)">
            {{ $t('common.delete') }}
          </Button>
        </AccessControl>
      </template>
    </Grid>

    <FormDrawer @success="handleSuccess" />
  </Page>
</template>
