import type { SearchRequest } from '@flexboot4/web-kit';

import { useFlexbootRequestClient } from '@flexboot4/web-kit';

export interface DbBackupPageResult<T> {
  pageNumber: number;
  pageSize: number;
  records: T[];
  totalPage?: number;
  totalRow: number;
}

export type BackupTriggerType =
  | 'CLI'
  | 'MANUAL'
  | 'PRE_RESTORE'
  | 'PRE_UPGRADE'
  | 'SCHEDULED';

export type BackupRetentionTier = 'DAILY' | 'MONTHLY' | 'PINNED' | 'WEEKLY';

export interface DbBackupEnvStatus {
  autoEnabled: boolean;
  backupDir: string;
  backupDirWritable?: boolean;
  cron: string;
  dbName?: string;
  diskFreeBytes: number;
  diskTotalBytes: number;
  keepDailyDays: number;
  keepMonthlyMonths: number;
  keepWeeklyWeeks: number;
  lastBackupStatus?: null | string;
  lastBackupTime?: null | string;
  minioAvailable?: boolean;
  onlineRestoreEnabled: boolean;
  pgDumpAvailable: boolean;
  pgDumpVersion?: string;
  pgRestoreAvailable?: boolean;
  pgVersion?: string;
  psqlAvailable?: boolean;
  syncMinio: boolean;
  totalBackupCount: number;
  totalBackupSizeBytes: number;
}

export interface DbBackupRecord {
  backupFormat?: string;
  backupName: string;
  costMillis?: number;
  createBy?: string;
  createTime?: string;
  dbName?: string;
  errorMsg?: null | string;
  fileExists?: boolean;
  fileName: string;
  filePath?: string;
  fileSize?: number;
  flywayVersion?: null | string;
  id: string;
  lastModifyTime?: null | string;
  minioBucket?: null | string;
  minioObjectKey?: null | string;
  pgVersion?: string;
  pinned?: boolean;
  remark?: null | string;
  retentionTier?: string;
  sha256?: string;
  status?: string;
  triggerType?: string;
  verifyStatus?: string;
}

export interface DbBackupCreateReq {
  pinned?: boolean;
  remark?: string;
}

export interface DbBackupPolicyReq {
  autoEnabled: boolean;
  cron: string;
  keepDailyDays: number;
  keepMonthlyMonths: number;
  keepWeeklyWeeks: number;
  syncMinio: boolean;
}

export interface DbBackupRestoreReq {
  confirmFileName: string;
  remark?: string;
}

export interface DbBackupReconcileResult {
  importedCount?: number;
  importedFiles?: string[];
  markedMissingCount?: number;
  missingFiles?: string[];
  restoredCount?: number;
  scannedFiles?: number;
}

export interface DbBackupRestoreResult {
  cachesEvicted?: boolean;
  costMillis?: number;
  maintenanceEnabled?: boolean;
  message?: string;
  preRestoreBackupId?: string;
  preRestoreFileName?: string;
  restoredFileName?: string;
  success?: boolean;
}

export interface PrepareUpgradeReq {
  message?: string;
  remark?: string;
}

export interface PrepareUpgradeResult {
  backupRecord?: DbBackupRecord;
  maintenanceStatus?: {
    blockReads: boolean;
    enabled: boolean;
    message: string;
    updatedAt?: null | string;
    updatedBy?: null | string;
  };
  message?: string;
}

export function getBackupEnv() {
  return useFlexbootRequestClient().get<DbBackupEnvStatus>(
    '/admin/ops/backup/env',
  );
}

export function getBackupPage(params: SearchRequest) {
  return useFlexbootRequestClient().post<DbBackupPageResult<DbBackupRecord>>(
    '/admin/ops/backup/page',
    params,
  );
}

export function executeBackup(data: DbBackupCreateReq) {
  return useFlexbootRequestClient().post<DbBackupRecord>(
    '/admin/ops/backup/execute',
    data,
  );
}

export function updateBackupPolicy(data: DbBackupPolicyReq) {
  return useFlexbootRequestClient().put<DbBackupEnvStatus>(
    '/admin/ops/backup/policy',
    data,
  );
}

export function reconcileBackups() {
  return useFlexbootRequestClient().post<DbBackupReconcileResult>(
    '/admin/ops/backup/reconcile',
  );
}

export function verifyBackup(id: string) {
  return useFlexbootRequestClient().post<DbBackupRecord>(
    `/admin/ops/backup/${encodeURIComponent(id)}/verify`,
  );
}

export function pinBackup(id: string, pinned: boolean) {
  return useFlexbootRequestClient().put<DbBackupRecord>(
    `/admin/ops/backup/${encodeURIComponent(id)}/pin`,
    { pinned },
  );
}

export function downloadBackup(id: string) {
  return useFlexbootRequestClient().download(
    `/admin/ops/backup/${encodeURIComponent(id)}/download`,
  );
}

export function restoreBackup(id: string, data: DbBackupRestoreReq) {
  return useFlexbootRequestClient().post<DbBackupRestoreResult>(
    `/admin/ops/backup/${encodeURIComponent(id)}/restore`,
    data,
  );
}

export function deleteBackup(id: string) {
  return useFlexbootRequestClient().delete<boolean>(
    `/admin/ops/backup/${encodeURIComponent(id)}`,
  );
}

export function prepareUpgrade(data: PrepareUpgradeReq) {
  return useFlexbootRequestClient().post<PrepareUpgradeResult>(
    '/admin/ops/backup/prepare-upgrade',
    data,
  );
}
