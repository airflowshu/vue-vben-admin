<script lang="ts" setup>
import type {
  MediaServer,
  MediaServerHookInfo,
} from '../../../api/media/types';

import { computed, onMounted, reactive, ref } from 'vue';

import { Page } from '@vben/common-ui';
import { $t } from '@vben/locales';

import {
  Button,
  Drawer,
  Form,
  Input,
  message,
  Popconfirm,
  Space,
  Switch,
  Table,
  Tag,
} from 'ant-design-vue';

import {
  createMediaServer,
  deleteMediaServer,
  getMediaServerHookInfo,
  getMediaServerList,
  getMediaServerStreams,
  syncMediaServerHook,
  testMediaServer,
  updateMediaServer,
} from '../../../api/media/server';

defineOptions({ name: 'MediaServerPage' });

const loading = ref(false);
const saving = ref(false);
const open = ref(false);
const streamOpen = ref(false);
const hookOpen = ref(false);
const rows = ref<MediaServer[]>([]);
const streamRows = ref<Array<Record<string, any>>>([]);
const hookInfo = ref<MediaServerHookInfo>();
const formModel = reactive<MediaServer>({
  enabled: true,
  hookEnabled: true,
  serverType: 'ZLMEDIAKIT',
});

const columns = computed(() => [
  { title: $t('media.server.name'), dataIndex: 'serverName' },
  { title: $t('media.server.address'), dataIndex: 'baseUrl' },
  { title: $t('media.server.playDomain'), dataIndex: 'playDomain' },
  { title: $t('media.common.status'), dataIndex: 'status' },
  { title: $t('media.server.defaultApp'), dataIndex: 'defaultStreamApp' },
  { title: $t('media.server.lastTestTime'), dataIndex: 'lastTestTime' },
  { title: $t('media.common.action'), key: 'action', width: 360 },
]);

const streamColumns = computed(() => [
  { title: $t('media.server.streamSchema'), dataIndex: 'schema' },
  { title: $t('media.server.streamApp'), dataIndex: 'app' },
  { title: $t('media.server.streamId'), dataIndex: 'stream' },
  { title: $t('media.server.streamReader'), dataIndex: 'readerCount' },
  { title: $t('media.server.streamAlive'), dataIndex: 'aliveSecond' },
]);

function getServerStatusLabel(status?: string) {
  if (status === 'HEALTHY') {
    return $t('media.server.statusHealthy');
  }
  if (status === 'UNHEALTHY') {
    return $t('media.server.statusUnhealthy');
  }
  if (status === 'OFFLINE') {
    return $t('media.common.statusOffline');
  }
  if (!status || status === 'UNKNOWN') {
    return $t('media.common.statusUnknown');
  }
  return status;
}

function createSearch() {
  return {
    pageNumber: 1,
    pageSize: 200,
    logic: 'AND' as const,
    orders: [{ column: 'createTime', asc: false }],
    items: [],
  };
}

async function loadRows() {
  loading.value = true;
  try {
    rows.value = await getMediaServerList(createSearch());
  } catch (error) {
    console.error(error);
    message.error($t('media.server.loadFailed'));
  } finally {
    loading.value = false;
  }
}

function resetForm() {
  Object.assign(formModel, {
    id: undefined,
    serverName: '',
    serverType: 'ZLMEDIAKIT',
    baseUrl: '',
    apiSecret: '',
    hookSecret: '',
    publicHost: '',
    playDomain: '',
    rtpIp: '',
    rtpPortStart: 0,
    rtpPortEnd: 0,
    defaultStreamApp: 'rtp',
    enabled: true,
    hookEnabled: true,
    remark: '',
  });
}

function editRow(row?: MediaServer) {
  resetForm();
  if (row) {
    Object.assign(formModel, row);
  }
  open.value = true;
}

async function submitForm() {
  saving.value = true;
  try {
    await (formModel.id
      ? updateMediaServer(formModel.id, formModel)
      : createMediaServer(formModel));
    open.value = false;
    message.success($t('media.common.saveSuccess'));
    await loadRows();
  } catch (error) {
    console.error(error);
    message.error($t('media.common.saveFailed'));
  } finally {
    saving.value = false;
  }
}

async function removeRow(row: MediaServer) {
  if (!row.id) return;
  try {
    await deleteMediaServer(row.id);
    message.success($t('media.common.deleteSuccess'));
    await loadRows();
  } catch (error) {
    console.error(error);
    message.error($t('media.common.deleteFailed'));
  }
}

async function testRow(row: MediaServer) {
  try {
    const result = await testMediaServer({ serverId: row.id });
    message[result.success ? 'success' : 'warning'](
      result.version
        ? $t('media.server.testResultWithVersion', {
            message: result.message,
            version: result.version,
          })
        : result.message,
    );
    await loadRows();
  } catch (error) {
    console.error(error);
    message.error($t('media.server.testFailed'));
  }
}

async function viewStreams(row: MediaServer) {
  if (!row.id) return;
  try {
    streamRows.value = await getMediaServerStreams(row.id);
    streamOpen.value = true;
  } catch (error) {
    console.error(error);
    message.error($t('media.server.loadStreamsFailed'));
  }
}

async function viewHookInfo(row: MediaServer) {
  if (!row.id) return;
  try {
    hookInfo.value = await getMediaServerHookInfo(row.id);
    hookOpen.value = true;
  } catch (error) {
    console.error(error);
    message.error($t('media.server.loadHookFailed'));
  }
}

async function syncHook(row: MediaServer) {
  if (!row.id) return;
  try {
    await syncMediaServerHook(row.id);
    message.success($t('media.server.syncHookSuccess'));
    await loadRows();
  } catch (error) {
    console.error(error);
    message.error($t('media.server.syncHookFailed'));
  }
}

onMounted(() => {
  loadRows();
});
</script>

<template>
  <Page auto-content-height>
    <div class="media-page">
      <div class="media-page__header">
        <div>
          <h3>{{ $t('media.server.title') }}</h3>
          <p>{{ $t('media.server.description') }}</p>
        </div>
        <Space>
          <Button @click="loadRows">{{ $t('common.refresh') }}</Button>
          <Button type="primary" @click="editRow()">
            {{ $t('media.server.addServer') }}
          </Button>
        </Space>
      </div>

      <Table
        :columns="columns"
        :data-source="rows"
        :loading="loading"
        row-key="id"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.dataIndex === 'status'">
            <Tag :color="record.status === 'HEALTHY' ? 'success' : 'default'">
              {{ getServerStatusLabel(record.status) }}
            </Tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <Space>
              <Button size="small" @click="editRow(record)">
                {{ $t('media.common.edit') }}
              </Button>
              <Button size="small" @click="testRow(record)">
                {{ $t('media.common.test') }}
              </Button>
              <Button size="small" @click="viewStreams(record)">
                {{ $t('media.server.streamsAction') }}
              </Button>
              <Button size="small" @click="viewHookInfo(record)">
                {{ $t('media.server.hookAction') }}
              </Button>
              <Button size="small" @click="syncHook(record)">
                {{ $t('media.server.syncHookAction') }}
              </Button>
              <Popconfirm
                :title="$t('media.common.deleteConfirm')"
                @confirm="removeRow(record)"
              >
                <Button size="small" danger>{{ $t('common.delete') }}</Button>
              </Popconfirm>
            </Space>
          </template>
        </template>
      </Table>

      <Drawer
        v-model:open="open"
        :title="
          formModel.id
            ? $t('media.server.editTitle')
            : $t('media.server.createTitle')
        "
        :loading="saving"
        width="560px"
        @confirm="submitForm"
      >
        <Form layout="horizontal" label-class="drawer-form-label">
          <Form.Item :label="$t('media.server.serverName')">
            <Input v-model:value="formModel.serverName" />
          </Form.Item>
          <Form.Item :label="$t('media.server.baseUrl')">
            <Input v-model:value="formModel.baseUrl" />
          </Form.Item>
          <Form.Item :label="$t('media.server.apiSecret')">
            <Input v-model:value="formModel.apiSecret" />
          </Form.Item>
          <Form.Item :label="$t('media.server.hookSecret')">
            <Input v-model:value="formModel.hookSecret" />
          </Form.Item>
          <Form.Item :label="$t('media.server.playDomain')">
            <Input v-model:value="formModel.playDomain" />
          </Form.Item>
          <Form.Item :label="$t('media.server.publicHost')">
            <Input v-model:value="formModel.publicHost" />
          </Form.Item>
          <Form.Item :label="$t('media.server.defaultStreamApp')">
            <Input v-model:value="formModel.defaultStreamApp" />
          </Form.Item>
          <Form.Item :label="$t('media.common.rtpIp')">
            <Input v-model:value="formModel.rtpIp" />
          </Form.Item>
          <div class="media-page__inline">
            <Form.Item :label="$t('media.common.rtpPortStart')">
              <Input v-model:value="formModel.rtpPortStart" />
            </Form.Item>
            <Form.Item :label="$t('media.common.rtpPortEnd')">
              <Input v-model:value="formModel.rtpPortEnd" />
            </Form.Item>
          </div>
          <div class="media-page__inline">
            <Form.Item :label="$t('media.common.enabled')">
              <Switch v-model:checked="formModel.enabled" />
            </Form.Item>
            <Form.Item :label="$t('media.server.hookEnabled')">
              <Switch v-model:checked="formModel.hookEnabled" />
            </Form.Item>
          </div>
          <Form.Item :label="$t('media.common.remark')">
            <Input.TextArea v-model:value="formModel.remark" :rows="3" />
          </Form.Item>
        </Form>
      </Drawer>

      <Modal
        v-model:open="streamOpen"
        :title="$t('media.server.streamListTitle')"
        width="960px"
        footer=""
      >
        <Table
          :columns="streamColumns"
          :data-source="streamRows"
          row-key="stream"
        />
      </Modal>

      <Modal
        v-model:open="hookOpen"
        :title="$t('media.server.hookConfigTitle')"
        width="860px"
        footer=""
      >
        <div v-if="hookInfo" class="hook-info">
          <div>
            <strong>admin_params</strong>
            <Input :value="hookInfo.adminParams" readonly />
          </div>
          <div v-for="(url, key) in hookInfo.urls" :key="key">
            <strong>{{ key }}</strong>
            <Input :value="url" readonly />
          </div>
        </div>
      </Modal>
    </div>
  </Page>
</template>

<style scoped>
.media-page {
  --media-text: hsl(var(--foreground));
  --media-muted-text: hsl(var(--muted-foreground));

  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--media-text);
}

.media-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.media-page__header h3 {
  margin: 0;
  font-size: 20px;
}

.media-page__header p {
  margin: 8px 0 0;
  color: var(--media-muted-text);
}

.media-page__inline {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.hook-info {
  display: grid;
  gap: 12px;
}

.hook-info strong {
  display: block;
  margin-bottom: 4px;
}

.drawer-form-label :deep(.ant-form-item-label) {
  flex-shrink: 0;
  width: 96px;
}

.drawer-form-label :deep(.ant-form-item-label > label) {
  width: 96px;
}
</style>
