<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';

import type { DictType } from '../../../api/system/dict';

import { AccessControl } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import { Button, message, Modal, Tag } from 'ant-design-vue';

import { deleteDictType, getDictTypePage } from '../../../api/system/dict';
import DictDrawer from './dict-drawer.vue';
import DictItemDrawer from './dict-item-drawer.vue';

const [TypeDrawer, typeDrawerApi] = useVbenDrawer({
  connectedComponent: DictDrawer,
});

const [ItemDrawer, itemDrawerApi] = useVbenDrawer({
  connectedComponent: DictItemDrawer,
});

const gridOptions: VxeGridProps<DictType> = {
  columns: [
    { field: 'name', title: $t('system.dict.dictName'), minWidth: 150 },
    { field: 'code', title: $t('system.dict.dictCode'), minWidth: 150 },
    { field: 'orderNo', title: $t('system.dict.orderNo'), width: 80 },
    {
      field: 'status',
      title: $t('system.dict.status'),
      width: 80,
      slots: { default: 'status' },
    },
    { field: 'remark', title: $t('system.dict.remark'), minWidth: 150 },
    { field: 'createTime', title: $t('system.dict.createTime'), width: 180 },
    {
      field: 'action',
      fixed: 'right',
      title: $t('system.dict.operation'),
      width: 220,
      slots: { default: 'action' },
    },
  ],
  pagerConfig: {
    enabled: true,
  },
  exportConfig: {
    remote: true,
    // params: search
  },
  proxyConfig: {
    ajax: {
      query: async ({ page, sorts: _sorts, form: _form }) => {
        try {
          const params: SearchRequest = {
            pageNumber: page.currentPage,
            pageSize: page.pageSize,
            orders: [
              {
                column: 'lastModifyTime',
                asc: false,
              },
            ],
          };
          const resp = await getDictTypePage(params);
          return {
            items: resp.records,
            total: resp.totalRow,
          };
        } catch (error) {
          console.error(error);
          return { items: [], total: 0 };
        }
      },
    },
  },
  toolbarConfig: {
    custom: true,
    export: true,
    refresh: true,
    resizable: true,
    zoom: true,
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });

function handleAdd() {
  typeDrawerApi.setData({ isUpdate: false });
  typeDrawerApi.open();
}

function handleEdit(row: DictType) {
  typeDrawerApi.setData({ isUpdate: true, record: row });
  typeDrawerApi.open();
}

function handleDelete(row: DictType) {
  Modal.confirm({
    title: $t('system.dict.deleteConfirmTitle'),
    content: $t('system.dict.deleteTypeConfirm', [row.name]),
    onOk: async () => {
      try {
        await deleteDictType(row.id);
        message.success($t('system.dict.deleteSuccess'));
        await gridApi.reload();
      } catch (error) {
        console.error(error);
      }
    },
  });
}

function handleManageItems(row: DictType) {
  itemDrawerApi.setData({
    typeId: row.id, // 传递字典ID用于关联字典项
  });
  itemDrawerApi.open();
}

function handleSuccess() {
  gridApi.reload();
}
</script>

<template>
  <Page auto-content-height>
    <Grid :table-title="$t('system.dict.title')">
      <template #toolbar-tools>
        <AccessControl type="code" :codes="['sys:dict:type:add']">
          <Button type="primary" @click="handleAdd">
            {{ $t('system.dict.createDict') }}
          </Button>
        </AccessControl>
      </template>

      <template #status="{ row }">
        <Tag v-if="row.status === 1" color="success">
          {{ $t('common.enabled') }}
        </Tag>
        <Tag v-else color="error">{{ $t('common.disabled') }}</Tag>
      </template>

      <template #action="{ row }">
        <AccessControl type="code" :codes="['sys:dict:type:edit']">
          <Button size="small" type="link" @click="handleEdit(row)">
            {{ $t('common.edit') }}
          </Button>
        </AccessControl>
        <AccessControl type="code" :codes="['sys:dict:item:list']">
          <Button size="small" type="link" @click="handleManageItems(row)">
            {{ $t('system.dict.item') }}
          </Button>
        </AccessControl>
        <AccessControl type="code" :codes="['sys:dict:type:delete']">
          <Button danger size="small" type="link" @click="handleDelete(row)">
            {{ $t('common.delete') }}
          </Button>
        </AccessControl>
      </template>
    </Grid>
    <TypeDrawer @success="handleSuccess" />
    <ItemDrawer @refresh="handleSuccess" />
  </Page>
</template>
