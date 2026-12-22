import type { SearchRequest } from '@flexboot4/web-kit';

import { useFlexbootRequestClient } from '@flexboot4/web-kit';

export interface PageResult<T> {
  pageNumber?: number;
  pageSize?: number;
  records: T[];
  totalPage?: number;
  totalRow: number;
}

export interface DownloadBlobResponse {
  data: Blob;
  headers?: Record<string, string>;
}

export interface SmsConfig {
  accessKeyId?: string;
  accessKeySecret?: string;
  configId: string;
  configName: string;
  createBy?: string;
  createTime?: string;
  extParams?: null | Record<string, any>;
  id: string;
  isDefault?: number;
  lastModifyBy?: string;
  lastModifyTime?: string;
  lastTestMessage?: string;
  lastTestTime?: string;
  remark?: string;
  sdkAppId?: string;
  secretConfigured?: boolean;
  signature?: string;
  status: number;
  statusStr?: string;
  supplierType: string;
  supplierTypeStr?: string;
  templateId?: string;
  testStatus?: 'FAILED' | 'PASSED' | 'UNTESTED' | (string & {});
  weight?: number;
}

export interface SmsSupplierField {
  defaultValue?: any;
  javaType: string;
  name: string;
}

export interface SmsSupplierMeta {
  available: boolean;
  extFields: SmsSupplierField[];
  supplierType: string;
}

export interface SmsConfigTestRequest {
  phone: string;
  templateId?: string;
  templateParams?: Record<string, string>;
}

export interface SmsConfigTestDraftRequest {
  accessKeyId?: string;
  accessKeySecret?: string;
  configName?: string;
  extParams?: null | Record<string, any>;
  phone: string;
  sdkAppId?: string;
  signature?: string;
  sourceId?: string;
  supplierType: string;
  templateId?: string;
  templateParams?: Record<string, string>;
  testTemplateId?: string;
}

export interface SmsConfigTestResult {
  durationMs?: number;
  logId?: string;
  message: string;
  responseCode?: string;
  success: boolean;
  testedAt?: string;
  testStatus: 'FAILED' | 'PASSED' | 'UNTESTED' | (string & {});
}

export interface SmsSendLog {
  bizType: string;
  blockReason?: string;
  clientIp?: string;
  configId?: string;
  configName?: string;
  createTime: string;
  durationMs?: number;
  id: string;
  operatorId?: string;
  phone: string;
  requestId?: string;
  responseCode?: string;
  responseMsg?: string;
  status: 'BLOCKED' | 'FAILED' | 'SUCCESS' | (string & {});
  supplierType?: string;
  templateId?: string;
  templateParams?: null | Record<string, any>;
}

export interface SmsSendLogDailyTrend {
  blocked: number;
  date: string;
  failed: number;
  success: number;
  total: number;
}

export interface SmsSendLogSupplierStat {
  failed: number;
  success: number;
  successRate: number;
  supplierType: string;
  total: number;
}

export interface SmsSendLogBlockReason {
  count: number;
  reason: string;
}

export interface SmsSendLogStats {
  dailyTrend: SmsSendLogDailyTrend[];
  days: number;
  periodBlocked: number;
  periodFailed: number;
  periodSuccess: number;
  periodSuccessRate: number;
  periodTotal: number;
  supplierStats: SmsSendLogSupplierStat[];
  todayBlocked: number;
  todayFailed: number;
  todaySuccess: number;
  todaySuccessRate: number;
  todayTotal: number;
  topBlockReasons: SmsSendLogBlockReason[];
}

export interface SmsGuardConfig {
  allowInternational: number;
  bizDailyLimits?: null | Record<string, number>;
  enabled: number;
  globalMinuteLimit: number;
  id?: string;
  ipDailyLimit: number;
  ipHourlyLimit: number;
  lastModifyTime?: string;
  logRetentionDays: number;
  phoneCooldownSeconds: number;
  phoneDailyLimit: number;
  phoneHourlyLimit: number;
  remark?: string;
  testDailyLimit: number;
  testMinuteLimit: number;
}

export interface SmsBlacklist {
  createBy?: string;
  createTime?: string;
  expireTime?: null | string;
  id: string;
  lastModifyTime?: string;
  reason?: string;
  remark?: string;
  status: number;
  targetType: 'IP' | 'PHONE' | (string & {});
  targetValue: string;
}

export interface SmsBlacklistCreateRequest {
  expireTime?: null | string;
  reason?: string;
  remark?: string;
  status?: number;
  targetType: 'IP' | 'PHONE' | (string & {});
  targetValue: string;
}

export interface SmsBlacklistUpdateRequest {
  clearExpireTime?: boolean;
  expireTime?: null | string;
  reason?: string;
  remark?: string;
  status?: number;
}

/**
 * Get sms config list.
 */
export function getSmsConfigList(params: SearchRequest) {
  return useFlexbootRequestClient().post<SmsConfig[]>(
    '/admin/sms/config/list',
    params,
  );
}

/**
 * Create a new sms config.
 */
export function createSmsConfig(data: Partial<SmsConfig>) {
  return useFlexbootRequestClient().post<boolean>('/admin/sms/config', data);
}

/**
 * Update a sms config.
 */
export function updateSmsConfig(id: string, data: Partial<SmsConfig>) {
  return useFlexbootRequestClient().put<boolean>(
    `/admin/sms/config/${id}`,
    data,
  );
}

/**
 * Delete a sms config.
 */
export function deleteSmsConfig(id: string) {
  return useFlexbootRequestClient().delete<boolean>(`/admin/sms/config/${id}`);
}

/**
 * Send a real test message for a saved sms config.
 */
export function testSmsConfig(id: string, data: SmsConfigTestRequest) {
  return useFlexbootRequestClient().post<SmsConfigTestResult>(
    `/admin/sms/config/${id}/test`,
    data,
  );
}

/**
 * Send a real test message using unsaved/draft config fields.
 */
export function testSmsDraftConfig(data: SmsConfigTestDraftRequest) {
  return useFlexbootRequestClient().post<SmsConfigTestResult>(
    '/admin/sms/config/test-draft',
    data,
  );
}

/**
 * Get runtime sms4j supplier catalog and ext field metadata.
 */
export function getSmsSupplierCatalog() {
  return useFlexbootRequestClient().get<SmsSupplierMeta[]>(
    '/admin/sms/supplier/catalog',
  );
}

/**
 * Query paged sms send logs.
 */
export function getSmsSendLogPage(params: SearchRequest) {
  return useFlexbootRequestClient().post<PageResult<SmsSendLog>>(
    '/admin/sms/log/page',
    params,
  );
}

/**
 * Get single sms send log detail.
 */
export function getSmsSendLogDetail(id: string) {
  return useFlexbootRequestClient().get<SmsSendLog>(`/admin/sms/log/${id}`);
}

/**
 * Get sms send log summary stats and daily trend.
 */
export function getSmsSendLogStats(days = 7) {
  return useFlexbootRequestClient().get<SmsSendLogStats>(
    '/admin/sms/log/stats',
    {
      params: { days },
    },
  );
}

/**
 * Export sms send logs as Excel blob.
 */
export function exportSmsSendLogs(
  params: SearchRequest,
): Promise<Blob | DownloadBlobResponse> {
  return useFlexbootRequestClient().download('/admin/sms/log/export', {
    method: 'POST',
    data: params,
  });
}

/**
 * Get platform-level sms guard config.
 */
export function getSmsGuardConfig() {
  return useFlexbootRequestClient().get<SmsGuardConfig>(
    '/admin/sms/guard/config',
  );
}

/**
 * Update platform-level sms guard config.
 */
export function updateSmsGuardConfig(data: Partial<SmsGuardConfig>) {
  return useFlexbootRequestClient().put<SmsGuardConfig>(
    '/admin/sms/guard/config',
    data,
  );
}

/**
 * Query paged sms blacklist entries.
 */
export function getSmsBlacklistPage(params: SearchRequest) {
  return useFlexbootRequestClient().post<PageResult<SmsBlacklist>>(
    '/admin/sms/guard/blacklist/page',
    params,
  );
}

/**
 * Create a sms blacklist entry.
 */
export function createSmsBlacklist(data: SmsBlacklistCreateRequest) {
  return useFlexbootRequestClient().post<boolean>(
    '/admin/sms/guard/blacklist',
    data,
  );
}

/**
 * Update a sms blacklist entry.
 */
export function updateSmsBlacklist(
  id: string,
  data: SmsBlacklistUpdateRequest,
) {
  return useFlexbootRequestClient().put<boolean>(
    `/admin/sms/guard/blacklist/${id}`,
    data,
  );
}

/**
 * Delete a sms blacklist entry.
 */
export function deleteSmsBlacklist(id: string) {
  return useFlexbootRequestClient().delete<boolean>(
    `/admin/sms/guard/blacklist/${id}`,
  );
}
