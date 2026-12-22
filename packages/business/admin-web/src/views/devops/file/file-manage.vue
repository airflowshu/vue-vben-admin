<script setup lang="ts">
import type {
  FileAccessDescriptor,
  FileObject,
} from '@flexboot4/admin-web/api/file';
import type { SearchRequest } from '@flexboot4/web-kit';
import type {
  VxeGridListeners,
  VxeGridProps,
} from '@flexboot4/web-kit/adapter/vxe-table';
import type { FilePreviewTarget } from '@flexboot4/web-kit/file-preview';

import { ref, watch } from 'vue';

import { AccessControl } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';
import { $t, i18n } from '@vben/locales';

import {
  deleteFiles,
  getFileAccessUrl,
  getFilePage,
  uploadSingleFileApi,
} from '@flexboot4/admin-web/api/file';
import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import {
  FilePreviewModal,
  normalizeBrowserFetchUrl,
  openWithKkFileView,
  shouldUseKkFileViewByDefault,
} from '@flexboot4/web-kit/file-preview';
import { Button, Input, message, Modal, Tooltip } from 'ant-design-vue';
import dayjs from 'dayjs';

interface FileCategory {
  exts?: string[];
  icon: string;
  id: string;
  labelKey: string;
  mimes?: string[];
}

const categories: FileCategory[] = [
  { id: 'all', labelKey: 'devops.file.categoryAll', icon: 'carbon:document' },
  {
    id: 'image',
    labelKey: 'devops.file.categoryImage',
    icon: 'carbon:image',
    exts: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'],
  },
  {
    id: 'document',
    labelKey: 'devops.file.categoryDocument',
    icon: 'carbon:document-pdf',
    exts: [
      'pdf',
      'doc',
      'docx',
      'xls',
      'xlsx',
      'ppt',
      'pptx',
      'txt',
      'md',
      'csv',
    ],
  },
  {
    id: 'video',
    labelKey: 'devops.file.categoryVideo',
    icon: 'carbon:video',
    exts: ['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv'],
  },
  {
    id: 'audio',
    labelKey: 'devops.file.categoryAudio',
    icon: 'carbon:music',
    exts: ['mp3', 'wav', 'ogg', 'flac', 'aac'],
  },
  {
    id: 'archive',
    labelKey: 'devops.file.categoryArchive',
    icon: 'carbon:zip',
    exts: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2'],
  },
  { id: 'other', labelKey: 'devops.file.categoryOther', icon: 'carbon:help' },
];

const activeCategory = ref('all');
const searchKeyword = ref('');
const fileInputRef = ref<HTMLInputElement | null>(null);
const previewModalOpen = ref(false);
const previewTarget = ref<FilePreviewTarget | null>(null);
const previewingRow = ref<FileObject | null>(null);

function createGridColumns(): NonNullable<VxeGridProps['columns']> {
  return [
    { type: 'checkbox', width: 50 },
    {
      field: 'fileName',
      title: $t('devops.file.fileName'),
      minWidth: 200,
      slots: { default: 'fileName' },
    },
    { field: 'fileExt', title: $t('devops.file.fileType'), width: 80 },
    {
      field: 'fileSize',
      title: $t('devops.file.fileSize'),
      width: 100,
      formatter: ({ cellValue }) => {
        if (!cellValue) return '-';
        const units = ['B', 'KB', 'MB', 'GB', 'TB'];
        let size = cellValue;
        let unitIndex = 0;
        while (size >= 1024 && unitIndex < units.length - 1) {
          size /= 1024;
          unitIndex++;
        }
        return `${size.toFixed(2)} ${units[unitIndex]}`;
      },
    },
    {
      field: 'lastModifyTime',
      title: $t('devops.file.uploadTime'),
      width: 180,
      formatter: ({ cellValue }) =>
        cellValue ? dayjs(cellValue).format('YYYY-MM-DD HH:mm:ss') : '-',
    },
    {
      title: $t('devops.file.action'),
      width: 210,
      fixed: 'right',
      slots: { default: 'action' },
    },
  ];
}

const gridOptions: VxeGridProps = {
  columns: createGridColumns(),
  pagerConfig: {
    enabled: true,
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }) => {
        const params: SearchRequest = {
          pageNumber: page.currentPage,
          pageSize: page.pageSize,
          logic: 'AND',
          orders: [{ column: 'createTime', asc: false }],
          items: [],
        };

        if (searchKeyword.value) {
          params.items?.push({
            field: 'fileName',
            op: 'like',
            val: searchKeyword.value,
          });
        }

        if (activeCategory.value !== 'all') {
          const cat = categories.find((c) => c.id === activeCategory.value);
          if (cat?.exts) {
            params.items?.push({
              field: 'fileExt',
              op: 'in',
              val: cat.exts.join(','),
            });
          } else if (activeCategory.value === 'other') {
            // 处理"其他"类型的逻辑：排除掉已知的所有后缀
            const allKnownExts = categories.flatMap((c) => c.exts || []);
            params.items?.push({
              field: 'fileExt',
              op: 'notIn',
              val: allKnownExts.join(','),
            });
          }
        }

        const res = await getFilePage(params);
        return {
          items: res.records,
          total: res.totalRow,
        };
      },
    },
  },
  rowConfig: {
    isHover: true,
  },
};

// 处理预览文件：默认使用内置轻量化 file-viewer 弹窗；若部署方案声明启用 kkFileView，则走 kkFileView
async function handlePreview(row: FileObject) {
  if (!row.id) return;

  try {
    const data: FileAccessDescriptor = await getFileAccessUrl(
      row.id,
      600,
      false,
    );

    if (data.url) {
      if (shouldUseKkFileViewByDefault()) {
        openWithKkFileView(data.url, row.fileName);
        return;
      }
      previewingRow.value = row;
      previewTarget.value = {
        fileExt: row.fileExt,
        fileName: row.fileName,
        fileSize: row.fileSize,
        url: data.url,
      };
      previewModalOpen.value = true;
    } else {
      message.error($t('devops.file.accessUrlUnavailable'));
    }
  } catch (error) {
    console.error('获取预览地址失败:', error);
    message.error($t('devops.file.previewUrlFailed'));
  }
}

async function handlePreviewModalDownload() {
  if (previewingRow.value) {
    await handleDownload(previewingRow.value);
  }
}

const gridEvents: VxeGridListeners = {
  cellClick: ({ row }) => {
    void handlePreview(row);
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions, gridEvents });

watch(
  () => i18n.global.locale.value,
  () => {
    gridApi.setGridOptions({ columns: createGridColumns() });
  },
);

function handleCategoryChange(id: string) {
  activeCategory.value = id;
  gridApi.reload();
}

function handleSearch() {
  gridApi.reload();
}

function handleReset() {
  searchKeyword.value = '';
  activeCategory.value = 'all';
  gridApi.reload();
}

function getFileIcon(ext: string) {
  const e = ext?.toLowerCase();
  if (categories.find((c) => c.exts?.includes(e))?.id === 'image')
    return 'lucide:image';
  if (['pdf'].includes(e)) return 'lucide:file-text';
  if (['doc', 'docx'].includes(e)) return 'lucide:file-text';
  if (['csv', 'xls', 'xlsx'].includes(e)) return 'lucide:file-spreadsheet';
  if (['ppt', 'pptx'].includes(e)) return 'lucide:presentation';
  if (['7z', 'gz', 'rar', 'tar', 'zip'].includes(e)) return 'lucide:archive';
  if (['avi', 'mov', 'mp4'].includes(e)) return 'lucide:video';
  if (['aac', 'flac', 'mp3', 'ogg', 'wav'].includes(e)) return 'lucide:music';
  return 'lucide:file';
}

async function handleDownload(row: FileObject) {
  if (!row.id) return;
  try {
    const data: FileAccessDescriptor = await getFileAccessUrl(
      row.id,
      600,
      true,
    );
    if (data.url) {
      window.open(
        normalizeBrowserFetchUrl(data.url),
        '_blank',
        'noopener,noreferrer',
      );
    } else {
      message.error($t('devops.file.downloadUrlUnavailable'));
    }
  } catch (error) {
    console.error('获取下载地址失败:', error);
    message.error($t('devops.file.downloadUrlFailed'));
  }
}

function handleDelete(row: FileObject) {
  const id = row.id;
  if (!id) {
    message.error($t('devops.file.missingFileId'));
    return;
  }
  Modal.confirm({
    title: $t('devops.file.deleteConfirmTitle'),
    content: $t('devops.file.deleteConfirmContent', { name: row.fileName }),
    onOk: async () => {
      try {
        await deleteFiles([id]);
        message.success($t('devops.file.deleteSuccess'));
        await gridApi.reload();
      } catch (error) {
        console.error(error);
      }
    },
  });
}

function handleBatchDelete() {
  const selected = gridApi.grid?.getCheckboxRecords();
  if (!selected?.length) {
    message.warning($t('devops.file.selectFilesToDelete'));
    return;
  }

  const ids = selected.flatMap((item) => (item.id ? [item.id] : []));
  if (ids.length === 0) {
    message.warning($t('devops.file.selectedFilesMissingId'));
    return;
  }
  Modal.confirm({
    title: $t('devops.file.deleteConfirmTitle'),
    content: $t('devops.file.batchDeleteConfirmContent', {
      count: ids.length,
    }),
    onOk: async () => {
      try {
        await deleteFiles(ids);
        message.success($t('devops.file.deleteSuccess'));
        gridApi.reload();
      } catch (error) {
        console.error(error);
      }
    },
  });
}

function triggerUpload() {
  fileInputRef.value?.click();
}

async function handleFileSelect(e: Event) {
  const files = (e.target as HTMLInputElement).files;
  if (!files?.length) return;

  const file = files[0] as File;
  try {
    message.loading({ content: $t('devops.file.uploading'), key: 'uploading' });
    await uploadSingleFileApi({ file });
    message.success({
      content: $t('devops.file.uploadSuccess'),
      key: 'uploading',
    });
    await gridApi.reload();
  } catch (error) {
    message.error({
      content: $t('devops.file.uploadFailed'),
      key: 'uploading',
    });
    console.error(error);
  } finally {
    if (fileInputRef.value) fileInputRef.value.value = '';
  }
}
</script>

<template>
  <Page auto-content-height>
    <div class="flex h-full gap-4">
      <!-- 左侧分类 -->
      <div
        class="w-64 flex-shrink-0 rounded-[var(--radius)] border border-border bg-card p-4"
      >
        <div class="mb-4 text-lg font-bold">
          {{ $t('devops.file.categoryTitle') }}
        </div>
        <div class="flex flex-col gap-1">
          <div
            v-for="cat in categories"
            :key="cat.id"
            class="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 transition-colors hover:bg-accent"
            :class="{ 'bg-accent text-primary': activeCategory === cat.id }"
            @click="handleCategoryChange(cat.id)"
          >
            <IconifyIcon :icon="cat.icon" class="text-xl" />
            <span>{{ $t(cat.labelKey) }}</span>
          </div>
        </div>
      </div>

      <!-- 右侧列表 -->
      <div
        class="flex flex-1 flex-col overflow-hidden rounded-[var(--radius)] border border-border bg-card p-4"
      >
        <!-- 搜索与操作 -->
        <div class="mb-4 flex items-center justify-between gap-4">
          <div class="flex items-center gap-2">
            <Input
              v-model:value="searchKeyword"
              :placeholder="$t('devops.file.searchPlaceholder')"
              allow-clear
              class="w-64"
              @press-enter="handleSearch"
            />
            <Button @click="handleReset">
              <template #icon>
                <IconifyIcon icon="ant-design:reload-outlined" />
              </template>
              {{ $t('common.reset') }}
            </Button>
            <Button type="primary" @click="handleSearch">
              <template #icon>
                <IconifyIcon icon="ant-design:search-outlined" />
              </template>
              {{ $t('common.search') }}
            </Button>
          </div>
          <div class="flex items-center gap-2">
            <AccessControl type="code" :codes="['sys:file:upload']">
              <input
                ref="fileInputRef"
                type="file"
                class="hidden"
                @change="handleFileSelect"
              />
              <Button type="primary" @click="triggerUpload">
                <template #icon>
                  <IconifyIcon icon="ant-design:cloud-upload-outlined" />
                </template>
                {{ $t('devops.file.uploadFile') }}
              </Button>
            </AccessControl>
            <AccessControl type="code" :codes="['sys:file:delete']">
              <Button danger @click="handleBatchDelete">
                <template #icon>
                  <IconifyIcon icon="ant-design:delete-outlined" />
                </template>
                {{ $t('devops.file.batchDelete') }}
              </Button>
            </AccessControl>
          </div>
        </div>

        <!-- 表格 -->
        <div class="flex-1 overflow-hidden">
          <Grid>
            <template #fileName="{ row }">
              <div class="flex items-center gap-3">
                <IconifyIcon
                  :icon="getFileIcon(row.fileExt || '')"
                  class="text-2xl text-primary"
                />
                <span class="truncate font-medium">{{ row.fileName }}</span>
              </div>
            </template>
            <template #action="{ row }">
              <div class="flex items-center gap-2" @click.stop>
                <Tooltip :title="$t('devops.file.preview')">
                  <Button type="link" size="small" @click="handlePreview(row)">
                    <template #icon>
                      <IconifyIcon
                        icon="ant-design:eye-outlined"
                        class="text-lg"
                      />
                    </template>
                    {{ $t('devops.file.preview') }}
                  </Button>
                </Tooltip>
                <AccessControl type="code" :codes="['sys:file:download']">
                  <Tooltip :title="$t('common.download')">
                    <Button
                      type="link"
                      size="small"
                      @click="handleDownload(row)"
                    >
                      <template #icon>
                        <IconifyIcon
                          icon="ant-design:download-outlined"
                          class="text-lg"
                        />
                      </template>
                      {{ $t('common.download') }}
                    </Button>
                  </Tooltip>
                </AccessControl>
                <AccessControl type="code" :codes="['sys:file:delete']">
                  <Tooltip :title="$t('common.delete')">
                    <Button
                      type="link"
                      size="small"
                      danger
                      @click="handleDelete(row)"
                    >
                      <template #icon>
                        <IconifyIcon
                          icon="ant-design:delete-outlined"
                          class="text-lg"
                        />
                      </template>
                      {{ $t('common.delete') }}
                    </Button>
                  </Tooltip>
                </AccessControl>
              </div>
            </template>
          </Grid>
        </div>
      </div>
    </div>

    <FilePreviewModal
      v-model:open="previewModalOpen"
      :target="previewTarget"
      @download="handlePreviewModalDownload"
    />
  </Page>
</template>

<style scoped lang="scss">
:deep(.vxe-grid) {
  height: 100%;
}
</style>
