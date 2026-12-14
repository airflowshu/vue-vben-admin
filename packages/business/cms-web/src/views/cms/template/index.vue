<script lang="ts" setup>
import type * as Monaco from 'monaco-editor';

import type {
  CmsTemplateFileDetail,
  CmsTemplatePublishRecord,
  CmsTemplatePublishResult,
  CmsTemplateTreeNode,
} from '../../../api/cms/template';

import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue';
import { onBeforeRouteLeave } from 'vue-router';

import { AccessControl } from '@vben/access';
import { ColPage } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useDebounceFn } from '@vueuse/core';
import {
  Button,
  Empty,
  message,
  Modal,
  Skeleton,
  Tag,
  Tree,
} from 'ant-design-vue';
import dayjs from 'dayjs';
// oxlint-disable-next-line import/default -- Vite ?worker query provides a default Worker constructor
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
// oxlint-disable-next-line import/default -- Vite ?worker query provides a default Worker constructor
import HtmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';

import {
  getTemplateFile,
  getTemplatePublishHistory,
  getTemplateTree,
  publishTemplateSite,
  saveTemplateFile,
} from '../../../api/cms/template';

declare global {
  interface Window {
    MonacoEnvironment?: {
      getWorker: (workerId: string, label: string) => Worker;
    };
  }
}

defineOptions({ name: 'CmsTemplatePage' });

type TemplateTreeDataNode = CmsTemplateTreeNode & {
  children?: TemplateTreeDataNode[];
  isLeaf: boolean;
  key: string;
  selectable: boolean;
};

const treeLoading = ref(false);
const fileLoading = ref(false);
const saveLoading = ref(false);
const publishLoading = ref(false);
const historyLoading = ref(false);
const monacoLoading = ref(false);
const monacoAvailable = ref(true);
const monacoReady = ref(false);

const treeSource = ref<CmsTemplateTreeNode[]>([]);
const expandedKeys = ref<string[]>([]);
const selectedKeys = ref<string[]>([]);
const currentFile = ref<CmsTemplateFileDetail | null>(null);
const editorContent = ref('');
const originalContent = ref('');
const previewContent = ref('');
const lastPublishResult = ref<CmsTemplatePublishResult | null>(null);
const publishHistory = ref<CmsTemplatePublishRecord[]>([]);
const editorContainerRef = ref<HTMLDivElement | null>(null);

const historyPagination = reactive({
  current: 1,
  pageSize: 5,
  total: 0,
});

const historyColumns = computed(() => [
  {
    dataIndex: 'publishName',
    key: 'publishName',
    title: $t('cms.template.publishName'),
    width: 220,
  },
  {
    dataIndex: 'status',
    key: 'status',
    title: $t('cms.common.status'),
    width: 100,
  },
  {
    dataIndex: 'fileCount',
    key: 'fileCount',
    title: $t('cms.template.fileCount'),
    width: 90,
  },
  {
    dataIndex: 'createTime',
    key: 'createTime',
    title: $t('cms.template.publishTime'),
    width: 180,
  },
  {
    dataIndex: 'createBy',
    key: 'createBy',
    title: $t('cms.template.operator'),
    width: 120,
  },
  {
    dataIndex: 'publishDir',
    key: 'publishDir',
    title: $t('cms.template.publishDir'),
    ellipsis: true,
  },
  {
    dataIndex: 'action',
    key: 'action',
    title: $t('cms.common.action'),
    width: 180,
    fixed: 'right' as const,
  },
]);

const treeData = computed<TemplateTreeDataNode[]>(() =>
  mapTreeNodes(treeSource.value),
);
const htmlFileCount = computed(() => countHtmlFiles(treeSource.value));
const hasTemplates = computed(() => htmlFileCount.value > 0);
const isDirty = computed(
  () => !!currentFile.value && editorContent.value !== originalContent.value,
);
const editorStats = computed(() => {
  const lines = editorContent.value
    ? editorContent.value.split(/\r?\n/).length
    : 0;
  return {
    chars: editorContent.value.length,
    lines,
  };
});
const historyPaginationConfig = computed(() => ({
  current: historyPagination.current,
  pageSize: historyPagination.pageSize,
  showSizeChanger: true,
  total: historyPagination.total,
  showTotal: (total: number) => $t('cms.template.historyTotal', [total]),
}));
const editorReady = computed(
  () => !!currentFile.value && (!monacoAvailable.value || monacoReady.value),
);

let monacoModule: null | typeof import('monaco-editor') = null;
let monacoEditorInstance: Monaco.editor.IStandaloneCodeEditor | null = null;
let themeObserver: MutationObserver | null = null;
let syncingEditorValue = false;

function ensureMonacoEnvironment() {
  if (typeof window === 'undefined' || window.MonacoEnvironment) {
    return;
  }
  window.MonacoEnvironment = {
    getWorker(_workerId: string, label: string) {
      if (label === 'handlebars' || label === 'html' || label === 'razor') {
        return new HtmlWorker();
      }
      return new EditorWorker();
    },
  };
}

function applyMonacoTheme() {
  if (!monacoModule) {
    return;
  }
  const isDark = document.documentElement.classList.contains('dark');
  monacoModule.editor.setTheme(isDark ? 'vs-dark' : 'vs');
}

function startThemeObserver() {
  if (typeof window === 'undefined' || themeObserver) {
    return;
  }
  themeObserver = new MutationObserver(() => {
    applyMonacoTheme();
  });
  themeObserver.observe(document.documentElement, {
    attributeFilter: ['class'],
    attributes: true,
  });
}

async function initMonacoEditor() {
  if (
    !editorContainerRef.value ||
    monacoEditorInstance ||
    !monacoAvailable.value
  ) {
    return;
  }

  try {
    monacoLoading.value = true;
    ensureMonacoEnvironment();
    monacoModule = await import('monaco-editor');
    applyMonacoTheme();

    monacoEditorInstance = monacoModule.editor.create(
      editorContainerRef.value,
      {
        automaticLayout: true,
        fontFamily: 'JetBrains Mono, Consolas, Courier New, monospace',
        fontLigatures: true,
        fontSize: 13,
        formatOnPaste: true,
        formatOnType: true,
        language: 'html',
        lineNumbersMinChars: 3,
        minimap: { enabled: false },
        roundedSelection: true,
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        tabSize: 2,
        theme: document.documentElement.classList.contains('dark')
          ? 'vs-dark'
          : 'vs',
        value: editorContent.value,
        wordWrap: 'on',
      },
    );

    monacoEditorInstance.onDidChangeModelContent(() => {
      if (syncingEditorValue || !monacoEditorInstance) {
        return;
      }
      editorContent.value = monacoEditorInstance.getValue();
    });

    monacoEditorInstance.addCommand(
      monacoModule.KeyMod.CtrlCmd | monacoModule.KeyCode.KeyS,
      () => {
        void handleSave();
      },
    );

    monacoReady.value = true;
    startThemeObserver();
  } catch (error) {
    console.error(error);
    monacoAvailable.value = false;
    monacoReady.value = false;
    message.warning($t('cms.template.monacoFallbackWarning'));
  } finally {
    monacoLoading.value = false;
  }
}

function destroyMonacoEditor() {
  monacoEditorInstance?.dispose();
  monacoEditorInstance = null;
  monacoReady.value = false;
  themeObserver?.disconnect();
  themeObserver = null;
}

watch(
  editorContainerRef,
  async (value) => {
    if (value) {
      await initMonacoEditor();
    }
  },
  { flush: 'post' },
);

watch(editorContent, (value) => {
  if (!monacoEditorInstance) {
    return;
  }
  if (monacoEditorInstance.getValue() === value) {
    return;
  }
  syncingEditorValue = true;
  monacoEditorInstance.setValue(value);
  syncingEditorValue = false;
});

function normalizeAssetBaseUrl(assetBaseUrl?: null | string) {
  if (!assetBaseUrl) {
    return '';
  }
  return assetBaseUrl.replace(/\/+$/, '');
}

function rewritePreviewUrl(value: string, assetBaseUrl: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return trimmed;
  }
  if (trimmed.startsWith('http://localhost:8080/uploads/')) {
    return `${assetBaseUrl}${trimmed.slice('http://localhost:8080'.length)}`;
  }
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${assetBaseUrl}${trimmed}`;
  }
  return trimmed;
}

function buildPreviewHtml(html: string, assetBaseUrl?: null | string) {
  if (!html) {
    return '';
  }

  const normalizedAssetBaseUrl = normalizeAssetBaseUrl(assetBaseUrl);
  if (!normalizedAssetBaseUrl) {
    return html;
  }

  const normalizedHtml = html.replaceAll(
    'http://localhost:8080/uploads/',
    `${normalizedAssetBaseUrl}/uploads/`,
  );
  const parser = new DOMParser();
  const documentNode = parser.parseFromString(normalizedHtml, 'text/html');

  documentNode.querySelectorAll('base').forEach((element) => element.remove());
  const baseElement = documentNode.createElement('base');
  baseElement.setAttribute('href', `${normalizedAssetBaseUrl}/`);
  documentNode.head.prepend(baseElement);

  ['href', 'src', 'poster', 'data-src'].forEach((attrName) => {
    documentNode
      .querySelectorAll<HTMLElement>(`[${attrName}]`)
      .forEach((element) => {
        const attrValue = element.getAttribute(attrName);
        if (!attrValue) {
          return;
        }
        element.setAttribute(
          attrName,
          rewritePreviewUrl(attrValue, normalizedAssetBaseUrl),
        );
      });
  });

  return `<!DOCTYPE html>\n${documentNode.documentElement.outerHTML}`;
}

function renderPreview() {
  previewContent.value = buildPreviewHtml(
    editorContent.value,
    currentFile.value?.assetBaseUrl,
  );
}

const scheduleRenderPreview = useDebounceFn(renderPreview, 120);
watch([editorContent, () => currentFile.value?.assetBaseUrl], () => {
  scheduleRenderPreview();
});

function mapTreeNodes(nodes: CmsTemplateTreeNode[]): TemplateTreeDataNode[] {
  return nodes.map((node) => ({
    ...node,
    key: node.path,
    isLeaf: !node.directory,
    selectable: !node.directory,
    children: node.children ? mapTreeNodes(node.children) : [],
  }));
}

function collectExpandedKeys(nodes: CmsTemplateTreeNode[]) {
  const keys: string[] = [];
  const walk = (items: CmsTemplateTreeNode[]) => {
    items.forEach((item) => {
      if (item.directory) {
        keys.push(item.path);
        if (item.children?.length) {
          walk(item.children);
        }
      }
    });
  };
  walk(nodes);
  return keys;
}

function findFirstFilePath(nodes: CmsTemplateTreeNode[]): null | string {
  for (const node of nodes) {
    if (!node.directory) {
      return node.path;
    }
    const childPath = findFirstFilePath(node.children ?? []);
    if (childPath) {
      return childPath;
    }
  }
  return null;
}

function countHtmlFiles(nodes: CmsTemplateTreeNode[]): number {
  let count = 0;
  for (const node of nodes) {
    count += node.directory ? countHtmlFiles(node.children ?? []) : 1;
  }
  return count;
}

function formatBytes(size?: number) {
  if (!size && size !== 0) {
    return '-';
  }
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / 1024 / 1024).toFixed(2)} MB`;
}

function formatDateTime(value?: null | string) {
  if (!value) {
    return '-';
  }
  return dayjs(value).isValid()
    ? dayjs(value).format('YYYY-MM-DD HH:mm:ss')
    : value;
}

function statusColor(status?: string) {
  if (status === 'SUCCESS') {
    return 'success';
  }
  if (status === 'FAILED') {
    return 'error';
  }
  return 'default';
}

function statusLabel(status?: string) {
  if (status === 'SUCCESS') {
    return $t('cms.template.status.success');
  }
  if (status === 'FAILED') {
    return $t('cms.template.status.failed');
  }
  return status || '-';
}

function openLink(url?: null | string) {
  if (!url) {
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

function createDirtyConfirm(content: string) {
  if (!isDirty.value) {
    return Promise.resolve(true);
  }
  return new Promise<boolean>((resolve) => {
    Modal.confirm({
      title: $t('cms.template.unsavedChangesTitle'),
      content,
      okText: $t('cms.template.discardChanges'),
      cancelText: $t('common.cancel'),
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

async function loadPublishHistory(
  pageNumber = historyPagination.current,
  pageSize = historyPagination.pageSize,
) {
  historyLoading.value = true;
  try {
    const data = await getTemplatePublishHistory({ pageNumber, pageSize });
    publishHistory.value = data.records;
    historyPagination.current = data.pageNumber;
    historyPagination.pageSize = data.pageSize;
    historyPagination.total = data.totalRow;
  } finally {
    historyLoading.value = false;
  }
}

async function fetchTemplateFile(path: string) {
  fileLoading.value = true;
  try {
    const detail = await getTemplateFile(path);
    currentFile.value = detail;
    editorContent.value = detail.content;
    originalContent.value = detail.content;
    previewContent.value = detail.previewContent;
    selectedKeys.value = [detail.path];
  } finally {
    fileLoading.value = false;
  }
}

async function loadTree(preferredPath?: null | string) {
  treeLoading.value = true;
  try {
    const data = await getTemplateTree();
    treeSource.value = data;
    expandedKeys.value = collectExpandedKeys(data);

    const targetPath =
      preferredPath || currentFile.value?.path || findFirstFilePath(data);
    if (targetPath) {
      await fetchTemplateFile(targetPath);
    } else {
      currentFile.value = null;
      editorContent.value = '';
      originalContent.value = '';
      previewContent.value = '';
      selectedKeys.value = [];
    }
  } finally {
    treeLoading.value = false;
  }
}

async function handleSelect(keys: Array<number | string>) {
  const nextPath = String(keys[0] ?? '');
  if (!nextPath || nextPath === currentFile.value?.path) {
    return;
  }

  const confirmed = await createDirtyConfirm(
    $t('cms.template.switchFileConfirm'),
  );
  if (!confirmed) {
    return;
  }

  await fetchTemplateFile(nextPath);
}

async function handleReload() {
  if (!currentFile.value) {
    await loadTree();
    return;
  }

  const confirmed = await createDirtyConfirm(
    $t('cms.template.reloadFileConfirm'),
  );
  if (!confirmed) {
    return;
  }

  await fetchTemplateFile(currentFile.value.path);
  message.success($t('cms.template.reloadSuccess'));
}

async function handleRefreshTree() {
  const confirmed = await createDirtyConfirm(
    $t('cms.template.refreshTreeConfirm'),
  );
  if (!confirmed) {
    return;
  }
  await loadTree(currentFile.value?.path);
}

async function handleSave(showSuccess = true) {
  if (!currentFile.value) {
    message.warning($t('cms.template.selectFileToSaveWarning'));
    return false;
  }

  if (!isDirty.value) {
    if (showSuccess) {
      message.info($t('cms.template.noChangesToSave'));
    }
    return true;
  }

  saveLoading.value = true;
  try {
    await saveTemplateFile({
      path: currentFile.value.path,
      content: editorContent.value,
    });
    await fetchTemplateFile(currentFile.value.path);
    if (showSuccess) {
      message.success($t('cms.template.saveSuccess'));
    }
    return true;
  } catch (error) {
    console.error(error);
    message.error($t('cms.template.saveFailed'));
    return false;
  } finally {
    saveLoading.value = false;
  }
}

async function handleFormatDocument() {
  if (!currentFile.value) {
    message.warning($t('cms.template.selectFileToEditWarning'));
    return;
  }

  if (!monacoAvailable.value || !monacoEditorInstance) {
    message.info($t('cms.template.formatNotSupported'));
    return;
  }

  try {
    const action = monacoEditorInstance.getAction(
      'editor.action.formatDocument',
    );
    await action?.run();
    message.success($t('cms.template.formatSuccess'));
  } catch (error) {
    console.error(error);
    message.error($t('cms.template.formatFailed'));
  }
}

async function executePublish() {
  publishLoading.value = true;
  try {
    const result = await publishTemplateSite();
    lastPublishResult.value = result;
    historyPagination.current = 1;
    await loadPublishHistory(1, historyPagination.pageSize);
    message.success($t('cms.template.publishSuccess'));
  } catch (error) {
    console.error(error);
    message.error($t('cms.template.publishFailed'));
    throw error;
  } finally {
    publishLoading.value = false;
  }
}

function handlePublish() {
  if (!hasTemplates.value) {
    message.warning($t('cms.template.noTemplatesToPublish'));
    return;
  }

  Modal.confirm({
    title: isDirty.value
      ? $t('cms.template.saveAndPublishTitle')
      : $t('cms.template.confirmPublishTitle'),
    content: isDirty.value
      ? $t('cms.template.saveAndPublishContent')
      : $t('cms.template.confirmPublishContent'),
    okText: isDirty.value
      ? $t('cms.template.saveAndPublish')
      : $t('cms.template.publishNow'),
    cancelText: $t('common.cancel'),
    onOk: async () => {
      if (isDirty.value) {
        const saved = await handleSave(false);
        if (!saved) {
          throw new Error('save template failed');
        }
      }
      await executePublish();
    },
  });
}

function handleHistoryTableChange(pagination: {
  current?: number;
  pageSize?: number;
}) {
  void loadPublishHistory(
    pagination.current ?? historyPagination.current,
    pagination.pageSize ?? historyPagination.pageSize,
  );
}

function handleFallbackEditorKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault();
    void handleSave();
  }
}

function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (!isDirty.value) {
    return;
  }
  event.preventDefault();
  event.returnValue = '';
}

async function initializePage() {
  try {
    await Promise.all([loadTree(), loadPublishHistory()]);
    await initMonacoEditor();
  } catch (error) {
    console.error(error);
    message.error($t('cms.template.initFailed'));
  }
}

onMounted(() => {
  window.addEventListener('beforeunload', handleBeforeUnload);
  void initializePage();
});

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload);
  destroyMonacoEditor();
});

onBeforeRouteLeave(() => {
  if (!isDirty.value) {
    return true;
  }
  return new Promise<boolean>((resolve) => {
    Modal.confirm({
      title: $t('cms.template.leavePageTitle'),
      content: $t('cms.template.leavePageContent'),
      onCancel: () => resolve(false),
      onOk: () => resolve(true),
    });
  });
});
</script>

<template>
  <ColPage
    auto-content-height
    :title="$t('cms.template.title')"
    :left-width="22"
    :left-min-width="16"
    :left-max-width="30"
  >
    <template #left="{ expand, isCollapsed }">
      <div v-if="isCollapsed" class="flex h-full items-center justify-center">
        <Button type="primary" @click="expand">
          {{ $t('cms.template.expandTree') }}
        </Button>
      </div>
      <div
        v-else
        class="flex h-full w-full flex-col rounded-[var(--radius)] border border-border bg-card"
      >
        <div
          class="flex items-center justify-between border-b border-border px-4 py-3"
        >
          <div>
            <div class="text-sm font-medium">
              {{ $t('cms.template.fileTreeTitle') }}
            </div>
            <div class="text-xs text-muted-foreground">
              {{ $t('cms.template.htmlFileCount', [htmlFileCount]) }}
            </div>
          </div>
          <Button
            size="small"
            :loading="treeLoading"
            @click="handleRefreshTree"
          >
            {{ $t('common.refresh') }}
          </Button>
        </div>
        <div class="flex-1 overflow-auto p-3">
          <Tree
            v-if="treeData.length > 0"
            v-model:expanded-keys="expandedKeys"
            :selected-keys="selectedKeys"
            :tree-data="treeData"
            :field-names="{ children: 'children', title: 'name', key: 'key' }"
            block-node
            @select="handleSelect"
          >
            <template #title="{ data }">
              <div class="flex items-center gap-2 overflow-hidden">
                <span class="shrink-0">{{ data.directory ? '📁' : '📄' }}</span>
                <span class="truncate">{{ data.name }}</span>
              </div>
            </template>
          </Tree>
          <div
            v-else
            class="flex h-full min-h-[240px] items-center justify-center text-muted-foreground"
          >
            <Empty :description="$t('cms.template.emptyTree')" />
          </div>
        </div>
      </div>
    </template>

    <div class="flex h-full min-h-0 flex-col gap-4">
      <div class="rounded-[var(--radius)] border border-border bg-card p-4">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="min-w-0 flex-1">
            <div class="text-base font-medium">
              {{ currentFile?.name || $t('cms.template.selectFilePrompt') }}
            </div>
            <div class="mt-1 break-all text-sm text-muted-foreground">
              {{ currentFile?.path || $t('cms.template.supportedDirHint') }}
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <AccessControl type="code" :codes="['cms:template:edit']">
              <Button
                type="primary"
                :disabled="!currentFile"
                :loading="saveLoading"
                @click="handleSave()"
              >
                {{ $t('cms.template.saveAction') }}
              </Button>
            </AccessControl>
            <Button
              :disabled="!currentFile"
              :loading="fileLoading"
              @click="handleReload"
            >
              {{ $t('cms.template.reload') }}
            </Button>
            <Button :disabled="!currentFile" @click="handleFormatDocument">
              {{ $t('cms.template.formatHtml') }}
            </Button>
            <Button :disabled="!currentFile" @click="renderPreview">
              {{ $t('cms.template.refreshPreview') }}
            </Button>
            <AccessControl type="code" :codes="['cms:template:publish']">
              <Button :loading="publishLoading" @click="handlePublish">
                {{ $t('cms.template.publishZip') }}
              </Button>
            </AccessControl>
          </div>
        </div>

        <div
          class="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground"
        >
          <span>
            {{ $t('cms.template.fileSize', [formatBytes(currentFile?.size)]) }}
          </span>
          <span>
            {{
              $t('cms.template.lastModified', [
                formatDateTime(currentFile?.lastModifiedTime),
              ])
            }}
          </span>
          <span>
            {{
              $t('cms.template.assetBaseUrl', [
                currentFile?.assetBaseUrl || '-',
              ])
            }}
          </span>
          <span>
            {{ $t('cms.template.lineCount', [editorStats.lines]) }}
          </span>
          <span>
            {{ $t('cms.template.charCount', [editorStats.chars]) }}
          </span>
          <Tag :color="isDirty ? 'warning' : 'success'">
            {{
              isDirty ? $t('cms.template.unsaved') : $t('cms.template.synced')
            }}
          </Tag>
        </div>

        <div
          v-if="lastPublishResult"
          class="mt-4 rounded-[var(--radius)] border border-dashed border-border px-4 py-3"
        >
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium">
                  {{
                    $t('cms.template.latestPublish', [
                      lastPublishResult.publishName,
                    ])
                  }}
                </span>
                <Tag :color="statusColor(lastPublishResult.status)">
                  {{ statusLabel(lastPublishResult.status) }}
                </Tag>
                <span class="text-sm text-muted-foreground">
                  {{
                    $t('cms.template.publishedFileCount', [
                      lastPublishResult.fileCount,
                    ])
                  }}
                </span>
              </div>
              <div class="mt-1 break-all text-xs text-muted-foreground">
                {{ lastPublishResult.publishDir }}
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              <Button
                v-if="
                  lastPublishResult.indexUrl ||
                  lastPublishResult.indexRelativeUrl
                "
                size="small"
                type="link"
                @click="
                  openLink(
                    lastPublishResult.indexUrl ||
                      lastPublishResult.indexRelativeUrl,
                  )
                "
              >
                {{ $t('cms.template.openIndex') }}
              </Button>
              <Button
                v-if="
                  lastPublishResult.zipUrl || lastPublishResult.zipRelativeUrl
                "
                size="small"
                type="link"
                @click="
                  openLink(
                    lastPublishResult.zipUrl ||
                      lastPublishResult.zipRelativeUrl,
                  )
                "
              >
                {{ $t('cms.template.downloadZip') }}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div class="grid min-h-[560px] gap-4 xl:grid-cols-2">
        <div
          class="flex min-h-[560px] flex-col rounded-[var(--radius)] border border-border bg-card"
        >
          <div
            class="flex items-center justify-between border-b border-border px-4 py-3"
          >
            <span class="font-medium">
              {{ $t('cms.template.sourceEditor') }}
            </span>
            <span class="text-xs text-muted-foreground">
              {{ $t('cms.template.shortcutSaveHint') }}
            </span>
          </div>
          <div class="flex-1 p-3">
            <Skeleton
              v-if="
                fileLoading ||
                (currentFile &&
                  monacoAvailable &&
                  monacoLoading &&
                  !editorReady)
              "
              active
              :paragraph="{ rows: 18 }"
            />
            <div v-else-if="currentFile" class="editor-wrapper">
              <div
                v-if="monacoAvailable"
                ref="editorContainerRef"
                class="monaco-editor-container"
              ></div>
              <textarea
                v-else
                v-model="editorContent"
                class="template-textarea"
                spellcheck="false"
                @keydown="handleFallbackEditorKeydown"
              ></textarea>
            </div>
            <div v-else class="flex h-full items-center justify-center">
              <Empty :description="$t('cms.template.emptyEditor')" />
            </div>
          </div>
        </div>

        <div
          class="flex min-h-[560px] flex-col rounded-[var(--radius)] border border-border bg-card"
        >
          <div
            class="flex items-center justify-between border-b border-border px-4 py-3"
          >
            <span class="font-medium">
              {{ $t('cms.template.livePreview') }}
            </span>
            <span class="text-xs text-muted-foreground">
              {{ $t('cms.template.previewAssetHint') }}
            </span>
          </div>
          <div class="flex-1 overflow-hidden bg-white">
            <Skeleton
              v-if="fileLoading"
              active
              :paragraph="{ rows: 18 }"
              class="p-4"
            />
            <iframe
              v-else-if="currentFile"
              class="h-full w-full border-0"
              :srcdoc="previewContent"
              sandbox="allow-forms allow-modals allow-popups allow-same-origin allow-scripts"
            ></iframe>
            <div v-else class="flex h-full items-center justify-center">
              <Empty :description="$t('cms.template.emptyPreview')" />
            </div>
          </div>
        </div>
      </div>

      <div class="rounded-[var(--radius)] border border-border bg-card p-4">
        <div class="mb-3 flex items-center justify-between gap-3">
          <div>
            <div class="font-medium">
              {{ $t('cms.template.publishHistory') }}
            </div>
            <div class="text-xs text-muted-foreground">
              {{ $t('cms.template.publishHistoryHint') }}
            </div>
          </div>
          <Button
            size="small"
            :loading="historyLoading"
            @click="loadPublishHistory()"
          >
            {{ $t('cms.template.refreshHistory') }}
          </Button>
        </div>

        <a-table
          row-key="id"
          size="small"
          :columns="historyColumns"
          :data-source="publishHistory"
          :loading="historyLoading"
          :pagination="historyPaginationConfig"
          :scroll="{ x: 1100 }"
          @change="handleHistoryTableChange"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'status'">
              <Tag :color="statusColor(record.status)">
                {{ statusLabel(record.status) }}
              </Tag>
            </template>
            <template v-else-if="column.key === 'createTime'">
              {{ formatDateTime(record.createTime) }}
            </template>
            <template v-else-if="column.key === 'action'">
              <div class="flex flex-wrap gap-2">
                <Button
                  v-if="record.indexRelativeUrl"
                  size="small"
                  type="link"
                  @click="openLink(record.indexRelativeUrl)"
                >
                  {{ $t('cms.template.indexPage') }}
                </Button>
                <Button
                  v-if="record.zipRelativeUrl"
                  size="small"
                  type="link"
                  @click="openLink(record.zipRelativeUrl)"
                >
                  ZIP
                </Button>
              </div>
            </template>
            <template v-else-if="column.key === 'publishDir'">
              <span class="break-all text-xs">{{ record.publishDir }}</span>
            </template>
          </template>
        </a-table>
      </div>
    </div>
  </ColPage>
</template>

<style lang="scss" scoped>
.editor-wrapper {
  width: 100%;
  height: 100%;
  min-height: 520px;
}

.monaco-editor-container {
  width: 100%;
  height: 100%;
  min-height: 520px;
  overflow: hidden;
  border: 1px solid rgb(226 232 240 / 100%);
  border-radius: 12px;
}

.template-textarea {
  width: 100%;
  height: 100%;
  min-height: 520px;
  padding: 12px;
  font-family: 'JetBrains Mono', Consolas, 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  color: rgb(15 23 42 / 100%);
  resize: none;
  outline: none;
  background: transparent;
  border: 1px solid rgb(226 232 240 / 100%);
  border-radius: 12px;
}

.template-textarea:focus {
  border-color: rgb(59 130 246 / 100%);
  box-shadow: 0 0 0 2px rgb(59 130 246 / 12%);
}

:deep(.ant-tree-node-content-wrapper) {
  display: flex;
  align-items: center;
  min-height: 32px;
}

:deep(.ant-skeleton) {
  width: 100%;
}
</style>
