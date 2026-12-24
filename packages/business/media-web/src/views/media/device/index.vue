<script lang="ts" setup>
import type { SearchItem } from '@flexboot4/web-kit';
import type { Dayjs } from 'dayjs';

import type {
  MediaChannel,
  MediaDevice,
  MediaDeviceDetail,
  MediaGateway,
  MediaPlayResponse,
  MediaRecordFile,
  MediaServer,
  PlaybackRecordItem,
} from '../../../api/media/types';

import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';

import { AccessControl } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { CopyOutlined } from '@ant-design/icons-vue';
import { uploadSingleFileApi } from '@flexboot4/admin-web/api/file';
import {
  Button,
  DatePicker,
  Empty,
  Input,
  message,
  Modal,
  Popconfirm,
  Select,
  Slider,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import {
  controlChannelPtz,
  deleteMediaChannel,
  deleteMediaDevice,
  getMediaDeviceDetail,
  getMediaDevicePage,
  probeMediaDeviceStatus,
  queryChannelPlayback,
  startChannelLive,
  startChannelPlayback,
  stopChannelLive,
  stopChannelPlayback,
  syncMediaDeviceCatalog,
} from '../../../api/media/device';
import { getMediaGatewayList } from '../../../api/media/gateway';
import {
  getRecordAccess,
  listChannelRecords,
  startChannelRecording,
  stopChannelRecording,
} from '../../../api/media/record';
import { getMediaServerList } from '../../../api/media/server';
import MediaPlayer from '../../../components/MediaPlayer.vue';
import MediaServerHealthAlert from '../../../components/MediaServerHealthAlert.vue';
import ChannelFormDrawer from './components/channel-form-drawer.vue';
import DeviceFormDrawer from './components/device-form-drawer.vue';

defineOptions({ name: 'MediaDevicePage' });

const loading = ref(false);
const detailLoading = ref(false);
const catalogSyncing = ref(false);
const statusProbing = ref(false);
const recordingBusy = ref(false);
const hasHealthyServer = ref(true);
const playbackSelectOpen = ref(false);
const selectingPlayback = ref(false);
const playbackSourceTab = ref<'device' | 'platform'>('platform');

const filters = reactive({
  accessType: undefined as string | undefined,
  keyword: '',
  onlineStatus: undefined as string | undefined,
});
const pagination = reactive({ current: 1, pageSize: 15, total: 0 });

const rows = ref<MediaDevice[]>([]);
const currentDetail = ref<MediaDeviceDetail | null>(null);
const currentChannel = ref<MediaChannel | null>(null);
const currentLive = ref<MediaPlayResponse | null>(null);
const currentPlayback = ref<MediaPlayResponse | null>(null);
const currentPlatformPlaybackUrl = ref('');
const preferredProtocol = ref('ws-flv');
const ptzSpeed = ref(100);
const serverOptions = ref<MediaServer[]>([]);
const gatewayOptions = ref<MediaGateway[]>([]);
const playerRef = ref<InstanceType<typeof MediaPlayer> | null>(null);
const pendingPlaybackChannel = ref<MediaChannel | null>(null);
const playbackSegmentRows = ref<Array<PlaybackRecordItem & { key: string }>>(
  [],
);
const selectedPlaybackSegmentKey = ref<string>();
const platformSegmentRows = ref<Array<MediaRecordFile & { key: string }>>([]);
const selectedPlatformSegmentKey = ref<string>();
const playbackRange = ref<[Dayjs, Dayjs]>([
  dayjs().subtract(1, 'hour'),
  dayjs(),
]);

const [DeviceDrawer, deviceDrawerApi] = useVbenDrawer({
  connectedComponent: DeviceFormDrawer,
});

const [ChannelDrawer, channelDrawerApi] = useVbenDrawer({
  connectedComponent: ChannelFormDrawer,
});

const deviceColumns = computed(() => [
  { dataIndex: 'deviceName', title: $t('media.device.deviceName') },
  {
    dataIndex: 'accessType',
    title: $t('media.device.accessType'),
    width: 90,
  },
  {
    dataIndex: 'onlineStatus',
    title: $t('media.device.onlineStatus'),
    width: 75,
  },
  { key: 'action', title: $t('media.common.action'), width: 110 },
]);

const channelColumns = computed(() => [
  { dataIndex: 'channelName', title: $t('media.device.channelName') },
  { dataIndex: 'channelCode', title: $t('media.device.channelCode') },
  { dataIndex: 'status', title: $t('media.device.channelStatus'), width: 80 },
  { dataIndex: 'playStatus', title: $t('media.device.playStatus'), width: 85 },
  {
    dataIndex: 'recordingStatus',
    title: $t('media.record.statusTitle'),
    width: 85,
  },
  { key: 'action', title: $t('media.common.action'), width: 300 },
]);

const playbackSegmentColumns = computed(() => [
  { dataIndex: 'name', title: $t('media.device.recordName') },
  { dataIndex: 'startTime', title: $t('media.device.startTime') },
  { dataIndex: 'endTime', title: $t('media.device.endTime') },
  { dataIndex: 'address', title: $t('media.device.address') },
]);

const platformSegmentColumns = computed(() => [
  { dataIndex: 'fileName', ellipsis: true, title: $t('media.record.fileName') },
  { dataIndex: 'startTime', title: $t('media.record.startTime'), width: 165 },
  { dataIndex: 'endTime', title: $t('media.record.endTime'), width: 165 },
  {
    dataIndex: 'recordType',
    title: $t('media.record.recordType'),
    width: 90,
  },
]);

const accessTypeFilterOptions = computed(() => [
  { label: $t('media.device.accessTypeFixedAddress'), value: 'FIXED_ADDRESS' },
  { label: 'GB28181', value: 'GB28181' },
]);

const onlineFilterOptions = computed(() => [
  { label: $t('media.common.statusOnline'), value: 'ONLINE' },
  { label: $t('media.common.statusOffline'), value: 'OFFLINE' },
]);

const activeDeviceId = computed(() => currentDetail.value?.device.id);

const playerUrls = computed<Record<string, string>>(() => {
  if (currentPlatformPlaybackUrl.value) {
    return { mp4: currentPlatformPlaybackUrl.value };
  }
  return currentPlayback.value?.urls ?? currentLive.value?.urls ?? {};
});

const isCurrentChannelRecording = computed(
  () => currentChannel.value?.recordingStatus === 'RECORDING',
);

const selectedPlatformSegment = computed(() =>
  platformSegmentRows.value.find(
    (item) => item.key === selectedPlatformSegmentKey.value,
  ),
);

const platformSegmentRowSelection = computed(() => ({
  onChange: (keys: Array<number | string>) => {
    selectedPlatformSegmentKey.value = keys[0] ? String(keys[0]) : undefined;
  },
  selectedRowKeys: selectedPlatformSegmentKey.value
    ? [selectedPlatformSegmentKey.value]
    : [],
  type: 'radio' as const,
}));

const isFixedDevice = computed(
  () => currentDetail.value?.device.accessType === 'FIXED_ADDRESS',
);

const isPtzDisabled = computed(() => {
  if (!currentChannel.value?.id) return true;
  if (isFixedDevice.value) return true;
  const ptzType = currentChannel.value.ptzType?.trim().toUpperCase();
  return ptzType === 'NONE';
});

const selectedPlaybackSegment = computed(() =>
  playbackSegmentRows.value.find(
    (item) => item.key === selectedPlaybackSegmentKey.value,
  ),
);

const playbackSegmentRowSelection = computed(() => ({
  onChange: (keys: Array<number | string>) => {
    selectedPlaybackSegmentKey.value = keys[0] ? String(keys[0]) : undefined;
  },
  selectedRowKeys: selectedPlaybackSegmentKey.value
    ? [selectedPlaybackSegmentKey.value]
    : [],
  type: 'radio' as const,
}));

const ptzPadButtons = computed(() => [
  { cmd: 'UP_LEFT', label: $t('media.device.ptzUpLeft') },
  { cmd: 'UP', label: $t('media.device.ptzUp') },
  { cmd: 'UP_RIGHT', label: $t('media.device.ptzUpRight') },
  { cmd: 'LEFT', label: $t('media.device.ptzLeft') },
  { cmd: 'STOP', label: $t('media.device.ptzStop') },
  { cmd: 'RIGHT', label: $t('media.device.ptzRight') },
  { cmd: 'DOWN_LEFT', label: $t('media.device.ptzDownLeft') },
  { cmd: 'DOWN', label: $t('media.device.ptzDown') },
  { cmd: 'DOWN_RIGHT', label: $t('media.device.ptzDownRight') },
]);

function getAccessTypeLabel(accessType?: string) {
  if (accessType === 'FIXED_ADDRESS') {
    return $t('media.device.accessTypeFixedAddress');
  }
  return accessType || '-';
}

function getOnlineStatusMeta(status?: string) {
  if (status === 'ONLINE') {
    return { color: 'success', label: $t('media.common.statusOnline') };
  }
  if (status === 'OFFLINE') {
    return { color: 'error', label: $t('media.common.statusOffline') };
  }
  return { color: 'default', label: $t('media.common.statusUnknown') };
}

function getRegisterStatusLabel(status?: string) {
  if (status === 'REGISTERED') return $t('media.device.statusRegistered');
  if (status === 'TIMEOUT') return $t('media.common.statusTimeout');
  if (status === 'FIXED') return $t('media.device.statusFixed');
  return $t('media.device.statusUnregistered');
}

function getPlayStatusMeta(status?: string) {
  if (status === 'ONLINE' || status === 'PLAYING') {
    return { color: 'processing', label: $t('media.device.playStatusPlaying') };
  }
  if (status === 'PENDING') {
    return { color: 'warning', label: $t('media.device.playStatusPending') };
  }
  if (status === 'STOPPED') {
    return { color: 'default', label: $t('media.common.statusStopped') };
  }
  return { color: 'default', label: $t('media.device.playStatusIdle') };
}

function getRecordingStatusMeta(record: MediaChannel) {
  if (record.recordingStatus === 'RECORDING') {
    return { color: 'error', label: $t('media.record.statusRecording') };
  }
  if (record.recordEnabled) {
    return { color: 'blue', label: $t('media.record.statusAuto') };
  }
  return { color: 'default', label: $t('media.record.statusIdle') };
}

async function releaseActiveSession() {
  const liveId = currentLive.value?.sessionId;
  const playbackId = currentPlayback.value?.sessionId;
  currentLive.value = null;
  currentPlayback.value = null;
  currentPlatformPlaybackUrl.value = '';
  currentChannel.value = null;

  await Promise.allSettled([
    liveId ? stopChannelLive(liveId) : Promise.resolve(true),
    playbackId ? stopChannelPlayback(playbackId) : Promise.resolve(true),
  ]);
}

async function loadMeta() {
  try {
    const req = {
      items: [],
      logic: 'AND' as const,
      orders: [{ asc: false, column: 'createTime' }],
      pageNumber: 1,
      pageSize: 200,
    };
    const [servers, gateways] = await Promise.all([
      getMediaServerList(req),
      getMediaGatewayList(req),
    ]);
    serverOptions.value = servers ?? [];
    gatewayOptions.value = gateways ?? [];
    hasHealthyServer.value = serverOptions.value.some(
      (item) => item.enabled && item.status === 'HEALTHY',
    );
  } catch (error) {
    console.error(error);
    message.error($t('media.device.loadMetaFailed'));
  }
}

function syncDeviceRowState(device: MediaDevice) {
  const index = rows.value.findIndex((item) => item.id === device.id);
  if (index !== -1) {
    rows.value[index] = {
      ...rows.value[index],
      lastKeepaliveTime: device.lastKeepaliveTime,
      onlineStatus: device.onlineStatus,
    };
  }
}

async function selectDevice(row: MediaDevice) {
  if (!row.id) return;
  detailLoading.value = true;
  if (currentDetail.value?.device.id !== row.id) {
    await releaseActiveSession();
  }
  try {
    const detail = await getMediaDeviceDetail(row.id);
    currentDetail.value = detail;
    syncDeviceRowState(detail.device);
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
    const items: SearchItem[] = [];
    const kw = filters.keyword.trim();
    if (kw) {
      items.push({
        children: [
          { field: 'deviceName', op: 'like', val: kw },
          { field: 'deviceCode', op: 'like', val: kw },
        ],
        logic: 'OR',
      });
    }
    if (filters.accessType) {
      items.push({
        field: 'accessType',
        op: 'eq',
        val: filters.accessType,
      });
    }
    if (filters.onlineStatus) {
      items.push({
        field: 'onlineStatus',
        op: 'eq',
        val: filters.onlineStatus,
      });
    }
    const res = await getMediaDevicePage({
      items,
      logic: 'AND',
      orders: [{ asc: false, column: 'createTime' }],
      pageNumber: pagination.current,
      pageSize: pagination.pageSize,
    });
    rows.value = res.records ?? [];
    pagination.total = res.totalRow ?? 0;

    const currentId = currentDetail.value?.device.id;
    const nextDevice = currentId
      ? (rows.value.find((item) => item.id === currentId) ?? rows.value[0])
      : rows.value[0];
    if (nextDevice?.id) {
      await selectDevice(nextDevice);
    } else {
      await releaseActiveSession();
      currentDetail.value = null;
    }
  } catch (error) {
    console.error(error);
    message.error($t('media.device.loadFailed'));
  } finally {
    loading.value = false;
  }
}

function handleTableChange(page: { current?: number; pageSize?: number }) {
  pagination.current = page.current ?? 1;
  pagination.pageSize = page.pageSize ?? 15;
  void loadRows();
}

function handleSearch() {
  pagination.current = 1;
  void loadRows();
}

function handleReset() {
  filters.keyword = '';
  filters.accessType = undefined;
  filters.onlineStatus = undefined;
  handleSearch();
}

function openCreateDevice() {
  deviceDrawerApi
    .setData({
      gateways: gatewayOptions.value,
      mode: 'create',
      servers: serverOptions.value,
    })
    .open();
}

function openEditDevice(row: MediaDevice) {
  deviceDrawerApi
    .setData({
      gateways: gatewayOptions.value,
      mode: 'edit',
      record: row,
      servers: serverOptions.value,
    })
    .open();
}

function openCreateChannel() {
  if (!currentDetail.value?.device) return;
  channelDrawerApi
    .setData({ device: currentDetail.value.device, mode: 'create' })
    .open();
}

function openEditChannel(row: MediaChannel) {
  if (!currentDetail.value?.device) return;
  channelDrawerApi
    .setData({
      device: currentDetail.value.device,
      mode: 'edit',
      record: row,
    })
    .open();
}

async function removeDevice(row: MediaDevice) {
  if (!row.id) return;
  try {
    if (currentDetail.value?.device.id === row.id) {
      await releaseActiveSession();
      currentDetail.value = null;
    }
    await deleteMediaDevice(row.id);
    message.success($t('media.common.deleteSuccess'));
    await loadRows();
  } catch (error) {
    console.error(error);
    message.error($t('media.device.deleteDeviceFailed'));
  }
}

async function removeChannel(row: MediaChannel) {
  if (!row.id) return;
  try {
    if (currentChannel.value?.id === row.id) {
      await releaseActiveSession();
    }
    await deleteMediaChannel(row.id);
    message.success($t('media.common.deleteSuccess'));
    if (currentDetail.value?.device) {
      await selectDevice(currentDetail.value.device);
    }
  } catch (error) {
    console.error(error);
    message.error($t('media.device.deleteChannelFailed'));
  }
}

async function handleSyncCatalog() {
  const id = currentDetail.value?.device.id;
  if (!id) return;
  catalogSyncing.value = true;
  try {
    await syncMediaDeviceCatalog(id);
    message.success($t('media.device.syncCatalogSuccess'));
    setTimeout(() => {
      if (currentDetail.value?.device.id === id) {
        void selectDevice(currentDetail.value.device);
      }
    }, 1500);
  } catch (error) {
    console.error(error);
    message.error($t('media.device.syncCatalogFailed'));
  } finally {
    catalogSyncing.value = false;
  }
}

async function handleProbeStatus() {
  const id = currentDetail.value?.device.id;
  if (!id) return;
  statusProbing.value = true;
  try {
    const detail = await probeMediaDeviceStatus(id);
    currentDetail.value = detail;
    syncDeviceRowState(detail.device);
    if (detail.device.onlineStatus === 'ONLINE') {
      message.success($t('media.device.probeOnlineSuccess'));
    } else if (detail.device.onlineStatus === 'OFFLINE') {
      message.warning($t('media.device.probeOfflineResult'));
    } else {
      message.info($t('media.device.probeUnknownResult'));
    }
  } catch (error) {
    console.error(error);
    message.error($t('media.device.probeFailed'));
  } finally {
    statusProbing.value = false;
  }
}

async function playLive(row: MediaChannel) {
  if (!row.id) return;
  try {
    await releaseActiveSession();
    currentChannel.value = row;
    currentLive.value = await startChannelLive({
      channelId: row.id,
      protocol: preferredProtocol.value,
    });
    message.success($t('media.device.liveStartSuccess'));
  } catch (error) {
    console.error(error);
    message.error($t('media.device.liveStartFailed'));
  } finally {
    if (isFixedDevice.value && currentDetail.value?.device) {
      await selectDevice(currentDetail.value.device);
    }
  }
}

function closePlaybackSelector() {
  playbackSelectOpen.value = false;
  pendingPlaybackChannel.value = null;
  playbackSegmentRows.value = [];
  selectedPlaybackSegmentKey.value = undefined;
  platformSegmentRows.value = [];
  selectedPlatformSegmentKey.value = undefined;
}

async function toggleChannelRecording(row: MediaChannel) {
  if (!row.id) return;
  recordingBusy.value = true;
  const isRecording = row.recordingStatus === 'RECORDING';
  try {
    if (isRecording) {
      await stopChannelRecording({ channelId: row.id });
      message.success($t('media.record.stopSuccess'));
    } else {
      await startChannelRecording({ channelId: row.id });
      message.success($t('media.record.startSuccess'));
    }
    if (currentDetail.value?.device) {
      await selectDevice(currentDetail.value.device);
      const updated = currentDetail.value.channels.find(
        (item) => item.id === row.id,
      );
      if (updated && currentChannel.value?.id === row.id) {
        currentChannel.value = updated;
      }
    }
  } catch (error) {
    console.error(error);
    message.error(
      isRecording
        ? $t('media.record.stopFailed')
        : $t('media.record.startFailed'),
    );
  } finally {
    recordingBusy.value = false;
  }
}

async function queryPlayback(row: MediaChannel) {
  if (!row.id) return;
  const rangePayload = {
    channelId: row.id,
    endTime: playbackRange.value[1].format('YYYY-MM-DD HH:mm:ss'),
    startTime: playbackRange.value[0].format('YYYY-MM-DD HH:mm:ss'),
  };
  try {
    let deviceRecords: PlaybackRecordItem[] = [];
    let platformRecords: MediaRecordFile[] = [];

    if (isFixedDevice.value) {
      platformRecords = (await listChannelRecords(rangePayload)) ?? [];
    } else {
      const [devRes, platRes] = await Promise.allSettled([
        queryChannelPlayback(rangePayload),
        listChannelRecords(rangePayload),
      ]);
      if (devRes.status === 'fulfilled') {
        deviceRecords = devRes.value ?? [];
      }
      if (platRes.status === 'fulfilled') {
        platformRecords = platRes.value ?? [];
      }
    }

    if (deviceRecords.length === 0 && platformRecords.length === 0) {
      message.warning($t('media.device.noPlaybackSegments'));
      return;
    }

    pendingPlaybackChannel.value = row;
    playbackSegmentRows.value = deviceRecords.map((item, idx) => ({
      ...item,
      key: `${item.deviceId || 'ch'}-${item.startTime}-${item.endTime}-${idx}`,
    }));
    selectedPlaybackSegmentKey.value = playbackSegmentRows.value[0]?.key;

    platformSegmentRows.value = platformRecords.map((item, idx) => ({
      ...item,
      key: item.id || `plat-${item.startTime || idx}`,
    }));
    selectedPlatformSegmentKey.value = platformSegmentRows.value[0]?.key;

    playbackSourceTab.value = deviceRecords.length > 0 ? 'device' : 'platform';
    playbackSelectOpen.value = true;
  } catch (error) {
    console.error(error);
    message.error($t('media.device.queryPlaybackFailed'));
  }
}

async function startSelectedPlayback() {
  const row = pendingPlaybackChannel.value;
  if (!row?.id) {
    message.warning($t('media.device.selectPlaybackSegmentTip'));
    return;
  }

  if (playbackSourceTab.value === 'platform') {
    const selectedPlat = selectedPlatformSegment.value;
    if (!selectedPlat?.id) {
      message.warning($t('media.device.selectPlaybackSegmentTip'));
      return;
    }
    selectingPlayback.value = true;
    try {
      await releaseActiveSession();
      const access = await getRecordAccess(selectedPlat.id);
      currentChannel.value = row;
      currentPlatformPlaybackUrl.value = access.playUrl;
      closePlaybackSelector();
      message.success($t('media.device.playbackStartSuccess'));
    } catch (error) {
      console.error(error);
      message.error($t('media.device.playbackStartFailed'));
    } finally {
      selectingPlayback.value = false;
    }
    return;
  }

  const selected = selectedPlaybackSegment.value;
  if (!selected) {
    message.warning($t('media.device.selectPlaybackSegmentTip'));
    return;
  }
  selectingPlayback.value = true;
  try {
    await releaseActiveSession();
    currentChannel.value = row;
    currentPlayback.value = await startChannelPlayback({
      channelId: row.id,
      endTime: selected.endTime,
      protocol: preferredProtocol.value,
      startTime: selected.startTime,
    });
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
    currentChannel.value = null;
    message.success($t('media.device.liveStopSuccess'));
  } catch (error) {
    console.error(error);
    message.error($t('media.device.liveStopFailed'));
  }
}

async function stopCurrentPlayback() {
  if (currentPlatformPlaybackUrl.value) {
    currentPlatformPlaybackUrl.value = '';
    currentChannel.value = null;
    message.success($t('media.device.playbackStopSuccess'));
    return;
  }
  if (!currentPlayback.value?.sessionId) return;
  try {
    await stopChannelPlayback(currentPlayback.value.sessionId);
    currentPlayback.value = null;
    currentChannel.value = null;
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
  if (isPtzDisabled.value) return;
  try {
    const ok = await controlChannelPtz({
      channelId: currentChannel.value.id,
      command,
      speed: command === 'STOP' ? 0 : ptzSpeed.value,
    });
    if (!ok) {
      message.warning($t('media.device.ptzUnsupported'));
    } else if (command !== 'STOP') {
      message.success($t('media.device.ptzSent', { command }));
    }
  } catch (error) {
    console.error(error);
    message.error($t('media.device.ptzSendFailed'));
  }
}

const activePtzCommand = ref<null | string>(null);

function onPtzPress(command: string) {
  if (isPtzDisabled.value || !currentChannel.value?.id) return;
  if (command === 'STOP') {
    activePtzCommand.value = null;
    void sendPtz('STOP');
    return;
  }
  activePtzCommand.value = command;
  void sendPtz(command);
}

function onPtzRelease(command: string) {
  if (
    command !== 'STOP' &&
    activePtzCommand.value === command &&
    !isPtzDisabled.value
  ) {
    activePtzCommand.value = null;
    void sendPtz('STOP');
  }
}

async function captureSnapshot() {
  if (!currentChannel.value?.id || !playerRef.value) {
    message.warning($t('media.device.noSnapshotFrame'));
    return;
  }
  try {
    const blob = await playerRef.value.captureSnapshot();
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
      bizId: currentChannel.value.id,
      bizType: 'media_snapshot',
      file,
    });
    message.success($t('media.device.snapshotUploadSuccess'));
  } catch (error) {
    console.error(error);
    message.error($t('media.device.snapshotUploadFailed'));
  }
}

async function copyUrl(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    message.success($t('media.player.copySuccess'));
  } catch (error) {
    console.error(error);
    message.warning($t('media.player.copyFailed'));
  }
}

onMounted(async () => {
  await loadMeta();
  await loadRows();
});

onBeforeUnmount(() => {
  void releaseActiveSession();
});
</script>

<template>
  <Page auto-content-height>
    <div class="flex flex-col gap-3">
      <MediaServerHealthAlert :has-healthy-server="hasHealthyServer" />

      <div class="grid grid-cols-1 gap-4 xl:grid-cols-[430px_1fr]">
        <div
          class="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
        >
          <div class="flex items-center justify-between">
            <span class="font-semibold">{{
              $t('media.device.deviceList')
            }}</span>
            <Space>
              <Button size="small" @click="loadRows">
                {{ $t('common.refresh') }}
              </Button>
              <AccessControl type="code" :codes="['media:device:add']">
                <Button size="small" type="primary" @click="openCreateDevice">
                  {{ $t('media.device.addDevice') }}
                </Button>
              </AccessControl>
            </Space>
          </div>

          <div class="flex flex-wrap gap-2">
            <Input
              v-model:value="filters.keyword"
              allow-clear
              class="flex-1"
              :placeholder="$t('media.device.searchPlaceholder')"
              size="small"
              @press-enter="handleSearch"
            />
            <Select
              v-model:value="filters.accessType"
              allow-clear
              class="w-28"
              :options="accessTypeFilterOptions"
              :placeholder="$t('media.device.accessType')"
              size="small"
              @change="handleSearch"
            />
            <Select
              v-model:value="filters.onlineStatus"
              allow-clear
              class="w-24"
              :options="onlineFilterOptions"
              :placeholder="$t('media.common.status')"
              size="small"
              @change="handleSearch"
            />
            <Button size="small" @click="handleReset">
              {{ $t('media.common.reset') }}
            </Button>
          </div>

          <Table
            :columns="deviceColumns"
            :custom-row="
              (record: MediaDevice) => ({
                onClick: () => selectDevice(record),
              })
            "
            :data-source="rows"
            :loading="loading"
            :pagination="{
              current: pagination.current,
              pageSize: pagination.pageSize,
              size: 'small',
              total: pagination.total,
            }"
            :row-class-name="
              (record: MediaDevice) =>
                record.id && record.id === activeDeviceId
                  ? 'device-row--active cursor-pointer'
                  : 'cursor-pointer'
            "
            row-key="id"
            size="small"
            @change="handleTableChange"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.dataIndex === 'accessType'">
                <Tag color="blue">
                  {{ getAccessTypeLabel(record.accessType) }}
                </Tag>
              </template>
              <template v-else-if="column.dataIndex === 'onlineStatus'">
                <Tag :color="getOnlineStatusMeta(record.onlineStatus).color">
                  {{ getOnlineStatusMeta(record.onlineStatus).label }}
                </Tag>
              </template>
              <template v-else-if="column.key === 'action'">
                <Space :size="2">
                  <AccessControl type="code" :codes="['media:device:edit']">
                    <Button
                      size="small"
                      type="link"
                      @click.stop="openEditDevice(record)"
                    >
                      {{ $t('media.common.edit') }}
                    </Button>
                  </AccessControl>
                  <AccessControl type="code" :codes="['media:device:delete']">
                    <Popconfirm
                      :title="$t('media.common.deleteConfirm')"
                      @confirm="removeDevice(record)"
                    >
                      <Button danger size="small" type="link" @click.stop>
                        {{ $t('common.delete') }}
                      </Button>
                    </Popconfirm>
                  </AccessControl>
                </Space>
              </template>
            </template>
          </Table>
        </div>

        <div
          class="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
        >
          <template v-if="currentDetail">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-base font-semibold">
                  {{ currentDetail.device.deviceName }}
                </span>
                <Tag color="blue">
                  {{ getAccessTypeLabel(currentDetail.device.accessType) }}
                </Tag>
                <Tag>{{ currentDetail.device.deviceCode || '-' }}</Tag>
                <Tag
                  :color="
                    getOnlineStatusMeta(currentDetail.device.onlineStatus).color
                  "
                >
                  {{
                    getOnlineStatusMeta(currentDetail.device.onlineStatus).label
                  }}
                </Tag>
                <Tag>
                  {{
                    getRegisterStatusLabel(currentDetail.device.registerStatus)
                  }}
                </Tag>
              </div>
              <Space>
                <AccessControl
                  v-if="isFixedDevice"
                  type="code"
                  :codes="['media:device:list']"
                >
                  <Button
                    :loading="statusProbing"
                    size="small"
                    @click="handleProbeStatus"
                  >
                    {{ $t('media.device.probeStatus') }}
                  </Button>
                </AccessControl>
                <AccessControl
                  v-if="!isFixedDevice"
                  type="code"
                  :codes="['media:device:edit']"
                >
                  <Button
                    :loading="catalogSyncing"
                    size="small"
                    @click="handleSyncCatalog"
                  >
                    {{ $t('media.device.syncCatalog') }}
                  </Button>
                </AccessControl>
                <AccessControl type="code" :codes="['media:channel:add']">
                  <Button
                    size="small"
                    type="primary"
                    @click="openCreateChannel"
                  >
                    {{ $t('media.device.addChannel') }}
                  </Button>
                </AccessControl>
              </Space>
            </div>

            <div
              class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
            >
              <span v-if="currentDetail.device.ip">
                {{ $t('media.device.ip') }}: {{ currentDetail.device.ip
                }}{{
                  currentDetail.device.port
                    ? `:${currentDetail.device.port}`
                    : ''
                }}
              </span>
              <span v-if="currentDetail.device.manufacturer">
                {{ $t('media.device.manufacturer') }}:
                {{ currentDetail.device.manufacturer }}
              </span>
              <span v-if="currentDetail.device.model">
                {{ $t('media.device.model') }}: {{ currentDetail.device.model }}
              </span>
              <span v-if="currentDetail.device.lastKeepaliveTime">
                {{ $t('media.device.lastKeepaliveTime') }}:
                {{ currentDetail.device.lastKeepaliveTime }}
              </span>
              <span v-if="currentDetail.device.lastCatalogTime">
                {{ $t('media.device.lastCatalogTime') }}:
                {{ currentDetail.device.lastCatalogTime }}
              </span>
            </div>

            <Table
              :columns="channelColumns"
              :data-source="currentDetail.channels"
              :loading="detailLoading"
              :pagination="{ pageSize: 6, size: 'small' }"
              row-key="id"
              size="small"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.dataIndex === 'status'">
                  <Tag :color="getOnlineStatusMeta(record.status).color">
                    {{ getOnlineStatusMeta(record.status).label }}
                  </Tag>
                </template>
                <template v-else-if="column.dataIndex === 'playStatus'">
                  <Tag :color="getPlayStatusMeta(record.playStatus).color">
                    {{ getPlayStatusMeta(record.playStatus).label }}
                  </Tag>
                </template>
                <template v-else-if="column.dataIndex === 'recordingStatus'">
                  <Tag :color="getRecordingStatusMeta(record).color">
                    {{ getRecordingStatusMeta(record).label }}
                  </Tag>
                </template>
                <template v-else-if="column.key === 'action'">
                  <Space :size="2" wrap>
                    <AccessControl type="code" :codes="['media:channel:edit']">
                      <Button
                        size="small"
                        type="link"
                        @click="openEditChannel(record)"
                      >
                        {{ $t('media.common.edit') }}
                      </Button>
                    </AccessControl>
                    <AccessControl type="code" :codes="['media:channel:live']">
                      <Button
                        size="small"
                        type="link"
                        @click="playLive(record)"
                      >
                        {{ $t('media.device.liveAction') }}
                      </Button>
                    </AccessControl>
                    <AccessControl
                      type="code"
                      :codes="['media:record:control']"
                    >
                      <Button
                        :danger="record.recordingStatus === 'RECORDING'"
                        size="small"
                        type="link"
                        @click="toggleChannelRecording(record)"
                      >
                        {{
                          record.recordingStatus === 'RECORDING'
                            ? $t('media.record.stopAction')
                            : $t('media.record.startAction')
                        }}
                      </Button>
                    </AccessControl>
                    <AccessControl
                      type="code"
                      :codes="['media:channel:playback']"
                    >
                      <Button
                        size="small"
                        type="link"
                        @click="queryPlayback(record)"
                      >
                        {{ $t('media.device.playbackAction') }}
                      </Button>
                    </AccessControl>
                    <AccessControl
                      type="code"
                      :codes="['media:channel:delete']"
                    >
                      <Popconfirm
                        :title="$t('media.common.deleteConfirm')"
                        @confirm="removeChannel(record)"
                      >
                        <Button danger size="small" type="link">
                          {{ $t('common.delete') }}
                        </Button>
                      </Popconfirm>
                    </AccessControl>
                  </Space>
                </template>
              </template>
            </Table>

            <div
              class="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-sm">
                  <strong>{{ $t('media.device.currentChannel') }}</strong>
                  {{ currentChannel?.channelName || '-' }}
                </span>
                <Space wrap>
                  <DatePicker.RangePicker
                    v-model:value="playbackRange"
                    format="YYYY-MM-DD HH:mm:ss"
                    show-time
                    size="small"
                  />
                  <Button
                    :disabled="!currentLive"
                    size="small"
                    @click="stopCurrentLive"
                  >
                    {{ $t('media.device.stopLive') }}
                  </Button>
                  <Button
                    :disabled="!currentPlayback && !currentPlatformPlaybackUrl"
                    size="small"
                    @click="stopCurrentPlayback"
                  >
                    {{ $t('media.device.stopPlayback') }}
                  </Button>
                  <AccessControl type="code" :codes="['media:record:control']">
                    <Button
                      :danger="isCurrentChannelRecording"
                      :disabled="!currentChannel?.id"
                      :loading="recordingBusy"
                      size="small"
                      @click="
                        currentChannel && toggleChannelRecording(currentChannel)
                      "
                    >
                      {{
                        isCurrentChannelRecording
                          ? $t('media.record.stopAction')
                          : $t('media.record.startAction')
                      }}
                    </Button>
                  </AccessControl>
                  <Button
                    :disabled="Object.keys(playerUrls).length === 0"
                    size="small"
                    type="primary"
                    @click="captureSnapshot"
                  >
                    {{ $t('media.device.snapshot') }}
                  </Button>
                </Space>
              </div>

              <div class="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_220px]">
                <MediaPlayer
                  ref="playerRef"
                  :empty-text="$t('media.device.playerEmpty')"
                  :preferred-protocol="preferredProtocol"
                  :title="currentChannel?.channelName || ''"
                  :urls="playerUrls"
                  @protocol-change="(p) => (preferredProtocol = p)"
                />

                <div
                  class="flex flex-col gap-3 rounded-lg border border-border bg-card p-3"
                >
                  <div class="text-xs font-semibold">
                    {{ $t('media.device.ptz') }}
                  </div>
                  <Tooltip
                    :title="isPtzDisabled ? $t('media.device.ptzFixedTip') : ''"
                  >
                    <div class="grid grid-cols-3 gap-1.5">
                      <Button
                        v-for="item in ptzPadButtons"
                        :key="item.cmd"
                        :danger="item.cmd === 'STOP'"
                        :disabled="isPtzDisabled"
                        size="small"
                        @mousedown="onPtzPress(item.cmd)"
                        @mouseleave="onPtzRelease(item.cmd)"
                        @mouseup="onPtzRelease(item.cmd)"
                        @touchend.prevent="onPtzRelease(item.cmd)"
                        @touchstart.prevent="onPtzPress(item.cmd)"
                      >
                        {{ item.label }}
                      </Button>
                    </div>
                  </Tooltip>
                  <Space class="justify-between">
                    <Button
                      :disabled="isPtzDisabled"
                      size="small"
                      @mousedown="onPtzPress('ZOOM_IN')"
                      @mouseleave="onPtzRelease('ZOOM_IN')"
                      @mouseup="onPtzRelease('ZOOM_IN')"
                      @touchend.prevent="onPtzRelease('ZOOM_IN')"
                      @touchstart.prevent="onPtzPress('ZOOM_IN')"
                    >
                      {{ $t('media.device.ptzZoomIn') }}
                    </Button>
                    <Button
                      :disabled="isPtzDisabled"
                      size="small"
                      @mousedown="onPtzPress('ZOOM_OUT')"
                      @mouseleave="onPtzRelease('ZOOM_OUT')"
                      @mouseup="onPtzRelease('ZOOM_OUT')"
                      @touchend.prevent="onPtzRelease('ZOOM_OUT')"
                      @touchstart.prevent="onPtzPress('ZOOM_OUT')"
                    >
                      {{ $t('media.device.ptzZoomOut') }}
                    </Button>
                  </Space>
                  <div>
                    <div
                      class="mb-1 flex justify-between text-xs text-muted-foreground"
                    >
                      <span>{{ $t('media.device.ptzSpeed') }}</span>
                      <span>{{ ptzSpeed }}</span>
                    </div>
                    <Slider
                      v-model:value="ptzSpeed"
                      :disabled="isPtzDisabled"
                      :max="255"
                      :min="1"
                    />
                  </div>
                </div>
              </div>

              <div
                v-if="Object.keys(playerUrls).length > 0"
                class="flex flex-col gap-1 text-xs"
              >
                <div
                  v-for="(value, key) in playerUrls"
                  :key="key"
                  class="flex items-center gap-2 break-all"
                >
                  <strong class="shrink-0">
                    {{
                      $t('media.device.urlItemLabel', { protocol: String(key) })
                    }}
                  </strong>
                  <span class="text-muted-foreground">{{ value }}</span>
                  <Button size="small" type="link" @click="copyUrl(value)">
                    <template #icon><CopyOutlined /></template>
                  </Button>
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
        width="880px"
        @cancel="closePlaybackSelector"
        @ok="startSelectedPlayback"
      >
        <Tabs v-model:active-key="playbackSourceTab">
          <Tabs.TabPane
            v-if="!isFixedDevice"
            key="device"
            :tab="$t('media.record.sourceDevice')"
          >
            <Table
              :columns="playbackSegmentColumns"
              :data-source="playbackSegmentRows"
              :pagination="{ pageSize: 8 }"
              :row-selection="playbackSegmentRowSelection"
              row-key="key"
              size="small"
            />
          </Tabs.TabPane>
          <Tabs.TabPane key="platform" :tab="$t('media.record.sourcePlatform')">
            <Table
              :columns="platformSegmentColumns"
              :data-source="platformSegmentRows"
              :pagination="{ pageSize: 8 }"
              :row-selection="platformSegmentRowSelection"
              row-key="key"
              size="small"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.dataIndex === 'recordType'">
                  <Tag
                    :color="record.recordType === 'SCHEDULE' ? 'blue' : 'green'"
                  >
                    {{
                      record.recordType === 'SCHEDULE'
                        ? $t('media.record.typeSchedule')
                        : $t('media.record.typeManual')
                    }}
                  </Tag>
                </template>
              </template>
            </Table>
          </Tabs.TabPane>
        </Tabs>
      </Modal>

      <DeviceDrawer @success="loadRows" />
      <ChannelDrawer
        @success="
          () => currentDetail?.device && selectDevice(currentDetail.device)
        "
      />
    </div>
  </Page>
</template>

<style scoped>
:deep(.device-row--active > td) {
  background: color-mix(
    in srgb,
    hsl(var(--primary)),
    transparent 90%
  ) !important;
}
</style>
