<script lang="ts" setup>
import type { MediaGateway, MediaServer } from '../../../api/media/types';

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
  Select,
  Space,
  Switch,
  Table,
  Tag,
} from 'ant-design-vue';

import {
  createMediaGateway,
  deleteMediaGateway,
  getMediaGatewayList,
  reloadMediaGateway,
  startMediaGateway,
  stopMediaGateway,
  updateMediaGateway,
} from '../../../api/media/gateway';
import { getMediaServerList } from '../../../api/media/server';

defineOptions({ name: 'MediaGatewayPage' });

const loading = ref(false);
const saving = ref(false);
const open = ref(false);
const rows = ref<MediaGateway[]>([]);
const serverOptions = ref<MediaServer[]>([]);

const formModel = reactive<MediaGateway>({
  enabled: true,
  active: false,
  transport: 'UDP',
  localPort: 5060,
  publicPort: 5060,
  heartbeatIntervalSeconds: 60,
  registerExpiresSeconds: 3600,
  catalogSubscribeCycleSeconds: 300,
  threadPoolSize: 2,
});

const columns = computed(() => [
  { title: $t('media.gateway.name'), dataIndex: 'gatewayName' },
  { title: $t('media.gateway.code'), dataIndex: 'gatewayCode' },
  { title: $t('media.common.sipId'), dataIndex: 'sipId' },
  { title: $t('media.gateway.domain'), dataIndex: 'sipDomain' },
  { title: $t('media.gateway.transportShort'), dataIndex: 'transport' },
  { title: $t('media.gateway.runtimeStatus'), dataIndex: 'runtimeStatus' },
  { title: $t('media.common.enabled'), dataIndex: 'enabled' },
  { title: $t('media.common.action'), key: 'action', width: 320 },
]);

function getRuntimeStatusLabel(status?: string) {
  if (status === 'RUNNING') {
    return $t('media.common.statusRunning');
  }
  if (!status || status === 'STOPPED') {
    return $t('media.common.statusStopped');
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
    rows.value = await getMediaGatewayList(createSearch());
  } catch (error) {
    console.error(error);
    message.error($t('media.gateway.loadFailed'));
  } finally {
    loading.value = false;
  }
}

async function loadServers() {
  serverOptions.value = await getMediaServerList(createSearch());
}

function resetForm() {
  Object.assign(formModel, {
    id: undefined,
    serverId: undefined,
    gatewayName: '',
    gatewayCode: '',
    sipId: '',
    sipDomain: '',
    sipPassword: '',
    localIp: '',
    localPort: 5060,
    publicIp: '',
    publicPort: 5060,
    transport: 'UDP',
    rtpIp: '',
    rtpPortStart: 0,
    rtpPortEnd: 0,
    heartbeatIntervalSeconds: 60,
    registerExpiresSeconds: 3600,
    catalogSubscribeCycleSeconds: 300,
    threadPoolSize: 2,
    enabled: true,
    active: false,
    remark: '',
  });
}

function editRow(row?: MediaGateway) {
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
      ? updateMediaGateway(formModel.id, formModel)
      : createMediaGateway(formModel));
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

async function removeRow(row: MediaGateway) {
  if (!row.id) return;
  try {
    await deleteMediaGateway(row.id);
    message.success($t('media.common.deleteSuccess'));
    await loadRows();
  } catch (error) {
    console.error(error);
    message.error($t('media.common.deleteFailed'));
  }
}

async function reloadRow(row: MediaGateway) {
  if (!row.id) return;
  await reloadMediaGateway({ gatewayId: row.id, autoStart: true });
  message.success($t('media.gateway.reloadSuccess'));
  await loadRows();
}

async function startRow(row: MediaGateway) {
  if (!row.id) return;
  await startMediaGateway(row.id);
  message.success($t('media.gateway.startSuccess'));
  await loadRows();
}

async function stopRow(row: MediaGateway) {
  if (!row.id) return;
  await stopMediaGateway(row.id);
  message.success($t('media.gateway.stopSuccess'));
  await loadRows();
}

onMounted(async () => {
  await Promise.all([loadRows(), loadServers()]);
});
</script>

<template>
  <Page auto-content-height>
    <div class="media-page">
      <div class="media-page__header">
        <div>
          <h3>{{ $t('media.gateway.title') }}</h3>
          <p>{{ $t('media.gateway.description') }}</p>
        </div>
        <Space>
          <Button @click="loadRows">{{ $t('common.refresh') }}</Button>
          <Button type="primary" @click="editRow()">
            {{ $t('media.gateway.addGateway') }}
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
          <template v-if="column.dataIndex === 'runtimeStatus'">
            <Tag
              :color="
                record.runtimeStatus === 'RUNNING' ? 'success' : 'default'
              "
            >
              {{ getRuntimeStatusLabel(record.runtimeStatus) }}
            </Tag>
          </template>
          <template v-else-if="column.dataIndex === 'enabled'">
            <Tag :color="record.enabled ? 'blue' : 'default'">
              {{
                record.enabled
                  ? $t('media.common.enabled')
                  : $t('media.common.disabled')
              }}
            </Tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <Space>
              <Button size="small" @click="editRow(record)">
                {{ $t('media.common.edit') }}
              </Button>
              <Button size="small" @click="reloadRow(record)">
                {{ $t('media.gateway.reloadAction') }}
              </Button>
              <Button size="small" @click="startRow(record)">
                {{ $t('media.common.start') }}
              </Button>
              <Button size="small" @click="stopRow(record)">
                {{ $t('media.common.stop') }}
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
            ? $t('media.gateway.editTitle')
            : $t('media.gateway.createTitle')
        "
        :loading="saving"
        width="560px"
        @confirm="submitForm"
      >
        <Form layout="horizontal" label-class="drawer-form-label">
          <Form.Item :label="$t('media.gateway.server')">
            <Select
              v-model:value="formModel.serverId"
              :options="
                serverOptions.map((item) => ({
                  label: item.serverName,
                  value: item.id,
                }))
              "
              allow-clear
            />
          </Form.Item>
          <div class="media-page__inline">
            <Form.Item :label="$t('media.gateway.gatewayName')">
              <Input v-model:value="formModel.gatewayName" />
            </Form.Item>
            <Form.Item :label="$t('media.gateway.gatewayCode')">
              <Input v-model:value="formModel.gatewayCode" />
            </Form.Item>
          </div>
          <div class="media-page__inline">
            <Form.Item :label="$t('media.common.sipId')">
              <Input v-model:value="formModel.sipId" />
            </Form.Item>
            <Form.Item :label="$t('media.common.sipDomain')">
              <Input v-model:value="formModel.sipDomain" />
            </Form.Item>
          </div>
          <Form.Item :label="$t('media.common.sipPassword')">
            <Input v-model:value="formModel.sipPassword" />
          </Form.Item>
          <div class="media-page__inline">
            <Form.Item :label="$t('media.gateway.localIp')">
              <Input v-model:value="formModel.localIp" />
            </Form.Item>
            <Form.Item :label="$t('media.gateway.localPort')">
              <Input v-model:value="formModel.localPort" />
            </Form.Item>
          </div>
          <div class="media-page__inline">
            <Form.Item :label="$t('media.gateway.publicIp')">
              <Input v-model:value="formModel.publicIp" />
            </Form.Item>
            <Form.Item :label="$t('media.gateway.publicPort')">
              <Input v-model:value="formModel.publicPort" />
            </Form.Item>
          </div>
          <div class="media-page__inline">
            <Form.Item :label="$t('media.common.rtpIp')">
              <Input v-model:value="formModel.rtpIp" />
            </Form.Item>
            <Form.Item :label="$t('media.common.transport')">
              <Select
                v-model:value="formModel.transport"
                :options="[
                  { label: 'UDP', value: 'UDP' },
                  { label: 'TCP', value: 'TCP' },
                ]"
              />
            </Form.Item>
          </div>
          <div class="media-page__inline">
            <Form.Item :label="$t('media.common.rtpPortStart')">
              <Input v-model:value="formModel.rtpPortStart" />
            </Form.Item>
            <Form.Item :label="$t('media.common.rtpPortEnd')">
              <Input v-model:value="formModel.rtpPortEnd" />
            </Form.Item>
          </div>
          <div class="media-page__inline">
            <Form.Item :label="$t('media.gateway.heartbeatIntervalSeconds')">
              <Input v-model:value="formModel.heartbeatIntervalSeconds" />
            </Form.Item>
            <Form.Item :label="$t('media.gateway.registerExpiresSeconds')">
              <Input v-model:value="formModel.registerExpiresSeconds" />
            </Form.Item>
          </div>
          <div class="media-page__inline">
            <Form.Item
              :label="$t('media.gateway.catalogSubscribeCycleSeconds')"
            >
              <Input v-model:value="formModel.catalogSubscribeCycleSeconds" />
            </Form.Item>
            <Form.Item :label="$t('media.gateway.threadPoolSize')">
              <Input v-model:value="formModel.threadPoolSize" />
            </Form.Item>
          </div>
          <div class="media-page__inline">
            <Form.Item :label="$t('media.common.enabled')">
              <Switch v-model:checked="formModel.enabled" />
            </Form.Item>
            <Form.Item :label="$t('media.gateway.activeGateway')">
              <Switch v-model:checked="formModel.active" />
            </Form.Item>
          </div>
          <Form.Item :label="$t('media.common.remark')">
            <Input.TextArea v-model:value="formModel.remark" :rows="3" />
          </Form.Item>
        </Form>
      </Drawer>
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

.drawer-form-label :deep(.ant-form-item-label) {
  flex-shrink: 0;
  width: 96px;
}

.drawer-form-label :deep(.ant-form-item-label > label) {
  width: 96px;
}
</style>
