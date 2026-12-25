import {
  useFlexbootBaseRequestClient,
  useFlexbootRequestClient,
} from '@flexboot4/web-kit';

export const ACTIVE_UPGRADE_STORAGE_KEY = 'flexboot4_active_upgrade_job';
export const DEFAULT_UPGRADE_CHUNK_SIZE_BYTES = 10 * 1024 * 1024;

export type UpgradePhase =
  | 'FAILED'
  | 'LOADING_IMAGES'
  | 'PREPARING_BACKUP'
  | 'QUEUED'
  | 'RECREATING_CONTAINERS'
  | 'ROLLED_BACK'
  | 'ROLLING_BACK'
  | 'STAGED'
  | 'SUCCEEDED'
  | 'UPDATING_COMPOSE'
  | 'VERIFYING_PACKAGE'
  | 'WAITING_HEALTHY';

export interface UpgradeExecutorStatus {
  backupDir?: null | string;
  currentVersion?: null | string;
  diskFreeBytes?: number;
  message?: null | string;
  mode?: null | string;
  ready: boolean;
  updatedAt?: null | string;
}

export interface UpgradeUploadInitReq {
  fileName: string;
  fileSize: number;
  sha256?: string;
  totalChunks: number;
}

export interface UpgradeUploadInitResult {
  chunkSizeBytes: number;
  jobId: string;
}

export interface UpgradeChunkAck {
  chunkIndex: number;
  jobId: string;
  receivedBytes: number;
}

export interface UpgradePrecheckResult {
  appImagesPresent: boolean;
  archMatched: boolean;
  checksumVerified: boolean;
  currentModules: string[];
  diskFreeBytes: number;
  diskRequiredBytes: number;
  diskSpacePassed: boolean;
  errors: string[];
  executorMode?: null | string;
  executorReady: boolean;
  fileName: string;
  fileSize: number;
  freshBackupAvailable: boolean;
  freshBackupFileName?: null | string;
  freshBackupId?: null | string;
  hasModuleShrinkWarning: boolean;
  hostArch?: null | string;
  jobId: string;
  missingModules: string[];
  packageArch?: null | string;
  packageMode?: null | string;
  packageModules: string[];
  precheckPassed: boolean;
  sha256?: null | string;
  sourceVersion?: null | string;
  targetVersion?: null | string;
  warnings: string[];
}

export interface UpgradeDeployReq {
  allowModuleShrink?: boolean;
  autoRollbackDb?: boolean;
  description?: string;
  features?: string[];
  fixes?: string[];
  jobId: string;
  maintenanceMessage?: string;
  releaseDate?: string;
  remark?: string;
  title: string;
  type: string;
  versionLogId?: string;
  versionNo: string;
}

export interface UpgradeDeployLaunchResult {
  backupReused: boolean;
  jobId: string;
  message?: null | string;
  phase: string;
  pollToken: string;
  preBackupFileName?: null | string;
  preBackupId?: null | string;
  progressPercent: number;
  sourceVersion?: null | string;
  targetVersion?: null | string;
  versionLogId: string;
}

export interface UpgradeJobStatus {
  errorSummary?: null | string;
  finished: boolean;
  finishedAt?: null | string;
  jobId: string;
  maintenanceCleared?: boolean;
  message?: null | string;
  phase: string;
  preBackupFileName?: null | string;
  progressPercent: number;
  rolledBack: boolean;
  runningVersion?: null | string;
  sourceVersion?: null | string;
  succeeded: boolean;
  targetVersion?: null | string;
  updatedAt?: null | string;
  versionLogId?: null | string;
  versionMatched?: boolean;
  versionPublished?: boolean;
}

export interface ActiveUpgradeSession {
  backupReused?: boolean;
  jobId: string;
  pollToken: string;
  preBackupFileName?: null | string;
  sourceVersion?: null | string;
  startedAt: number;
  targetVersion?: null | string;
  versionLogId?: null | string;
}

export interface UpgradeChunkProgress {
  currentChunk: number;
  jobId?: string;
  loadedBytes: number;
  percent: number;
  phase: 'completing' | 'init' | 'uploading';
  totalBytes: number;
  totalChunks: number;
}

export function getUpgradeExecutorStatus() {
  return useFlexbootRequestClient().get<UpgradeExecutorStatus>(
    '/admin/ops/upgrade/executor-status',
  );
}

export function initUpgradeUpload(data: UpgradeUploadInitReq) {
  return useFlexbootRequestClient().post<UpgradeUploadInitResult>(
    '/admin/ops/upgrade/upload/init',
    data,
  );
}

export function uploadUpgradeChunk(
  jobId: string,
  chunkIndex: number,
  chunk: Blob,
  signal?: AbortSignal,
) {
  return useFlexbootRequestClient().upload<UpgradeChunkAck>(
    `/admin/ops/upgrade/upload/${encodeURIComponent(jobId)}/chunk`,
    {
      chunkIndex: String(chunkIndex),
      file: chunk,
    },
    {
      signal,
      timeout: 120_000,
    },
  );
}

export function completeUpgradeUpload(jobId: string, signal?: AbortSignal) {
  return useFlexbootRequestClient().post<UpgradePrecheckResult>(
    `/admin/ops/upgrade/upload/${encodeURIComponent(jobId)}/complete`,
    undefined,
    {
      signal,
      timeout: 120_000,
    },
  );
}

export function deleteUpgradeUpload(jobId: string) {
  return useFlexbootRequestClient().delete<boolean>(
    `/admin/ops/upgrade/upload/${encodeURIComponent(jobId)}`,
  );
}

export function deployVersionUpgrade(data: UpgradeDeployReq) {
  return useFlexbootRequestClient().post<UpgradeDeployLaunchResult>(
    '/admin/ops/upgrade/deploy',
    data,
    {
      timeout: 180_000,
    },
  );
}

/**
 * Silent polling client used during container restarts.
 * Uses baseRequestClient (already prefixed with VITE_GLOB_API_URL=/api) so
 * HTTP 502/503/504 and network errors do not trigger global error toasts.
 */
export async function getUpgradeJobStatusSilent(
  jobId: string,
  token: string,
): Promise<UpgradeJobStatus> {
  const res = await useFlexbootBaseRequestClient().get(
    `/admin/ops/upgrade/status/${encodeURIComponent(jobId)}`,
    {
      params: { token },
      timeout: 8000,
    },
  );
  const payload = res?.data;
  if (payload && typeof payload === 'object' && 'code' in payload) {
    if (payload.code !== 0) {
      const err = new Error(
        payload.message || payload.error || 'Failed to query upgrade status',
      );
      (err as any).code = payload.code;
      throw err;
    }
    return payload.data as UpgradeJobStatus;
  }
  return (payload?.data ?? payload ?? res) as UpgradeJobStatus;
}

export async function uploadUpgradePackageInChunks(
  file: File,
  onProgress?: (progress: UpgradeChunkProgress) => void,
  signal?: AbortSignal,
): Promise<UpgradePrecheckResult> {
  const initialTotalChunks = Math.max(
    1,
    Math.ceil(file.size / DEFAULT_UPGRADE_CHUNK_SIZE_BYTES),
  );

  onProgress?.({
    currentChunk: 0,
    loadedBytes: 0,
    percent: 0,
    phase: 'init',
    totalBytes: file.size,
    totalChunks: initialTotalChunks,
  });

  const init = await initUpgradeUpload({
    fileName: file.name,
    fileSize: file.size,
    totalChunks: initialTotalChunks,
  });

  const jobId = init.jobId;
  const chunkSizeBytes =
    init.chunkSizeBytes && init.chunkSizeBytes > 0
      ? init.chunkSizeBytes
      : DEFAULT_UPGRADE_CHUNK_SIZE_BYTES;
  const totalChunks = Math.max(1, Math.ceil(file.size / chunkSizeBytes));

  try {
    let loadedBytes = 0;
    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
      if (signal?.aborted) {
        throw new DOMException('Upload cancelled', 'AbortError');
      }
      const start = chunkIndex * chunkSizeBytes;
      const end = Math.min(file.size, start + chunkSizeBytes);
      const chunk = file.slice(start, end);

      await uploadUpgradeChunk(jobId, chunkIndex, chunk, signal);
      loadedBytes = end;

      const percent =
        file.size > 0
          ? Math.min(92, Math.round((loadedBytes / file.size) * 92))
          : 92;
      onProgress?.({
        currentChunk: chunkIndex + 1,
        jobId,
        loadedBytes,
        percent,
        phase: 'uploading',
        totalBytes: file.size,
        totalChunks,
      });
    }

    onProgress?.({
      currentChunk: totalChunks,
      jobId,
      loadedBytes: file.size,
      percent: 96,
      phase: 'completing',
      totalBytes: file.size,
      totalChunks,
    });

    const precheck = await completeUpgradeUpload(jobId, signal);
    onProgress?.({
      currentChunk: totalChunks,
      jobId,
      loadedBytes: file.size,
      percent: 100,
      phase: 'completing',
      totalBytes: file.size,
      totalChunks,
    });
    return precheck;
  } catch (error) {
    if (jobId) {
      void deleteUpgradeUpload(jobId).catch(() => undefined);
    }
    throw error;
  }
}

export function saveActiveUpgradeSession(session: ActiveUpgradeSession) {
  try {
    sessionStorage.setItem(ACTIVE_UPGRADE_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function loadActiveUpgradeSession(): ActiveUpgradeSession | null {
  try {
    const raw = sessionStorage.getItem(ACTIVE_UPGRADE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveUpgradeSession>;
    if (
      !parsed ||
      typeof parsed.jobId !== 'string' ||
      !parsed.jobId ||
      typeof parsed.pollToken !== 'string' ||
      !parsed.pollToken
    ) {
      return null;
    }
    return {
      backupReused: Boolean(parsed.backupReused),
      jobId: parsed.jobId,
      pollToken: parsed.pollToken,
      preBackupFileName: parsed.preBackupFileName ?? null,
      sourceVersion: parsed.sourceVersion ?? null,
      startedAt:
        typeof parsed.startedAt === 'number' && parsed.startedAt > 0
          ? parsed.startedAt
          : Date.now(),
      targetVersion: parsed.targetVersion ?? null,
      versionLogId: parsed.versionLogId ?? null,
    };
  } catch {
    return null;
  }
}

export function clearActiveUpgradeSession() {
  try {
    sessionStorage.removeItem(ACTIVE_UPGRADE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function formatUpgradeBytes(bytes?: null | number): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return '-';
  }
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${unitIndex === 0 ? value : value.toFixed(value >= 100 ? 0 : 1)} ${units[unitIndex]}`;
}
