<script lang="ts" setup>
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';

import type { DictItem } from '../../../api/system/dict';

import { ref } from 'vue';

import { AccessControl } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import { Button, message, Modal, Tag } from 'ant-design-vue';

import { deleteDictItem, getDictItemList } from '../../../api/system/dict';
import ItemModal from './dict-item-modal.vue';

const gridOptions: VxeGridProps<DictItem> = {
  columns: [
    { field: 'itemText', title: $t('system.dict.itemName'), minWidth: 120 },
    { field: 'itemValue', title: $t('system.dict.itemValue'), width: 100 },
    { field: 'itemCode', title: $t('system.dict.itemCode'), width: 100 },
    { field: 'orderNo', title: $t('system.dict.orderNo'), width: 80 },
    {
      field: 'status',
      title: $t('system.dict.status'),
      width: 80,
      slots: { default: 'status' },
    },
    { field: 'remark', title: $t('system.dict.remark'), minWidth: 150 },
    {
      field: 'action',
      title: $t('system.dict.operation'),
      width: 140,
      fixed: 'right',
      slots: { default: 'action' },
    },
  ],
  data: [],
  pagerConfig: {
    enabled: false,
  },
  toolbarConfig: {
    custom: true,
    slots: { tools: 'toolbar-tools' },
  },
  height: 'auto',
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });
const [ItemDrawer, itemDrawerApi] = useVbenDrawer({
  connectedComponent: ItemModal,
});

const currentTypeId = ref<string>('');

async function fetchItems() {
  if (!currentTypeId.value) {
    return;
  }
  try {
    gridApi.setLoading(true);
    const items = await getDictItemList({
      pageNumber: 0,
      pageSize: 0,
      logic: 'AND',
      items: [{ field: 'typeId', op: 'eq', val: currentTypeId.value }],
      orders: [{ column: 'orderNo', asc: true }],
    });
    gridApi.setGridOptions({ data: items });
  } catch (error) {
    console.error('Failed to fetch dict items:', error);
  } finally {
    gridApi.setLoading(false);
  }
}

const [Drawer, drawerApi] = useVbenDrawer<any>({
  showCancelButton: false,
  showConfirmButton: false,
  onOpenChange(isOpen) {
    if (isOpen) {
      const { typeId } = drawerApi.getData() || {};
      if (typeId) {
        currentTypeId.value = typeId;
        fetchItems();
      }
    } else {
      currentTypeId.value = '';
      gridApi.setGridOptions({ data: [] });
    }
  },
});

function handleAdd() {
  itemDrawerApi.setData({ isUpdate: false, typeId: currentTypeId.value });
  itemDrawerApi.open();
}

function handleEdit(row: DictItem) {
  itemDrawerApi.setData({
    isUpdate: true,
    record: row,
    typeId: currentTypeId.value,
  });
  itemDrawerApi.open();
}

function handleDelete(row: DictItem) {
  Modal.confirm({
    title: $t('system.dict.deleteConfirmTitle'),
    content: $t('system.dict.deleteItemConfirm', [row.itemText]),
    onOk: async () => {
      try {
        await deleteDictItem(row.id);
        message.success($t('system.dict.deleteSuccess'));
        fetchItems();
      } catch (error) {
        console.error(error);
      }
    },
  });
}

function handleItemSuccess() {
  fetchItems();
}
</script>

<template>
  <Drawer :title="$t('system.dict.itemManage')" class="w-[800px]">
    <div class="flex h-full flex-col">
      <Grid>
        <template #toolbar-tools>
          <AccessControl type="code" :codes="['sys:dict:item:add']">
            <Button type="primary" @click="handleAdd">
              {{ $t('system.dict.createItem') }}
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
          <AccessControl type="code" :codes="['sys:dict:item:edit']">
            <Button type="link" size="small" @click="handleEdit(row)">
              {{ $t('common.edit') }}
            </Button>
          </AccessControl>
          <AccessControl type="code" :codes="['sys:dict:item:delete']">
            <Button type="link" danger size="small" @click="handleDelete(row)">
              {{ $t('common.delete') }}
            </Button>
          </AccessControl>
        </template>
      </Grid>
      <ItemDrawer @success="handleItemSuccess" />
    </div>
  </Drawer>
</template>
