<script lang="ts" setup>
import type { Dayjs } from 'dayjs';

import type {
  MediaChannel,
  MediaDevice,
  MediaDeviceDetail,
  MediaGateway,
  MediaPlayResponse,
  MediaServer,
  PlaybackRecordItem,
} from '../../../api/media/types';

import { computed, onMounted, reactive, ref } from 'vue';

import { Page } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { uploadSingleFileApi } from '@flexboot4/admin-web/api/file';
import {
  Button,
  DatePicker,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import {
  controlChannelPtz,
  createMediaDevice,
  deleteMediaChannel,
  deleteMediaDevice,
  getMediaDeviceDetail,
  getMediaDeviceList,
  queryChannelPlayback,
  saveMediaChannel,
  startChannelLive,
  startChannelPlayback,
  stopChannelLive,
  stopChannelPlayback,
  updateMediaDevice,
} from '../../../api/media/device';
import { getMediaGatewayList } from '../../../api/media/gateway';
import { getMediaServerList } from '../../../api/media/server';

defineOptions({ name: 'MediaDevicePage' });

const loading = ref(false);
const detailLoading = ref(false);
const savingDevice = ref(false);
const savingChannel = ref(false);
const deviceOpen = ref(false);
const channelOpen = ref(false);
const playbackSelectOpen = ref(false);
const selectingPlayback = ref(false);

const rows = ref<MediaDevice[]>([]);
const currentDetail = ref<MediaDeviceDetail | null>(null);
const currentChannel = ref<MediaChannel | null>(null);
const currentLive = ref<MediaPlayResponse | null>(null);
const currentPlayback = ref<MediaPlayResponse | null>(null);
const serverOptions = ref<MediaServer[]>([]);
const gatewayOptions = ref<MediaGateway[]>([]);
const videoRef = ref<HTMLVideoElement | null>(null);
const pendingPlaybackChannel = ref<MediaChannel | null>(null);
const playbackSegmentRows = ref<Array<PlaybackRecordItem & { key: string }>>(
  [],
);
const selectedPlaybackSegmentKey = ref<string>();
const playbackRange = ref<[Dayjs, Dayjs]>([
  dayjs().subtract(1, 'hour'),
  dayjs(),
]);

const deviceForm = reactive<MediaDevice>({
  accessType: 'GB28181',
  streamMode: 'AUTO',
});

const channelForm = reactive<MediaChannel>({
  channelType: 'VIDEO',
  hasRecord: false,
  streamApp: 'rtp',
});

const deviceColumns = computed(() => [
  { title: $t('media.device.deviceName'), dataIndex: 'deviceName' },
  { title: $t('media.device.deviceCode'), dataIndex: 'deviceCode' },
  { title: $t('media.device.accessType'), dataIndex: 'accessType' },
  { title: $t('media.device.onlineStatus'), dataIndex: 'onlineStatus' },
  { title: $t('media.device.registerStatus'), dataIndex: 'registerStatus' },
  { title: $t('media.common.action'), key: 'action', width: 200 },
]);

const channelColumns = computed(() => [
  { title: $t('media.device.channelName'), dataIndex: 'channelName' },
  { title: $t('media.device.channelCode'), dataIndex: 'channelCode' },
  { title: $t('media.device.channelStatus'), dataIndex: 'status' },
  { title: $t('media.device.playStatus'), dataIndex: 'playStatus' },
  { title: $t('media.device.fixedUrl'), dataIndex: 'fixedUrl' },
  { title: $t('media.common.action'), key: 'action', width: 320 },
]);

const playbackSegmentColumns = computed(() => [
  { title: $t('media.device.recordName'), dataIndex: 'name' },
  { title: $t('media.device.startTime'), dataIndex: 'startTime' },
  { title: $t('media.device.endTime'), dataIndex: 'endTime' },
  { title: $t('media.device.address'), dataIndex: 'address' },
]);

const accessTypeOptions = computed(() => [
  { label: 'GB28181', value: 'GB28181' },
  {
    label: $t('media.device.accessTypeFixedAddress'),
    value: 'FIXED_ADDRESS',
  },
]);

const channelTypeOptions = computed(() => [
  { label: $t('media.device.channelTypeVideo'), value: 'VIDEO' },
  { label: $t('media.device.channelTypeAudio'), value: 'AUDIO' },
  { label: $t('media.device.channelTypeAlarm'), value: 'ALARM' },
]);

function getAccessTypeLabel(accessType?: string) {
  if (accessType === 'FIXED_ADDRESS') {
    return $t('media.device.accessTypeFixedAddress');
  }
  return accessType || '-';
}

function getOnlineStatusLabel(status?: string) {
  if (status === 'ONLINE') {
    return $t('media.common.statusOnline');
  }
  if (status === 'OFFLINE') {
    return $t('media.common.statusOffline');
  }
  if (!status || status === 'UNKNOWN') {
    return $t('media.common.statusUnknown');
  }
  return status;
}

function getRegisterStatusLabel(status?: string) {
  if (status === 'REGISTERED') {
    return $t('media.device.statusRegistered');
  }
  if (!status || status === 'UNREGISTERED') {
    return $t('media.device.statusUnregistered');
  }
  return status;
}

function getChannelStatusLabel(status?: string) {
  if (status === 'ONLINE') {
    return $t('media.common.statusOnline');
  }
  if (!status || status === 'OFFLINE') {
    return $t('media.common.statusOffline');
  }
  return status;
}

function getPlayStatusLabel(status?: string) {
  if (status === 'ONLINE') {
    return $t('media.common.statusOnline');
  }
  if (status === 'PLAYING') {
    return $t('media.device.playStatusPlaying');
  }
  if (status === 'STOPPED') {
    return $t('media.common.statusStopped');
  }
  if (!status || status === 'IDLE') {
    return $t('media.device.playStatusIdle');
  }
  return status;
}

const playerUrls = computed<Record<string, string>>(
  () => currentPlayback.value?.urls ?? currentLive.value?.urls ?? {},
);

const previewUrl = computed(() => {
  const urls = playerUrls.value;
  return urls.hls || urls['http-fmp4'] || urls['http-flv'] || '';
});

const activeDeviceId = computed(() => currentDetail.value?.device.id);

const selectedPlaybackSegment = computed(() =>
  playbackSegmentRows.value.find(
    (item) => item.key === selectedPlaybackSegmentKey.value,
  ),
);

const playbackSegmentRowSelection = computed(() => ({
  type: 'radio' as const,
  selectedRowKeys: selectedPlaybackSegmentKey.value
    ? [selectedPlaybackSegmentKey.value]
    : [],
  onChange: (keys: Array<number | string>) => {
    selectedPlaybackSegmentKey.value = keys[0] ? String(keys[0]) : undefined;
  },
}));

function createSearch() {
  return {
    pageNumber: 1,
    pageSize: 200,
    logic: 'AND' as const,
    orders: [{ column: 'createTime', asc: false }],
    items: [],
  };
}

function resetPlayerState() {
  currentChannel.value = null;
  currentLive.value = null;
  currentPlayback.value = null;
}

function resetDeviceForm() {
  Object.assign(deviceForm, {
    id: undefined,
    serverId: undefined,
    gatewayId: undefined,
    deviceName: '',
    deviceCode: '',
    accessType: 'GB28181',
    manufacturer: '',
    model: '',
    owner: '',
    civilCode: '',
    address: '',
    ip: '',
    port: undefined,
    username: '',
    password: '',
    mediaUrl: '',
    streamMode: 'AUTO',
    remark: '',
  });
}

function resetChannelForm() {
  Object.assign(channelForm, {
    id: undefined,
    serverId: currentDetail.value?.device.serverId,
    gatewayId: currentDetail.value?.device.gatewayId,
    deviceId: currentDetail.value?.device.id,
    channelName: '',
    channelCode: '',
    channelType: 'VIDEO',
    ptzType: '',
    fixedUrl: '',
    streamApp: 'rtp',
    streamId: '',
    hasRecord: false,
    remark: '',
  });
}

function openDeviceModal(row?: MediaDevice) {
  resetDeviceForm();
  if (row) {
    Object.assign(deviceForm, row);
  }
  deviceOpen.value = true;
}

function openChannelModal(row?: MediaChannel) {
  resetChannelForm();
  if (row) {
    Object.assign(channelForm, row);
  }
  channelOpen.value = true;
}

function closePlaybackSelector() {
  playbackSelectOpen.value = false;
  pendingPlaybackChannel.value = null;
  playbackSegmentRows.value = [];
  selectedPlaybackSegmentKey.value = undefined;
}

function buildPlaybackSegmentKey(record: PlaybackRecordItem, index: number) {
  return [
    record.deviceId || 'channel',
    record.startTime,
    record.endTime,
    index,
  ].join('-');
}

async function loadMeta() {
  try {
    const [servers, gateways] = await Promise.all([
      getMediaServerList(createSearch()),
      getMediaGatewayList(createSearch()),
    ]);
    serverOptions.value = servers;
    gatewayOptions.value = gateways;
  } catch (error) {
    console.error(error);
    message.error($t('media.device.loadMetaFailed'));
  }
}

async function selectDevice(row: MediaDevice) {
  if (!row.id) return;
  detailLoading.value = true;
  resetPlayerState();
  try {
    currentDetail.value = await getMediaDeviceDetail(row.id);
  } catch (error) {
    console.error(error);
    message.error($t('media.device.loadDetailFailed'));
  } finally {
    detailLoading.value = false;
  }
}

async function loadRows() {
  loading.value = true;
  try {
    const list = await getMediaDeviceList(createSearch());
    rows.value = list;

    const currentId = currentDetail.value?.device.id;
    const nextDevice = currentId
      ? (list.find((item) => item.id === currentId) ?? list[0])
      : list[0];

    if (nextDevice?.id) {
      await selectDevice(nextDevice);
    } else {
      currentDetail.value = null;
      resetPlayerState();
    }
  } catch (error) {
    console.error(error);
    message.error($t('media.device.loadFailed'));
  } finally {
    loading.value = false;
  }
}

async function submitDevice() {
  savingDevice.value = true;
  try {
    await (deviceForm.id
      ? updateMediaDevice(deviceForm.id, deviceForm)
      : createMediaDevice(deviceForm));
    deviceOpen.value = false;
    message.success($t('media.device.saveDeviceSuccess'));
    await loadRows();
  } catch (error) {
    console.error(error);
    message.error($t('media.device.saveDeviceFailed'));
  } finally {
    savingDevice.value = false;
  }
}

async function submitChannel() {
  savingChannel.value = true;
  try {
    await saveMediaChannel(channelForm);
    channelOpen.value = false;
    message.success($t('media.device.saveChannelSuccess'));
    if (currentDetail.value?.device.id) {
      await selectDevice(currentDetail.value.device);
    }
  } catch (error) {
    console.error(error);
    message.error($t('media.device.saveChannelFailed'));
  } finally {
    savingChannel.value = false;
  }
}

async function removeDevice(row: MediaDevice) {
  if (!row.id) return;
  try {
    await deleteMediaDevice(row.id);
    message.success($t('media.common.deleteSuccess'));
    if (currentDetail.value?.device.id === row.id) {
      currentDetail.value = null;
      resetPlayerState();
    }
    await loadRows();
  } catch (error) {
    console.error(error);
    message.error($t('media.device.deleteDeviceFailed'));
  }
}

async function removeChannel(row: MediaChannel) {
  if (!row.id) return;
  try {
    await deleteMediaChannel(row.id);
    if (currentChannel.value?.id === row.id) {
      resetPlayerState();
    }
    message.success($t('media.common.deleteSuccess'));
    if (currentDetail.value?.device.id) {
      await selectDevice(currentDetail.value.device);
    }
  } catch (error) {
    console.error(error);
    message.error($t('media.device.deleteChannelFailed'));
  }
}

async function playLive(row: MediaChannel) {
  if (!row.id) return;
  try {
    currentChannel.value = row;
    currentLive.value = await startChannelLive({
      channelId: row.id,
      protocol: 'hls',
    });
    currentPlayback.value = null;
    message.success($t('media.device.liveStartSuccess'));
  } catch (error) {
    console.error(error);
    message.error($t('media.device.liveStartFailed'));
  }
}

async function playBack(row: MediaChannel) {
  if (!row.id) return;
  try {
    const records = await queryChannelPlayback({
      channelId: row.id,
      startTime: playbackRange.value[0].format('YYYY-MM-DD HH:mm:ss'),
      endTime: playbackRange.value[1].format('YYYY-MM-DD HH:mm:ss'),
    });
    if (records.length === 0) {
      message.warning($t('media.device.noPlaybackSegments'));
      return;
    }
    pendingPlaybackChannel.value = row;
    playbackSegmentRows.value = records.map((item, index) => ({
      ...item,
      key: buildPlaybackSegmentKey(item, index),
    }));
    selectedPlaybackSegmentKey.value = playbackSegmentRows.value[0]?.key;
    playbackSelectOpen.value = true;
  } catch (error) {
    console.error(error);
    message.error($t('media.device.queryPlaybackFailed'));
  }
}

async function startSelectedPlayback() {
  const row = pendingPlaybackChannel.value;
  const selected = selectedPlaybackSegment.value;
  if (!row?.id || !selected) {
    message.warning($t('media.device.selectPlaybackSegmentTip'));
    return;
  }
  selectingPlayback.value = true;
  try {
    currentChannel.value = row;
    currentPlayback.value = await startChannelPlayback({
      channelId: row.id,
      startTime: selected.startTime,
      endTime: selected.endTime,
      protocol: 'hls',
    });
    currentLive.value = null;
    closePlaybackSelector();
    message.success($t('media.device.playbackStartSuccess'));
  } catch (error) {
    console.error(error);
    message.error($t('media.device.playbackStartFailed'));
  } finally {
    selectingPlayback.value = false;
  }
}

async function stopCurrentLive() {
  if (!currentLive.value?.sessionId) return;
  try {
    await stopChannelLive(currentLive.value.sessionId);
    currentLive.value = null;
    message.success($t('media.device.liveStopSuccess'));
  } catch (error) {
    console.error(error);
    message.error($t('media.device.liveStopFailed'));
  }
}

async function stopCurrentPlayback() {
  if (!currentPlayback.value?.sessionId) return;
  try {
    await stopChannelPlayback(currentPlayback.value.sessionId);
    currentPlayback.value = null;
    message.success($t('media.device.playbackStopSuccess'));
  } catch (error) {
    console.error(error);
    message.error($t('media.device.playbackStopFailed'));
  }
}

async function sendPtz(command: string) {
  if (!currentChannel.value?.id) {
    message.warning($t('media.device.selectPlayingChannelTip'));
    return;
  }
  try {
    const ok = await controlChannelPtz({
      channelId: currentChannel.value.id,
      command,
      speed: 100,
    });
    if (!ok) {
      message.warning($t('media.device.ptzUnsupported'));
      return;
    }
    message.success($t('media.device.ptzSent', { command }));
  } catch (error) {
    console.error(error);
    message.error($t('media.device.ptzSendFailed'));
  }
}

async function captureSnapshot() {
  const video = videoRef.value;
  if (!video || !currentChannel.value?.id) {
    message.warning($t('media.device.noSnapshotFrame'));
    return;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const context = canvas.getContext('2d');
    if (!context) return;

    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    if (!blob) {
      message.warning($t('media.device.snapshotGenerateFailed'));
      return;
    }

    const file = new File(
      [blob],
      `snapshot-${currentChannel.value.channelCode || currentChannel.value.id}.png`,
      { type: 'image/png' },
    );

    await uploadSingleFileApi({
      file,
      bizType: 'media_snapshot',
      bizId: currentChannel.value.id,
    });
    message.success($t('media.device.snapshotUploadSuccess'));
  } catch (error) {
    console.error(error);
    message.error($t('media.device.snapshotUploadFailed'));
  }
}

onMounted(async () => {
  await Promise.all([loadMeta(), loadRows()]);
});
</script>

<template>
  <Page auto-content-height>
    <div class="device-page">
      <div class="device-page__header">
        <div>
          <h3>{{ $t('media.device.title') }}</h3>
          <p>{{ $t('media.device.description') }}</p>
        </div>
        <Space>
          <Button @click="loadRows">{{ $t('common.refresh') }}</Button>
          <Button type="primary" @click="openDeviceModal()">
            {{ $t('media.device.addDevice') }}
          </Button>
        </Space>
      </div>

      <div class="device-page__layout">
        <div class="device-page__panel">
          <div class="device-page__panel-header">
            <span>{{ $t('media.device.deviceList') }}</span>
          </div>
          <Table
            :columns="deviceColumns"
            :data-source="rows"
            :loading="loading"
            :pagination="false"
            row-key="id"
            size="small"
            :row-class-name="
              (record: MediaDevice) =>
                record.id && record.id === activeDeviceId
                  ? 'device-page__row--active'
                  : ''
            "
            :custom-row="
              (record: MediaDevice) => ({
                onClick: () => selectDevice(record),
              })
            "
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.dataIndex === 'accessType'">
                {{ getAccessTypeLabel(record.accessType) }}
              </template>
              <template v-else-if="column.dataIndex === 'onlineStatus'">
                <Tag
                  :color="
                    record.onlineStatus === 'ONLINE' ? 'success' : 'default'
                  "
                >
                  {{ getOnlineStatusLabel(record.onlineStatus) }}
                </Tag>
              </template>
              <template v-else-if="column.dataIndex === 'registerStatus'">
                <Tag
                  :color="
                    record.registerStatus === 'REGISTERED'
                      ? 'processing'
                      : 'default'
                  "
                >
                  {{ getRegisterStatusLabel(record.registerStatus) }}
                </Tag>
              </template>
              <template v-else-if="column.key === 'action'">
                <Space>
                  <Button size="small" @click.stop="openDeviceModal(record)">
                    {{ $t('media.common.edit') }}
                  </Button>
                  <Popconfirm
                    :title="$t('media.common.deleteConfirm')"
                    @confirm="removeDevice(record)"
                  >
                    <Button size="small" danger @click.stop>
                      {{ $t('common.delete') }}
                    </Button>
                  </Popconfirm>
                </Space>
              </template>
            </template>
          </Table>
        </div>

        <div class="device-page__panel device-page__panel--detail">
          <div class="device-page__panel-header">
            <span>
              {{
                currentDetail?.device?.deviceName ||
                $t('media.device.deviceDetail')
              }}
            </span>
            <Button
              type="primary"
              size="small"
              :disabled="!currentDetail?.device?.id"
              @click="openChannelModal()"
            >
              {{ $t('media.device.addChannel') }}
            </Button>
          </div>

          <template v-if="currentDetail">
            <div class="device-page__detail">
              <div class="device-page__meta">
                <Tag>
                  {{ getAccessTypeLabel(currentDetail.device.accessType) }}
                </Tag>
                <Tag>{{ currentDetail.device.deviceCode || '-' }}</Tag>
                <Tag
                  :color="
                    currentDetail.device.onlineStatus === 'ONLINE'
                      ? 'success'
                      : 'default'
                  "
                >
                  {{ getOnlineStatusLabel(currentDetail.device.onlineStatus) }}
                </Tag>
                <Tag
                  :color="
                    currentDetail.device.registerStatus === 'REGISTERED'
                      ? 'processing'
                      : 'default'
                  "
                >
                  {{
                    getRegisterStatusLabel(currentDetail.device.registerStatus)
                  }}
                </Tag>
              </div>

              <Table
                :columns="channelColumns"
                :data-source="currentDetail.channels"
                :loading="detailLoading"
                :pagination="false"
                row-key="id"
                size="small"
              >
                <template #bodyCell="{ column, record }">
                  <template v-if="column.dataIndex === 'status'">
                    <Tag
                      :color="
                        record.status === 'ONLINE' ? 'success' : 'default'
                      "
                    >
                      {{ getChannelStatusLabel(record.status) }}
                    </Tag>
                  </template>
                  <template v-else-if="column.dataIndex === 'playStatus'">
                    <Tag
                      :color="
                        record.playStatus === 'ONLINE'
                          ? 'processing'
                          : 'default'
                      "
                    >
                      {{ getPlayStatusLabel(record.playStatus) }}
                    </Tag>
                  </template>
                  <template v-else-if="column.key === 'action'">
                    <Space wrap>
                      <Button size="small" @click="openChannelModal(record)">
                        {{ $t('media.common.edit') }}
                      </Button>
                      <Button size="small" @click="playLive(record)">
                        {{ $t('media.device.liveAction') }}
                      </Button>
                      <Button size="small" @click="playBack(record)">
                        {{ $t('media.device.playbackAction') }}
                      </Button>
                      <Popconfirm
                        :title="$t('media.common.deleteConfirm')"
                        @confirm="removeChannel(record)"
                      >
                        <Button size="small" danger>
                          {{ $t('common.delete') }}
                        </Button>
                      </Popconfirm>
                    </Space>
                  </template>
                </template>
              </Table>

              <div class="device-page__player">
                <div class="device-page__player-toolbar">
                  <div>
                    <strong>{{ $t('media.device.currentChannel') }}</strong>
                    {{ currentChannel?.channelName || '-' }}
                  </div>
                  <Space wrap>
                    <DatePicker.RangePicker
                      v-model:value="playbackRange"
                      format="YYYY-MM-DD HH:mm:ss"
                      show-time
                    />
                    <Button :disabled="!currentLive" @click="stopCurrentLive">
                      {{ $t('media.device.stopLive') }}
                    </Button>
                    <Button
                      :disabled="!currentPlayback"
                      @click="stopCurrentPlayback"
                    >
                      {{ $t('media.device.stopPlayback') }}
                    </Button>
                    <Button
                      type="primary"
                      :disabled="!previewUrl"
                      @click="captureSnapshot"
                    >
                      {{ $t('media.device.snapshot') }}
                    </Button>
                  </Space>
                </div>

                <div class="device-page__video-wrap">
                  <video
                    v-if="previewUrl"
                    ref="videoRef"
                    :src="previewUrl"
                    autoplay
                    class="device-page__video"
                    controls
                  ></video>
                  <Empty v-else :description="$t('media.device.playerEmpty')" />
                </div>

                <div class="device-page__actions">
                  <Button @click="sendPtz('UP')">
                    {{ $t('media.device.ptzUp') }}
                  </Button>
                  <Button @click="sendPtz('LEFT')">
                    {{ $t('media.device.ptzLeft') }}
                  </Button>
                  <Button @click="sendPtz('RIGHT')">
                    {{ $t('media.device.ptzRight') }}
                  </Button>
                  <Button @click="sendPtz('DOWN')">
                    {{ $t('media.device.ptzDown') }}
                  </Button>
                  <Button @click="sendPtz('ZOOM_IN')">
                    {{ $t('media.device.ptzZoomIn') }}
                  </Button>
                  <Button @click="sendPtz('ZOOM_OUT')">
                    {{ $t('media.device.ptzZoomOut') }}
                  </Button>
                </div>

                <div
                  v-if="Object.keys(playerUrls).length > 0"
                  class="device-page__urls"
                >
                  <div v-for="(value, key) in playerUrls" :key="key">
                    <strong>
                      {{
                        $t('media.device.urlItemLabel', {
                          protocol: String(key),
                        })
                      }}
                    </strong>
                    <a :href="value" rel="noreferrer" target="_blank">{{
                      value
                    }}</a>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <Empty v-else :description="$t('media.device.selectDeviceTip')" />
        </div>
      </div>

      <Modal
        v-model:open="playbackSelectOpen"
        :confirm-loading="selectingPlayback"
        :title="$t('media.device.playbackSelectTitle')"
        width="920px"
        @cancel="closePlaybackSelector"
        @ok="startSelectedPlayback"
      >
        <Table
          :columns="playbackSegmentColumns"
          :data-source="playbackSegmentRows"
          :pagination="{ pageSize: 8 }"
          :row-selection="playbackSegmentRowSelection"
          row-key="key"
          size="small"
        />
      </Modal>

      <Drawer
        v-model:open="deviceOpen"
        :loading="savingDevice"
        :mask-closable="false"
        :title="
          deviceForm.id
            ? $t('media.device.editDeviceTitle')
            : $t('media.device.createDeviceTitle')
        "
        width="560px"
      >
        <Form class="drawer-form-label" layout="horizontal">
          <div class="device-page__grid">
            <Form.Item :label="$t('media.common.server')">
              <Select
                v-model:value="deviceForm.serverId"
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
                v-model:value="deviceForm.gatewayId"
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

          <div class="device-page__grid">
            <Form.Item :label="$t('media.device.deviceName')">
              <Input v-model:value="deviceForm.deviceName" />
            </Form.Item>
            <Form.Item :label="$t('media.device.deviceCode')">
              <Input v-model:value="deviceForm.deviceCode" />
            </Form.Item>
          </div>

          <div class="device-page__grid">
            <Form.Item :label="$t('media.device.accessType')">
              <Select
                v-model:value="deviceForm.accessType"
                :options="accessTypeOptions"
              />
            </Form.Item>
            <Form.Item :label="$t('media.device.streamMode')">
              <Input v-model:value="deviceForm.streamMode" />
            </Form.Item>
          </div>

          <div class="device-page__grid">
            <Form.Item :label="$t('media.device.ip')">
              <Input v-model:value="deviceForm.ip" />
            </Form.Item>
            <Form.Item :label="$t('media.common.port')">
              <InputNumber
                v-model:value="deviceForm.port"
                class="w-full"
                :min="0"
              />
            </Form.Item>
          </div>

          <div class="device-page__grid">
            <Form.Item :label="$t('media.device.username')">
              <Input v-model:value="deviceForm.username" />
            </Form.Item>
            <Form.Item :label="$t('media.device.password')">
              <Input.Password v-model:value="deviceForm.password" />
            </Form.Item>
          </div>

          <Form.Item :label="$t('media.device.mediaUrl')">
            <Input v-model:value="deviceForm.mediaUrl" />
          </Form.Item>

          <Form.Item :label="$t('media.common.remark')">
            <Input.TextArea v-model:value="deviceForm.remark" :rows="3" />
          </Form.Item>
        </Form>

        <template #footer>
          <Space>
            <Button @click="deviceOpen = false">
              {{ $t('common.cancel') }}
            </Button>
            <Button
              type="primary"
              :loading="savingDevice"
              @click="submitDevice"
            >
              {{ $t('media.common.save') }}
            </Button>
          </Space>
        </template>
      </Drawer>

      <Drawer
        v-model:open="channelOpen"
        :loading="savingChannel"
        :mask-closable="false"
        :title="
          channelForm.id
            ? $t('media.device.editChannelTitle')
            : $t('media.device.createChannelTitle')
        "
        width="560px"
      >
        <Form class="drawer-form-label" layout="horizontal">
          <div class="device-page__grid">
            <Form.Item :label="$t('media.device.channelName')">
              <Input v-model:value="channelForm.channelName" />
            </Form.Item>
            <Form.Item :label="$t('media.device.channelCode')">
              <Input v-model:value="channelForm.channelCode" />
            </Form.Item>
          </div>

          <div class="device-page__grid">
            <Form.Item :label="$t('media.device.channelType')">
              <Select
                v-model:value="channelForm.channelType"
                :options="channelTypeOptions"
              />
            </Form.Item>
            <Form.Item :label="$t('media.device.ptzType')">
              <Input v-model:value="channelForm.ptzType" />
            </Form.Item>
          </div>

          <Form.Item :label="$t('media.device.fixedUrl')">
            <Input v-model:value="channelForm.fixedUrl" />
          </Form.Item>

          <div class="device-page__grid">
            <Form.Item :label="$t('media.device.streamApp')">
              <Input v-model:value="channelForm.streamApp" />
            </Form.Item>
            <Form.Item :label="$t('media.device.streamId')">
              <Input v-model:value="channelForm.streamId" />
            </Form.Item>
          </div>

          <Form.Item :label="$t('media.device.hasRecord')">
            <Switch v-model:checked="channelForm.hasRecord" />
          </Form.Item>

          <Form.Item :label="$t('media.common.remark')">
            <Input.TextArea v-model:value="channelForm.remark" :rows="3" />
          </Form.Item>
        </Form>

        <template #footer>
          <Space>
            <Button @click="channelOpen = false">
              {{ $t('common.cancel') }}
            </Button>
            <Button
              type="primary"
              :loading="savingChannel"
              @click="submitChannel"
            >
              {{ $t('media.common.save') }}
            </Button>
          </Space>
        </template>
      </Drawer>
    </div>
  </Page>
</template>

<style scoped>
.device-page {
  --device-panel-bg: hsl(var(--card));
  --device-panel-border: hsl(var(--border));
  --device-subtle-bg: hsl(var(--muted));
  --device-subtle-border: hsl(var(--border));
  --device-text: hsl(var(--foreground));
  --device-muted-text: hsl(var(--muted-foreground));
  --device-video-bg: #05070d;
  --device-link: hsl(var(--primary));
  --device-row-active-bg: color-mix(
    in srgb,
    hsl(var(--primary)),
    transparent 90%
  );

  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--device-text);
}

.device-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.device-page__header h3 {
  margin: 0;
  font-size: 20px;
}

.device-page__header p {
  margin: 8px 0 0;
  color: var(--device-muted-text);
}

.device-page__layout {
  display: grid;
  grid-template-columns: 38% 1fr;
  gap: 16px;
}

.device-page__panel {
  padding: 16px;
  background: var(--device-panel-bg);
  border: 1px solid var(--device-panel-border);
  border-radius: 16px;
}

.device-page__panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  font-weight: 600;
}

.device-page__detail {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.device-page__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.device-page__player {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: var(--device-subtle-bg);
  border: 1px solid var(--device-subtle-border);
  border-radius: 12px;
}

.device-page__player-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.device-page__video-wrap {
  display: grid;
  place-items: center;
  min-height: 320px;
  overflow: hidden;
  background: var(--device-video-bg);
  border: 1px solid var(--device-subtle-border);
  border-radius: 12px;
}

.device-page__video {
  width: 100%;
  max-height: 480px;
}

.device-page__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.device-page__urls {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  word-break: break-all;
}

.device-page__urls a {
  color: var(--device-link);
}

.device-page__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.device-page :deep(.device-page__row--active > td) {
  background: var(--device-row-active-bg) !important;
}

:global(.dark) .device-page {
  --device-panel-bg: color-mix(
    in srgb,
    hsl(var(--card)),
    hsl(var(--background)) 12%
  );
  --device-subtle-bg: color-mix(
    in srgb,
    hsl(var(--muted)),
    hsl(var(--card)) 32%
  );
  --device-subtle-border: color-mix(
    in srgb,
    hsl(var(--border)),
    hsl(var(--foreground)) 10%
  );
  --device-video-bg: #02040a;
  --device-row-active-bg: color-mix(
    in srgb,
    hsl(var(--primary)),
    transparent 82%
  );
}

.drawer-form-label :deep(.ant-form-item-label) {
  flex-shrink: 0;
  width: 108px;
}

.drawer-form-label :deep(.ant-form-item-label > label) {
  width: 108px;
}

.drawer-form-label :deep(.ant-input-number) {
  width: 100%;
}

@media (width <= 1280px) {
  .device-page__layout {
    grid-template-columns: 1fr;
  }
}
</style>
