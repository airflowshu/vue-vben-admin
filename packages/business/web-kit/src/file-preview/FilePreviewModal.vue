<script lang="ts" setup>
import type { FileViewerOptions } from '@file-viewer/vue3';

import type { Component } from 'vue';

import type { FilePreviewTarget } from './config';

import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from 'vue';

import { IconifyIcon } from '@vben/icons';
import { i18n } from '@vben/locales';

import { Button, Modal, Spin, Tag, Tooltip } from 'ant-design-vue';

import {
  extractFileExtension,
  formatFileSize,
  hasKkFileViewConfigured,
  normalizeBrowserFetchUrl,
  openWithKkFileView,
  resolveFilePreviewConfig,
} from './config';

defineOptions({ name: 'FilePreviewModal' });

const props = withDefaults(
  defineProps<{
    open: boolean;
    target?: FilePreviewTarget | null;
  }>(),
  {
    target: null,
  },
);

const emit = defineEmits<{
  download: [target: FilePreviewTarget];
  'update:open': [value: boolean];
}>();

interface LoadedViewerRuntime {
  component: Component;
  createOptions: (
    baseOptions: FileViewerOptions,
    assetBaseUrl: string,
  ) => FileViewerOptions;
  preset: NonNullable<FileViewerOptions['preset']>;
}

let cachedRuntimePromise: null | Promise<LoadedViewerRuntime> = null;

function loadFileViewerRuntime(): Promise<LoadedViewerRuntime> {
  if (!cachedRuntimePromise) {
    cachedRuntimePromise = (async () => {
      const [vue3Module, presetModule] = await Promise.all([
        import('@file-viewer/vue3'),
        import('@file-viewer/preset-standard'),
        import('@file-viewer/vue3/dist/file-viewer3.css'),
      ]);
      return {
        component: vue3Module.FileViewer as Component,
        createOptions: presetModule.mergeFullAssetOptions as (
          baseOptions: FileViewerOptions,
          assetBaseUrl: string,
        ) => FileViewerOptions,
        preset: presetModule.standardRenderers,
      };
    })().catch((error) => {
      cachedRuntimePromise = null;
      throw error;
    });
  }
  return cachedRuntimePromise;
}

const runtimeConfig = computed(() => resolveFilePreviewConfig());
const kkFileViewAvailable = computed(() =>
  hasKkFileViewConfigured(runtimeConfig.value),
);

const viewerRuntime = shallowRef<LoadedViewerRuntime | null>(null);
const runtimeLoading = ref(false);
const viewerError = ref('');
const isFullscreen = ref(false);
const isDarkTheme = ref(false);

let themeObserver: MutationObserver | null = null;

function syncDarkTheme() {
  if (typeof document === 'undefined') {
    isDarkTheme.value = false;
    return;
  }
  isDarkTheme.value =
    document.documentElement.classList.contains('dark') ||
    document.documentElement.dataset.theme === 'dark';
}

const isZhLocale = computed(() => {
  const currentLocale = String(i18n.global.locale.value || 'zh-CN');
  return currentLocale.toLowerCase().startsWith('zh');
});

const uiText = computed(() =>
  isZhLocale.value
    ? {
        download: '下载',
        exitFullscreen: '退出全屏',
        fullscreen: '全屏',
        kkFileView: 'kkFileView 打开',
        loadingEngine: '正在加载本地文件预览引擎...',
        openInNewTab: '新窗口打开',
        previewErrorPrefix: '当前文件内置预览异常：',
        previewTitleFallback: '文件预览',
        runtimeLoadFailed: '文件预览组件加载失败，请使用下载或新窗口打开。',
      }
    : {
        download: 'Download',
        exitFullscreen: 'Exit Fullscreen',
        fullscreen: 'Fullscreen',
        kkFileView: 'Open in kkFileView',
        loadingEngine: 'Loading offline file preview engine...',
        openInNewTab: 'Open in new tab',
        previewErrorPrefix: 'Built-in preview error: ',
        previewTitleFallback: 'File Preview',
        runtimeLoadFailed:
          'Failed to load preview engine. Please download or open in a new tab.',
      },
);

const resolvedExtension = computed(() =>
  extractFileExtension(
    props.target?.fileName,
    props.target?.url,
    props.target?.fileExt,
  ),
);

const displayFileName = computed(() => {
  if (props.target?.fileName?.trim()) {
    return props.target.fileName.trim();
  }
  if (props.target?.url) {
    const clean = props.target.url.split(/[?#]/)[0] ?? '';
    const segment = clean.split('/').pop();
    if (segment) {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    }
  }
  return uiText.value.previewTitleFallback;
});

const resolvedFileNameForViewer = computed(() => {
  const name = displayFileName.value;
  const ext = resolvedExtension.value;
  if (ext && !name.toLowerCase().endsWith(`.${ext}`)) {
    return `${name}.${ext}`;
  }
  return name;
});

const formattedSize = computed(() => formatFileSize(props.target?.fileSize));

const resolvedPreviewUrl = computed(() =>
  props.target?.url ? normalizeBrowserFetchUrl(props.target.url) : '',
);

const viewerOptions = computed<FileViewerOptions>(() => {
  const runtime = viewerRuntime.value;
  const baseOptions: FileViewerOptions = {
    autoRenderers: false,
    locale: isZhLocale.value ? 'zh-CN' : 'en-US',
    preset: runtime?.preset,
    rendererMode: 'replace',
    styleIsolation: 'shadow',
    theme: isDarkTheme.value ? 'dark' : 'light',
    toolbar: {
      position: 'bottom-right',
    },
  };
  if (!runtime) {
    return baseOptions;
  }
  return runtime.createOptions(baseOptions, runtimeConfig.value.assetBaseUrl);
});

const modalWidth = computed(() => (isFullscreen.value ? '98vw' : '86vw'));

const modalBodyStyle = computed(() => ({
  display: 'flex',
  flexDirection: 'column' as const,
  height: isFullscreen.value ? 'calc(96vh - 64px)' : 'calc(84vh - 64px)',
  minHeight: '460px',
  padding: '0',
}));

async function ensureRuntimeLoaded() {
  if (viewerRuntime.value) {
    return;
  }
  runtimeLoading.value = true;
  viewerError.value = '';
  try {
    viewerRuntime.value = await loadFileViewerRuntime();
  } catch (error) {
    console.error(
      '[FilePreviewModal] Failed to load @file-viewer/vue3:',
      error,
    );
    viewerError.value = uiText.value.runtimeLoadFailed;
  } finally {
    runtimeLoading.value = false;
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      viewerError.value = '';
      syncDarkTheme();
      void ensureRuntimeLoaded();
    } else {
      isFullscreen.value = false;
      viewerError.value = '';
    }
  },
  { immediate: true },
);

watch(
  () => props.target?.url,
  () => {
    viewerError.value = '';
  },
);

function handleClose() {
  emit('update:open', false);
}

function handleToggleFullscreen() {
  isFullscreen.value = !isFullscreen.value;
}

function handleOpenNewTab() {
  if (!resolvedPreviewUrl.value) {
    return;
  }
  window.open(resolvedPreviewUrl.value, '_blank', 'noopener,noreferrer');
}

function handleOpenKkFileView() {
  if (!props.target?.url) {
    return;
  }
  openWithKkFileView(
    props.target.url,
    resolvedFileNameForViewer.value,
    runtimeConfig.value,
  );
}

function handleDownload() {
  if (!props.target) {
    return;
  }
  emit('download', props.target);
  if (props.target.downloadUrl) {
    window.open(
      normalizeBrowserFetchUrl(props.target.downloadUrl),
      '_blank',
      'noopener,noreferrer',
    );
  }
}

function handleViewerError(errorMessage: string) {
  viewerError.value = errorMessage || uiText.value.runtimeLoadFailed;
}

function handleLoadStart() {
  viewerError.value = '';
}

onMounted(() => {
  syncDarkTheme();
  if (
    typeof document !== 'undefined' &&
    typeof MutationObserver !== 'undefined'
  ) {
    themeObserver = new MutationObserver(() => {
      syncDarkTheme();
    });
    themeObserver.observe(document.documentElement, {
      attributeFilter: ['class', 'data-theme'],
      attributes: true,
    });
  }
});

onBeforeUnmount(() => {
  themeObserver?.disconnect();
  themeObserver = null;
});
</script>

<template>
  <Modal
    :open="open"
    :width="modalWidth"
    :footer="null"
    :centered="!isFullscreen"
    :destroy-on-close="true"
    :body-style="modalBodyStyle"
    :style="isFullscreen ? { top: '12px', paddingBottom: '0' } : undefined"
    wrap-class-name="flexboot-file-preview-modal"
    @cancel="handleClose"
  >
    <template #title>
      <div class="flex flex-wrap items-center justify-between gap-2 pr-8">
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <IconifyIcon
            icon="lucide:file-search"
            class="shrink-0 text-lg text-primary"
          />
          <span class="truncate font-medium" :title="displayFileName">
            {{ displayFileName }}
          </span>
          <Tag v-if="resolvedExtension" color="blue" class="uppercase">
            {{ resolvedExtension }}
          </Tag>
          <span
            v-if="formattedSize"
            class="shrink-0 text-xs font-normal text-muted-foreground"
          >
            {{ formattedSize }}
          </span>
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
          <Tooltip v-if="kkFileViewAvailable" :title="uiText.kkFileView">
            <Button size="small" @click="handleOpenKkFileView">
              <template #icon>
                <IconifyIcon icon="lucide:external-link" />
              </template>
              {{ uiText.kkFileView }}
            </Button>
          </Tooltip>
          <Tooltip :title="uiText.openInNewTab">
            <Button size="small" @click="handleOpenNewTab">
              <template #icon>
                <IconifyIcon icon="lucide:arrow-up-right" />
              </template>
              {{ uiText.openInNewTab }}
            </Button>
          </Tooltip>
          <Tooltip :title="uiText.download">
            <Button size="small" type="primary" ghost @click="handleDownload">
              <template #icon>
                <IconifyIcon icon="ant-design:download-outlined" />
              </template>
              {{ uiText.download }}
            </Button>
          </Tooltip>
          <Tooltip
            :title="isFullscreen ? uiText.exitFullscreen : uiText.fullscreen"
          >
            <Button size="small" @click="handleToggleFullscreen">
              <template #icon>
                <IconifyIcon
                  :icon="
                    isFullscreen ? 'lucide:minimize-2' : 'lucide:maximize-2'
                  "
                />
              </template>
            </Button>
          </Tooltip>
        </div>
      </div>
    </template>

    <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div
        v-if="viewerError"
        class="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-destructive/10 px-4 py-2 text-xs text-destructive"
      >
        <span class="min-w-0 flex-1 break-all">
          {{ uiText.previewErrorPrefix }}{{ viewerError }}
        </span>
        <div class="flex shrink-0 items-center gap-2">
          <Button
            v-if="kkFileViewAvailable"
            size="small"
            type="link"
            @click="handleOpenKkFileView"
          >
            {{ uiText.kkFileView }}
          </Button>
          <Button size="small" type="link" @click="handleOpenNewTab">
            {{ uiText.openInNewTab }}
          </Button>
          <Button size="small" type="link" @click="handleDownload">
            {{ uiText.download }}
          </Button>
        </div>
      </div>

      <div
        v-if="runtimeLoading"
        class="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground"
      >
        <Spin size="large" />
        <span class="text-sm">{{ uiText.loadingEngine }}</span>
      </div>

      <div
        v-else-if="open && viewerRuntime && resolvedPreviewUrl"
        class="min-h-0 flex-1"
      >
        <component
          :is="viewerRuntime.component"
          class="h-full w-full"
          :url="resolvedPreviewUrl"
          :filename="resolvedFileNameForViewer"
          :type="resolvedExtension"
          :size="target?.fileSize"
          :options="viewerOptions"
          @load-start="handleLoadStart"
          @error="handleViewerError"
        />
      </div>
    </div>
  </Modal>
</template>
