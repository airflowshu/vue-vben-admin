import type { SearchRequest } from '@flexboot4/web-kit';

import { useFlexbootRequestClient } from '@flexboot4/web-kit';

export interface OpsTaskPageResult<T> {
  pageNumber: number;
  pageSize: number;
  records: T[];
  totalPage?: number;
  totalRow: number;
}

export interface OpsTaskStatus {
  description?: string;
  enabled: boolean;
  failedCount24h?: number;
  lastCostMillis?: null | number;
  lastEndTime?: null | string;
  lastErrorMsg?: null | string;
  lastOperatorName?: null | string;
  lastResultSummary?: null | string;
  lastRunTime?: null | string;
  lastStatus?: null | string;
  lastTriggerType?: null | string;
  moduleName: string;
  running: boolean;
  scheduleExpression: string;
  successCount24h?: number;
  taskCode: string;
  taskName: string;
}

export interface OpsTaskLog {
  costMillis?: number;
  createTime?: string;
  endTime?: null | string;
  errorMsg?: null | string;
  id: string;
  moduleName?: string;
  operatorName?: null | string;
  remark?: null | string;
  resultSummary?: null | string;
  startTime?: string;
  status: string;
  taskCode: string;
  taskName?: string;
  triggerType?: string;
}

export function getTaskList() {
  return useFlexbootRequestClient().get<OpsTaskStatus[]>(
    '/admin/ops/task/list',
  );
}

export function triggerTask(taskCode: string) {
  return useFlexbootRequestClient().post<OpsTaskLog>(
    `/admin/ops/task/${encodeURIComponent(taskCode)}/trigger`,
  );
}

export function toggleTaskEnabled(taskCode: string, enabled: boolean) {
  return useFlexbootRequestClient().put<OpsTaskStatus>(
    `/admin/ops/task/${encodeURIComponent(taskCode)}/enabled`,
    { enabled },
  );
}

export function getTaskLogsPage(params: SearchRequest) {
  return useFlexbootRequestClient().post<OpsTaskPageResult<OpsTaskLog>>(
    '/admin/ops/task/logs/page',
    params,
  );
}

export function cleanTaskLogs(keepDays = 30) {
  return useFlexbootRequestClient().delete<number>(
    '/admin/ops/task/logs/clean',
    {
      params: { keepDays },
    },
  );
}
