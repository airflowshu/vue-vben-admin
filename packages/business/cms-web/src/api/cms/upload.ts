import type { FileAccessDescriptor } from '@flexboot4/admin-web/api/file';

import type { CmsFileObject } from './types';

import { useFlexbootRequestClient } from '@flexboot4/web-kit';

export interface CmsUploadParams {
  bizId?: string;
  tenantId?: string;
}

export async function uploadCmsFileApi(file: File, params?: CmsUploadParams) {
  return useFlexbootRequestClient().upload<CmsFileObject>(
    '/admin/cms/file/upload',
    { file },
    {
      params,
      headers: {
        'Content-Type': undefined,
      },
    },
  );
}

export function getCmsFileAccessUrl(
  id: string,
  ttlSeconds?: number,
  attachment?: boolean,
) {
  return useFlexbootRequestClient().get<FileAccessDescriptor>(
    `/admin/cms/file/${id}/access-url`,
    {
      params: {
        ttlSeconds,
        attachment,
      },
    },
  );
}

/**
 * 获取永久有效的 CMS 公开只读媒体/附件地址（供富文本正文、封面回显和下载使用）。
 * 在全站静态发布时，后端发布引擎会自动识别该格式并导出文件到静态站点 assets/ 目录中。
 */
export function getCmsPublicMediaUrl(fileId?: string, download = false) {
  if (!fileId) {
    return '';
  }
  const base = `/api/public/cms/media/${encodeURIComponent(fileId)}`;
  return download ? `${base}?download=true` : base;
}
