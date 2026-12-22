import type { CmsPageResult } from './types';

import { useFlexbootRequestClient } from '@flexboot4/web-kit';

export interface CmsThemeSummary {
  accentColor: string;
  active: boolean;
  author?: string;
  builtin: boolean;
  code: string;
  darkDefault: boolean;
  description?: string;
  fileCount: number;
  name: string;
  surfaceColor: string;
  tags: string[];
}

export interface CmsThemeCreatePayload {
  code: string;
  description?: string;
  name?: string;
  sourceTheme?: string;
}

export interface CmsTemplateTreeNode {
  children: CmsTemplateTreeNode[];
  directory: boolean;
  name: string;
  path: string;
}

export interface CmsTemplateFileDetail {
  assetBaseUrl?: null | string;
  content: string;
  lastModifiedTime?: string;
  name: string;
  path: string;
  previewContent: string;
  size: number;
}

export interface CmsTemplatePublishRecord {
  articleCount?: number;
  categoryCount?: number;
  createBy?: string;
  createTime?: string;
  durationMs?: number;
  errorMessage?: string;
  fileCount?: number;
  id: string;
  indexRelativeUrl?: string;
  publishDir?: string;
  publishMode?: 'SITE_BUILD' | 'TEMPLATE_COPY';
  publishName?: string;
  status?: 'FAILED' | 'SUCCESS';
  themeCode?: string;
  zipFilePath?: string;
  zipRelativeUrl?: string;
}

export interface CmsTemplatePublishResult {
  articleCount?: number;
  categoryCount?: number;
  durationMs?: number;
  errorMessage?: null | string;
  fileCount: number;
  indexRelativeUrl?: null | string;
  indexUrl?: null | string;
  publishDir: string;
  publishMode?: 'SITE_BUILD' | 'TEMPLATE_COPY';
  publishName: string;
  recordId?: null | string;
  status: 'FAILED' | 'SUCCESS';
  themeCode?: null | string;
  zipRelativeUrl?: null | string;
  zipUrl?: null | string;
}

export type TemplatePreviewType =
  | '404'
  | 'ARTICLE'
  | 'CATEGORY'
  | 'INDEX'
  | 'PAGE'
  | 'SEARCH'
  | 'TAG'
  | 'TAGS';

export function getTemplateThemes() {
  return useFlexbootRequestClient().get<CmsThemeSummary[]>(
    '/admin/cms/template/themes',
  );
}

export function createTemplateTheme(data: CmsThemeCreatePayload) {
  return useFlexbootRequestClient().post<CmsThemeSummary>(
    '/admin/cms/template/themes',
    data,
  );
}

export function activateTemplateTheme(themeCode: string, republish = true) {
  return useFlexbootRequestClient().post<CmsTemplatePublishResult | null>(
    `/admin/cms/template/themes/${encodeURIComponent(themeCode)}/activate`,
    undefined,
    {
      params: { republish },
    },
  );
}

export function deleteTemplateTheme(themeCode: string) {
  return useFlexbootRequestClient().delete<boolean>(
    `/admin/cms/template/themes/${encodeURIComponent(themeCode)}`,
  );
}

export function getTemplateTree(theme?: string) {
  return useFlexbootRequestClient().get<CmsTemplateTreeNode[]>(
    '/admin/cms/template/tree',
    {
      params: theme ? { theme } : undefined,
    },
  );
}

export function getTemplateFile(path: string, theme?: string) {
  return useFlexbootRequestClient().get<CmsTemplateFileDetail>(
    '/admin/cms/template/file',
    {
      params: theme ? { path, theme } : { path },
    },
  );
}

export function saveTemplateFile(data: {
  content: string;
  path: string;
  theme?: string;
}) {
  return useFlexbootRequestClient().put<boolean>(
    '/admin/cms/template/file',
    data,
  );
}

export function createTemplateFile(data: {
  content: string;
  path: string;
  theme?: string;
}) {
  return useFlexbootRequestClient().post<boolean>(
    '/admin/cms/template/file',
    data,
  );
}

export function deleteTemplateFile(path: string, theme?: string) {
  return useFlexbootRequestClient().delete<boolean>(
    '/admin/cms/template/file',
    {
      params: theme ? { path, theme } : { path },
    },
  );
}

export function resetDefaultTemplates(theme?: string) {
  return useFlexbootRequestClient().post<boolean>(
    '/admin/cms/template/reset-defaults',
    undefined,
    {
      params: theme ? { theme } : undefined,
    },
  );
}

export function previewTemplateWithData(data: {
  content?: string;
  path?: string;
  previewType?: TemplatePreviewType;
  targetId?: string;
  theme?: string;
}) {
  return useFlexbootRequestClient().post<{ html: string }>(
    '/admin/cms/template/preview',
    data,
  );
}

export function publishTemplateSite(
  mode: 'SITE_BUILD' | 'TEMPLATE_COPY' = 'SITE_BUILD',
  theme?: string,
) {
  return useFlexbootRequestClient().post<CmsTemplatePublishResult>(
    '/admin/cms/template/publish',
    undefined,
    {
      params: theme ? { mode, theme } : { mode },
    },
  );
}

export function getTemplatePublishHistory(params?: {
  pageNumber?: number;
  pageSize?: number;
}) {
  return useFlexbootRequestClient().get<
    CmsPageResult<CmsTemplatePublishRecord>
  >('/admin/cms/template/publish/history', {
    params,
  });
}
