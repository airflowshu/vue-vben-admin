import { useFlexbootRequestClient } from '@flexboot4/web-kit';

export interface MaintenanceStatus {
  blockReads: boolean;
  enabled: boolean;
  message: string;
  updatedAt?: null | string;
  updatedBy?: null | string;
}

export interface MaintenanceModeUpdateReq {
  blockReads: boolean;
  enabled: boolean;
  message: string;
}

export interface CacheNamespaceItem {
  description?: string;
  evictable?: boolean;
  keyCount: number;
  label?: string;
  namespace: string;
  pattern?: string;
}

export interface TableVersionItem {
  key?: string;
  tableName: string;
  version: number | string;
}

export interface CacheOverview {
  available?: boolean;
  namespaces: CacheNamespaceItem[];
  tableVersions: TableVersionItem[];
  totalScannedKeys?: number;
  truncated?: boolean;
}

export interface CacheKeyDetail {
  dataType?: string;
  key: string;
  namespace?: string;
  protectedKey?: boolean;
  ttlSeconds: number;
  valuePreview?: string;
}

export function getMaintenanceStatus() {
  return useFlexbootRequestClient().get<MaintenanceStatus>(
    '/admin/ops/maintenance/status',
  );
}

export function updateMaintenanceMode(data: MaintenanceModeUpdateReq) {
  return useFlexbootRequestClient().put<MaintenanceStatus>(
    '/admin/ops/maintenance',
    data,
  );
}

export function getCacheNamespaces() {
  return useFlexbootRequestClient().get<CacheOverview>(
    '/admin/ops/cache/namespaces',
  );
}

export function getCacheKeys(params: {
  keyword?: string;
  limit?: number;
  namespace?: string;
}) {
  return useFlexbootRequestClient().get<CacheKeyDetail[]>(
    '/admin/ops/cache/keys',
    { params },
  );
}

export function deleteCacheKey(key: string) {
  return useFlexbootRequestClient().delete<boolean>('/admin/ops/cache/key', {
    params: { key },
  });
}

export function deleteCacheNamespace(namespace: string) {
  return useFlexbootRequestClient().delete<number>(
    `/admin/ops/cache/namespace/${encodeURIComponent(namespace)}`,
  );
}

export function deleteAllBusinessCaches() {
  return useFlexbootRequestClient().delete<number>(
    '/admin/ops/cache/all-business',
  );
}

export function bumpTableVersion(tableName: string) {
  return useFlexbootRequestClient().post<TableVersionItem>(
    `/admin/ops/cache/table-version/${encodeURIComponent(tableName)}/bump`,
  );
}
