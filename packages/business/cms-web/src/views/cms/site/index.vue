<script lang="ts" setup>
import type { FormInstance } from 'ant-design-vue';

import type { CmsSite, CmsSiteStats } from '../../../api/cms/site';
import type {
  CmsTemplatePublishRecord,
  CmsThemeSummary,
} from '../../../api/cms/template';

import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';

import { AccessControl } from '@vben/access';
import { Page } from '@vben/common-ui';
import { $t } from '@vben/locales';

import {
  Button,
  Card,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  message,
  Row,
  Select,
  Switch,
  Table,
  Tag,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import {
  getCmsSite,
  getCmsSiteStats,
  publishCmsSite,
  updateCmsSite,
} from '../../../api/cms/site';
import {
  getTemplatePublishHistory,
  getTemplateThemes,
} from '../../../api/cms/template';
import {
  getCmsPublicMediaUrl,
  uploadCmsFileApi,
} from '../../../api/cms/upload';

defineOptions({ name: 'CmsSitePage' });

const router = useRouter();
const formRef = ref<FormInstance>();
const loading = ref(false);
const saving = ref(false);
const publishing = ref(false);
const logoUploading = ref(false);
const faviconUploading = ref(false);
const logoInputRef = ref<HTMLInputElement | null>(null);
const faviconInputRef = ref<HTMLInputElement | null>(null);

const stats = ref<CmsSiteStats | null>(null);
const themes = ref<CmsThemeSummary[]>([]);
const historyRecords = ref<CmsTemplatePublishRecord[]>([]);
const historyLoading = ref(false);

const themeOptions = computed(() =>
  themes.value.map((item) => ({
    label: `${item.name} (${item.code})${item.active ? ` - ${$t('cms.template.themeActiveBadge')}` : ''}`,
    value: item.code,
  })),
);

const model = reactive({
  activeTheme: 'default',
  autoPublishSiteOnApprove: true,
  copyright: '',
  faviconFileId: '',
  footerLinksJson: '',
  heroCtaText: '',
  heroCtaUrl: '',
  heroSubtitle: '',
  heroTitle: '',
  icpNumber: '',
  logoFileId: '',
  pageSize: 6,
  remark: '',
  seoDescription: '',
  seoKeywords: '',
  siteName: '',
  siteSubtitle: '',
  siteUrl: '',
  status: 1,
  themeColor: '#2563eb',
});

const logoPreviewUrl = computed(() =>
  model.logoFileId ? getCmsPublicMediaUrl(model.logoFileId) : '',
);
const faviconPreviewUrl = computed(() =>
  model.faviconFileId ? getCmsPublicMediaUrl(model.faviconFileId) : '',
);

const historyColumns = computed(() => [
  {
    dataIndex: 'publishName',
    key: 'publishName',
    title: $t('cms.template.publishName'),
    width: 210,
  },
  {
    dataIndex: 'publishMode',
    key: 'publishMode',
    title: $t('cms.template.publishMode'),
    width: 130,
  },
  {
    dataIndex: 'themeCode',
    key: 'themeCode',
    title: $t('cms.template.themeCodeHeader'),
    width: 120,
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
    width: 90,
  },
  {
    dataIndex: 'categoryCount',
    key: 'categoryCount',
    title: $t('cms.template.categoryCount'),
    width: 90,
  },
  {
    dataIndex: 'fileCount',
    key: 'fileCount',
    title: $t('cms.template.fileCount'),
    width: 90,
  },
  {
    dataIndex: 'durationMs',
    key: 'durationMs',
    title: $t('cms.template.durationMs'),
    width: 90,
  },
  {
    dataIndex: 'createTime',
    key: 'createTime',
    title: $t('cms.template.publishTime'),
    width: 180,
  },
  {
    dataIndex: 'action',
    key: 'action',
    title: $t('cms.common.action'),
    width: 180,
    fixed: 'right' as const,
  },
]);

function applySiteData(site: CmsSite) {
  model.activeTheme = site.activeTheme || 'default';
  model.siteName = site.siteName || '';
  model.siteSubtitle = site.siteSubtitle || '';
  model.siteUrl = site.siteUrl || '';
  model.logoFileId = site.logoFileId || '';
  model.faviconFileId = site.faviconFileId || '';
  model.seoKeywords = site.seoKeywords || '';
  model.seoDescription = site.seoDescription || '';
  model.copyright = site.copyright || '';
  model.icpNumber = site.icpNumber || '';
  model.themeColor = site.themeColor || '#2563eb';
  model.pageSize = site.pageSize ?? 6;
  model.heroTitle = site.heroTitle || '';
  model.heroSubtitle = site.heroSubtitle || '';
  model.heroCtaText = site.heroCtaText || '';
  model.heroCtaUrl = site.heroCtaUrl || '';
  model.footerLinksJson = site.footerLinksJson || '';
  model.autoPublishSiteOnApprove = site.autoPublishSiteOnApprove ?? true;
  model.status = site.status ?? 1;
  model.remark = site.remark || '';
}

async function loadAll() {
  loading.value = true;
  historyLoading.value = true;
  try {
    const [site, siteStats, history, themeList] = await Promise.all([
      getCmsSite(),
      getCmsSiteStats(),
      getTemplatePublishHistory({ pageNumber: 1, pageSize: 8 }),
      getTemplateThemes().catch(() => [] as CmsThemeSummary[]),
    ]);
    applySiteData(site);
    stats.value = siteStats;
    historyRecords.value = history.records;
    themes.value = themeList;
  } finally {
    loading.value = false;
    historyLoading.value = false;
  }
}

async function handleSave() {
  try {
    await formRef.value?.validate();
    if (model.footerLinksJson?.trim()) {
      try {
        JSON.parse(model.footerLinksJson);
      } catch {
        message.error($t('cms.site.footerLinksInvalidJson'));
        return;
      }
    }
    saving.value = true;
    const saved = await updateCmsSite({
      activeTheme: model.activeTheme,
      autoPublishSiteOnApprove: model.autoPublishSiteOnApprove,
      copyright: model.copyright,
      faviconFileId: model.faviconFileId,
      footerLinksJson: model.footerLinksJson,
      heroCtaText: model.heroCtaText,
      heroCtaUrl: model.heroCtaUrl,
      heroSubtitle: model.heroSubtitle,
      heroTitle: model.heroTitle,
      icpNumber: model.icpNumber,
      logoFileId: model.logoFileId,
      pageSize: model.pageSize,
      remark: model.remark,
      seoDescription: model.seoDescription,
      seoKeywords: model.seoKeywords,
      siteName: model.siteName,
      siteSubtitle: model.siteSubtitle,
      siteUrl: model.siteUrl,
      status: model.status,
      themeColor: model.themeColor,
    });
    applySiteData(saved);
    message.success($t('cms.site.saveSuccess'));
  } catch (error) {
    console.error(error);
  } finally {
    saving.value = false;
  }
}

async function handlePublishSite() {
  publishing.value = true;
  try {
    const result = await publishCmsSite();
    message.success(
      `${$t('cms.site.publishSuccess')}（${result.articleCount ?? 0} 篇文章 / ${result.fileCount} 个文件）`,
    );
    await loadAll();
  } catch (error) {
    console.error(error);
    message.error($t('cms.site.publishFailed'));
  } finally {
    publishing.value = false;
  }
}

async function handleAssetUpload(
  event: Event,
  targetField: 'faviconFileId' | 'logoFileId',
) {
  const files = (event.target as HTMLInputElement).files;
  if (!files?.length) return;
  const file = files[0] as File;

  const loadingRef =
    targetField === 'logoFileId' ? logoUploading : faviconUploading;
  try {
    loadingRef.value = true;
    const uploaded = await uploadCmsFileApi(file, {
      bizId: 'cms_site_default',
      tenantId: '1',
    });
    model[targetField] = uploaded.id || '';
  } finally {
    loadingRef.value = false;
    (event.target as HTMLInputElement).value = '';
  }
}

function openExternal(url?: null | string) {
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

function goTemplates() {
  void router.push('/cms/template');
}

function formatDateTime(value?: null | string) {
  if (!value) return '-';
  return dayjs(value).isValid()
    ? dayjs(value).format('YYYY-MM-DD HH:mm:ss')
    : value;
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <Page auto-content-height>
    <div class="flex flex-col gap-4">
      <!-- 顶部概览与一键发布 -->
      <Card :loading="loading" :title="$t('cms.site.overviewTitle')">
        <template #extra>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="stats?.latestIndexRelativeUrl"
              @click="openExternal(stats.latestIndexRelativeUrl)"
            >
              {{ $t('cms.site.openSite') }}
            </Button>
            <Button
              v-if="stats?.latestZipRelativeUrl"
              @click="openExternal(stats.latestZipRelativeUrl)"
            >
              {{ $t('cms.site.downloadZip') }}
            </Button>
            <Button @click="goTemplates">
              {{ $t('cms.site.goTemplates') }}
            </Button>
            <AccessControl type="code" :codes="['cms:site:publish']">
              <Button
                type="primary"
                :loading="publishing"
                @click="handlePublishSite"
              >
                {{ $t('cms.site.publish') }}
              </Button>
            </AccessControl>
          </div>
        </template>

        <div class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <div class="rounded-lg border border-border bg-muted/30 p-3">
            <div class="text-xs text-muted-foreground">
              {{ $t('cms.site.publishedArticles') }}
            </div>
            <div class="mt-1 text-2xl font-bold text-primary">
              {{ stats?.publishedArticleCount ?? 0 }}
            </div>
          </div>
          <div class="rounded-lg border border-border bg-muted/30 p-3">
            <div class="text-xs text-muted-foreground">
              {{ $t('cms.site.pendingArticles') }}
            </div>
            <div class="mt-1 text-2xl font-bold text-amber-500">
              {{ stats?.pendingArticleCount ?? 0 }}
            </div>
          </div>
          <div class="rounded-lg border border-border bg-muted/30 p-3">
            <div class="text-xs text-muted-foreground">
              {{ $t('cms.site.draftArticles') }}
            </div>
            <div class="mt-1 text-2xl font-bold">
              {{
                (stats?.draftArticleCount ?? 0) +
                (stats?.rejectedArticleCount ?? 0) +
                (stats?.offlineArticleCount ?? 0)
              }}
            </div>
          </div>
          <div class="rounded-lg border border-border bg-muted/30 p-3">
            <div class="text-xs text-muted-foreground">
              {{ $t('cms.site.enabledCategories') }}
            </div>
            <div class="mt-1 text-2xl font-bold">
              {{ stats?.categoryCount ?? 0 }}
            </div>
          </div>
          <div class="rounded-lg border border-border bg-muted/30 p-3">
            <div class="text-xs text-muted-foreground">
              {{ $t('cms.site.tagCount') }}
            </div>
            <div class="mt-1 text-2xl font-bold">
              {{ stats?.tagCount ?? 0 }}
            </div>
          </div>
          <div class="rounded-lg border border-border bg-muted/30 p-3">
            <div class="text-xs text-muted-foreground">
              {{ $t('cms.site.attachmentCount') }}
            </div>
            <div class="mt-1 text-2xl font-bold">
              {{ stats?.attachmentCount ?? 0 }}
            </div>
          </div>
        </div>

        <div
          class="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground"
        >
          <span>{{ $t('cms.site.latestBuild') }}:</span>
          <template v-if="stats?.latestPublishName">
            <Tag
              :color="
                stats.latestPublishStatus === 'SUCCESS' ? 'success' : 'error'
              "
            >
              {{ stats.latestPublishName }}
            </Tag>
            <span>{{ formatDateTime(stats.latestPublishTime) }}</span>
            <span>{{ stats.latestFileCount ?? 0 }} files</span>
          </template>
          <span v-else>{{ $t('cms.site.neverPublished') }}</span>
        </div>
      </Card>

      <!-- 站点设置表单 -->
      <Card :loading="loading" :title="$t('cms.site.basicSection')">
        <template #extra>
          <AccessControl type="code" :codes="['cms:site:edit']">
            <Button type="primary" :loading="saving" @click="handleSave">
              {{ $t('cms.site.save') }}
            </Button>
          </AccessControl>
        </template>

        <Form ref="formRef" :model="model" layout="vertical">
          <Row :gutter="16">
            <Col :xs="24" :md="12">
              <Form.Item
                :label="$t('cms.site.siteName')"
                name="siteName"
                :rules="[
                  {
                    required: true,
                    message: $t('cms.site.siteNamePlaceholder'),
                  },
                ]"
              >
                <Input
                  v-model:value="model.siteName"
                  :placeholder="$t('cms.site.siteNamePlaceholder')"
                />
              </Form.Item>
            </Col>
            <Col :xs="24" :md="12">
              <Form.Item
                :label="$t('cms.site.siteSubtitle')"
                name="siteSubtitle"
              >
                <Input v-model:value="model.siteSubtitle" />
              </Form.Item>
            </Col>
            <Col :xs="24" :md="12">
              <Form.Item :label="$t('cms.site.siteUrl')" name="siteUrl">
                <Input
                  v-model:value="model.siteUrl"
                  :placeholder="$t('cms.site.siteUrlPlaceholder')"
                />
              </Form.Item>
            </Col>
            <Col :xs="12" :md="4">
              <Form.Item :label="$t('cms.site.activeTheme')" name="activeTheme">
                <Select
                  v-model:value="model.activeTheme"
                  :options="themeOptions"
                  :placeholder="$t('cms.site.activeThemePlaceholder')"
                />
              </Form.Item>
            </Col>
            <Col :xs="12" :md="4">
              <Form.Item :label="$t('cms.site.themeColor')" name="themeColor">
                <div class="flex items-center gap-2">
                  <input
                    v-model="model.themeColor"
                    type="color"
                    class="h-8 w-12 cursor-pointer rounded border border-border bg-transparent p-0.5"
                  />
                  <Input v-model:value="model.themeColor" />
                </div>
              </Form.Item>
            </Col>
            <Col :xs="12" :md="4">
              <Form.Item :label="$t('cms.site.pageSize')" name="pageSize">
                <InputNumber
                  v-model:value="model.pageSize"
                  class="w-full"
                  :max="50"
                  :min="1"
                />
              </Form.Item>
            </Col>

            <Col :xs="24" :md="12">
              <Form.Item :label="$t('cms.site.logoFileId')" name="logoFileId">
                <div class="flex items-center gap-2">
                  <Input v-model:value="model.logoFileId" />
                  <input
                    ref="logoInputRef"
                    type="file"
                    accept="image/*"
                    class="hidden"
                    @change="(e) => handleAssetUpload(e, 'logoFileId')"
                  />
                  <Button
                    :loading="logoUploading"
                    @click="logoInputRef?.click()"
                  >
                    {{ $t('cms.site.uploadLogo') }}
                  </Button>
                  <Button
                    v-if="model.logoFileId"
                    @click="model.logoFileId = ''"
                  >
                    {{ $t('cms.site.clearAsset') }}
                  </Button>
                </div>
                <img
                  v-if="logoPreviewUrl"
                  :src="logoPreviewUrl"
                  alt="logo"
                  class="mt-2 h-10 rounded border border-border bg-muted/20 p-1"
                />
              </Form.Item>
            </Col>

            <Col :xs="24" :md="12">
              <Form.Item
                :label="$t('cms.site.faviconFileId')"
                name="faviconFileId"
              >
                <div class="flex items-center gap-2">
                  <Input v-model:value="model.faviconFileId" />
                  <input
                    ref="faviconInputRef"
                    type="file"
                    accept="image/*"
                    class="hidden"
                    @change="(e) => handleAssetUpload(e, 'faviconFileId')"
                  />
                  <Button
                    :loading="faviconUploading"
                    @click="faviconInputRef?.click()"
                  >
                    {{ $t('cms.site.uploadFavicon') }}
                  </Button>
                  <Button
                    v-if="model.faviconFileId"
                    @click="model.faviconFileId = ''"
                  >
                    {{ $t('cms.site.clearAsset') }}
                  </Button>
                </div>
                <img
                  v-if="faviconPreviewUrl"
                  :src="faviconPreviewUrl"
                  alt="favicon"
                  class="mt-2 h-10 w-10 rounded border border-border bg-muted/20 p-1"
                />
              </Form.Item>
            </Col>

            <Col :span="24">
              <Form.Item
                :label="$t('cms.site.autoPublishOnApprove')"
                name="autoPublishSiteOnApprove"
              >
                <Switch v-model:checked="model.autoPublishSiteOnApprove" />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientation="left">{{ $t('cms.site.heroSection') }}</Divider>
          <Row :gutter="16">
            <Col :xs="24" :md="12">
              <Form.Item :label="$t('cms.site.heroTitle')" name="heroTitle">
                <Input v-model:value="model.heroTitle" />
              </Form.Item>
            </Col>
            <Col :xs="24" :md="6">
              <Form.Item :label="$t('cms.site.heroCtaText')" name="heroCtaText">
                <Input v-model:value="model.heroCtaText" />
              </Form.Item>
            </Col>
            <Col :xs="24" :md="6">
              <Form.Item :label="$t('cms.site.heroCtaUrl')" name="heroCtaUrl">
                <Input v-model:value="model.heroCtaUrl" />
              </Form.Item>
            </Col>
            <Col :span="24">
              <Form.Item
                :label="$t('cms.site.heroSubtitle')"
                name="heroSubtitle"
              >
                <Input.TextArea v-model:value="model.heroSubtitle" :rows="2" />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientation="left">{{ $t('cms.site.seoSection') }}</Divider>
          <Row :gutter="16">
            <Col :xs="24" :md="12">
              <Form.Item :label="$t('cms.site.seoKeywords')" name="seoKeywords">
                <Input v-model:value="model.seoKeywords" />
              </Form.Item>
            </Col>
            <Col :xs="24" :md="12">
              <Form.Item :label="$t('cms.site.icpNumber')" name="icpNumber">
                <Input v-model:value="model.icpNumber" />
              </Form.Item>
            </Col>
            <Col :xs="24" :md="12">
              <Form.Item :label="$t('cms.site.copyright')" name="copyright">
                <Input v-model:value="model.copyright" />
              </Form.Item>
            </Col>
            <Col :xs="24" :md="12">
              <Form.Item
                :label="$t('cms.site.seoDescription')"
                name="seoDescription"
              >
                <Input.TextArea
                  v-model:value="model.seoDescription"
                  :rows="2"
                />
              </Form.Item>
            </Col>
            <Col :span="24">
              <Form.Item
                :label="$t('cms.site.footerLinksJson')"
                name="footerLinksJson"
              >
                <Input.TextArea
                  v-model:value="model.footerLinksJson"
                  :rows="4"
                  class="font-mono text-xs"
                />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Card>

      <!-- 发布记录 -->
      <Card :title="$t('cms.site.historySection')">
        <Table
          row-key="id"
          size="small"
          :columns="historyColumns"
          :data-source="historyRecords"
          :loading="historyLoading"
          :pagination="false"
          :scroll="{ x: 1050 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'themeCode'">
              <Tag v-if="record.themeCode" color="cyan">
                {{ record.themeCode }}
              </Tag>
              <span v-else>-</span>
            </template>
            <template v-else-if="column.key === 'status'">
              <Tag :color="record.status === 'SUCCESS' ? 'success' : 'error'">
                {{
                  record.status === 'SUCCESS'
                    ? $t('cms.template.status.success')
                    : $t('cms.template.status.failed')
                }}
              </Tag>
            </template>
            <template v-else-if="column.key === 'durationMs'">
              {{ record.durationMs != null ? `${record.durationMs} ms` : '-' }}
            </template>
            <template v-else-if="column.key === 'createTime'">
              {{ formatDateTime(record.createTime) }}
            </template>
            <template v-else-if="column.key === 'action'">
              <div class="flex gap-2">
                <Button
                  v-if="record.indexRelativeUrl"
                  size="small"
                  type="link"
                  @click="openExternal(record.indexRelativeUrl)"
                >
                  {{ $t('cms.template.indexPage') }}
                </Button>
                <Button
                  v-if="record.zipRelativeUrl"
                  size="small"
                  type="link"
                  @click="openExternal(record.zipRelativeUrl)"
                >
                  ZIP
                </Button>
              </div>
            </template>
          </template>
        </Table>
      </Card>
    </div>
  </Page>
</template>
