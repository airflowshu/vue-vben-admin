<script lang="ts" setup>
import type { SearchRequest } from '@flexboot4/web-kit';
import type { VxeGridProps } from '@flexboot4/web-kit/adapter/vxe-table';

import type { CmsArticle, CmsArticleStatus } from '../../../api/cms/article';
import type { CmsCategory } from '../../../api/cms/category';

import { computed, reactive, ref } from 'vue';

import { AccessControl } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';
import { useUserStore } from '@vben/stores';

import { useVbenVxeGrid } from '@flexboot4/web-kit/adapter/vxe-table';
import { Button, Input, message, Modal, Select, Tag } from 'ant-design-vue';

import {
  approveArticle,
  deleteArticle,
  getArticlePage,
  previewArticlePage,
  rejectArticle,
  submitArticleForReview,
} from '../../../api/cms/article';
import { getCategoryList } from '../../../api/cms/category';
import ArticleFormDrawer from './components/article-form-drawer.vue';
import ReviewModal from './components/review-modal.vue';

defineOptions({ name: 'CmsArticleListPage' });

const statusOptions = computed<
  Array<{ label: string; value: CmsArticleStatus }>
>(() => [
  { label: $t('cms.article.status.draft'), value: 'DRAFT' },
  { label: $t('cms.article.status.pending'), value: 'PENDING' },
  { label: $t('cms.article.status.published'), value: 'PUBLISHED' },
  { label: $t('cms.article.status.rejected'), value: 'REJECTED' },
]);

const filters = reactive({
  categoryId: undefined as string | undefined,
  keyword: '',
  status: undefined as CmsArticleStatus | undefined,
});

const categoryOptions = ref<CmsCategory[]>([]);
const userStore = useUserStore();
const reviewOpen = ref(false);
const reviewLoading = ref(false);
const reviewAction = ref<'approve' | 'reject'>('approve');
const reviewArticleId = ref('');

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: ArticleFormDrawer,
});

const gridOptions: VxeGridProps<CmsArticle> = {
  columns: [
    { field: 'title', title: $t('cms.article.fieldTitle'), minWidth: 220 },
    {
      field: 'category',
      title: $t('cms.article.category'),
      minWidth: 100,
      formatter: ({ row }) => row.category?.categoryName || '-',
    },
    { field: 'author', title: $t('cms.article.author'), width: 120 },
    {
      field: 'status',
      title: $t('cms.common.status'),
      width: 100,
      slots: { default: 'status' },
    },
    { field: 'viewCount', title: $t('cms.article.viewCount'), width: 90 },
    {
      field: 'publishTime',
      title: $t('cms.article.publishTime'),
      width: 180,
      formatter: ({ row }) => row.publishTime ?? '-',
    },
    { field: 'createTime', title: $t('cms.common.createTime'), width: 180 },
    {
      field: 'action',
      title: $t('cms.common.action'),
      fixed: 'right',
      width: 420,
      slots: { default: 'action' },
    },
  ],
  pagerConfig: {
    enabled: true,
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }) => {
        const items = [] as Array<{ field: string; op: string; val: string }>;
        if (filters.keyword) {
          items.push({
            field: 'cmsArticle.title',
            op: 'like',
            val: filters.keyword,
          });
        }
        if (filters.status) {
          items.push({
            field: 'cmsArticle.status',
            op: 'eq',
            val: filters.status,
          });
        }
        if (filters.categoryId) {
          items.push({
            field: 'cmsArticle.categoryId',
            op: 'eq',
            val: filters.categoryId,
          });
        }

        const params: SearchRequest = {
          pageNumber: page.currentPage,
          pageSize: page.pageSize,
          logic: 'AND',
          items,
          orders: [{ column: 'cmsArticle.lastModifyTime', asc: false }],
        };
        const res = await getArticlePage(params);
        return {
          items: res.records,
          total: res.totalRow,
        };
      },
    },
  },
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });

async function loadCategories() {
  categoryOptions.value = await getCategoryList({
    pageNumber: 1,
    pageSize: 500,
    orders: [{ column: 'sortOrder', asc: true }],
  });
}

void loadCategories();

function handleSearch() {
  gridApi.reload();
}

function handleReset() {
  filters.keyword = '';
  filters.status = undefined;
  filters.categoryId = undefined;
  gridApi.reload();
}

function handleCreate() {
  formDrawerApi.setData({ mode: 'create' }).open();
}

function handleEdit(row: CmsArticle) {
  formDrawerApi.setData({ mode: 'edit', record: row }).open();
}

async function handlePreview(row: CmsArticle) {
  try {
    const result = await previewArticlePage(row.id);
    window.open(result.previewUrl, '_blank', 'noopener,noreferrer');
  } catch (error) {
    console.error(error);
    message.error($t('cms.article.previewFailed'));
  }
}

function handleDelete(row: CmsArticle) {
  Modal.confirm({
    title: $t('cms.common.confirmDelete'),
    content: $t('cms.article.deleteConfirm', [row.title]),
    onOk: async () => {
      await deleteArticle(row.id);
      message.success($t('cms.common.deleteSuccess'));
      gridApi.reload();
    },
  });
}

async function handleSubmitReview(row: CmsArticle) {
  await submitArticleForReview(row.id);
  message.success($t('cms.article.submitReviewSuccess'));
  gridApi.reload();
}

function openReview(action: 'approve' | 'reject', row: CmsArticle) {
  reviewAction.value = action;
  reviewArticleId.value = row.id;
  reviewOpen.value = true;
}

async function handleReviewSubmit(comment: string) {
  if (!reviewArticleId.value) {
    return;
  }

  try {
    reviewLoading.value = true;
    if (reviewAction.value === 'approve') {
      await approveArticle(reviewArticleId.value, { reviewComment: comment });
      message.success($t('cms.article.approveSuccess'));
    } else {
      await rejectArticle(reviewArticleId.value, { reviewComment: comment });
      message.success($t('cms.article.rejectSuccess'));
    }
    reviewOpen.value = false;
    gridApi.reload();
  } finally {
    reviewLoading.value = false;
  }
}

function handleReviewCancel() {
  reviewOpen.value = false;
}

function handleDrawerSuccess() {
  gridApi.reload();
}

function canSubmitReview(row: CmsArticle) {
  const currentUserId = userStore.userInfo?.id;
  if (!currentUserId) {
    return false;
  }
  return (
    row.status === 'DRAFT' && `${row.createBy ?? ''}` === `${currentUserId}`
  );
}

function canDelete(row: CmsArticle) {
  const currentUserId = userStore.userInfo?.id;
  if (!currentUserId) {
    return false;
  }
  return row.createBy === currentUserId;
}

function statusColor(status?: CmsArticleStatus) {
  switch (status) {
    case 'PENDING': {
      return 'warning';
    }
    case 'PUBLISHED': {
      return 'success';
    }
    case 'REJECTED': {
      return 'error';
    }
    default: {
      return 'default';
    }
  }
}

function statusLabel(status?: CmsArticleStatus) {
  return (
    statusOptions.value.find((item) => item.value === status)?.label ||
    $t('cms.common.unknown')
  );
}
</script>

<template>
  <Page auto-content-height>
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <Input
        v-model:value="filters.keyword"
        class="w-64"
        allow-clear
        :placeholder="$t('cms.article.searchTitlePlaceholder')"
        @press-enter="handleSearch"
      />
      <Select
        v-model:value="filters.status"
        class="w-40"
        allow-clear
        :placeholder="$t('cms.common.status')"
        :options="statusOptions"
      />
      <Select
        v-model:value="filters.categoryId"
        class="w-52"
        allow-clear
        :placeholder="$t('cms.article.category')"
        :options="
          categoryOptions.map((item) => ({
            label: item.categoryName,
            value: item.id,
          }))
        "
      />
      <Button type="primary" @click="handleSearch">
        {{ $t('common.search') }}
      </Button>
      <Button @click="handleReset">{{ $t('common.reset') }}</Button>
    </div>

    <Grid :table-title="$t('cms.article.title')">
      <template #toolbar-tools>
        <Button type="primary" @click="handleCreate">
          {{ $t('cms.article.create') }}
        </Button>
      </template>

      <template #status="{ row }">
        <Tag :color="statusColor(row.status)">
          {{ statusLabel(row.status) }}
        </Tag>
      </template>

      <template #action="{ row }">
        <Button type="link" size="small" @click="handlePreview(row)">
          {{ $t('cms.article.previewPage') }}
        </Button>
        <Button type="link" size="small" @click="handleEdit(row)">
          {{ $t('common.edit') }}
        </Button>
        <Button
          v-if="canSubmitReview(row)"
          type="link"
          size="small"
          @click="handleSubmitReview(row)"
        >
          {{ $t('cms.article.submitReview') }}
        </Button>
        <AccessControl type="code" :codes="['cms:article:review']">
          <Button type="link" size="small" @click="openReview('approve', row)">
            {{ $t('cms.article.approve') }}
          </Button>
          <Button type="link" size="small" @click="openReview('reject', row)">
            {{ $t('cms.article.reject') }}
          </Button>
        </AccessControl>
        <Button
          v-if="canDelete(row)"
          danger
          type="link"
          size="small"
          @click="handleDelete(row)"
        >
          {{ $t('common.delete') }}
        </Button>
      </template>
    </Grid>

    <FormDrawer @success="handleDrawerSuccess" />

    <ReviewModal
      :open="reviewOpen"
      :loading="reviewLoading"
      :action="reviewAction"
      @cancel="handleReviewCancel"
      @submit="handleReviewSubmit"
    />
  </Page>
</template>
