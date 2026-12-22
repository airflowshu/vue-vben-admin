import type { CmsTemplatePublishResult } from './template';
import type { CmsFileObject } from './types';

import { useFlexbootRequestClient } from '@flexboot4/web-kit';

export interface CmsSite {
  autoPublishSiteOnApprove?: boolean;
  copyright?: string;
  createTime?: string;
  faviconFile?: CmsFileObject;
  faviconFileId?: string;
  footerLinksJson?: string;
  heroCtaText?: string;
  heroCtaUrl?: string;
  heroSubtitle?: string;
  heroTitle?: string;
  icpNumber?: string;
  id: string;
  lastModifyTime?: string;
  logoFile?: CmsFileObject;
  logoFileId?: string;
  pageSize?: number;
  remark?: string;
  seoDescription?: string;
  seoKeywords?: string;
  siteName: string;
  siteSubtitle?: string;
  siteUrl?: string;
  status?: number;
  activeTheme?: string;
  themeColor?: string;
  version?: number;
}

export interface CmsSiteUpdatePayload {
  autoPublishSiteOnApprove?: boolean;
  copyright?: string;
  faviconFileId?: string;
  footerLinksJson?: string;
  heroCtaText?: string;
  heroCtaUrl?: string;
  heroSubtitle?: string;
  heroTitle?: string;
  icpNumber?: string;
  logoFileId?: string;
  pageSize?: number;
  remark?: string;
  seoDescription?: string;
  seoKeywords?: string;
  siteName: string;
  siteSubtitle?: string;
  siteUrl?: string;
  status?: number;
  activeTheme?: string;
  themeColor?: string;
}

export interface CmsSiteStats {
  attachmentCount: number;
  categoryCount: number;
  draftArticleCount: number;
  latestFileCount?: null | number;
  latestIndexRelativeUrl?: null | string;
  latestPublishName?: null | string;
  latestPublishStatus?: null | string;
  latestPublishTime?: null | string;
  latestZipRelativeUrl?: null | string;
  offlineArticleCount: number;
  pendingArticleCount: number;
  publishedArticleCount: number;
  rejectedArticleCount: number;
  tagCount: number;
  totalArticleCount: number;
}

export function getCmsSite() {
  return useFlexbootRequestClient().get<CmsSite>('/admin/cms/site');
}

export function updateCmsSite(data: CmsSiteUpdatePayload) {
  return useFlexbootRequestClient().put<CmsSite>('/admin/cms/site', data);
}

export function getCmsSiteStats() {
  return useFlexbootRequestClient().get<CmsSiteStats>('/admin/cms/site/stats');
}

export function publishCmsSite() {
  return useFlexbootRequestClient().post<CmsTemplatePublishResult>(
    '/admin/cms/site/publish',
  );
}
