export type FilePreviewMode = 'auto' | 'file-viewer' | 'kkfileview';

export interface FilePreviewRuntimeConfig {
  /** File Viewer 离线运行资产根路径，默认 /file-viewer/ */
  assetBaseUrl: string;
  /** 可选：容器内供 kkFileView 拉取源文件的后端基地址（如 http://backend:8080） */
  kkFileViewSourceBase: string;
  /** 可选：kkFileView 在线预览地址（如 /kkfileview/onlinePreview） */
  kkFileViewUrl: string;
  /**
   * 预览模式：
   * - auto（默认）：未配置 kkFileView 时使用内置 file-viewer；声明了 kkFileView 时走 kkFileView
   * - file-viewer：始终默认使用内置 file-viewer（若同时配置了 kkFileView，弹窗内提供一键转 kkFileView 按钮）
   * - kkfileview：优先使用 kkFileView（若未配置 kkFileView 地址则自动回退到 file-viewer）
   */
  mode: FilePreviewMode;
}

export interface FilePreviewTarget {
  /** 独立下载地址（可选；未传时回退使用 url） */
  downloadUrl?: string;
  /** 文件扩展名（可选，不带点，例如 pdf / docx / md） */
  fileExt?: string;
  /** 原始文件名（含后缀，供识别格式及展示标题） */
  fileName?: string;
  /** 文件大小（字节，可选） */
  fileSize?: number;
  /** 直接可访问的文件 URL */
  url: string;
}

interface RuntimeConfigWindow {
  __FLEXBOOT4_RUNTIME__?: Record<string, string | undefined>;
  _VBEN_ADMIN_PRO_APP_CONF_?: Record<string, string | undefined>;
}

function getRuntimeEnvValue(globKey: string, fallbackKey?: string): string {
  const win =
    typeof window === 'undefined'
      ? undefined
      : (window as unknown as RuntimeConfigWindow);
  const env = import.meta.env as Record<string, string | undefined>;
  const candidates = [
    win?.__FLEXBOOT4_RUNTIME__?.[globKey],
    win?._VBEN_ADMIN_PRO_APP_CONF_?.[globKey],
    env[globKey],
    fallbackKey ? env[fallbackKey] : undefined,
  ];
  for (const item of candidates) {
    if (typeof item === 'string' && item.trim().length > 0) {
      return item.trim();
    }
  }
  return '';
}

function normalizePreviewMode(raw: string): FilePreviewMode {
  const lower = raw.trim().toLowerCase();
  if (lower === 'file-viewer' || lower === 'fileviewer') {
    return 'file-viewer';
  }
  if (lower === 'kkfileview' || lower === 'kkfile') {
    return 'kkfileview';
  }
  return 'auto';
}

function resolveDefaultAssetBaseUrl(): string {
  const configured = getRuntimeEnvValue('VITE_GLOB_FILE_VIEWER_ASSET_BASE');
  if (configured) {
    return configured.endsWith('/') ? configured : `${configured}/`;
  }
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}file-viewer/`;
}

export function resolveFilePreviewConfig(): FilePreviewRuntimeConfig {
  const mode = normalizePreviewMode(
    getRuntimeEnvValue('VITE_GLOB_FILE_PREVIEW_MODE', 'VITE_FILE_PREVIEW_MODE'),
  );
  const kkFileViewUrl = getRuntimeEnvValue(
    'VITE_GLOB_FILE_PREVIEW_URL',
    'VITE_FILE_PREVIEW_URL',
  );
  const kkFileViewSourceBase = getRuntimeEnvValue(
    'VITE_GLOB_FILE_PREVIEW_SOURCE_BASE',
    'VITE_FILE_PREVIEW_SOURCE_BASE',
  ).replace(/\/+$/, '');

  return {
    assetBaseUrl: resolveDefaultAssetBaseUrl(),
    kkFileViewSourceBase,
    kkFileViewUrl,
    mode,
  };
}

export function hasKkFileViewConfigured(
  config: FilePreviewRuntimeConfig = resolveFilePreviewConfig(),
): boolean {
  return Boolean(config.kkFileViewUrl);
}

export function shouldUseKkFileViewByDefault(
  config: FilePreviewRuntimeConfig = resolveFilePreviewConfig(),
): boolean {
  if (!config.kkFileViewUrl) {
    return false;
  }
  return config.mode === 'kkfileview' || config.mode === 'auto';
}

function base64Encode(str: string): string {
  try {
    return btoa(
      encodeURIComponent(str).replaceAll(/%([0-9A-F]{2})/g, (_, p1) => {
        return String.fromCodePoint(Number.parseInt(p1, 16));
      }),
    );
  } catch {
    return btoa(str);
  }
}

const SAME_ORIGIN_BACKEND_PREFIXES = [
  '/api/admin/file/access/',
  '/api/public/',
  '/public-files/',
  '/static/cms-pages/',
];

/**
 * 将后端返回的签名/代理文件绝对地址（如开发代理下的 http://127.0.0.1:8080/api/admin/file/access/...
 * 或容器内网 http://backend:8080/api/...）归一化为同源相对路径，走当前前端域名/Vite/Nginx 代理，
 * 避免浏览器 fetch 触发跨域拦截（Failed to fetch）或暴露内网主机名。
 * 外部对象存储/CDN 地址（如 http://localhost:9000/flexboot4-public/...）保持原样不变。
 */
export function normalizeBrowserFetchUrl(
  rawUrl: string,
  currentOrigin?: string,
): string {
  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  try {
    const baseOrigin =
      currentOrigin ??
      (typeof window === 'undefined' ? '' : window.location.origin);
    const parsed = new URL(trimmed);
    const matchesBackendProxyPath = SAME_ORIGIN_BACKEND_PREFIXES.some(
      (prefix) => parsed.pathname.startsWith(prefix),
    );
    if (
      matchesBackendProxyPath &&
      (!baseOrigin || parsed.origin !== baseOrigin)
    ) {
      return `${parsed.pathname}${parsed.search}`;
    }
  } catch {
    // 非标准 URL 保持原样
  }
  return trimmed;
}

export function resolveKkFileViewSourceUrl(
  accessUrl: string,
  config: FilePreviewRuntimeConfig = resolveFilePreviewConfig(),
): string {
  if (!config.kkFileViewSourceBase) {
    return accessUrl;
  }
  try {
    const origin =
      typeof window === 'undefined'
        ? 'http://localhost'
        : window.location.origin;
    const parsed = new URL(accessUrl, origin);
    if (parsed.pathname.startsWith('/api/')) {
      return `${config.kkFileViewSourceBase}${parsed.pathname}${parsed.search}`;
    }
    if (parsed.pathname.startsWith('/public-files/')) {
      return `http://frontend:8080${parsed.pathname}${parsed.search}`;
    }
  } catch {
    // 非标准 URL 时保留原始访问地址
  }
  return accessUrl;
}

export function buildKkFileViewUrl(
  accessUrl: string,
  fileName?: string,
  config: FilePreviewRuntimeConfig = resolveFilePreviewConfig(),
): string {
  if (!config.kkFileViewUrl) {
    return accessUrl;
  }
  const sourceUrl = resolveKkFileViewSourceUrl(accessUrl, config);
  const params = new URLSearchParams({
    url: base64Encode(sourceUrl),
  });
  if (fileName) {
    params.set('fullfilename', fileName);
  }
  return `${config.kkFileViewUrl}?${params.toString()}`;
}

export function openWithKkFileView(
  accessUrl: string,
  fileName?: string,
  config: FilePreviewRuntimeConfig = resolveFilePreviewConfig(),
): boolean {
  if (!accessUrl) {
    return false;
  }
  const targetUrl = buildKkFileViewUrl(accessUrl, fileName, config);
  window.open(targetUrl, '_blank', 'noopener,noreferrer');
  return true;
}

export function extractFileExtension(
  fileName?: string,
  url?: string,
  explicitExt?: string,
): string | undefined {
  const cleanedExplicit = explicitExt?.trim().replace(/^\.+/, '').toLowerCase();
  if (cleanedExplicit) {
    return cleanedExplicit;
  }
  const extractFromString = (source?: string): string | undefined => {
    if (!source) {
      return undefined;
    }
    const clean = source.split(/[?#]/)[0] ?? '';
    const lastSegment = clean.split('/').pop() ?? '';
    const dotIndex = lastSegment.lastIndexOf('.');
    if (dotIndex <= 0 || dotIndex === lastSegment.length - 1) {
      return undefined;
    }
    return lastSegment.slice(dotIndex + 1).toLowerCase();
  };
  return extractFromString(fileName) ?? extractFromString(url);
}

export function formatFileSize(bytes?: number): string {
  if (
    bytes === undefined ||
    bytes === null ||
    Number.isNaN(bytes) ||
    bytes < 0
  ) {
    return '';
  }
  if (bytes === 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}
