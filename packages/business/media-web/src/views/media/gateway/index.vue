<script lang="ts" setup>
import type { SearchItem, SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';

import type { MediaGateway } from '../../../api/media/types';

import { computed, onMounted, reactive, ref } from 'vue';

import { AccessControl } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import {
  Button,
  Input,
  message,
  Popconfirm,
  Select,
  Space,
  Tag,
  Tooltip,
} from 'ant-design-vue';

import {
  deleteMediaGateway,
  getMediaGatewayPage,
  reloadMediaGateway,
  startMediaGateway,
  stopMediaGateway,
} from '../../../api/media/gateway';
import { getMediaServerList } from '../../../api/media/server';
import MediaServerHealthAlert from '../../../components/MediaServerHealthAlert.vue';
import GatewayFormDrawer from './components/gateway-form-drawer.vue';

defineOptions({ name: 'MediaGatewayPage' });

const hasHealthyServer = ref(true);
const filters = reactive({
  keyword: '',
  runtimeStatus: undefined as string | undefined,
});
const actionLoading = reactive<Record<string, boolean>>({});

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: GatewayFormDrawer,
});

const statusOptions = computed(() => [
  { label: $t('media.common.statusRunning'), value: 'RUNNING' },
  { label: $t('media.common.statusStarting'), value: 'STARTING' },
  { label: $t('media.common.statusStopped'), value: 'STOPPED' },
  { label: $t('media.common.statusError'), value: 'ERROR' },
]);

function getRuntimeStatusMeta(status?: string) {
  if (status === 'RUNNING') {
    return { color: 'success', label: $t('media.common.statusRunning') };
  }
  if (status === 'STARTING') {
    return { color: 'processing', label: $t('media.common.statusStarting') };
  }
  if (status === 'ERROR') {
    return { color: 'error', label: $t('media.common.statusError') };
  }
  return { color: 'default', label: $t('media.common.statusStopped') };
}

const gridOptions: VxeGridProps<MediaGateway> = {
  columns: [
    {
      field: 'gatewayName',
      minWidth: 160,
      slots: { default: 'gatewayName' },
      title: $t('media.gateway.name'),
    },
    { field: 'gatewayCode', minWidth: 170, title: $t('media.gateway.code') },
    { field: 'sipId', minWidth: 190, title: $t('media.common.sipId') },
    { field: 'sipDomain', width: 130, title: $t('media.gateway.domain') },
    {
      field: 'transport',
      formatter: ({ row }) =>
        `${row.transport || 'UDP'} :${row.localPort ?? 5060}`,
      title: $t('media.gateway.transportShort'),
      width: 110,
    },
    {
      field: 'runtimeStatus',
      slots: { default: 'runtimeStatus' },
      title: $t('media.gateway.runtimeStatus'),
      width: 110,
    },
    {
      field: 'enabled',
      slots: { default: 'enabled' },
      title: $t('media.common.enabled'),
      width: 90,
    },
    {
      field: 'lastStartTime',
      formatter: ({ row }) => row.lastStartTime || '-',
      title: $t('media.gateway.lastStartTime'),
      width: 170,
    },
    {
      field: 'action',
      fixed: 'right',
      slots: { default: 'action' },
      title: $t('media.common.action'),
      width: 320,
    },
  ],
  pagerConfig: { enabled: true },
  proxyConfig: {
    ajax: {
      query: async ({ page }) => {
        const items: SearchItem[] = [];
        const kw = filters.keyword.trim();
        if (kw) {
          items.push({
            children: [
              { field: 'gatewayName', op: 'like', val: kw },
              { field: 'gatewayCode', op: 'like', val: kw },
              { field: 'sipId', op: 'like', val: kw },
            ],
            logic: 'OR',
          });
        }
        if (filters.runtimeStatus) {
          items.push({
            field: 'runtimeStatus',
            op: 'eq',
            val: filters.runtimeStatus,
          });
        }
        const params: SearchRequest = {
          items,
          logic: 'AND',
          orders: [{ asc: false, column: 'createTime' }],
          pageNumber: page.currentPage,
          pageSize: page.pageSize,
        };
        const res = await getMediaGatewayPage(params);
        return {
          items: res.records ?? [],
          total: res.totalRow ?? 0,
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

async function checkHealthyServer() {
  try {
    const servers = await getMediaServerList({
      items: [],
      logic: 'AND',
      orders: [{ asc: false, column: 'createTime' }],
      pageNumber: 1,
      pageSize: 50,
    });
    hasHealthyServer.value = servers.some(
      (item) => item.enabled && item.status === 'HEALTHY',
    );
  } catch (error) {
    console.error(error);
  }
}

function handleSearch() {
  gridApi.reload();
}

function handleReset() {
  filters.keyword = '';
  filters.runtimeStatus = undefined;
  gridApi.reload();
}

function openCreate() {
  formDrawerApi.setData({ mode: 'create' }).open();
}

function openEdit(row: MediaGateway) {
  formDrawerApi.setData({ mode: 'edit', record: row }).open();
}

async function removeRow(row: MediaGateway) {
  if (!row.id) return;
  try {
    await deleteMediaGateway(row.id);
    message.success($t('media.common.deleteSuccess'));
    gridApi.reload();
  } catch (error) {
    console.error(error);
    message.error($t('media.common.deleteFailed'));
  }
}

async function reloadRow(row: MediaGateway) {
  if (!row.id) return;
  actionLoading[row.id] = true;
  try {
    const ok = await reloadMediaGateway({ autoStart: true, gatewayId: row.id });
    if (ok) {
      message.success($t('media.gateway.reloadSuccess'));
    } else {
      message.error($t('media.gateway.reloadFailed'));
    }
    gridApi.reload();
  } catch (error) {
    console.error(error);
    message.error($t('media.gateway.reloadFailed'));
  } finally {
    actionLoading[row.id] = false;
  }
}

async function startRow(row: MediaGateway) {
  if (!row.id) return;
  actionLoading[row.id] = true;
  try {
    const ok = await startMediaGateway(row.id);
    if (ok) {
      message.success($t('media.gateway.startSuccess'));
    } else {
      message.error($t('media.gateway.startFailed'));
    }
    gridApi.reload();
  } catch (error) {
    console.error(error);
    message.error($t('media.gateway.startFailed'));
  } finally {
    actionLoading[row.id] = false;
  }
}

async function stopRow(row: MediaGateway) {
  if (!row.id) return;
  actionLoading[row.id] = true;
  try {
    const ok = await stopMediaGateway(row.id);
    if (ok) {
      message.success($t('media.gateway.stopSuccess'));
    } else {
      message.error($t('media.gateway.stopFailed'));
    }
    gridApi.reload();
  } catch (error) {
    console.error(error);
    message.error($t('media.gateway.stopFailed'));
  } finally {
    actionLoading[row.id] = false;
  }
}

function isGatewayRunning(status?: string) {
  return status === 'RUNNING' || status === 'STARTING';
}

onMounted(() => {
  void checkHealthyServer();
});
</script>

<template>
  <Page auto-content-height>
    <div class="flex flex-col gap-3">
      <MediaServerHealthAlert :has-healthy-server="hasHealthyServer" />

      <div
        class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3"
      >
        <Space wrap>
          <Input
            v-model:value="filters.keyword"
            allow-clear
            class="w-64"
            :placeholder="$t('media.gateway.searchPlaceholder')"
            @press-enter="handleSearch"
          />
          <Select
            v-model:value="filters.runtimeStatus"
            allow-clear
            class="w-36"
            :options="statusOptions"
            :placeholder="$t('media.gateway.runtimeStatus')"
            @change="handleSearch"
          />
          <Button type="primary" @click="handleSearch">
            {{ $t('media.common.search') }}
          </Button>
          <Button @click="handleReset">{{ $t('media.common.reset') }}</Button>
        </Space>
        <AccessControl type="code" :codes="['media:gateway:add']">
          <Button type="primary" @click="openCreate">
            {{ $t('media.gateway.addGateway') }}
          </Button>
        </AccessControl>
      </div>

      <Grid>
        <template #gatewayName="{ row }">
          <Space :size="6">
            <span>{{ row.gatewayName }}</span>
            <Tag v-if="row.active" color="gold">
              {{ $t('media.gateway.activeGateway') }}
            </Tag>
          </Space>
        </template>

        <template #runtimeStatus="{ row }">
          <Tooltip v-if="row.lastError" :title="row.lastError">
            <Tag :color="getRuntimeStatusMeta(row.runtimeStatus).color">
              {{ getRuntimeStatusMeta(row.runtimeStatus).label }}
            </Tag>
          </Tooltip>
          <Tag v-else :color="getRuntimeStatusMeta(row.runtimeStatus).color">
            {{ getRuntimeStatusMeta(row.runtimeStatus).label }}
          </Tag>
        </template>

        <template #enabled="{ row }">
          <Tag :color="row.enabled ? 'blue' : 'default'">
            {{
              row.enabled
                ? $t('media.common.enabled')
                : $t('media.common.disabled')
            }}
          </Tag>
        </template>

        <template #action="{ row }">
          <Space :size="4">
            <AccessControl type="code" :codes="['media:gateway:edit']">
              <Button size="small" type="link" @click="openEdit(row)">
                {{ $t('media.common.edit') }}
              </Button>
            </AccessControl>
            <AccessControl
              v-if="isGatewayRunning(row.runtimeStatus)"
              type="code"
              :codes="['media:gateway:reload']"
            >
              <Button
                :loading="Boolean(row.id && actionLoading[row.id])"
                size="small"
                type="link"
                @click="reloadRow(row)"
              >
                {{ $t('media.gateway.reloadAction') }}
              </Button>
            </AccessControl>
            <AccessControl
              v-if="!isGatewayRunning(row.runtimeStatus)"
              type="code"
              :codes="['media:gateway:reload']"
            >
              <Button
                :loading="Boolean(row.id && actionLoading[row.id])"
                size="small"
                type="link"
                @click="startRow(row)"
              >
                {{ $t('media.common.start') }}
              </Button>
            </AccessControl>
            <AccessControl
              v-if="isGatewayRunning(row.runtimeStatus)"
              type="code"
              :codes="['media:gateway:reload']"
            >
              <Button
                :loading="Boolean(row.id && actionLoading[row.id])"
                size="small"
                type="link"
                @click="stopRow(row)"
              >
                {{ $t('media.common.stop') }}
              </Button>
            </AccessControl>
            <AccessControl type="code" :codes="['media:gateway:delete']">
              <Popconfirm
                :title="$t('media.common.deleteConfirm')"
                @confirm="removeRow(row)"
              >
                <Button danger size="small" type="link">
                  {{ $t('common.delete') }}
                </Button>
              </Popconfirm>
            </AccessControl>
          </Space>
        </template>
      </Grid>

      <FormDrawer @success="() => gridApi.reload()" />
    </div>
  </Page>
</template>
