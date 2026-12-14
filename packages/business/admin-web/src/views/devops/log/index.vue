<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { VbenFormProps } from '@flexboot4/web-kit/adapter/form';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';

import { ref, watch } from 'vue';

import { Page, useVbenDrawer } from '@vben/common-ui';
import { $t, i18n } from '@vben/locales';

import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import { Tag } from 'ant-design-vue';
import dayjs from 'dayjs';

import { getOperLogPage } from '../../../api/system/operlog';
import DetailDrawer from './detail-drawer.vue';

const [DetailModal, detailApi] = useVbenDrawer({
  connectedComponent: DetailDrawer,
});

// 业务类型翻译
const businessTypeKeys: Record<number, string> = {
  0: 'devops.log.businessTypes.other',
  1: 'devops.log.businessTypes.insert',
  2: 'devops.log.businessTypes.update',
  3: 'devops.log.businessTypes.delete',
  4: 'devops.log.businessTypes.api',
  5: 'devops.log.businessTypes.export',
  6: 'devops.log.businessTypes.import',
  7: 'devops.log.businessTypes.query',
  8: 'devops.log.businessTypes.login',
  9: 'devops.log.businessTypes.logout',
  10: 'devops.log.businessTypes.upload',
};

const operatorTypeKeys: Record<number, string> = {
  0: 'devops.log.operatorTypes.other',
  1: 'devops.log.operatorTypes.manage',
  2: 'devops.log.operatorTypes.mobile',
};

function getBusinessTypeOptions() {
  return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((value) => {
    const key = businessTypeKeys[value];
    return {
      value,
      label: key ? $t(key) : String(value),
    };
  });
}

function getBusinessTypeLabel(type?: number, fallback?: string): string {
  const key = type === undefined ? undefined : businessTypeKeys[type];
  return key ? $t(key) : (fallback ?? '-');
}

function getOperatorTypeLabel(type?: number, fallback?: string): string {
  const key = type === undefined ? undefined : operatorTypeKeys[type];
  return key ? $t(key) : (fallback ?? '-');
}

function createFormSchema(): NonNullable<VbenFormProps['schema']> {
  return [
    {
      component: 'Input',
      fieldName: 'title',
      label: $t('devops.log.moduleTitle'),
      componentProps: {
        placeholder: $t('devops.log.modulePlaceholder'),
      },
    },
    {
      component: 'Input',
      fieldName: 'operName',
      label: $t('devops.log.operName'),
      componentProps: {
        placeholder: $t('devops.log.operNamePlaceholder'),
      },
    },
    {
      component: 'Select',
      fieldName: 'businessType',
      label: $t('devops.log.businessType'),
      componentProps: {
        placeholder: $t('devops.log.businessTypePlaceholder'),
        options: getBusinessTypeOptions(),
        allowClear: true,
      },
    },
    {
      component: 'Select',
      fieldName: 'status',
      label: $t('devops.log.operStatus'),
      componentProps: {
        placeholder: $t('devops.log.statusPlaceholder'),
        options: [
          { value: 0, label: $t('devops.log.statusNormal') },
          { value: 1, label: $t('devops.log.statusAbnormal') },
        ],
        allowClear: true,
      },
    },
    {
      component: 'RangePicker',
      fieldName: 'operTime',
      label: $t('devops.log.operTime'),
      componentProps: {
        format: 'YYYY-MM-DD HH:mm:ss',
        showTime: { format: 'HH:mm:ss' },
      },
    },
  ];
}

function createGridColumns(): NonNullable<VxeGridProps['columns']> {
  return [
    { field: 'title', title: $t('devops.log.moduleTitle'), minWidth: 120 },
    {
      field: 'businessType',
      title: $t('devops.log.businessType'),
      width: 100,
      slots: { default: 'businessType' },
    },
    {
      field: 'operatorType',
      title: $t('devops.log.operatorType'),
      width: 100,
      slots: { default: 'operatorType' },
    },
    { field: 'operName', title: $t('devops.log.operName'), width: 100 },
    {
      field: 'requestMethod',
      title: $t('devops.log.requestMethod'),
      width: 100,
      slots: { default: 'requestMethod' },
    },
    { field: 'operUrl', title: $t('devops.log.operUrl'), minWidth: 180 },
    { field: 'operIp', title: $t('devops.log.operIp'), width: 140 },
    { field: 'operLocation', title: $t('devops.log.operLocation'), width: 120 },
    {
      field: 'status',
      title: $t('devops.log.status'),
      width: 80,
      slots: { default: 'status' },
    },
    { field: 'operTime', title: $t('devops.log.operTime'), width: 180 },
    { field: 'costTime', title: $t('devops.log.costTime'), width: 90 },
  ];
}

const formOptions: VbenFormProps = {
  collapsed: false,
  schema: createFormSchema(),
  showCollapseButton: true,
  submitOnChange: true,
  submitOnEnter: true,
  wrapperClass: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4',
};

const selectedRowId = ref<string>('');

const gridOptions: VxeGridProps = {
  columns: createGridColumns(),
  pagerConfig: {
    enabled: true,
  },
  exportConfig: {
    remote: true,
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
                column: 'operTime',
                asc: false,
              },
            ],
          };

          const items: SearchRequest['items'] = [];

          // 标题
          if (formValues.title) {
            items.push({
              field: 'title',
              op: 'like',
              val: formValues.title,
            });
          }

          // 操作人员
          if (formValues.operName) {
            items.push({
              field: 'operName',
              op: 'like',
              val: formValues.operName,
            });
          }

          // 业务类型
          if (
            formValues.businessType !== undefined &&
            formValues.businessType !== null
          ) {
            items.push({
              field: 'businessType',
              op: 'eq',
              val: formValues.businessType,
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

          // 操作时间范围
          if (
            formValues.operTime &&
            Array.isArray(formValues.operTime) &&
            formValues.operTime.length === 2
          ) {
            const formatTime = (val: any) => {
              if (dayjs.isDayjs(val)) {
                return val.format('YYYY-MM-DD HH:mm:ss');
              }
              if (typeof val === 'string') {
                return val;
              }
              return String(val);
            };
            items.push({
              logic: 'AND',
              children: [
                {
                  field: 'operTime',
                  op: 'gt',
                  val: formatTime(formValues.operTime[0]),
                },
                {
                  field: 'operTime',
                  op: 'lt',
                  val: formatTime(formValues.operTime[1]),
                },
              ],
            });
          }

          if (items.length > 0) {
            params.items = items;
          }

          const resp = await getOperLogPage(params);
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

function handleRowClick(row: any) {
  selectedRowId.value = row.id;
  detailApi.setData(row);
  detailApi.open();
}

const gridEvents = {
  cellClick: ({ row }: any) => {
    handleRowClick(row);
  },
};

const [Grid, gridApi] = useVbenVxeGrid({
  formOptions,
  gridOptions,
  gridEvents,
} as any);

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
    <Grid :table-title="$t('devops.log.title')">
      <template #businessType="{ row }">
        <Tag color="blue">
          {{ getBusinessTypeLabel(row.businessType, row.businessTypeStr) }}
        </Tag>
      </template>

      <template #operatorType="{ row }">
        <Tag color="cyan">
          {{ getOperatorTypeLabel(row.operatorType, row.operatorTypeStr) }}
        </Tag>
      </template>

      <template #status="{ row }">
        <Tag v-if="row.status === 0" color="success">
          {{ $t('devops.log.statusNormal') }}
        </Tag>
        <Tag v-else color="error">{{ $t('devops.log.statusAbnormal') }}</Tag>
      </template>

      <template #requestMethod="{ row }">
        <Tag v-if="row.requestMethod === 'GET'" color="green">GET</Tag>
        <Tag v-else-if="row.requestMethod === 'POST'" color="blue">POST</Tag>
        <Tag v-else-if="row.requestMethod === 'PUT'" color="orange">PUT</Tag>
        <Tag v-else-if="row.requestMethod === 'DELETE'" color="red">DELETE</Tag>
        <Tag v-else>{{ row.requestMethod }}</Tag>
      </template>
    </Grid>
    <DetailModal />
  </Page>
</template>

<style lang="scss" scoped>
:deep(
  .vxe-table--body-wrapper .vxe-table--body .vxe-body--row.row-current-row
) {
  background-color: #ecfccb !important;
}
</style>
