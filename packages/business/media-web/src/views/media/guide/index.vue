<script lang="ts" setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { FullscreenOutlined, ReloadOutlined } from '@ant-design/icons-vue';
import { Alert, Button, Image, Steps, Tag } from 'ant-design-vue';

import { getMediaCascadePlatformList } from '../../../api/media/cascade';
import {
  getMediaChannelList,
  getMediaDeviceList,
} from '../../../api/media/device';
import { getMediaGatewayList } from '../../../api/media/gateway';
import { getMediaScreenList } from '../../../api/media/screen';
import { getMediaServerList } from '../../../api/media/server';
import mediaArchitectureImg from '../../../assets/media-architecture.webp';

defineOptions({ name: 'MediaGuidePage' });

const router = useRouter();
const { hasAccessByCodes } = useAccess();

const loading = ref(false);
const loaded = ref(false);
const previewVisible = ref(false);

const summary = reactive({
  cascadeTotal: 0,
  channelCount: 0,
  deviceCount: 0,
  gatewayTotal: 0,
  healthyServerCount: 0,
  onlineCascadeCount: 0,
  runningGatewayCount: 0,
  screenCount: 0,
  serverTotal: 0,
});

const canViewServer = computed(() => hasAccessByCodes(['media:server:list']));
const canViewGateway = computed(() => hasAccessByCodes(['media:gateway:list']));
const canViewDevice = computed(() => hasAccessByCodes(['media:device:list']));
const canViewChannel = computed(() => hasAccessByCodes(['media:channel:list']));
const canViewScreen = computed(() => hasAccessByCodes(['media:screen:list']));
const canViewCascade = computed(() =>
  hasAccessByCodes(['media:cascade:platform:list']),
);

interface StepItem {
  allowed: boolean;
  description: string;
  key: string;
  path: string;
  stat: string;
  statusColor: string;
  statusText: string;
  title: string;
}

function resolveStepMeta(
  allowed: boolean,
  ready: boolean,
  optional = false,
): { statusColor: string; statusText: string } {
  if (!allowed) {
    return {
      statusColor: 'default',
      statusText: $t('media.guide.statusNoPermission'),
    };
  }
  if (ready) {
    return {
      statusColor: 'success',
      statusText: $t('media.guide.statusReady'),
    };
  }
  return {
    statusColor: optional ? 'blue' : 'warning',
    statusText: optional
      ? $t('media.guide.statusOptional')
      : $t('media.guide.statusPending'),
  };
}

const steps = computed<StepItem[]>(() => [
  {
    allowed: canViewServer.value,
    description: $t('media.guide.stepServerDesc'),
    key: 'server',
    path: '/media/server',
    stat: $t('media.guide.statHealthy', {
      healthy: summary.healthyServerCount,
      total: summary.serverTotal,
    }),
    ...resolveStepMeta(canViewServer.value, summary.healthyServerCount > 0),
    title: $t('media.guide.stepServer'),
  },
  {
    allowed: canViewGateway.value,
    description: $t('media.guide.stepGatewayDesc'),
    key: 'gateway',
    path: '/media/gateway',
    stat: $t('media.guide.statRunning', {
      running: summary.runningGatewayCount,
      total: summary.gatewayTotal,
    }),
    ...resolveStepMeta(
      canViewGateway.value,
      summary.runningGatewayCount > 0,
      true,
    ),
    title: $t('media.guide.stepGateway'),
  },
  {
    allowed: canViewDevice.value,
    description: $t('media.guide.stepDeviceDesc'),
    key: 'device',
    path: '/media/device',
    stat: $t('media.guide.statDevices', {
      channels: summary.channelCount,
      devices: summary.deviceCount,
    }),
    ...resolveStepMeta(canViewDevice.value, summary.deviceCount > 0),
    title: $t('media.guide.stepDevice'),
  },
  {
    allowed: canViewScreen.value,
    description: $t('media.guide.stepScreenDesc'),
    key: 'screen',
    path: '/media/screen',
    stat: $t('media.guide.statScreens', {
      total: summary.screenCount,
    }),
    ...resolveStepMeta(canViewScreen.value, summary.screenCount > 0, true),
    title: $t('media.guide.stepScreen'),
  },
  {
    allowed: canViewCascade.value,
    description: $t('media.guide.stepCascadeDesc'),
    key: 'cascade',
    path: '/media/cascade',
    stat: $t('media.guide.statCascade', {
      online: summary.onlineCascadeCount,
      total: summary.cascadeTotal,
    }),
    ...resolveStepMeta(
      canViewCascade.value,
      summary.onlineCascadeCount > 0,
      true,
    ),
    title: $t('media.guide.stepCascade'),
  },
]);

const currentStep = computed(() => {
  if (!loaded.value) return 0;
  if (canViewServer.value && summary.healthyServerCount === 0) return 0;
  if (canViewDevice.value && summary.deviceCount === 0) return 2;
  if (canViewScreen.value && summary.screenCount === 0) return 3;
  return 4;
});

const archFlows = computed(() => [
  {
    accent: 'is-ingest',
    allowed: canViewGateway.value,
    description: $t('media.guide.archFlowAccessDesc'),
    path: '/media/gateway',
    title: $t('media.guide.archFlowAccessTitle'),
  },
  {
    accent: 'is-schedule',
    allowed: canViewServer.value,
    description: $t('media.guide.archFlowScheduleDesc'),
    path: '/media/server',
    title: $t('media.guide.archFlowScheduleTitle'),
  },
  {
    accent: 'is-play',
    allowed: canViewDevice.value,
    description: $t('media.guide.archFlowPlayDesc'),
    path: '/media/device',
    title: $t('media.guide.archFlowPlayTitle'),
  },
  {
    accent: 'is-cascade',
    allowed: canViewCascade.value,
    description: $t('media.guide.archFlowCascadeDesc'),
    path: '/media/cascade',
    title: $t('media.guide.archFlowCascadeTitle'),
  },
]);

async function loadSummary() {
  loading.value = true;
  try {
    const tasks: Array<Promise<void>> = [];

    if (canViewServer.value) {
      tasks.push(
        getMediaServerList({ pageNumber: 1, pageSize: 100 }).then((rows) => {
          const list = rows ?? [];
          summary.serverTotal = list.length;
          summary.healthyServerCount = list.filter(
            (item) => item.enabled && item.status === 'HEALTHY',
          ).length;
        }),
      );
    }

    if (canViewGateway.value) {
      tasks.push(
        getMediaGatewayList({ pageNumber: 1, pageSize: 100 }).then((rows) => {
          const list = rows ?? [];
          summary.gatewayTotal = list.length;
          summary.runningGatewayCount = list.filter(
            (item) => item.runtimeStatus === 'RUNNING',
          ).length;
        }),
      );
    }

    if (canViewDevice.value) {
      tasks.push(
        getMediaDeviceList({ pageNumber: 1, pageSize: 100 }).then((rows) => {
          summary.deviceCount = (rows ?? []).length;
        }),
      );
    }

    if (canViewChannel.value) {
      tasks.push(
        getMediaChannelList({ pageNumber: 1, pageSize: 200 }).then((rows) => {
          summary.channelCount = (rows ?? []).length;
        }),
      );
    }

    if (canViewScreen.value) {
      tasks.push(
        getMediaScreenList({ pageNumber: 1, pageSize: 100 }).then((rows) => {
          summary.screenCount = (rows ?? []).length;
        }),
      );
    }

    if (canViewCascade.value) {
      tasks.push(
        getMediaCascadePlatformList({ pageNumber: 1, pageSize: 100 }).then(
          (rows) => {
            const list = rows ?? [];
            summary.cascadeTotal = list.length;
            summary.onlineCascadeCount = list.filter(
              (item) => item.onlineStatus === 'ONLINE',
            ).length;
          },
        ),
      );
    }

    await Promise.allSettled(tasks);
  } finally {
    loading.value = false;
    loaded.value = true;
  }
}

function goPath(path: string, allowed: boolean) {
  if (!allowed) return;
  void router.push(path);
}

function handlePreviewVisibleChange(visible: boolean) {
  previewVisible.value = visible;
}

onMounted(() => {
  void loadSummary();
});
</script>

<template>
  <Page>
    <div class="flex flex-col gap-4">
      <section class="media-card media-hero">
        <div>
          <h2 class="media-hero__title">{{ $t('media.guide.title') }}</h2>
          <p class="media-hero__subtitle">{{ $t('media.guide.subtitle') }}</p>
        </div>
        <Button :loading="loading" @click="loadSummary">
          <template #icon><ReloadOutlined /></template>
          {{ $t('media.guide.refresh') }}
        </Button>
      </section>

      <Alert
        v-if="loaded && canViewServer && summary.healthyServerCount === 0"
        :message="$t('media.guide.noHealthyServer')"
        show-icon
        type="warning"
      >
        <template #action>
          <Button
            size="small"
            type="primary"
            @click="goPath('/media/server', canViewServer)"
          >
            {{ $t('media.guide.stepServer') }}
          </Button>
        </template>
      </Alert>

      <section class="media-card flex flex-col gap-4">
        <div class="media-section__header">
          <h3 class="media-section__title">
            {{ $t('media.guide.readinessTitle') }}
          </h3>
        </div>

        <Steps :current="currentStep" size="small">
          <Steps.Step
            v-for="step in steps"
            :key="step.key"
            :class="step.allowed ? 'cursor-pointer' : 'cursor-not-allowed'"
            :description="step.description"
            :title="step.title"
            @click="goPath(step.path, step.allowed)"
          />
        </Steps>

        <div class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div
            v-for="(step, index) in steps"
            :key="step.key"
            class="media-step-card"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="media-step-card__index">{{ index + 1 }}</span>
                <span class="media-step-card__title">{{ step.title }}</span>
              </div>
              <Tag v-if="!step.allowed || loaded" :color="step.statusColor">
                {{ step.statusText }}
              </Tag>
            </div>

            <div class="media-step-card__stat">
              {{
                step.allowed && loaded
                  ? step.stat
                  : step.allowed
                    ? '...'
                    : $t('media.guide.statusNoPermission')
              }}
            </div>

            <p class="media-step-card__desc">{{ step.description }}</p>

            <Button
              class="self-start px-0"
              :disabled="!step.allowed"
              size="small"
              type="link"
              @click="goPath(step.path, step.allowed)"
            >
              {{ $t('media.guide.goConfig') }}
            </Button>
          </div>
        </div>
      </section>

      <section class="media-card flex flex-col gap-3">
        <div class="media-arch__header">
          <div class="media-arch__meta">
            <h3 class="media-section__title">
              {{ $t('media.guide.archTitle') }}
            </h3>
            <div class="media-arch__legends">
              <span class="media-arch__legend">
                <span class="media-arch__line media-arch__line--control"></span>
                {{ $t('media.guide.archLegendControl') }}
              </span>
              <span class="media-arch__legend">
                <span class="media-arch__line media-arch__line--stream"></span>
                {{ $t('media.guide.archLegendStream') }}
              </span>
            </div>
          </div>
          <Button size="small" @click="previewVisible = true">
            <template #icon><FullscreenOutlined /></template>
            {{ $t('media.guide.archZoom') }}
          </Button>
        </div>

        <div class="media-arch__canvas">
          <Image
            :alt="$t('media.guide.archAlt')"
            class="media-arch__image"
            :preview="{
              onVisibleChange: handlePreviewVisibleChange,
              visible: previewVisible,
            }"
            :src="mediaArchitectureImg"
          />
        </div>

        <div class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <button
            v-for="flow in archFlows"
            :key="flow.path"
            class="media-arch__flow"
            :class="[flow.accent, !flow.allowed && 'is-disabled']"
            :disabled="!flow.allowed"
            type="button"
            @click="goPath(flow.path, flow.allowed)"
          >
            <strong class="media-arch__flow-title">{{ flow.title }}</strong>
            <span class="media-arch__flow-desc">{{ flow.description }}</span>
          </button>
        </div>
      </section>
    </div>
  </Page>
</template>

<style scoped>
.media-card {
  padding: 16px 20px;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border));
  border-radius: 12px;
}

.media-hero {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.media-hero__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: hsl(var(--foreground));
}

.media-hero__subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: hsl(var(--muted-foreground));
}

.media-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.media-section__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: hsl(var(--foreground));
}

.media-step-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  background: color-mix(in srgb, hsl(var(--muted)), hsl(var(--card)) 60%);
  border: 1px solid hsl(var(--border));
  border-radius: 10px;
}

.media-step-card__index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  font-size: 12px;
  font-weight: 600;
  color: hsl(var(--primary));
  background: color-mix(in srgb, hsl(var(--primary)), transparent 88%);
  border-radius: 9999px;
}

.media-step-card__title {
  font-size: 13px;
  font-weight: 600;
  color: hsl(var(--foreground));
}

.media-step-card__stat {
  font-size: 13px;
  font-weight: 500;
  color: hsl(var(--foreground));
}

.media-step-card__desc {
  flex: 1;
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: hsl(var(--muted-foreground));
}

.media-arch__header {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}

.media-arch__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.media-arch__legends {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.media-arch__legend {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: 12px;
  color: hsl(var(--muted-foreground));
}

.media-arch__line {
  display: inline-block;
  width: 18px;
  height: 0;
}

.media-arch__line--control {
  border-top: 2px dashed #3b82f6;
}

.media-arch__line--stream {
  border-top: 2px solid #10b981;
}

.media-arch__canvas {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  overflow: hidden;
  background: #f8fafc;
  border: 1px solid rgb(148 163 184 / 24%);
  border-radius: 10px;
}

.media-arch__canvas :deep(.ant-image) {
  display: flex;
  justify-content: center;
  width: 100%;
}

.media-arch__canvas :deep(.media-arch__image) {
  width: 100%;
  max-height: 620px;
  cursor: zoom-in;
  object-fit: contain;
  border-radius: 6px;
}

.media-arch__flow {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  text-align: left;
  cursor: pointer;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border));
  border-left-width: 3px;
  border-radius: 8px;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease;
}

.media-arch__flow:hover:not(:disabled) {
  background: color-mix(in srgb, hsl(var(--primary)), hsl(var(--card)) 94%);
}

.media-arch__flow.is-disabled {
  cursor: not-allowed;
  opacity: 0.65;
}

.media-arch__flow.is-ingest {
  border-left-color: #3b82f6;
}

.media-arch__flow.is-schedule {
  border-left-color: #6366f1;
}

.media-arch__flow.is-play {
  border-left-color: #10b981;
}

.media-arch__flow.is-cascade {
  border-left-color: #f59e0b;
}

.media-arch__flow-title {
  font-size: 13px;
  font-weight: 600;
  color: hsl(var(--foreground));
}

.media-arch__flow-desc {
  font-size: 12px;
  line-height: 1.45;
  color: hsl(var(--muted-foreground));
}
</style>
