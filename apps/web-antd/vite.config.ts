import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';

import { defineConfig } from '@vben/vite-config';

import { fileViewerRenderers } from '@file-viewer/vite-plugin';

import {
  generateEnabledModulesCode,
  parseEnabledFlexbootModules,
} from './src/modules/registry.ts';

const FILE_VIEWER_MIME_TYPES: Record<string, string> = {
  '.bcmap': 'application/octet-stream',
  '.css': 'text/css; charset=utf-8',
  '.ftl': 'text/plain; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.otf': 'font/otf',
  '.pfb': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function resolveFileViewerStandardAssetsDir(appRoot: string): string {
  const appRequire = createRequire(path.resolve(appRoot, 'package.json'));
  const webKitPkg = appRequire.resolve('@flexboot4/web-kit/package.json');
  const webKitRequire = createRequire(fs.realpathSync(webKitPkg));
  const presetPkg = webKitRequire.resolve(
    '@file-viewer/preset-standard/package.json',
  );
  const presetRequire = createRequire(fs.realpathSync(presetPkg));
  const assetsPkg = presetRequire.resolve(
    '@file-viewer/assets-standard/package.json',
  );
  const viewerDir = path.join(
    path.dirname(fs.realpathSync(assetsPkg)),
    'viewer',
  );
  if (!fs.existsSync(viewerDir)) {
    throw new Error(
      `[flexboot4] @file-viewer/assets-standard viewer directory not found: ${viewerDir}`,
    );
  }
  return viewerDir;
}

function createFileViewerOfflineAssetsPlugin() {
  let appRoot = process.cwd();
  let baseUrl = '/';
  let outDir = 'dist';
  let assetsSourceDir: null | string = null;

  return {
    configResolved(config: {
      base?: string;
      build?: { outDir?: string };
      root: string;
    }) {
      appRoot = config.root;
      baseUrl = config.base || '/';
      outDir = config.build?.outDir || 'dist';
      assetsSourceDir = resolveFileViewerStandardAssetsDir(appRoot);
    },
    configureServer(server: {
      middlewares: {
        use: (
          fn: (
            req: { method?: string; url?: string },
            res: {
              end: (body?: Buffer | string) => void;
              setHeader: (name: string, value: string) => void;
              statusCode: number;
            },
            next: () => void,
          ) => void,
        ) => void;
      };
    }) {
      const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
      const mountPrefix = `${normalizedBase}file-viewer/`;

      server.middlewares.use((req, res, next) => {
        if (!assetsSourceDir || !req.url) {
          next();
          return;
        }
        const method = req.method?.toUpperCase() ?? 'GET';
        if (method !== 'GET' && method !== 'HEAD') {
          next();
          return;
        }
        const pathname = req.url.split('?')[0] ?? '';
        if (!pathname.startsWith(mountPrefix)) {
          next();
          return;
        }
        let relPath: string;
        try {
          relPath = decodeURIComponent(pathname.slice(mountPrefix.length));
        } catch {
          res.statusCode = 400;
          res.end();
          return;
        }
        const resolvedFile = path.resolve(assetsSourceDir, relPath);
        const relativeCheck = path.relative(assetsSourceDir, resolvedFile);
        if (
          relativeCheck.startsWith('..') ||
          path.isAbsolute(relativeCheck) ||
          !fs.existsSync(resolvedFile) ||
          !fs.statSync(resolvedFile).isFile()
        ) {
          res.statusCode = 404;
          res.end();
          return;
        }
        const ext = path.extname(resolvedFile).toLowerCase();
        res.setHeader(
          'Content-Type',
          FILE_VIEWER_MIME_TYPES[ext] || 'application/octet-stream',
        );
        res.setHeader('Cache-Control', 'public, max-age=3600');
        if (method === 'HEAD') {
          res.end();
          return;
        }
        res.end(fs.readFileSync(resolvedFile));
      });
    },
    name: 'flexboot4:file-viewer-offline-assets',
    writeBundle() {
      if (!assetsSourceDir) {
        return;
      }
      const targetOutRoot = path.isAbsolute(outDir)
        ? outDir
        : path.resolve(appRoot, outDir);
      const targetDir = path.join(targetOutRoot, 'file-viewer');
      fs.cpSync(assetsSourceDir, targetDir, { force: true, recursive: true });
      process.stdout.write(
        `[flexboot4] Copied @file-viewer/assets-standard offline assets to ${targetDir}\n`,
      );
    },
  };
}

function createFlexbootModulesPlugin() {
  let enabledModulesFile = '';
  let enabledModules = parseEnabledFlexbootModules();
  let sourceLabel = 'default (all)';

  return {
    buildStart() {
      const moduleNames = enabledModules.map((item) => item.name).join(', ');
      process.stdout.write(
        `[flexboot4] Enabled web modules: ${moduleNames} (${sourceLabel})\n`,
      );
    },
    configResolved(config: { env: Record<string, string>; root: string }) {
      enabledModulesFile = path.resolve(config.root, 'src/modules/enabled.ts');
      const rawModules =
        process.env.VITE_ENABLED_MODULES ||
        process.env.FLEXBOOT4_MODULES ||
        config.env.VITE_ENABLED_MODULES ||
        config.env.FLEXBOOT4_MODULES;

      if (process.env.VITE_ENABLED_MODULES) {
        sourceLabel = 'env:VITE_ENABLED_MODULES';
      } else if (process.env.FLEXBOOT4_MODULES) {
        sourceLabel = 'env:FLEXBOOT4_MODULES';
      } else if (config.env.VITE_ENABLED_MODULES) {
        sourceLabel = 'dotenv:VITE_ENABLED_MODULES';
      } else if (config.env.FLEXBOOT4_MODULES) {
        sourceLabel = 'dotenv:FLEXBOOT4_MODULES';
      } else {
        sourceLabel = 'default (all)';
      }

      enabledModules = parseEnabledFlexbootModules(rawModules);
    },
    enforce: 'pre' as const,
    load(id: string) {
      const cleanId = id.split('?')[0] ?? id;
      if (enabledModulesFile && path.resolve(cleanId) === enabledModulesFile) {
        return generateEnabledModulesCode(enabledModules);
      }
      return null;
    },
    name: 'flexboot4:enabled-modules',
  };
}

export default defineConfig(async () => {
  return {
    // ant-design-vue 的组件样式是运行时 CSS-in-JS 注入（非静态 css 文件），
    // 共享的 loadApplicationPlugins 已为所有应用注册 viteCssLayerPlugin
    // （包 vxe / tippy 等静态第三方样式），但包不住这些运行时样式；
    // 详见 theme.css 层序注释与 adapter/component 中 InputNumber 的说明。
    application: {},
    vite: {
      plugins: [
        createFlexbootModulesPlugin(),
        createFileViewerOfflineAssetsPlugin(),
        fileViewerRenderers({
          chunkStrategy: 'none',
          copyAssets: false,
          inject: false,
          stabilizeInteropChunks: true,
        }),
      ],
      resolve: {
        dedupe: ['vue-router'],
      },
      server: {
        proxy: {
          '/api/admin': {
            target: 'http://127.0.0.1:8080/api/admin',
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/api\/admin/, ''),
            ws: true,
          },
          '/api/public': {
            target: 'http://127.0.0.1:8080',
            changeOrigin: true,
          },
          '/public-files': {
            target: 'http://127.0.0.1:9000/flexboot4-public',
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/public-files/, ''),
          },
          '/static/cms-pages': {
            target: 'http://127.0.0.1:8080',
            changeOrigin: true,
          },
        },
      },
    },
  };
}) as any;
