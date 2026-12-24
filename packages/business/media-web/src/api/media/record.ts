import type {
  ChannelRecordQueryRequest,
  MediaRecordFile,
  PageResult,
  RecordAccessResponse,
  RecordControlRequest,
  RecordPageQuery,
  RecordPlanUpdateRequest,
  RecordStorageStats,
  RecordSyncRequest,
  RecordSyncResult,
} from './types';

import { useFlexbootRequestClient } from '@flexboot4/web-kit';

export function getMediaRecordPage(params: RecordPageQuery) {
  return useFlexbootRequestClient().post<PageResult<MediaRecordFile>>(
    '/admin/media/record/page',
    params,
  );
}

export function getMediaRecordStats(serverId?: string) {
  return useFlexbootRequestClient().get<RecordStorageStats>(
    '/admin/media/record/stats',
    { params: serverId ? { serverId } : undefined },
  );
}

export function listChannelRecords(params: ChannelRecordQueryRequest) {
  return useFlexbootRequestClient().post<MediaRecordFile[]>(
    '/admin/media/record/channel/list',
    params,
  );
}

export function startChannelRecording(data: RecordControlRequest) {
  return useFlexbootRequestClient().post<boolean>(
    '/admin/media/record/start',
    data,
  );
}

export function stopChannelRecording(data: RecordControlRequest) {
  return useFlexbootRequestClient().post<boolean>(
    '/admin/media/record/stop',
    data,
  );
}

export function updateChannelRecordPlan(
  channelId: string,
  data: RecordPlanUpdateRequest,
) {
  return useFlexbootRequestClient().put<boolean>(
    `/admin/media/record/plan/${channelId}`,
    data,
  );
}

export function getRecordAccess(id: string) {
  return useFlexbootRequestClient().get<RecordAccessResponse>(
    `/admin/media/record/${id}/access`,
  );
}

export function syncZlmRecords(data: RecordSyncRequest) {
  return useFlexbootRequestClient().post<RecordSyncResult>(
    '/admin/media/record/sync',
    data,
  );
}

export function deleteMediaRecord(id: string) {
  return useFlexbootRequestClient().delete<boolean>(
    `/admin/media/record/${id}`,
  );
}
