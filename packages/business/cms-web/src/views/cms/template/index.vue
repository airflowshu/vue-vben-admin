<script lang="ts" setup>
import type * as Monaco from 'monaco-editor';

import type {
  CmsTemplateFileDetail,
  CmsTemplatePublishRecord,
  CmsTemplatePublishResult,
  CmsTemplateTreeNode,
  CmsThemeSummary,
  TemplatePreviewType,
} from '../../../api/cms/template';

import {
  computed,
  nextTick,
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
  Input,
  message,
  Modal,
  Select,
  Skeleton,
  Table,
  Tag,
  Tree,
} from 'ant-design-vue';
import dayjs from 'dayjs';
// oxlint-disable-next-line import/default -- Vite ?worker query provides a default Worker constructor
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
// oxlint-disable-next-line import/default -- Vite ?worker query provides a default Worker constructor
import CssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
// oxlint-disable-next-line import/default -- Vite ?worker query provides a default Worker constructor
import HtmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
// oxlint-disable-next-line import/default -- Vite ?worker query provides a default Worker constructor
import JsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
// oxlint-disable-next-line import/default -- Vite ?worker query provides a default Worker constructor
import TsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';

import {
  activateTemplateTheme,
  createTemplateFile,
  createTemplateTheme,
  deleteTemplateFile,
  deleteTemplateTheme,
  getTemplateFile,
  getTemplatePublishHistory,
  getTemplateThemes,
  getTemplateTree,
  previewTemplateWithData,
  publishTemplateSite,
  resetDefaultTemplates,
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

const PROTECTED_TEMPLATE_PATHS = new Set([
  'fragments/layout.html',
  'index.html',
]);
const ALLOWED_EXTENSIONS = ['.html', '.css', '.js', '.svg', '.json'];
const THEME_CODE_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,49}$/;

const themesLoading = ref(false);
const activatingTheme = ref(false);
const creatingTheme = ref(false);
const treeLoading = ref(false);
const fileLoading = ref(false);
const saveLoading = ref(false);
const publishLoading = ref(false);
const previewLoading = ref(false);
const resetLoading = ref(false);
const createLoading = ref(false);
const historyLoading = ref(false);
const monacoLoading = ref(false);
const monacoAvailable = ref(true);
const monacoReady = ref(false);

const themes = ref<CmsThemeSummary[]>([]);
const selectedThemeCode = ref('default');

const createModalOpen = ref(false);
const newFilePath = ref('');
const createThemeModalOpen = ref(false);
const newThemeForm = reactive({
  code: '',
  description: '',
  name: '',
  sourceTheme: 'default',
});

const previewScene = ref<TemplatePreviewType>('INDEX');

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

const previewSceneOptions = computed<
  Array<{ label: string; value: TemplatePreviewType }>
>(() => [
  { label: $t('cms.template.previewSceneIndex'), value: 'INDEX' },
  { label: $t('cms.template.previewSceneCategory'), value: 'CATEGORY' },
  { label: $t('cms.template.previewScenePage'), value: 'PAGE' },
  { label: $t('cms.template.previewSceneArticle'), value: 'ARTICLE' },
  { label: $t('cms.template.previewSceneTags'), value: 'TAGS' },
  { label: 'Tag (tag.html)', value: 'TAG' },
  { label: $t('cms.template.previewSceneSearch'), value: 'SEARCH' },
  { label: $t('cms.template.previewScene404'), value: '404' },
]);

const historyColumns = computed(() => [
  {
    dataIndex: 'publishName',
    key: 'publishName',
    title: $t('cms.template.publishName'),
    width: 205,
  },
  {
    dataIndex: 'themeCode',
    key: 'themeCode',
    title: $t('cms.template.themeCodeHeader'),
    width: 115,
  },
  {
    dataIndex: 'publishMode',
    key: 'publishMode',
    title: $t('cms.template.publishMode'),
    width: 130,
  },
  {
    dataIndex: 'status',
    key: 'status',
    title: $t('cms.common.status'),
    width: 90,
  },
  {
    dataIndex: 'articleCount',
    key: 'articleCount',
    title: $t('cms.template.articleCount'),
    width: 85,
  },
  {
    dataIndex: 'categoryCount',
    key: 'categoryCount',
    title: $t('cms.template.categoryCount'),
    width: 85,
  },
  {
    dataIndex: 'fileCount',
    key: 'fileCount',
    title: $t('cms.template.fileCount'),
    width: 85,
  },
  {
    dataIndex: 'durationMs',
    key: 'durationMs',
    title: $t('cms.template.durationMs'),
    width: 95,
  },
  {
    dataIndex: 'createTime',
    key: 'createTime',
    title: $t('cms.template.publishTime'),
    width: 175,
  },
  {
    dataIndex: 'createBy',
    key: 'createBy',
    title: $t('cms.template.operator'),
    width: 100,
  },
  {
    dataIndex: 'publishDir',
    key: 'publishDir',
    title: $t('cms.template.publishDir'),
    ellipsis: true,
    width: 220,
  },
  {
    dataIndex: 'action',
    key: 'action',
    title: $t('cms.common.action'),
    width: 170,
    fixed: 'right' as const,
  },
]);

const selectedTheme = computed(
  () => themes.value.find((t) => t.code === selectedThemeCode.value) ?? null,
);
const activeTheme = computed(() => themes.value.find((t) => t.active) ?? null);
const isSelectedThemeActive = computed(
  () => !!selectedTheme.value && selectedTheme.value.active,
);
const canDeleteSelectedTheme = computed(
  () =>
    !!selectedTheme.value &&
    !selectedTheme.value.builtin &&
    !selectedTheme.value.active,
);
const canResetSelectedTheme = computed(
  () => !!selectedTheme.value && selectedTheme.value.builtin,
);

const treeData = computed<TemplateTreeDataNode[]>(() =>
  mapTreeNodes(treeSource.value),
);
const htmlFileCount = computed(() => countTemplateFiles(treeSource.value));
const hasTemplates = computed(() => htmlFileCount.value > 0);
const isDirty = computed(
  () => !!currentFile.value && editorContent.value !== originalContent.value,
);
const canDeleteCurrent = computed(
  () =>
    !!currentFile.value &&
    !PROTECTED_TEMPLATE_PATHS.has(currentFile.value.path),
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
let monacoInitPromise: null | Promise<void> = null;
let monacoThemesRegistered = false;
let themeObserver: MutationObserver | null = null;
let syncingEditorValue = false;
let previewRequestSeq = 0;

function isDarkMode() {
  if (typeof document === 'undefined') {
    return false;
  }
  return (
    document.documentElement.classList.contains('dark') ||
    document.documentElement.dataset.theme === 'dark'
  );
}

function detectMonacoLanguage(path?: null | string) {
  const lower = (path || '').toLowerCase();
  if (lower.endsWith('.css')) {
    return 'css';
  }
  if (lower.endsWith('.js')) {
    return 'javascript';
  }
  if (lower.endsWith('.json')) {
    return 'json';
  }
  if (lower.endsWith('.svg')) {
    return 'xml';
  }
  return 'html';
}

function inferPreviewSceneFromPath(
  path?: null | string,
): null | TemplatePreviewType {
  const lower = (path || '').toLowerCase();
  if (lower.endsWith('article.html')) {
    return 'ARTICLE';
  }
  if (lower.endsWith('category.html')) {
    return 'CATEGORY';
  }
  if (lower.endsWith('page.html')) {
    return 'PAGE';
  }
  if (lower.endsWith('tags.html')) {
    return 'TAGS';
  }
  if (lower.endsWith('tag.html')) {
    return 'TAG';
  }
  if (lower.endsWith('search.html')) {
    return 'SEARCH';
  }
  if (lower.endsWith('404.html')) {
    return '404';
  }
  if (lower === 'index.html') {
    return 'INDEX';
  }
  return null;
}

function ensureMonacoEnvironment() {
  if (typeof window === 'undefined' || window.MonacoEnvironment) {
    return;
  }
  window.MonacoEnvironment = {
    getWorker(_workerId: string, label: string) {
      if (label === 'css' || label === 'scss' || label === 'less') {
        return new CssWorker();
      }
      if (label === 'html' || label === 'handlebars' || label === 'razor') {
        return new HtmlWorker();
      }
      if (label === 'json') {
        return new JsonWorker();
      }
      if (label === 'javascript' || label === 'typescript') {
        return new TsWorker();
      }
      return new EditorWorker();
    },
  };
}

function registerMonacoThemes() {
  if (!monacoModule || monacoThemesRegistered) {
    return;
  }
  monacoModule.editor.defineTheme('cms-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { foreground: 'e6edf3', token: '' },
      { fontStyle: 'italic', foreground: '8b949e', token: 'comment' },
      { foreground: '7ee787', token: 'tag' },
      { foreground: '7ee787', token: 'metatag' },
      { foreground: '79c0ff', token: 'attribute.name' },
      { foreground: 'a5d6ff', token: 'attribute.value' },
      { foreground: 'a5d6ff', token: 'string' },
      { foreground: '79c0ff', token: 'string.key.json' },
      { foreground: 'a5d6ff', token: 'string.value.json' },
      { foreground: 'ff7b72', token: 'keyword' },
      { foreground: 'f2cc60', token: 'number' },
      { foreground: 'c9d1d9', token: 'delimiter' },
      { foreground: 'ffa657', token: 'type' },
    ],
    colors: {
      'editor.background': '#141821',
      'editor.foreground': '#e6edf3',
      'editor.lineHighlightBackground': '#1e2533',
      'editor.selectionBackground': '#264f78',
      'editorCursor.foreground': '#58a6ff',
      'editorIndentGuide.activeBackground1': '#3d4451',
      'editorIndentGuide.background1': '#2d333b',
      'editorLineNumber.activeForeground': '#e6edf3',
      'editorLineNumber.foreground': '#7d8590',
    },
  });

  monacoModule.editor.defineTheme('cms-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { foreground: '1e293b', token: '' },
      { fontStyle: 'italic', foreground: '64748b', token: 'comment' },
    ],
    colors: {
      'editor.background': '#ffffff',
      'editor.foreground': '#1e293b',
      'editor.lineHighlightBackground': '#f1f5f9',
      'editorLineNumber.activeForeground': '#0f172a',
      'editorLineNumber.foreground': '#94a3b8',
    },
  });

  monacoThemesRegistered = true;
}

function applyMonacoTheme() {
  if (!monacoModule) {
    return;
  }
  registerMonacoThemes();
  monacoModule.editor.setTheme(isDarkMode() ? 'cms-dark' : 'cms-light');
}

function applyMonacoLanguage(path?: null | string) {
  if (!monacoModule || !monacoEditorInstance) {
    return;
  }
  const model = monacoEditorInstance.getModel();
  if (!model) {
    return;
  }
  monacoModule.editor.setModelLanguage(model, detectMonacoLanguage(path));
}

function startThemeObserver() {
  if (typeof window === 'undefined' || themeObserver) {
    return;
  }
  themeObserver = new MutationObserver(() => {
    applyMonacoTheme();
  });
  themeObserver.observe(document.documentElement, {
    attributeFilter: ['class', 'data-theme'],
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
  if (monacoInitPromise) {
    return monacoInitPromise;
  }

  monacoInitPromise = (async () => {
    try {
      monacoLoading.value = true;
      ensureMonacoEnvironment();
      monacoModule = await import('monaco-editor');
      await nextTick();
      if (!editorContainerRef.value || monacoEditorInstance) {
        return;
      }
      registerMonacoThemes();
      const themeName = isDarkMode() ? 'cms-dark' : 'cms-light';

      monacoEditorInstance = monacoModule.editor.create(
        editorContainerRef.value,
        {
          automaticLayout: true,
          fontFamily: 'JetBrains Mono, Consolas, Courier New, monospace',
          fontLigatures: true,
          fontSize: 13.5,
          formatOnPaste: true,
          formatOnType: true,
          language: detectMonacoLanguage(currentFile.value?.path),
          lineHeight: 22,
          lineNumbersMinChars: 3,
          minimap: { enabled: false },
          padding: { bottom: 12, top: 12 },
          renderLineHighlight: 'all',
          roundedSelection: true,
          scrollbar: {
            alwaysConsumeMouseWheel: false,
          },
          scrollBeyondLastLine: false,
          smoothScrolling: true,
          tabSize: 2,
          theme: themeName,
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
      await nextTick();
      monacoEditorInstance.layout();
    } catch (error) {
      console.error(error);
      monacoAvailable.value = false;
      monacoReady.value = false;
      message.warning($t('cms.template.monacoFallbackWarning'));
    } finally {
      monacoLoading.value = false;
      monacoInitPromise = null;
    }
  })();

  return monacoInitPromise;
}

function destroyMonacoEditor() {
  monacoEditorInstance?.dispose();
  monacoEditorInstance = null;
  monacoReady.value = false;
  themeObserver?.disconnect();
  themeObserver = null;
}

watch(
  [editorContainerRef, () => !!currentFile.value],
  async ([container, hasFile]) => {
    if (container && hasFile) {
      await initMonacoEditor();
      await nextTick();
      monacoEditorInstance?.layout();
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

watch(
  () => currentFile.value?.path,
  (path) => {
    applyMonacoLanguage(path);
  },
);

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

function buildFallbackPreviewHtml(html: string, assetBaseUrl?: null | string) {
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

async function renderPreview() {
  if (!currentFile.value) {
    previewContent.value = '';
    return;
  }
  const reqId = ++previewRequestSeq;
  previewLoading.value = true;
  try {
    const res = await previewTemplateWithData({
      content: editorContent.value,
      path: currentFile.value.path,
      previewType: previewScene.value,
      theme: selectedThemeCode.value,
    });
    if (reqId !== previewRequestSeq) {
      return;
    }
    previewContent.value = res.html;
  } catch (error) {
    if (reqId !== previewRequestSeq) {
      return;
    }
    console.error(error);
    previewContent.value = buildFallbackPreviewHtml(
      editorContent.value,
      currentFile.value?.assetBaseUrl,
    );
  } finally {
    if (reqId === previewRequestSeq) {
      previewLoading.value = false;
    }
  }
}

const scheduleRenderPreview = useDebounceFn(() => {
  void renderPreview();
}, 350);

watch([editorContent, previewScene], () => {
  if (currentFile.value) {
    scheduleRenderPreview();
  }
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

function countTemplateFiles(nodes: CmsTemplateTreeNode[]): number {
  let count = 0;
  for (const node of nodes) {
    count += node.directory ? countTemplateFiles(node.children ?? []) : 1;
  }
  return count;
}

function getFileTreeIcon(node: CmsTemplateTreeNode) {
  if (node.directory) {
    return '📁';
  }
  const lower = node.name.toLowerCase();
  if (lower.endsWith('.css')) {
    return '🎨';
  }
  if (lower.endsWith('.js')) {
    return '⚡';
  }
  if (lower.endsWith('.svg')) {
    return '🖼️';
  }
  if (lower.endsWith('.json')) {
    return '⚙️';
  }
  return '📄';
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

async function loadThemes(preferredTheme?: string) {
  themesLoading.value = true;
  try {
    const list = await getTemplateThemes();
    themes.value = list;
    const candidate = preferredTheme || selectedThemeCode.value;
    if (list.some((t) => t.code === candidate)) {
      selectedThemeCode.value = candidate;
    } else {
      const act = list.find((t) => t.active);
      selectedThemeCode.value = act?.code || list[0]?.code || 'default';
    }
  } finally {
    themesLoading.value = false;
  }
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
    const detail = await getTemplateFile(path, selectedThemeCode.value);
    currentFile.value = detail;
    const inferredScene = inferPreviewSceneFromPath(detail.path);
    if (inferredScene) {
      previewScene.value = inferredScene;
    }
    editorContent.value = detail.content;
    originalContent.value = detail.content;
    selectedKeys.value = [detail.path];
    applyMonacoLanguage(detail.path);
    await renderPreview();
  } finally {
    fileLoading.value = false;
    await nextTick();
    monacoEditorInstance?.layout();
  }
}

async function loadTree(preferredPath?: null | string) {
  treeLoading.value = true;
  try {
    const data = await getTemplateTree(selectedThemeCode.value);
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

async function handleSwitchTheme(themeCode: string) {
  if (!themeCode || themeCode === selectedThemeCode.value) {
    return;
  }
  const confirmed = await createDirtyConfirm(
    $t('cms.template.switchFileConfirm'),
  );
  if (!confirmed) {
    return;
  }
  const previousPath = currentFile.value?.path;
  selectedThemeCode.value = themeCode;
  currentFile.value = null;
  await loadTree(previousPath);
}

async function handleActivateTheme(republish: boolean) {
  const target = selectedTheme.value;
  if (!target) {
    return;
  }
  if (isDirty.value) {
    const saved = await handleSave(false);
    if (!saved) {
      return;
    }
  }
  activatingTheme.value = true;
  try {
    const result = await activateTemplateTheme(target.code, republish);
    await loadThemes(target.code);
    if (republish && result) {
      lastPublishResult.value = result;
      historyPagination.current = 1;
      await loadPublishHistory(1, historyPagination.pageSize);
      message.success($t('cms.template.activatePublishSuccess', [target.name]));
    } else {
      message.success($t('cms.template.activateSuccess', [target.name]));
    }
  } finally {
    activatingTheme.value = false;
  }
}

function openCreateThemeModal() {
  newThemeForm.code = '';
  newThemeForm.name = '';
  newThemeForm.description = '';
  newThemeForm.sourceTheme = selectedThemeCode.value || 'default';
  createThemeModalOpen.value = true;
}

async function handleCreateTheme() {
  const code = newThemeForm.code.trim();
  if (!THEME_CODE_REGEX.test(code)) {
    message.warning($t('cms.template.themeCodeInvalid'));
    return;
  }
  const confirmed = await createDirtyConfirm(
    $t('cms.template.switchFileConfirm'),
  );
  if (!confirmed) {
    return;
  }
  creatingTheme.value = true;
  try {
    const created = await createTemplateTheme({
      code,
      description: newThemeForm.description.trim(),
      name: newThemeForm.name.trim() || code,
      sourceTheme: newThemeForm.sourceTheme,
    });
    createThemeModalOpen.value = false;
    message.success($t('cms.template.themeCreateSuccess', [created.name]));
    currentFile.value = null;
    await loadThemes(created.code);
    await loadTree('index.html');
  } finally {
    creatingTheme.value = false;
  }
}

function handleDeleteSelectedTheme() {
  const target = selectedTheme.value;
  if (!target || !canDeleteSelectedTheme.value) {
    return;
  }
  Modal.confirm({
    title: $t('cms.common.confirmDelete'),
    content: $t('cms.template.deleteThemeConfirm', [target.name]),
    okButtonProps: { danger: true },
    onOk: async () => {
      await deleteTemplateTheme(target.code);
      message.success($t('cms.template.deleteThemeSuccess'));
      currentFile.value = null;
      await loadThemes(activeTheme.value?.code || 'default');
      await loadTree('index.html');
    },
  });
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
      content: editorContent.value,
      path: currentFile.value.path,
      theme: selectedThemeCode.value,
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

function buildStarterContent(path: string) {
  const lower = path.toLowerCase();
  if (lower.endsWith('.css')) {
    return '/* Custom CMS theme styles */\n';
  }
  if (lower.endsWith('.js')) {
    return '// Custom CMS theme script\n';
  }
  if (lower.endsWith('.json')) {
    return '{\n  "custom": true\n}\n';
  }
  if (lower.endsWith('.svg')) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"></svg>\n';
  }
  return `<!DOCTYPE html>
<html lang="zh-CN" xmlns:th="http://www.thymeleaf.org">
<head th:replace="~{fragments/layout :: head(\${pageTitle}, \${pageDescription}, \${pageKeywords})}"></head>
<body>
<header th:replace="~{fragments/layout :: header}"></header>
<main class="site-main">
  <section class="section">
    <div class="container">
      <div class="panel">
        <h1>自定义模板页</h1>
        <p th:text="\${site.siteName}">FlexBoot4</p>
      </div>
    </div>
  </section>
</main>
<footer th:replace="~{fragments/layout :: footer}"></footer>
</body>
</html>
`;
}

function openCreateModal() {
  newFilePath.value = '';
  createModalOpen.value = true;
}

async function handleCreateFile() {
  const trimmed = newFilePath.value.trim().replace(/^\/+/, '');
  const lower = trimmed.toLowerCase();
  if (!trimmed || !ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    message.warning($t('cms.template.newFilePathLabel'));
    return;
  }
  const confirmed = await createDirtyConfirm(
    $t('cms.template.switchFileConfirm'),
  );
  if (!confirmed) {
    return;
  }

  createLoading.value = true;
  try {
    await createTemplateFile({
      content: buildStarterContent(trimmed),
      path: trimmed,
      theme: selectedThemeCode.value,
    });
    createModalOpen.value = false;
    message.success($t('cms.template.createSuccess'));
    await loadThemes(selectedThemeCode.value);
    await loadTree(trimmed);
  } finally {
    createLoading.value = false;
  }
}

function handleDeleteCurrentFile() {
  if (!currentFile.value || !canDeleteCurrent.value) {
    return;
  }
  const targetPath = currentFile.value.path;
  Modal.confirm({
    title: $t('cms.common.confirmDelete'),
    content: $t('cms.template.deleteConfirm', [targetPath]),
    okButtonProps: { danger: true },
    onOk: async () => {
      await deleteTemplateFile(targetPath, selectedThemeCode.value);
      currentFile.value = null;
      message.success($t('cms.common.deleteSuccess'));
      await loadThemes(selectedThemeCode.value);
      await loadTree();
    },
  });
}

function handleResetDefaults() {
  if (!canResetSelectedTheme.value) {
    return;
  }
  Modal.confirm({
    title: $t('cms.template.resetConfirmTitle'),
    content: $t('cms.template.resetConfirmContent'),
    okButtonProps: { danger: true },
    onOk: async () => {
      resetLoading.value = true;
      try {
        await resetDefaultTemplates(selectedThemeCode.value);
        message.success($t('cms.template.resetSuccess'));
        await loadThemes(selectedThemeCode.value);
        await loadTree(currentFile.value?.path);
      } finally {
        resetLoading.value = false;
      }
    },
  });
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
    const result = await publishTemplateSite(
      'SITE_BUILD',
      selectedThemeCode.value,
    );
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
    await loadThemes();
    if (themes.value.length > 0 && activeTheme.value) {
      selectedThemeCode.value = activeTheme.value.code;
    }
    await Promise.all([loadTree(), loadPublishHistory()]);
    await nextTick();
    if (currentFile.value) {
      await initMonacoEditor();
    }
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
        class="flex h-full min-h-0 w-full flex-col overflow-hidden rounded-[var(--radius)] border border-border bg-card"
      >
        <div
          class="flex shrink-0 items-center justify-between border-b border-border px-4 py-3"
        >
          <div>
            <div class="text-sm font-medium">
              {{ $t('cms.template.fileTreeTitle') }}
            </div>
            <div class="text-xs text-muted-foreground">
              {{ selectedThemeCode }} ·
              {{ $t('cms.template.fileCountLabel', [htmlFileCount]) }}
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
        <div class="min-h-0 flex-1 overflow-auto p-3">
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
                <span class="shrink-0">{{ getFileTreeIcon(data) }}</span>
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

    <div
      class="template-workspace-scroll flex h-full min-h-0 flex-col gap-4 overflow-y-auto pb-6 pr-2"
    >
      <!-- 站点多主题风格库 -->
      <div
        class="shrink-0 rounded-[var(--radius)] border border-border bg-card p-4"
      >
        <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="text-base font-medium">
              {{ $t('cms.template.themesTitle') }}
            </div>
            <div class="text-xs text-muted-foreground">
              {{ $t('cms.template.themesHint') }}
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <AccessControl type="code" :codes="['cms:template:create']">
              <Button @click="openCreateThemeModal">
                {{ $t('cms.template.cloneThemeAction') }}
              </Button>
            </AccessControl>
            <AccessControl type="code" :codes="['cms:template:edit']">
              <Button
                v-if="canDeleteSelectedTheme"
                danger
                @click="handleDeleteSelectedTheme"
              >
                {{ $t('cms.template.deleteThemeAction') }}
              </Button>
            </AccessControl>
            <AccessControl type="code" :codes="['cms:template:edit']">
              <Button
                v-if="selectedTheme && !isSelectedThemeActive"
                :loading="activatingTheme"
                @click="handleActivateTheme(false)"
              >
                {{ $t('cms.template.activateThemeOnly') }}
              </Button>
            </AccessControl>
            <AccessControl type="code" :codes="['cms:template:publish']">
              <Button
                v-if="selectedTheme && !isSelectedThemeActive"
                type="primary"
                :loading="activatingTheme"
                @click="handleActivateTheme(true)"
              >
                {{ $t('cms.template.activateAndPublish') }}
              </Button>
            </AccessControl>
          </div>
        </div>

        <Skeleton
          v-if="themesLoading && themes.length === 0"
          active
          :paragraph="{ rows: 2 }"
        />
        <div v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <button
            v-for="theme in themes"
            :key="theme.code"
            type="button"
            class="theme-card text-left"
            :class="[
              theme.code === selectedThemeCode
                ? 'border-primary ring-2 ring-primary/25'
                : 'border-border hover:border-primary/50',
            ]"
            @click="handleSwitchTheme(theme.code)"
          >
            <div
              class="theme-swatch"
              :style="{
                background: `linear-gradient(120deg, ${theme.surfaceColor} 0%, ${theme.surfaceColor} 68%, ${theme.accentColor} 68%, ${theme.accentColor} 100%)`,
              }"
            >
              <span
                class="theme-swatch-code"
                :style="{
                  backgroundColor: theme.darkDefault
                    ? 'rgba(15, 23, 42, 0.86)'
                    : 'rgba(255, 255, 255, 0.9)',
                  color: theme.darkDefault ? '#e2e8f0' : '#0f172a',
                }"
              >
                {{ theme.code }}
              </span>
            </div>
            <div class="p-3">
              <div class="flex flex-wrap items-center justify-between gap-1.5">
                <span class="font-medium text-foreground">{{
                  theme.name
                }}</span>
                <div class="flex flex-wrap gap-1">
                  <Tag v-if="theme.active" color="success">
                    {{ $t('cms.template.themeActiveBadge') }}
                  </Tag>
                  <Tag
                    v-if="theme.code === selectedThemeCode"
                    color="processing"
                  >
                    {{ $t('cms.template.themeEditingBadge') }}
                  </Tag>
                  <Tag :color="theme.builtin ? 'default' : 'purple'">
                    {{
                      theme.builtin
                        ? $t('cms.template.themeBuiltinBadge')
                        : $t('cms.template.themeCustomBadge')
                    }}
                  </Tag>
                </div>
              </div>
              <p
                v-if="theme.description"
                class="mt-1.5 line-clamp-2 text-xs text-muted-foreground"
              >
                {{ theme.description }}
              </p>
              <div class="mt-2 flex flex-wrap items-center gap-1.5">
                <Tag
                  v-for="tag in theme.tags.slice(0, 3)"
                  :key="tag"
                  class="text-[11px]"
                >
                  {{ tag }}
                </Tag>
                <span class="ml-auto text-[11px] text-muted-foreground">
                  {{ $t('cms.template.fileCountLabel', [theme.fileCount]) }}
                </span>
              </div>
            </div>
          </button>
        </div>
      </div>

      <div
        class="shrink-0 rounded-[var(--radius)] border border-border bg-card p-4"
      >
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="min-w-0 flex-1">
            <div
              class="flex flex-wrap items-center gap-2 text-base font-medium"
            >
              <span>
                {{ currentFile?.name || $t('cms.template.selectFilePrompt') }}
              </span>
              <Tag v-if="selectedTheme" color="cyan">
                {{ selectedTheme.name }} ({{ selectedTheme.code }})
              </Tag>
            </div>
            <div class="mt-1 break-all text-sm text-muted-foreground">
              {{ currentFile?.path || $t('cms.template.supportedDirHint') }}
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <AccessControl type="code" :codes="['cms:template:create']">
              <Button @click="openCreateModal">
                {{ $t('cms.template.createAction') }}
              </Button>
            </AccessControl>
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
            <AccessControl type="code" :codes="['cms:template:edit']">
              <Button
                danger
                :disabled="!canDeleteCurrent"
                @click="handleDeleteCurrentFile"
              >
                {{ $t('cms.template.deleteAction') }}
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
            <Button
              :disabled="!currentFile"
              :loading="previewLoading"
              @click="renderPreview"
            >
              {{ $t('cms.template.refreshPreview') }}
            </Button>
            <AccessControl type="code" :codes="['cms:template:reset']">
              <Button
                :disabled="!canResetSelectedTheme"
                :loading="resetLoading"
                @click="handleResetDefaults"
              >
                {{ $t('cms.template.resetAction') }}
              </Button>
            </AccessControl>
            <AccessControl type="code" :codes="['cms:template:publish']">
              <Button
                type="primary"
                ghost
                :loading="publishLoading"
                @click="handlePublish"
              >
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
                <Tag v-if="lastPublishResult.themeCode" color="cyan">
                  {{ lastPublishResult.themeCode }}
                </Tag>
                <Tag :color="statusColor(lastPublishResult.status)">
                  {{ statusLabel(lastPublishResult.status) }}
                </Tag>
                <span
                  v-if="lastPublishResult.articleCount !== undefined"
                  class="text-sm text-muted-foreground"
                >
                  {{
                    $t('cms.template.publishedArticleCount', [
                      lastPublishResult.articleCount,
                    ])
                  }}
                </span>
                <span class="text-sm text-muted-foreground">
                  {{
                    $t('cms.template.publishedFileCount', [
                      lastPublishResult.fileCount,
                    ])
                  }}
                </span>
                <span
                  v-if="lastPublishResult.durationMs !== undefined"
                  class="text-xs text-muted-foreground"
                >
                  {{ `${lastPublishResult.durationMs} ms` }}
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

      <div class="grid shrink-0 gap-4 xl:grid-cols-2">
        <div
          class="flex h-[620px] flex-col overflow-hidden rounded-[var(--radius)] border border-border bg-card"
        >
          <div
            class="flex shrink-0 items-center justify-between border-b border-border px-4 py-3"
          >
            <span class="font-medium">
              {{ $t('cms.template.sourceEditor') }}
            </span>
            <span class="text-xs text-muted-foreground">
              {{ $t('cms.template.shortcutSaveHint') }}
            </span>
          </div>
          <div class="editor-stage relative min-h-0 flex-1 p-3">
            <div
              v-if="
                fileLoading ||
                (currentFile &&
                  monacoAvailable &&
                  monacoLoading &&
                  !editorReady)
              "
              class="editor-loading-overlay"
            >
              <Skeleton active :paragraph="{ rows: 16 }" />
            </div>
            <div v-show="currentFile" class="editor-wrapper">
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
            <div
              v-if="!currentFile && !fileLoading"
              class="flex h-full items-center justify-center"
            >
              <Empty :description="$t('cms.template.emptyEditor')" />
            </div>
          </div>
        </div>

        <div
          class="flex h-[620px] flex-col overflow-hidden rounded-[var(--radius)] border border-border bg-card"
        >
          <div
            class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5"
          >
            <div>
              <span class="font-medium">
                {{ $t('cms.template.livePreview') }}
              </span>
              <span class="ml-2 text-xs text-muted-foreground">
                {{ $t('cms.template.previewAssetHint') }}
              </span>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-xs text-muted-foreground">
                {{ $t('cms.template.previewSceneLabel') }}
              </span>
              <Select
                v-model:value="previewScene"
                size="small"
                style="width: 190px"
                :options="previewSceneOptions"
              />
            </div>
          </div>
          <div class="min-h-0 flex-1 overflow-hidden bg-white">
            <Skeleton
              v-if="fileLoading"
              active
              :paragraph="{ rows: 18 }"
              class="p-4"
            />
            <iframe
              v-else-if="currentFile"
              class="block h-full w-full border-0"
              :srcdoc="previewContent"
              sandbox="allow-forms allow-modals allow-popups allow-same-origin allow-scripts"
            ></iframe>
            <div v-else class="flex h-full items-center justify-center">
              <Empty :description="$t('cms.template.emptyPreview')" />
            </div>
          </div>
        </div>
      </div>

      <div
        class="shrink-0 rounded-[var(--radius)] border border-border bg-card p-4"
      >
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

        <Table
          row-key="id"
          size="small"
          :columns="historyColumns"
          :data-source="publishHistory"
          :loading="historyLoading"
          :pagination="historyPaginationConfig"
          :scroll="{ x: 1420 }"
          @change="handleHistoryTableChange"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'themeCode'">
              <Tag v-if="record.themeCode" color="cyan">
                {{ record.themeCode }}
              </Tag>
              <span v-else>-</span>
            </template>
            <template v-else-if="column.key === 'publishMode'">
              <Tag
                :color="
                  record.publishMode === 'SITE_BUILD' ? 'blue' : 'default'
                "
              >
                {{ record.publishMode || 'TEMPLATE_COPY' }}
              </Tag>
            </template>
            <template v-else-if="column.key === 'status'">
              <Tag :color="statusColor(record.status)">
                {{ statusLabel(record.status) }}
              </Tag>
            </template>
            <template v-else-if="column.key === 'durationMs'">
              {{
                record.durationMs !== undefined
                  ? `${record.durationMs} ms`
                  : '-'
              }}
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
        </Table>
      </div>
    </div>

    <Modal
      v-model:open="createModalOpen"
      :title="$t('cms.template.newFileTitle')"
      :confirm-loading="createLoading"
      @ok="handleCreateFile"
    >
      <div class="space-y-2 py-2">
        <div class="text-sm text-muted-foreground">
          {{ $t('cms.template.newFilePathLabel') }}
        </div>
        <Input
          v-model:value="newFilePath"
          :placeholder="$t('cms.template.newFilePathPlaceholder')"
          @press-enter="handleCreateFile"
        />
      </div>
    </Modal>

    <Modal
      v-model:open="createThemeModalOpen"
      :title="$t('cms.template.createThemeTitle')"
      :confirm-loading="creatingTheme"
      @ok="handleCreateTheme"
    >
      <div class="space-y-3 py-2">
        <div>
          <div class="mb-1 text-xs text-muted-foreground">
            {{ $t('cms.template.themeCodeLabel') }}
          </div>
          <Input
            v-model:value="newThemeForm.code"
            :placeholder="$t('cms.template.themeCodePlaceholder')"
          />
        </div>
        <div>
          <div class="mb-1 text-xs text-muted-foreground">
            {{ $t('cms.template.themeNameLabel') }}
          </div>
          <Input
            v-model:value="newThemeForm.name"
            :placeholder="$t('cms.template.themeNamePlaceholder')"
          />
        </div>
        <div>
          <div class="mb-1 text-xs text-muted-foreground">
            {{ $t('cms.template.sourceThemeLabel') }}
          </div>
          <Select
            v-model:value="newThemeForm.sourceTheme"
            class="w-full"
            :options="
              themes.map((t) => ({
                label: `${t.name} (${t.code})`,
                value: t.code,
              }))
            "
          />
        </div>
        <div>
          <div class="mb-1 text-xs text-muted-foreground">
            {{ $t('cms.template.themeDescLabel') }}
          </div>
          <Input.TextArea
            v-model:value="newThemeForm.description"
            :rows="2"
            :placeholder="$t('cms.template.themeDescPlaceholder')"
          />
        </div>
      </div>
    </Modal>
  </ColPage>
</template>

<style lang="scss" scoped>
.theme-card {
  overflow: hidden;
  cursor: pointer;
  background: hsl(var(--background));
  border-style: solid;
  border-width: 1px;
  border-radius: 10px;
  transition:
    border-color 0.16s ease,
    box-shadow 0.16s ease,
    transform 0.16s ease;
}

.theme-card:hover {
  transform: translateY(-1px);
}

.theme-swatch {
  position: relative;
  display: flex;
  align-items: center;
  height: 28px;
  padding: 0 10px;
  border-bottom: 1px solid hsl(var(--border));
}

.theme-swatch-code {
  padding: 1px 7px;
  font-family: 'JetBrains Mono', Consolas, 'Courier New', monospace;
  font-size: 11px;
  font-weight: 600;
  border-radius: 999px;
}

.template-workspace-scroll {
  scrollbar-gutter: stable;
  overscroll-behavior: contain;
}

.editor-stage {
  min-height: 0;
}

.editor-loading-overlay {
  position: absolute;
  inset: 12px;
  z-index: 10;
  padding: 16px;
  background: hsl(var(--card));
  border-radius: 12px;
}

.editor-wrapper {
  width: 100%;
  height: 100%;
  min-height: 0;
}

.monaco-editor-container {
  width: 100%;
  height: 100%;
  overflow: hidden;
  border: 1px solid hsl(var(--border));
  border-radius: 12px;
}

.template-textarea {
  width: 100%;
  height: 100%;
  padding: 14px;
  overflow: auto;
  font-family: 'JetBrains Mono', Consolas, 'Courier New', monospace;
  font-size: 13.5px;
  line-height: 1.65;
  color: hsl(var(--foreground));
  caret-color: hsl(var(--primary));
  resize: none;
  outline: none;
  background-color: hsl(var(--background));
  border: 1px solid hsl(var(--border));
  border-radius: 12px;
}

.template-textarea:focus {
  border-color: hsl(var(--primary));
  box-shadow: 0 0 0 2px hsl(var(--primary) / 18%);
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
