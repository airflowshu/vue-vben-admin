<script lang="ts" setup>
import type { SearchItem, SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';

import type {
  MediaServer,
  MediaServerHookInfo,
} from '../../../api/media/types';

import { computed, reactive, ref } from 'vue';

import { AccessControl } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { CopyOutlined } from '@ant-design/icons-vue';
import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import {
  Alert,
  Button,
  Input,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
} from 'ant-design-vue';

import {
  closeMediaServerStream,
  deleteMediaServer,
  getMediaServerHookInfo,
  getMediaServerPage,
  getMediaServerStreams,
  syncMediaServerHook,
  testMediaServer,
} from '../../../api/media/server';
import ServerFormDrawer from './components/server-form-drawer.vue';

defineOptions({ name: 'MediaServerPage' });

const filters = reactive({
  keyword: '',
  status: undefined as string | undefined,
});

const streamOpen = ref(false);
const streamLoading = ref(false);
const streamServerId = ref('');
const streamRows = ref<Array<Record<string, unknown>>>([]);

const hookOpen = ref(false);
const hookLoading = ref(false);
const hookSyncing = ref(false);
const hookInfo = ref<MediaServerHookInfo>();
const testingMap = reactive<Record<string, boolean>>({});
const syncingMap = reactive<Record<string, boolean>>({});

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: ServerFormDrawer,
});

const statusOptions = computed(() => [
  { label: $t('media.server.statusHealthy'), value: 'HEALTHY' },
  { label: $t('media.common.statusOffline'), value: 'OFFLINE' },
  { label: $t('media.common.statusUnknown'), value: 'UNKNOWN' },
]);

const streamColumns = computed(() => [
  { dataIndex: 'schema', title: $t('media.server.streamSchema'), width: 100 },
  { dataIndex: 'app', title: $t('media.server.streamApp'), width: 120 },
  { dataIndex: 'stream', title: $t('media.server.streamId') },
  {
    dataIndex: 'readerCount',
    title: $t('media.server.streamReader'),
    width: 100,
  },
  {
    dataIndex: 'aliveSecond',
    title: $t('media.server.streamAlive'),
    width: 120,
  },
  { key: 'action', title: $t('media.common.action'), width: 100 },
]);

function getServerStatusMeta(status?: string) {
  if (status === 'HEALTHY') {
    return { color: 'success', label: $t('media.server.statusHealthy') };
  }
  if (status === 'OFFLINE') {
    return { color: 'error', label: $t('media.common.statusOffline') };
  }
  if (status === 'UNHEALTHY') {
    return { color: 'warning', label: $t('media.server.statusUnhealthy') };
  }
  return { color: 'default', label: $t('media.common.statusUnknown') };
}

const gridOptions: VxeGridProps<MediaServer> = {
  columns: [
    { field: 'serverName', minWidth: 160, title: $t('media.server.name') },
    { field: 'baseUrl', minWidth: 220, title: $t('media.server.address') },
    {
      field: 'playDomain',
      formatter: ({ row }) => row.playDomain || row.publicHost || '-',
      minWidth: 180,
      title: $t('media.server.playDomain'),
    },
    {
      field: 'status',
      slots: { default: 'status' },
      title: $t('media.common.status'),
      width: 110,
    },
    {
      field: 'defaultStreamApp',
      title: $t('media.server.defaultApp'),
      width: 100,
    },
    {
      field: 'lastTestTime',
      formatter: ({ row }) => row.lastTestTime || '-',
      title: $t('media.server.lastTestTime'),
      width: 170,
    },
    {
      field: 'lastHookTime',
      formatter: ({ row }) => row.lastHookTime || '-',
      title: $t('media.server.lastHookTime'),
      width: 170,
    },
    {
      field: 'action',
      fixed: 'right',
      slots: { default: 'action' },
      title: $t('media.common.action'),
      width: 390,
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
              { field: 'serverName', op: 'like', val: kw },
              { field: 'baseUrl', op: 'like', val: kw },
            ],
            logic: 'OR',
          });
        }
        if (filters.status) {
          items.push({ field: 'status', op: 'eq', val: filters.status });
        }
        const params: SearchRequest = {
          items,
          logic: 'AND',
          orders: [{ asc: false, column: 'createTime' }],
          pageNumber: page.currentPage,
          pageSize: page.pageSize,
        };
        const res = await getMediaServerPage(params);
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

function handleSearch() {
  gridApi.reload();
}

function handleReset() {
  filters.keyword = '';
  filters.status = undefined;
  gridApi.reload();
}

function openCreate() {
  formDrawerApi.setData({ mode: 'create' }).open();
}

function openEdit(row: MediaServer) {
  formDrawerApi.setData({ mode: 'edit', record: row }).open();
}

async function removeRow(row: MediaServer) {
  if (!row.id) return;
  try {
    await deleteMediaServer(row.id);
    message.success($t('media.common.deleteSuccess'));
    gridApi.reload();
  } catch (error) {
    console.error(error);
    message.error($t('media.common.deleteFailed'));
  }
}

async function testRow(row: MediaServer) {
  if (!row.id) return;
  testingMap[row.id] = true;
  try {
    const result = await testMediaServer({ serverId: row.id });
    if (result.success) {
      message.success(
        result.version
          ? $t('media.server.testResultWithVersion', {
              message: result.message,
              version: result.version,
            })
          : result.message,
      );
    } else {
      message.warning(result.message || $t('media.server.testFailed'));
    }
    gridApi.reload();
  } catch (error) {
    console.error(error);
    message.error($t('media.server.testFailed'));
  } finally {
    testingMap[row.id] = false;
  }
}

async function viewStreams(row: MediaServer) {
  if (!row.id) return;
  streamServerId.value = row.id;
  streamOpen.value = true;
  streamLoading.value = true;
  try {
    streamRows.value = await getMediaServerStreams(row.id);
  } catch (error) {
    console.error(error);
    message.error($t('media.server.loadStreamsFailed'));
  } finally {
    streamLoading.value = false;
  }
}

async function handleCloseStream(record: Record<string, unknown>) {
  const app = String(record.app ?? '');
  const stream = String(record.stream ?? '');
  if (!streamServerId.value || !app || !stream) return;
  try {
    await closeMediaServerStream(streamServerId.value, app, stream, true);
    message.success($t('media.server.closeStreamSuccess'));
    streamRows.value = await getMediaServerStreams(streamServerId.value);
  } catch (error) {
    console.error(error);
    message.error($t('media.server.closeStreamFailed'));
  }
}

async function viewHookInfo(row: MediaServer) {
  if (!row.id) return;
  hookOpen.value = true;
  hookLoading.value = true;
  try {
    hookInfo.value = await getMediaServerHookInfo(row.id);
  } catch (error) {
    console.error(error);
    message.error($t('media.server.loadHookFailed'));
  } finally {
    hookLoading.value = false;
  }
}

async function syncHook(serverId?: string) {
  if (!serverId) return;
  syncingMap[serverId] = true;
  hookSyncing.value = true;
  try {
    await syncMediaServerHook(serverId);
    message.success($t('media.server.syncHookSuccess'));
    gridApi.reload();
  } catch (error) {
    console.error(error);
    message.error($t('media.server.syncHookFailed'));
  } finally {
    syncingMap[serverId] = false;
    hookSyncing.value = false;
  }
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    message.success($t('media.player.copySuccess'));
  } catch (error) {
    console.error(error);
    message.warning($t('media.player.copyFailed'));
  }
}
</script>

<template>
  <Page auto-content-height>
    <div class="flex flex-col gap-3">
      <div
        class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3"
      >
        <Space wrap>
          <Input
            v-model:value="filters.keyword"
            allow-clear
            class="w-60"
            :placeholder="$t('media.server.searchPlaceholder')"
            @press-enter="handleSearch"
          />
          <Select
            v-model:value="filters.status"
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
        <AccessControl type="code" :codes="['media:server:add']">
          <Button type="primary" @click="openCreate">
            {{ $t('media.server.addServer') }}
          </Button>
        </AccessControl>
      </div>

      <Grid>
        <template #status="{ row }">
          <Tooltip v-if="row.lastError" :title="row.lastError">
            <Tag :color="getServerStatusMeta(row.status).color">
              {{ getServerStatusMeta(row.status).label }}
            </Tag>
          </Tooltip>
          <Tag v-else :color="getServerStatusMeta(row.status).color">
            {{ getServerStatusMeta(row.status).label }}
          </Tag>
        </template>

        <template #action="{ row }">
          <Space :size="4">
            <AccessControl type="code" :codes="['media:server:edit']">
              <Button size="small" type="link" @click="openEdit(row)">
                {{ $t('media.common.edit') }}
              </Button>
            </AccessControl>
            <AccessControl type="code" :codes="['media:server:test']">
              <Button
                :loading="Boolean(row.id && testingMap[row.id])"
                size="small"
                type="link"
                @click="testRow(row)"
              >
                {{ $t('media.common.test') }}
              </Button>
            </AccessControl>
            <AccessControl type="code" :codes="['media:server:list']">
              <Button size="small" type="link" @click="viewStreams(row)">
                {{ $t('media.server.streamsAction') }}
              </Button>
            </AccessControl>
            <AccessControl type="code" :codes="['media:server:test']">
              <Button size="small" type="link" @click="viewHookInfo(row)">
                {{ $t('media.server.hookAction') }}
              </Button>
            </AccessControl>
            <AccessControl type="code" :codes="['media:server:test']">
              <Button
                :loading="Boolean(row.id && syncingMap[row.id])"
                size="small"
                type="link"
                @click="syncHook(row.id)"
              >
                {{ $t('media.server.syncHookAction') }}
              </Button>
            </AccessControl>
            <AccessControl type="code" :codes="['media:server:delete']">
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

      <Modal
        v-model:open="streamOpen"
        :footer="null"
        :title="$t('media.server.streamListTitle')"
        width="920px"
      >
        <Table
          :columns="streamColumns"
          :data-source="streamRows"
          :loading="streamLoading"
          :pagination="{ pageSize: 10 }"
          :row-key="
            (rec: Record<string, unknown>) =>
              `${String(rec.schema)}-${String(rec.app)}-${String(rec.stream)}`
          "
          size="small"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'action'">
              <AccessControl type="code" :codes="['media:server:test']">
                <Popconfirm
                  :title="
                    $t('media.server.closeStreamConfirm', {
                      app: String(record.app ?? ''),
                      stream: String(record.stream ?? ''),
                    })
                  "
                  @confirm="handleCloseStream(record)"
                >
                  <Button danger size="small" type="link">
                    {{ $t('media.server.closeStreamAction') }}
                  </Button>
                </Popconfirm>
              </AccessControl>
            </template>
          </template>
        </Table>
      </Modal>

      <Modal
        v-model:open="hookOpen"
        :title="$t('media.server.hookConfigTitle')"
        width="820px"
      >
        <Alert
          class="mb-4"
          :message="$t('media.server.hookTip')"
          show-icon
          type="info"
        />
        <div v-if="hookInfo && !hookLoading" class="flex flex-col gap-3">
          <div>
            <strong class="mb-1 block text-xs">hook.admin_params</strong>
            <Input.Group compact class="flex">
              <Input :value="hookInfo.adminParams" readonly />
              <Button @click="copyText(hookInfo.adminParams)">
                <template #icon><CopyOutlined /></template>
              </Button>
            </Input.Group>
          </div>
          <div v-for="(url, key) in hookInfo.urls" :key="key">
            <strong class="mb-1 block text-xs">{{ key }}</strong>
            <Input.Group compact class="flex">
              <Input :value="url" readonly />
              <Button @click="copyText(url)">
                <template #icon><CopyOutlined /></template>
              </Button>
            </Input.Group>
          </div>
        </div>
        <template #footer>
          <Space>
            <Button @click="hookOpen = false">
              {{ $t('media.common.cancel') }}
            </Button>
            <AccessControl type="code" :codes="['media:server:test']">
              <Button
                :loading="hookSyncing"
                type="primary"
                @click="syncHook(hookInfo?.serverId)"
              >
                {{ $t('media.server.syncHookAction') }}
              </Button>
            </AccessControl>
          </Space>
        </template>
      </Modal>
    </div>
  </Page>
</template>
