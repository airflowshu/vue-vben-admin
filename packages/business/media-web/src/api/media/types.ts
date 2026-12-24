import type { SearchRequest } from '@flexboot4/web-kit';

export interface PageResult<T> {
  pageNumber: number;
  pageSize: number;
  records: T[];
  totalPage: number;
  totalRow: number;
}

export interface MediaServer {
  apiSecret?: string;
  apiSecretConfigured?: boolean;
  baseUrl?: string;
  createTime?: string;
  defaultStreamApp?: string;
  enabled?: boolean;
  hookEnabled?: boolean;
  hookSecret?: string;
  hookSecretConfigured?: boolean;
  id?: string;
  lastError?: string;
  lastHookTime?: string;
  lastModifyTime?: string;
  lastTestTime?: string;
  playDomain?: string;
  publicHost?: string;
  remark?: string;
  rtpIp?: string;
  rtpPortEnd?: number;
  rtpPortStart?: number;
  serverName?: string;
  serverType?: string;
  status?: string;
}

export interface MediaGateway {
  active?: boolean;
  catalogSubscribeCycleSeconds?: number;
  createTime?: string;
  enabled?: boolean;
  gatewayCode?: string;
  gatewayName?: string;
  heartbeatIntervalSeconds?: number;
  id?: string;
  lastError?: string;
  lastKeepaliveTime?: string;
  lastModifyTime?: string;
  lastStartTime?: string;
  lastStopTime?: string;
  localIp?: string;
  localPort?: number;
  publicIp?: string;
  publicPort?: number;
  registerExpiresSeconds?: number;
  remark?: string;
  rtpIp?: string;
  rtpPortEnd?: number;
  rtpPortStart?: number;
  runtimeStatus?: string;
  server?: MediaServer;
  serverId?: string;
  sipDomain?: string;
  sipId?: string;
  sipPassword?: string;
  sipPasswordConfigured?: boolean;
  threadPoolSize?: number;
  transport?: string;
}

export interface MediaDevice {
  accessType?: string;
  address?: string;
  civilCode?: string;
  createTime?: string;
  deviceCode?: string;
  deviceName?: string;
  gateway?: MediaGateway;
  gatewayId?: string;
  id?: string;
  ip?: string;
  lastCatalogTime?: string;
  lastKeepaliveTime?: string;
  lastModifyTime?: string;
  lastRegisterTime?: string;
  manufacturer?: string;
  mediaUrl?: string;
  model?: string;
  onlineStatus?: string;
  owner?: string;
  password?: string;
  passwordConfigured?: boolean;
  port?: number;
  registerStatus?: string;
  remark?: string;
  server?: MediaServer;
  serverId?: string;
  streamMode?: string;
  username?: string;
}

export interface MediaChannel {
  address?: string;
  channelCode?: string;
  channelName?: string;
  channelType?: string;
  civilCode?: string;
  createTime?: string;
  deviceId?: string;
  fixedUrl?: string;
  gatewayId?: string;
  hasRecord?: boolean;
  id?: string;
  lastOfflineTime?: string;
  lastPlayTime?: string;
  latitude?: string;
  longitude?: string;
  manufacturer?: string;
  model?: string;
  owner?: string;
  parentChannelId?: string;
  playStatus?: string;
  ptzType?: string;
  recordEnabled?: boolean;
  recordMode?: string;
  recordRetentionDays?: number;
  recordScheduleJson?: string;
  recordSliceSeconds?: number;
  recordingStatus?: string;
  remark?: string;
  serverId?: string;
  status?: string;
  streamApp?: string;
  streamId?: string;
}

export interface MediaStreamSession {
  channelId?: string;
  deviceId?: string;
  dialogId?: string;
  endedTime?: string;
  gatewayId?: string;
  id?: string;
  playProtocol?: string;
  playUrl?: string;
  rtpPort?: number;
  serverId?: string;
  sessionType?: string;
  ssrc?: string;
  startedTime?: string;
  status?: string;
  streamApp?: string;
  streamId?: string;
  viewerCount?: number;
}

export interface MediaDeviceDetail {
  channels: MediaChannel[];
  device: MediaDevice;
  sessions: MediaStreamSession[];
}

export interface MediaPlayResponse {
  app: string;
  protocol: string;
  sessionId: string;
  status: string;
  stream: string;
  urls: Record<string, string>;
}

export interface PlaybackRecordItem {
  address: string;
  deviceId: string;
  endTime: string;
  name: string;
  secrecy: string;
  startTime: string;
}

export interface MediaScreenSlot {
  channelId?: string;
  height?: number;
  id?: string;
  optionsJson?: string;
  screenId?: string;
  sessionType?: string;
  slotIndex?: number;
  slotName?: string;
  width?: number;
  x?: number;
  y?: number;
}

export interface MediaScreen {
  createTime?: string;
  enabled?: boolean;
  id?: string;
  isDefault?: boolean;
  lastModifyTime?: string;
  layoutJson?: string;
  layoutType?: string;
  remark?: string;
  screenName?: string;
}

export interface MediaScreenDetail {
  screen: MediaScreen;
  slots: MediaScreenSlot[];
}

export interface MediaCascadePlatform {
  createTime?: string;
  enabled?: boolean;
  gateway?: MediaGateway;
  gatewayId?: string;
  heartbeatIntervalSeconds?: number;
  host?: string;
  id?: string;
  lastError?: string;
  lastKeepaliveTime?: string;
  lastModifyTime?: string;
  lastRegisterTime?: string;
  manufacturer?: string;
  onlineStatus?: string;
  platformCode?: string;
  platformName?: string;
  port?: number;
  registerExpiresSeconds?: number;
  remark?: string;
  serverId?: string;
  sipDomain?: string;
  sipId?: string;
  sipPassword?: string;
  sipPasswordConfigured?: boolean;
  transport?: string;
}

export interface MediaCascadeBinding {
  channelId?: string;
  enabled?: boolean;
  gbChannelCode?: string;
  id?: string;
  liveEnabled?: boolean;
  platformId?: string;
  playbackEnabled?: boolean;
}

export interface CascadeBindingView {
  binding: MediaCascadeBinding;
  channel?: MediaChannel;
}

export interface MediaServerTestResult {
  message: string;
  streamCount: number;
  success: boolean;
  testedAt?: string;
  version?: string;
}

export interface MediaServerHookInfo {
  adminParams: string;
  callbackBaseUrl: string;
  onRecordMp4?: string;
  onRtpServerTimeout: string;
  onServerKeepalive: string;
  onStreamChanged: string;
  onStreamNoneReader: string;
  serverId: string;
  urls: Record<string, string>;
}

export interface MediaServerTestRequest {
  apiSecret?: string;
  baseUrl?: string;
  serverId?: string;
}

export interface GatewayReloadRequest {
  autoStart?: boolean;
  gatewayId: string;
}

export interface ChannelLiveRequest {
  channelId: string;
  protocol?: string;
}

export interface PlaybackQueryRequest {
  channelId: string;
  endTime: string;
  startTime: string;
}

export interface PlaybackStartRequest extends PlaybackQueryRequest {
  protocol?: string;
}

export interface PtzControlRequest {
  channelId: string;
  command: string;
  speed?: number;
}

export interface ScreenSaveRequest {
  enabled?: boolean;
  id?: string;
  isDefault?: boolean;
  layoutJson?: string;
  layoutType: string;
  screenName: string;
  slots: Array<{
    channelId?: string;
    height?: number;
    id?: string;
    optionsJson?: string;
    sessionType?: string;
    slotIndex: number;
    slotName?: string;
    width?: number;
    x?: number;
    y?: number;
  }>;
}

export interface CascadeBindRequest {
  bindings: Array<{
    channelId: string;
    enabled?: boolean;
    gbChannelCode: string;
    id?: string;
    liveEnabled?: boolean;
    playbackEnabled?: boolean;
  }>;
  platformId: string;
}

export type MediaSearchRequest = SearchRequest;

export interface MediaRecordFile {
  channelCode?: string;
  channelId?: string;
  channelName?: string;
  createTime?: string;
  deviceId?: string;
  deviceName?: string;
  durationSeconds?: number;
  endTime?: string;
  expireTime?: string;
  fileName?: string;
  filePath?: string;
  fileSize?: number;
  id?: string;
  recordType?: string;
  serverId?: string;
  startTime?: string;
  status?: string;
  streamApp?: string;
  streamId?: string;
  urlPath?: string;
}

export interface RecordAccessResponse {
  directUrl?: string;
  downloadUrl: string;
  expireAt?: string;
  fileName: string;
  playUrl: string;
  recordId: string;
}

export interface RecordControlRequest {
  channelId: string;
  sliceSeconds?: number;
}

export interface RecordScheduleWindow {
  dayOfWeek: number;
  end: string;
  start: string;
}

export interface RecordPlanUpdateRequest {
  recordEnabled: boolean;
  recordMode: string;
  recordRetentionDays: number;
  recordScheduleJson?: string;
  recordSliceSeconds: number;
}

export interface RecordSyncRequest {
  channelId?: string;
  period?: string;
  serverId?: string;
}

export interface RecordSyncResult {
  importedCount: number;
  scannedCount: number;
  skippedCount: number;
}

export interface ChannelRecordQueryRequest {
  channelId: string;
  endTime?: string;
  startTime?: string;
}

export interface RecordPageQuery {
  channelId?: string;
  deviceId?: string;
  endTime?: string;
  keyword?: string;
  pageNumber?: number;
  pageSize?: number;
  recordType?: string;
  serverId?: string;
  startTime?: string;
}

export interface RecordStorageBucket {
  bytes: number;
  count: number;
  durationSeconds: number;
  id: string;
  name: string;
  ratio: number;
  subName?: string;
}

export interface RecordStorageStats {
  byChannel: RecordStorageBucket[];
  byServer: RecordStorageBucket[];
  expiringSoonBytes: number;
  expiringSoonCount: number;
  manualBytes: number;
  manualCount: number;
  quotaBytes: number;
  quotaUsagePercent?: number;
  scheduleBytes: number;
  scheduleCount: number;
  totalBytes: number;
  totalCount: number;
  totalDurationSeconds: number;
  volumeDetected: boolean;
  volumeFreeBytes: number;
  volumePath?: string;
  volumeTotalBytes: number;
  volumeUsagePercent?: number;
  volumeUsedBytes: number;
}
