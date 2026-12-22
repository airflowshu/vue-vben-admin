import { describe, expect, it } from 'vitest';

import {
  buildKkFileViewUrl,
  extractFileExtension,
  formatFileSize,
  hasKkFileViewConfigured,
  normalizeBrowserFetchUrl,
  resolveKkFileViewSourceUrl,
  shouldUseKkFileViewByDefault,
} from '../config';

describe('file-preview config helpers', () => {
  it('defaults to built-in file-viewer when kkFileView URL is empty', () => {
    const config = {
      assetBaseUrl: '/file-viewer/',
      kkFileViewSourceBase: '',
      kkFileViewUrl: '',
      mode: 'auto' as const,
    };

    expect(hasKkFileViewConfigured(config)).toBe(false);
    expect(shouldUseKkFileViewByDefault(config)).toBe(false);
  });

  it('switches to kkFileView automatically when URL is configured in auto mode', () => {
    const config = {
      assetBaseUrl: '/file-viewer/',
      kkFileViewSourceBase: 'http://backend:8080',
      kkFileViewUrl: '/kkfileview/onlinePreview',
      mode: 'auto' as const,
    };

    expect(hasKkFileViewConfigured(config)).toBe(true);
    expect(shouldUseKkFileViewByDefault(config)).toBe(true);
  });

  it('keeps file-viewer default while exposing kkFileView in file-viewer mode', () => {
    const config = {
      assetBaseUrl: '/file-viewer/',
      kkFileViewSourceBase: 'http://backend:8080',
      kkFileViewUrl: '/kkfileview/onlinePreview',
      mode: 'file-viewer' as const,
    };

    expect(hasKkFileViewConfigured(config)).toBe(true);
    expect(shouldUseKkFileViewByDefault(config)).toBe(false);
  });

  it('rewrites internal API and public-files URLs for kkFileView and builds preview query', () => {
    const config = {
      assetBaseUrl: '/file-viewer/',
      kkFileViewSourceBase: 'http://backend:8080',
      kkFileViewUrl: '/kkfileview/onlinePreview',
      mode: 'kkfileview' as const,
    };

    expect(
      resolveKkFileViewSourceUrl(
        '/api/admin/file/access/tok/preview.pdf',
        config,
      ),
    ).toBe('http://backend:8080/api/admin/file/access/tok/preview.pdf');
    expect(
      resolveKkFileViewSourceUrl('/public-files/1/files/doc.md', config),
    ).toBe('http://frontend:8080/public-files/1/files/doc.md');

    const previewUrl = buildKkFileViewUrl(
      '/api/admin/file/access/tok/preview.pdf',
      '年度报告.pdf',
      config,
    );
    expect(previewUrl).toContain('/kkfileview/onlinePreview?url=');
    expect(previewUrl).toContain('fullfilename=');
  });

  it('extracts file extension from explicit ext, filename, or URL', () => {
    expect(
      extractFileExtension('report.DOCX', '/api/public/cms/media/123'),
    ).toBe('docx');
    expect(
      extractFileExtension(
        undefined,
        'http://localhost:9000/flexboot4-public/1/files/abc.md?x=1',
      ),
    ).toBe('md');
    expect(
      extractFileExtension('guide', '/api/public/cms/media/123', '.PDF'),
    ).toBe('pdf');
  });

  it('formats file sizes cleanly', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.00 KB');
  });

  it('normalizes cross-origin backend signed file URLs to same-origin paths while preserving MinIO/CDN URLs', () => {
    expect(
      normalizeBrowserFetchUrl(
        'http://127.0.0.1:8080/api/admin/file/access/tok123/preview.png',
        'http://localhost:5666',
      ),
    ).toBe('/api/admin/file/access/tok123/preview.png');
    expect(
      normalizeBrowserFetchUrl(
        'http://backend:8080/api/public/cms/media/file-1?download=false',
        'https://portal.example.com',
      ),
    ).toBe('/api/public/cms/media/file-1?download=false');
    expect(
      normalizeBrowserFetchUrl(
        'http://localhost:9000/flexboot4-public/1/files/demo.md',
        'http://localhost:5666',
      ),
    ).toBe('http://localhost:9000/flexboot4-public/1/files/demo.md');
  });
});
