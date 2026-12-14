<script lang="ts" setup>
import type {
  CascadeBindingView,
  MediaCascadePlatform,
  MediaChannel,
  MediaGateway,
  MediaServer,
} from '../../../api/media/types';

import { computed, onMounted, reactive, ref } from 'vue';

import { Page } from '@vben/common-ui';
import { $t } from '@vben/locales';

import {
  Button,
  Drawer,
  Empty,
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
  createMediaCascadePlatform,
  deleteMediaCascadePlatform,
  getCascadeBindings,
  getMediaCascadePlatformList,
  registerCascadePlatform,
  saveCascadeBindings,
  stopCascadePlatform,
  updateMediaCascadePlatform,
} from '../../../api/media/cascade';
import { getMediaChannelList } from '../../../api/media/device';
import { getMediaGatewayList } from '../../../api/media/gateway';
import { getMediaServerList } from '../../../api/media/server';

defineOptions({ name: 'MediaCascadePage' });

const loading = ref(false);
const saving = ref(false);
const bindSaving = ref(false);
const open = ref(false);
const bindOpen = ref(false);
const rows = ref<MediaCascadePlatform[]>([]);
const bindings = ref<CascadeBindingView[]>([]);
const channels = ref<MediaChannel[]>([]);
const serverOptions = ref<MediaServer[]>([]);
const gatewayOptions = ref<MediaGateway[]>([]);
const currentPlatformId = ref<string>();

const formModel = reactive<MediaCascadePlatform>({
  enabled: true,
  transport: 'UDP',
  port: 5060,
  heartbeatIntervalSeconds: 60,
  registerExpiresSeconds: 3600,
});

const columns = computed(() => [
  { title: $t('media.cascade.platformName'), dataIndex: 'platformName' },
  { title: $t('media.cascade.platformCode'), dataIndex: 'platformCode' },
  { title: $t('media.common.sipId'), dataIndex: 'sipId' },
  { title: $t('media.cascade.host'), dataIndex: 'host' },
  { title: $t('media.common.status'), dataIndex: 'onlineStatus' },
  { title: $t('media.common.action'), key: 'action', width: 320 },
]);

function getOnlineStatusLabel(status?: string) {
  if (status === 'ONLINE') {
    return $t('media.common.statusOnline');
  }
  if (!status || status === 'OFFLINE') {
    return $t('media.common.statusOffline');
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

async function loadMeta() {
  const [serverRows, gatewayRows, channelRows] = await Promise.all([
    getMediaServerList(createSearch()),
    getMediaGatewayList(createSearch()),
    getMediaChannelList(createSearch()),
  ]);
  serverOptions.value = serverRows;
  gatewayOptions.value = gatewayRows;
  channels.value = channelRows;
}

async function loadRows() {
  loading.value = true;
  try {
    rows.value = await getMediaCascadePlatformList(createSearch());
    if (rows.value[0]?.id) {
      await openBindings(rows.value[0]);
    }
  } catch (error) {
    console.error(error);
    message.error($t('media.cascade.loadFailed'));
  } finally {
    loading.value = false;
  }
}

function resetForm() {
  Object.assign(formModel, {
    id: undefined,
    serverId: undefined,
    gatewayId: undefined,
    platformName: '',
    platformCode: '',
    sipId: '',
    sipDomain: '',
    sipPassword: '',
    host: '',
    port: 5060,
    transport: 'UDP',
    manufacturer: '',
    enabled: true,
    heartbeatIntervalSeconds: 60,
    registerExpiresSeconds: 3600,
    remark: '',
  });
}

function editRow(row?: MediaCascadePlatform) {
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
      ? updateMediaCascadePlatform(formModel.id, formModel)
      : createMediaCascadePlatform(formModel));
    open.value = false;
    message.success($t('media.cascade.saveSuccess'));
    await loadRows();
  } catch (error) {
    console.error(error);
    message.error($t('media.common.saveFailed'));
  } finally {
    saving.value = false;
  }
}

async function removeRow(row: MediaCascadePlatform) {
  if (!row.id) return;
  await deleteMediaCascadePlatform(row.id);
  message.success($t('media.common.deleteSuccess'));
  await loadRows();
}

async function doRegister(row: MediaCascadePlatform) {
  if (!row.id) return;
  await registerCascadePlatform(row.id);
  message.success($t('media.cascade.registerSuccess'));
  await loadRows();
}

async function doStop(row: MediaCascadePlatform) {
  if (!row.id) return;
  await stopCascadePlatform(row.id);
  message.success($t('media.cascade.stopSuccess'));
  await loadRows();
}

async function openBindings(row: MediaCascadePlatform) {
  if (!row.id) return;
  currentPlatformId.value = row.id;
  bindings.value = await getCascadeBindings(row.id);
  bindOpen.value = true;
}

function bindingFor(channelId?: string) {
  return bindings.value.find((item) => item.binding.channelId === channelId);
}

async function saveBindings() {
  if (!currentPlatformId.value) return;
  bindSaving.value = true;
  try {
    await saveCascadeBindings({
      platformId: currentPlatformId.value,
      bindings: channels.value
        .map((channel) => ({
          id: bindingFor(channel.id)?.binding.id,
          channelId: channel.id || '',
          gbChannelCode:
            bindingFor(channel.id)?.binding.gbChannelCode ||
            channel.channelCode ||
            '',
          enabled: bindingFor(channel.id)?.binding.enabled || false,
          liveEnabled: bindingFor(channel.id)?.binding.liveEnabled || false,
          playbackEnabled:
            bindingFor(channel.id)?.binding.playbackEnabled || false,
        }))
        .filter((item) => item.enabled),
    });
    message.success($t('media.cascade.bindingSaveSuccess'));
    bindOpen.value = false;
  } catch (error) {
    console.error(error);
    message.error($t('media.cascade.bindingSaveFailed'));
  } finally {
    bindSaving.value = false;
  }
}

onMounted(async () => {
  await Promise.all([loadMeta(), loadRows()]);
});
</script>

<template>
  <Page auto-content-height>
    <div class="cascade-page">
      <div class="cascade-page__header">
        <div>
          <h3>{{ $t('media.cascade.title') }}</h3>
          <p>{{ $t('media.cascade.description') }}</p>
        </div>
        <Space>
          <Button @click="loadRows">{{ $t('common.refresh') }}</Button>
          <Button type="primary" @click="editRow()">
            {{ $t('media.cascade.addPlatform') }}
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
          <template v-if="column.dataIndex === 'onlineStatus'">
            <Tag
              :color="record.onlineStatus === 'ONLINE' ? 'success' : 'default'"
            >
              {{ getOnlineStatusLabel(record.onlineStatus) }}
            </Tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <Space>
              <Button size="small" @click="editRow(record)">
                {{ $t('media.common.edit') }}
              </Button>
              <Button size="small" @click="openBindings(record)">
                {{ $t('media.cascade.bindAction') }}
              </Button>
              <Button size="small" @click="doRegister(record)">
                {{ $t('media.cascade.registerAction') }}
              </Button>
              <Button size="small" @click="doStop(record)">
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
            ? $t('media.cascade.editTitle')
            : $t('media.cascade.createTitle')
        "
        :loading="saving"
        width="560px"
        @confirm="submitForm"
      >
        <Form layout="horizontal" label-class="drawer-form-label">
          <div class="cascade-page__grid">
            <Form.Item :label="$t('media.common.server')">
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
            <Form.Item :label="$t('media.common.gateway')">
              <Select
                v-model:value="formModel.gatewayId"
                :options="
                  gatewayOptions.map((item) => ({
                    label: item.gatewayName,
                    value: item.id,
                  }))
                "
                allow-clear
              />
            </Form.Item>
          </div>
          <div class="cascade-page__grid">
            <Form.Item :label="$t('media.cascade.platformName')">
              <Input v-model:value="formModel.platformName" />
            </Form.Item>
            <Form.Item :label="$t('media.cascade.platformCode')">
              <Input v-model:value="formModel.platformCode" />
            </Form.Item>
          </div>
          <div class="cascade-page__grid">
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
          <div class="cascade-page__grid">
            <Form.Item :label="$t('media.cascade.host')">
              <Input v-model:value="formModel.host" />
            </Form.Item>
            <Form.Item :label="$t('media.common.port')">
              <Input v-model:value="formModel.port" />
            </Form.Item>
          </div>
          <div class="cascade-page__grid">
            <Form.Item :label="$t('media.common.transport')">
              <Select
                v-model:value="formModel.transport"
                :options="[
                  { label: 'UDP', value: 'UDP' },
                  { label: 'TCP', value: 'TCP' },
                ]"
              />
            </Form.Item>
            <Form.Item :label="$t('media.common.manufacturer')">
              <Input v-model:value="formModel.manufacturer" />
            </Form.Item>
          </div>
          <div class="cascade-page__grid">
            <Form.Item :label="$t('media.cascade.heartbeatInterval')">
              <Input v-model:value="formModel.heartbeatIntervalSeconds" />
            </Form.Item>
            <Form.Item :label="$t('media.cascade.registerExpires')">
              <Input v-model:value="formModel.registerExpiresSeconds" />
            </Form.Item>
          </div>
          <Form.Item :label="$t('media.common.enabled')">
            <Switch v-model:checked="formModel.enabled" />
          </Form.Item>
          <Form.Item :label="$t('media.common.remark')">
            <Input.TextArea v-model:value="formModel.remark" :rows="3" />
          </Form.Item>
        </Form>
      </Drawer>

      <Drawer
        v-model:open="bindOpen"
        :title="$t('media.cascade.bind')"
        :loading="bindSaving"
        width="560px"
        @confirm="saveBindings"
      >
        <template v-if="channels.length > 0">
          <div class="cascade-page__bindings">
            <div
              v-for="channel in channels"
              :key="channel.id"
              class="cascade-page__binding-item"
            >
              <div class="cascade-page__binding-meta">
                <strong>{{ channel.channelName }}</strong>
                <span>{{ channel.channelCode }}</span>
              </div>
              <Switch
                :checked="bindingFor(channel.id)?.binding.enabled || false"
                @update:checked="
                  (checked) => {
                    const value = checked === true;
                    const binding = bindingFor(channel.id);
                    if (binding) {
                      binding.binding.enabled = value;
                      binding.binding.liveEnabled = value;
                      binding.binding.playbackEnabled = value;
                    } else if (value) {
                      bindings.push({
                        binding: {
                          channelId: channel.id,
                          gbChannelCode: channel.channelCode,
                          enabled: true,
                          liveEnabled: true,
                          playbackEnabled: true,
                        },
                        channel,
                      });
                    }
                  }
                "
              />
              <Input
                :value="
                  bindingFor(channel.id)?.binding.gbChannelCode ||
                  channel.channelCode
                "
                @update:value="
                  (value) => {
                    const binding = bindingFor(channel.id);
                    if (binding) {
                      binding.binding.gbChannelCode = value;
                    }
                  }
                "
              />
            </div>
          </div>
        </template>
        <Empty v-else :description="$t('media.cascade.noChannelsToBind')" />
      </Drawer>
    </div>
  </Page>
</template>

<style scoped>
.cascade-page {
  --cascade-text: hsl(var(--foreground));
  --cascade-muted-text: hsl(var(--muted-foreground));
  --cascade-subtle-bg: hsl(var(--muted));
  --cascade-subtle-border: hsl(var(--border));

  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--cascade-text);
}

.cascade-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.cascade-page__header h3 {
  margin: 0;
  font-size: 20px;
}

.cascade-page__header p {
  margin: 8px 0 0;
  color: var(--cascade-muted-text);
}

.cascade-page__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.cascade-page__bindings {
  display: grid;
  gap: 12px;
}

.cascade-page__binding-item {
  display: grid;
  grid-template-columns: 1fr auto 280px;
  gap: 12px;
  align-items: center;
  padding: 12px;
  background: var(--cascade-subtle-bg);
  border: 1px solid var(--cascade-subtle-border);
  border-radius: 12px;
}

.cascade-page__binding-meta {
  display: flex;
  flex-direction: column;
}

.cascade-page__binding-meta span {
  color: var(--cascade-muted-text);
}

.drawer-form-label :deep(.ant-form-item-label) {
  flex-shrink: 0;
  width: 96px;
}

.drawer-form-label :deep(.ant-form-item-label > label) {
  width: 96px;
}
</style>
