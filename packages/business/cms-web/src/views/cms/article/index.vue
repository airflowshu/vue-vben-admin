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
import {
  Button,
  Input,
  message,
  Modal,
  Select,
  Tag,
  Tooltip,
} from 'ant-design-vue';

import {
  approveArticle,
  deleteArticle,
  getArticlePage,
  offlineArticle,
  previewArticlePage,
  publishArticleDirect,
  rejectArticle,
  submitArticleForReview,
} from '../../../api/cms/article';
import { getCategoryList } from '../../../api/cms/category';
import { publishCmsSite } from '../../../api/cms/site';
import { getCmsPublicMediaUrl } from '../../../api/cms/upload';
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
  { label: $t('cms.article.status.offline'), value: 'OFFLINE' },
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
const publishingSite = ref(false);
const reviewAction = ref<'approve' | 'reject'>('approve');
const reviewArticleId = ref('');

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: ArticleFormDrawer,
});

const gridOptions: VxeGridProps<CmsArticle> = {
  columns: [
    {
      field: 'coverFileId',
      title: $t('cms.article.cover'),
      width: 90,
      slots: { default: 'cover' },
    },
    {
      field: 'title',
      title: $t('cms.article.fieldTitle'),
      minWidth: 240,
      slots: { default: 'title' },
    },
    {
      field: 'category',
      title: $t('cms.article.category'),
      minWidth: 110,
      formatter: ({ row }) => row.category?.categoryName || '-',
    },
    {
      field: 'tags',
      title: $t('cms.article.tags'),
      minWidth: 160,
      slots: { default: 'tags' },
    },
    { field: 'author', title: $t('cms.article.author'), width: 120 },
    {
      field: 'status',
      title: $t('cms.common.status'),
      width: 110,
      slots: { default: 'status' },
    },
    { field: 'viewCount', title: $t('cms.article.viewCount'), width: 85 },
    {
      field: 'publishTime',
      title: $t('cms.article.publishTime'),
      width: 175,
      formatter: ({ row }) => row.publishTime ?? '-',
    },
    { field: 'createTime', title: $t('cms.common.createTime'), width: 175 },
    {
      field: 'action',
      title: $t('cms.common.action'),
      fixed: 'right',
      width: 440,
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
          orders: [
            { column: 'cmsArticle.isTop', asc: false },
            { column: 'cmsArticle.lastModifyTime', asc: false },
          ],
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
    window.open(
      result.relativeUrl || result.previewUrl,
      '_blank',
      'noopener,noreferrer',
    );
  } catch (error) {
    console.error(error);
    message.error($t('cms.article.previewFailed'));
  }
}

function handleOpenStaticPage(row: CmsArticle) {
  if (!row.staticUrl) return;
  window.open(row.staticUrl, '_blank', 'noopener,noreferrer');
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

function handleDirectPublish(row: CmsArticle) {
  Modal.confirm({
    title: $t('cms.article.publishAction'),
    content: $t('cms.article.publishConfirm', [row.title]),
    onOk: async () => {
      await publishArticleDirect(row.id);
      message.success($t('cms.article.publishSuccess'));
      gridApi.reload();
    },
  });
}

function handleOffline(row: CmsArticle) {
  Modal.confirm({
    title: $t('cms.article.offlineAction'),
    content: $t('cms.article.offlineConfirm', [row.title]),
    onOk: async () => {
      await offlineArticle(row.id);
      message.success($t('cms.article.offlineSuccess'));
      gridApi.reload();
    },
  });
}

async function handlePublishSite() {
  publishingSite.value = true;
  try {
    const result = await publishCmsSite();
    message.success(
      `${$t('cms.site.publishSuccess')}（${result.articleCount ?? 0} 篇文章）`,
    );
    gridApi.reload();
  } catch (error) {
    console.error(error);
    message.error($t('cms.site.publishFailed'));
  } finally {
    publishingSite.value = false;
  }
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
  return (
    row.status === 'DRAFT' ||
    row.status === 'REJECTED' ||
    row.status === 'OFFLINE'
  );
}

function canDelete(row: CmsArticle) {
  const currentUserId = userStore.userInfo?.id;
  if (!currentUserId) {
    return false;
  }
  const roles = userStore.userRoles || [];
  const isAdmin =
    `${currentUserId}` === '1' ||
    roles.includes('super') ||
    roles.includes('admin');
  return isAdmin || `${row.createBy ?? ''}` === `${currentUserId}`;
}

function statusColor(status?: CmsArticleStatus) {
  switch (status) {
    case 'OFFLINE': {
      return 'default';
    }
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
      return 'processing';
    }
  }
}

function statusLabel(row: CmsArticle) {
  if (row.statusStr) {
    return row.statusStr;
  }
  return (
    statusOptions.value.find((item) => item.value === row.status)?.label ||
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
        show-search
        option-filter-prop="label"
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
        <div class="flex gap-2">
          <AccessControl type="code" :codes="['cms:site:publish']">
            <Button :loading="publishingSite" @click="handlePublishSite">
              {{ $t('cms.article.publishSiteAction') }}
            </Button>
          </AccessControl>
          <AccessControl type="code" :codes="['cms:article:add']">
            <Button type="primary" @click="handleCreate">
              {{ $t('cms.article.create') }}
            </Button>
          </AccessControl>
        </div>
      </template>

      <template #cover="{ row }">
        <img
          v-if="row.coverFileId"
          :src="getCmsPublicMediaUrl(row.coverFileId)"
          alt="cover"
          class="mx-auto h-9 w-16 rounded border border-border object-cover"
        />
        <span v-else class="text-xs text-muted-foreground">-</span>
      </template>

      <template #title="{ row }">
        <div class="flex items-center gap-1.5">
          <Tag v-if="row.isTop" color="red">
            {{ $t('cms.article.topBadge') }}
          </Tag>
          <Tag v-if="row.isRecommend" color="blue">
            {{ $t('cms.article.recommendBadge') }}
          </Tag>
          <span class="truncate font-medium">{{ row.title }}</span>
        </div>
      </template>

      <template #tags="{ row }">
        <div class="flex flex-wrap gap-1">
          <Tag
            v-for="tag in row.tags || []"
            :key="tag.id"
            :color="tag.tagColor || 'blue'"
          >
            {{ tag.tagName }}
          </Tag>
          <span
            v-if="!row.tags || row.tags.length === 0"
            class="text-xs text-muted-foreground"
          >
            -
          </span>
        </div>
      </template>

      <template #status="{ row }">
        <Tooltip
          v-if="row.status === 'REJECTED' && row.reviewComment"
          :title="`${$t('cms.article.reviewComment')}: ${row.reviewComment}`"
        >
          <Tag :color="statusColor(row.status)">
            {{ statusLabel(row) }}
          </Tag>
        </Tooltip>
        <Tag v-else :color="statusColor(row.status)">
          {{ statusLabel(row) }}
        </Tag>
      </template>

      <template #action="{ row }">
        <AccessControl type="code" :codes="['cms:article:preview']">
          <Button type="link" size="small" @click="handlePreview(row)">
            {{ $t('cms.article.previewPage') }}
          </Button>
        </AccessControl>
        <Button
          v-if="row.status === 'PUBLISHED' && row.staticUrl"
          type="link"
          size="small"
          @click="handleOpenStaticPage(row)"
        >
          {{ $t('cms.article.openStaticPage') }}
        </Button>
        <AccessControl type="code" :codes="['cms:article:edit']">
          <Button type="link" size="small" @click="handleEdit(row)">
            {{ $t('common.edit') }}
          </Button>
        </AccessControl>
        <AccessControl
          v-if="canSubmitReview(row)"
          type="code"
          :codes="['cms:article:submit']"
        >
          <Button type="link" size="small" @click="handleSubmitReview(row)">
            {{ $t('cms.article.submitReview') }}
          </Button>
        </AccessControl>
        <AccessControl
          v-if="row.status === 'PENDING'"
          type="code"
          :codes="['cms:article:review']"
        >
          <Button type="link" size="small" @click="openReview('approve', row)">
            {{ $t('cms.article.approve') }}
          </Button>
          <Button type="link" size="small" @click="openReview('reject', row)">
            {{ $t('cms.article.reject') }}
          </Button>
        </AccessControl>
        <AccessControl
          v-if="row.status !== 'PUBLISHED'"
          type="code"
          :codes="['cms:article:publish']"
        >
          <Button type="link" size="small" @click="handleDirectPublish(row)">
            {{ $t('cms.article.publishAction') }}
          </Button>
        </AccessControl>
        <AccessControl
          v-if="row.status === 'PUBLISHED'"
          type="code"
          :codes="['cms:article:publish']"
        >
          <Button type="link" size="small" @click="handleOffline(row)">
            {{ $t('cms.article.offlineAction') }}
          </Button>
        </AccessControl>
        <AccessControl
          v-if="canDelete(row)"
          type="code"
          :codes="['cms:article:delete']"
        >
          <Button danger type="link" size="small" @click="handleDelete(row)">
            {{ $t('common.delete') }}
          </Button>
        </AccessControl>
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
