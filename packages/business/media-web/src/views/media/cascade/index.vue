<script lang="ts" setup>
import type { SearchItem, SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';

import type {
  MediaCascadePlatform,
  MediaChannel,
  MediaGateway,
  MediaServer,
} from '../../../api/media/types';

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
  deleteMediaCascadePlatform,
  getMediaCascadePlatformPage,
  pushCascadeCatalog,
  registerCascadePlatform,
  stopCascadePlatform,
} from '../../../api/media/cascade';
import { getMediaChannelList } from '../../../api/media/device';
import { getMediaGatewayList } from '../../../api/media/gateway';
import { getMediaServerList } from '../../../api/media/server';
import MediaServerHealthAlert from '../../../components/MediaServerHealthAlert.vue';
import CascadeBindDrawer from './components/cascade-bind-drawer.vue';
import CascadeFormDrawer from './components/cascade-form-drawer.vue';

defineOptions({ name: 'MediaCascadePage' });

const hasHealthyServer = ref(true);
const filters = reactive({
  keyword: '',
  onlineStatus: undefined as string | undefined,
});
const actionLoading = reactive<Record<string, boolean>>({});
const channels = ref<MediaChannel[]>([]);
const serverOptions = ref<MediaServer[]>([]);
const gatewayOptions = ref<MediaGateway[]>([]);

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: CascadeFormDrawer,
});

const [BindDrawer, bindDrawerApi] = useVbenDrawer({
  connectedComponent: CascadeBindDrawer,
});

const statusOptions = computed(() => [
  { label: $t('media.common.statusOnline'), value: 'ONLINE' },
  { label: $t('media.common.statusOffline'), value: 'OFFLINE' },
  { label: $t('media.common.statusUnknown'), value: 'UNKNOWN' },
]);

function getOnlineStatusMeta(status?: string) {
  if (status === 'ONLINE') {
    return { color: 'success', label: $t('media.common.statusOnline') };
  }
  if (status === 'OFFLINE') {
    return { color: 'error', label: $t('media.common.statusOffline') };
  }
  return { color: 'default', label: $t('media.common.statusUnknown') };
}

const gridOptions: VxeGridProps<MediaCascadePlatform> = {
  columns: [
    {
      field: 'platformName',
      minWidth: 160,
      title: $t('media.cascade.platformName'),
    },
    {
      field: 'platformCode',
      minWidth: 160,
      title: $t('media.cascade.platformCode'),
    },
    { field: 'sipId', minWidth: 190, title: $t('media.common.sipId') },
    {
      field: 'host',
      formatter: ({ row }) =>
        `${row.host || '-'}:${row.port ?? 5060} (${row.transport || 'UDP'})`,
      minWidth: 190,
      title: $t('media.cascade.host'),
    },
    {
      field: 'onlineStatus',
      slots: { default: 'onlineStatus' },
      title: $t('media.common.status'),
      width: 100,
    },
    {
      field: 'lastRegisterTime',
      formatter: ({ row }) => row.lastRegisterTime || '-',
      title: $t('media.cascade.lastRegisterTime'),
      width: 170,
    },
    {
      field: 'lastKeepaliveTime',
      formatter: ({ row }) => row.lastKeepaliveTime || '-',
      title: $t('media.cascade.lastKeepaliveTime'),
      width: 170,
    },
    {
      field: 'action',
      fixed: 'right',
      slots: { default: 'action' },
      title: $t('media.common.action'),
      width: 400,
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
              { field: 'platformName', op: 'like', val: kw },
              { field: 'platformCode', op: 'like', val: kw },
              { field: 'sipId', op: 'like', val: kw },
            ],
            logic: 'OR',
          });
        }
        if (filters.onlineStatus) {
          items.push({
            field: 'onlineStatus',
            op: 'eq',
            val: filters.onlineStatus,
          });
        }
        const params: SearchRequest = {
          items,
          logic: 'AND',
          orders: [{ asc: false, column: 'createTime' }],
          pageNumber: page.currentPage,
          pageSize: page.pageSize,
        };
        const res = await getMediaCascadePlatformPage(params);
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

async function loadMeta() {
  try {
    const req = {
      items: [],
      logic: 'AND' as const,
      orders: [{ asc: false, column: 'createTime' }],
      pageNumber: 1,
      pageSize: 500,
    };
    const [servers, gateways, channelRows] = await Promise.all([
      getMediaServerList(req),
      getMediaGatewayList(req),
      getMediaChannelList(req),
    ]);
    serverOptions.value = servers ?? [];
    gatewayOptions.value = gateways ?? [];
    channels.value = channelRows ?? [];
    hasHealthyServer.value = serverOptions.value.some(
      (item) => item.enabled && item.status === 'HEALTHY',
    );
  } catch (error) {
    console.error(error);
    message.error($t('media.cascade.loadFailed'));
  }
}

function handleSearch() {
  gridApi.reload();
}

function handleReset() {
  filters.keyword = '';
  filters.onlineStatus = undefined;
  gridApi.reload();
}

function openCreate() {
  formDrawerApi
    .setData({
      gateways: gatewayOptions.value,
      mode: 'create',
      servers: serverOptions.value,
    })
    .open();
}

function openEdit(row: MediaCascadePlatform) {
  formDrawerApi
    .setData({
      gateways: gatewayOptions.value,
      mode: 'edit',
      record: row,
      servers: serverOptions.value,
    })
    .open();
}

function openBindings(row: MediaCascadePlatform) {
  bindDrawerApi
    .setData({
      channels: channels.value,
      platform: row,
    })
    .open();
}

async function removeRow(row: MediaCascadePlatform) {
  if (!row.id) return;
  try {
    await deleteMediaCascadePlatform(row.id);
    message.success($t('media.common.deleteSuccess'));
    gridApi.reload();
  } catch (error) {
    console.error(error);
    message.error($t('media.common.deleteFailed'));
  }
}

async function doRegister(row: MediaCascadePlatform) {
  if (!row.id) return;
  actionLoading[row.id] = true;
  try {
    const ok = await registerCascadePlatform(row.id);
    if (ok) {
      message.success($t('media.cascade.registerSuccess'));
    } else {
      message.error($t('media.cascade.registerFailed'));
    }
    gridApi.reload();
  } catch (error) {
    console.error(error);
    message.error($t('media.cascade.registerFailed'));
  } finally {
    actionLoading[row.id] = false;
  }
}

async function doPushCatalog(row: MediaCascadePlatform) {
  if (!row.id) return;
  actionLoading[row.id] = true;
  try {
    const ok = await pushCascadeCatalog(row.id);
    if (ok) {
      message.success($t('media.cascade.pushCatalogSuccess'));
    } else {
      message.error($t('media.cascade.pushCatalogFailed'));
    }
  } catch (error) {
    console.error(error);
    message.error($t('media.cascade.pushCatalogFailed'));
  } finally {
    actionLoading[row.id] = false;
  }
}

async function doStop(row: MediaCascadePlatform) {
  if (!row.id) return;
  actionLoading[row.id] = true;
  try {
    const ok = await stopCascadePlatform(row.id);
    if (ok) {
      message.success($t('media.cascade.stopSuccess'));
    } else {
      message.error($t('media.cascade.stopFailed'));
    }
    gridApi.reload();
  } catch (error) {
    console.error(error);
    message.error($t('media.cascade.stopFailed'));
  } finally {
    actionLoading[row.id] = false;
  }
}

function isPlatformOnline(status?: string) {
  return status === 'ONLINE';
}

onMounted(() => {
  void loadMeta();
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
            :placeholder="$t('media.cascade.searchPlaceholder')"
            @press-enter="handleSearch"
          />
          <Select
            v-model:value="filters.onlineStatus"
            allow-clear
            class="w-36"
            :options="statusOptions"
            :placeholder="$t('media.common.status')"
            @change="handleSearch"
          />
          <Button type="primary" @click="handleSearch">
            {{ $t('media.common.search') }}
          </Button>
          <Button @click="handleReset">{{ $t('media.common.reset') }}</Button>
        </Space>
        <AccessControl type="code" :codes="['media:cascade:platform:add']">
          <Button type="primary" @click="openCreate">
            {{ $t('media.cascade.addPlatform') }}
          </Button>
        </AccessControl>
      </div>

      <Grid>
        <template #onlineStatus="{ row }">
          <Tooltip v-if="row.lastError" :title="row.lastError">
            <Tag :color="getOnlineStatusMeta(row.onlineStatus).color">
              {{ getOnlineStatusMeta(row.onlineStatus).label }}
            </Tag>
          </Tooltip>
          <Tag v-else :color="getOnlineStatusMeta(row.onlineStatus).color">
            {{ getOnlineStatusMeta(row.onlineStatus).label }}
          </Tag>
        </template>

        <template #action="{ row }">
          <Space :size="2">
            <AccessControl type="code" :codes="['media:cascade:platform:edit']">
              <Button size="small" type="link" @click="openEdit(row)">
                {{ $t('media.common.edit') }}
              </Button>
            </AccessControl>
            <AccessControl
              type="code"
              :codes="['media:cascade:list', 'media:cascade:bind']"
            >
              <Button size="small" type="link" @click="openBindings(row)">
                {{ $t('media.cascade.bindAction') }}
              </Button>
            </AccessControl>
            <AccessControl
              v-if="!isPlatformOnline(row.onlineStatus)"
              type="code"
              :codes="['media:cascade:bind']"
            >
              <Button
                :loading="Boolean(row.id && actionLoading[row.id])"
                size="small"
                type="link"
                @click="doRegister(row)"
              >
                {{ $t('media.cascade.registerAction') }}
              </Button>
            </AccessControl>
            <AccessControl
              v-if="isPlatformOnline(row.onlineStatus)"
              type="code"
              :codes="['media:cascade:bind']"
            >
              <Button
                :loading="Boolean(row.id && actionLoading[row.id])"
                size="small"
                type="link"
                @click="doPushCatalog(row)"
              >
                {{ $t('media.cascade.pushCatalogAction') }}
              </Button>
            </AccessControl>
            <AccessControl
              v-if="isPlatformOnline(row.onlineStatus)"
              type="code"
              :codes="['media:cascade:bind']"
            >
              <Button
                :loading="Boolean(row.id && actionLoading[row.id])"
                size="small"
                type="link"
                @click="doStop(row)"
              >
                {{ $t('media.common.stop') }}
              </Button>
            </AccessControl>
            <AccessControl
              type="code"
              :codes="['media:cascade:platform:delete']"
            >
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
      <BindDrawer @success="() => gridApi.reload()" />
    </div>
  </Page>
</template>
