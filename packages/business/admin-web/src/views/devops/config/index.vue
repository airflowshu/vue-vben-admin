<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { VbenFormProps } from '@flexboot4/web-kit/adapter/form';
import type {
  VxeGridListeners,
  VxeGridProps,
} from '@flexboot4/web-kit/adapter/vxe-table';

import type { SysConfig } from '../../../api/devops/sysconfig';

import { ref, watch } from 'vue';

import { AccessControl } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';
import { $t, i18n } from '@vben/locales';

import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import { Button, message, Modal, Popconfirm, Tag } from 'ant-design-vue';
import dayjs from 'dayjs';

import {
  deleteConfig,
  getConfigPage,
  toggleConfigStatus,
} from '../../../api/devops/sysconfig';
import { getConfigTypeLabel, getConfigTypeOptions } from './config-value';
import CreateConfigModal from './create-config-modal.vue';
import DetailDrawer from './detail-drawer.vue';
import EditConfigModal from './edit-config-modal.vue';

const [DetailModal, detailApi] = useVbenDrawer({
  connectedComponent: DetailDrawer,
});

const [CreateModal, createApi] = useVbenDrawer({
  connectedComponent: CreateConfigModal,
});

const [EditModal, editApi] = useVbenDrawer({
  connectedComponent: EditConfigModal,
});

const selectedRowId = ref<string>('');

// 刷新表格
function refreshGrid() {
  gridApi.reload();
}

// 状态选项
function getStatusOptions() {
  return [
    { value: 0, label: $t('common.disabled'), color: 'error' },
    { value: 1, label: $t('common.enabled'), color: 'success' },
  ];
}

function createFormSchema(): NonNullable<VbenFormProps['schema']> {
  return [
    {
      component: 'Input',
      fieldName: 'configKey',
      label: $t('devops.config.configKey'),
      componentProps: {
        placeholder: $t('devops.config.configKeySearchPlaceholder'),
      },
    },
    {
      component: 'Select',
      fieldName: 'configType',
      label: $t('devops.config.configType'),
      componentProps: {
        placeholder: $t('devops.config.configTypeRequired'),
        options: getConfigTypeOptions(),
        allowClear: true,
      },
    },
    {
      component: 'Select',
      fieldName: 'status',
      label: $t('devops.config.status'),
      componentProps: {
        placeholder: $t('devops.config.statusPlaceholder'),
        options: getStatusOptions(),
        allowClear: true,
      },
    },
  ];
}

function createGridColumns(): NonNullable<VxeGridProps<SysConfig>['columns']> {
  return [
    { field: 'configKey', title: $t('devops.config.configKey'), minWidth: 180 },
    {
      field: 'configValue',
      title: $t('devops.config.configValue'),
      minWidth: 200,
    },
    {
      field: 'configType',
      title: $t('devops.config.type'),
      width: 100,
      formatter: ({ cellValue }) => getConfigTypeLabel(cellValue),
    },
    {
      field: 'description',
      title: $t('devops.config.description'),
      minWidth: 150,
    },
    {
      field: 'status',
      title: $t('devops.config.status'),
      width: 100,
      slots: { default: 'status' },
    },
    {
      field: 'lastModifyTime',
      title: $t('devops.config.updateTime'),
      width: 180,
      formatter: ({ row }) =>
        row.lastModifyTime
          ? dayjs(row.lastModifyTime).format('YYYY-MM-DD HH:mm:ss')
          : '-',
    },
    {
      field: 'action',
      title: $t('devops.config.action'),
      width: 250,
      fixed: 'right',
      slots: { default: 'action' },
    },
  ];
}

const formOptions: VbenFormProps = {
  collapsed: true,
  schema: createFormSchema(),
  showCollapseButton: false,
  submitOnChange: true,
  submitOnEnter: true,
  wrapperClass: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4',
};

const gridOptions: VxeGridProps<SysConfig> = {
  columns: createGridColumns(),
  pagerConfig: {
    enabled: true,
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }, formValues) => {
        try {
          const params: SearchRequest = {
            pageNumber: page.currentPage,
            pageSize: page.pageSize,
            logic: 'AND',
            orders: [
              {
                column: 'createTime',
                asc: false,
              },
            ],
          };

          const items: SearchRequest['items'] = [];

          // 配置键
          if (formValues.configKey) {
            items.push({
              field: 'configKey',
              op: 'like',
              val: formValues.configKey,
            });
          }

          // 配置类型
          if (formValues.configType) {
            items.push({
              field: 'configType',
              op: 'eq',
              val: formValues.configType,
            });
          }

          // 状态
          if (formValues.status !== undefined && formValues.status !== null) {
            items.push({
              field: 'status',
              op: 'eq',
              val: formValues.status,
            });
          }

          if (items.length > 0) {
            params.items = items;
          }

          const resp = await getConfigPage(params);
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
  height: 'auto',
  rowConfig: {
    isHover: true,
    isCurrent: true,
  },
  rowClassName: ({ row }) => {
    return selectedRowId.value === row.id ? 'row-current-row' : '';
  },
  stripe: true,
};

function handleRowClick(row: SysConfig) {
  selectedRowId.value = row.id;
  detailApi.setData(row);
  detailApi.open();
}

// 切换状态
async function handleStatusChange(row: SysConfig) {
  const newStatus = row.status === 1 ? 0 : 1;
  try {
    await toggleConfigStatus(row.id, newStatus);
    message.success(
      newStatus === 1 ? $t('common.enabled') : $t('common.disabled'),
    );
    await gridApi.reload();
  } catch (error) {
    console.error(error);
    message.error($t('ui.actionMessage.operationFailed'));
  }
}

// 删除
async function handleDelete(row: SysConfig) {
  Modal.confirm({
    title: $t('devops.config.deleteConfirmTitle'),
    content: $t('devops.config.deleteConfirmContent', { key: row.configKey }),
    onOk: async () => {
      try {
        await deleteConfig(row.id);
        message.success($t('devops.config.deleteSuccess'));
        await gridApi.reload();
      } catch (error) {
        console.error(error);
        message.error($t('devops.config.deleteFailed'));
      }
    },
  });
}

// 打开编辑弹窗
function handleEdit(row: SysConfig) {
  editApi.setData(row);
  editApi.open();
}

const gridEvents: VxeGridListeners<SysConfig> = {
  cellClick: ({ row }) => {
    handleRowClick(row);
  },
};

const [Grid, gridApi] = useVbenVxeGrid<SysConfig>({
  formOptions,
  gridOptions,
  gridEvents,
});

watch(
  () => i18n.global.locale.value,
  () => {
    gridApi.setGridOptions({ columns: createGridColumns() });
    gridApi.formApi?.setState?.({ schema: createFormSchema() });
  },
);
</script>

<template>
  <Page auto-content-height>
    <Grid :table-title="$t('devops.config.title')">
      <template #status="{ row }">
        <Tag v-if="row.status === 1" color="success">
          {{ $t('common.enabled') }}
        </Tag>
        <Tag v-else color="error">{{ $t('common.disabled') }}</Tag>
      </template>

      <template #action="{ row }">
        <AccessControl type="code" :codes="['sys:config:edit']">
          <Button type="link" size="small" @click.stop="() => handleEdit(row)">
            {{ $t('common.edit') }}
          </Button>
        </AccessControl>
        <AccessControl type="code" :codes="['sys:config:edit']">
          <Popconfirm
            :title="$t('devops.config.toggleStatusConfirm')"
            @confirm="handleStatusChange(row)"
          >
            <Tag
              :color="row.status === 1 ? 'warning' : 'processing'"
              class="cursor-pointer hover:opacity-80"
              @click.stop
            >
              <template #icon>
                <IconifyIcon
                  :icon="
                    row.status === 1
                      ? 'ant-design:close-circle'
                      : 'ant-design:check-circle'
                  "
                />
              </template>
              {{
                row.status === 1
                  ? $t('devops.config.disable')
                  : $t('devops.config.enable')
              }}
            </Tag>
          </Popconfirm>
        </AccessControl>
        <AccessControl type="code" :codes="['sys:config:delete']">
          <Button
            type="link"
            size="small"
            danger
            @click.stop="() => handleDelete(row)"
          >
            {{ $t('common.delete') }}
          </Button>
        </AccessControl>
      </template>

      <template #toolbar-tools>
        <AccessControl type="code" :codes="['sys:config:add']">
          <Button type="primary" @click="createApi.open()">
            {{ $t('devops.config.createTitle') }}
          </Button>
        </AccessControl>
      </template>
    </Grid>
    <DetailModal />
    <CreateModal @success="refreshGrid" />
    <EditModal @success="refreshGrid" />
  </Page>
</template>

<style lang="scss" scoped>
:deep(
  .vxe-table--body-wrapper .vxe-table--body .vxe-body--row.row-current-row
) {
  background-color: #ecfccb !important;
}
</style>
