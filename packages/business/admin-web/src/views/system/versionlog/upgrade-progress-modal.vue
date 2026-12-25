<script setup lang="ts">
import type {
  ActiveUpgradeSession,
  UpgradeJobStatus,
} from '../../../api/devops/upgrade';

import { computed, onBeforeUnmount, ref } from 'vue';

import { IconifyIcon } from '@vben/icons';
import { $t } from '@vben/locales';

import { Alert, Button, Modal, Progress, Steps, Tag } from 'ant-design-vue';

import {
  clearActiveUpgradeSession,
  getUpgradeJobStatusSilent,
} from '../../../api/devops/upgrade';

const emit = defineEmits<{
  (e: 'completed', status: UpgradeJobStatus): void;
}>();

const POLL_INTERVAL_MS = 2500;
const MAX_POLL_DURATION_MS = 6 * 60 * 1000;
const RELOAD_COUNTDOWN_SECONDS = 5;

const visible = ref(false);
const session = ref<ActiveUpgradeSession | null>(null);
const status = ref<null | UpgradeJobStatus>(null);
const isFinished = ref(false);
const isSuccess = ref(false);
const isRolledBack = ref(false);
const isTimedOut = ref(false);
const pollFatalError = ref('');
const reconnecting = ref(false);
const reconnectAttempts = ref(0);
const elapsedSeconds = ref(0);
const displayPercent = ref(10);
const reloadCountdown = ref(0);
const autoReloadCancelled = ref(false);
const lastActiveStepIndex = ref(0);

let pollTimer: null | number = null;
let elapsedTimer: null | number = null;
let reloadTimer: null | number = null;
let pollSessionId = 0;
let startedAtMs = 0;
let beforeUnloadAttached = false;

const steps = computed(() => [
  {
    description: $t('system.versionlog.upgrade.stepPrepareDesc'),
    title: $t('system.versionlog.upgrade.stepPrepare'),
  },
  {
    description: $t('system.versionlog.upgrade.stepVerifyDesc'),
    title: $t('system.versionlog.upgrade.stepVerify'),
  },
  {
    description: $t('system.versionlog.upgrade.stepLoadDesc'),
    title: $t('system.versionlog.upgrade.stepLoad'),
  },
  {
    description: $t('system.versionlog.upgrade.stepComposeDesc'),
    title: $t('system.versionlog.upgrade.stepCompose'),
  },
  {
    description: $t('system.versionlog.upgrade.stepRecreateDesc'),
    title: $t('system.versionlog.upgrade.stepRecreate'),
  },
  {
    description: $t('system.versionlog.upgrade.stepHealthyDesc'),
    title: $t('system.versionlog.upgrade.stepHealthy'),
  },
]);

function mapPhaseToStepIndex(phase?: string): number {
  switch (phase) {
    case 'LOADING_IMAGES': {
      return 2;
    }
    case 'PREPARING_BACKUP':
    case 'QUEUED':
    case 'STAGED': {
      return 0;
    }
    case 'RECREATING_CONTAINERS': {
      return 4;
    }
    case 'SUCCEEDED':
    case 'WAITING_HEALTHY': {
      return 5;
    }
    case 'UPDATING_COMPOSE': {
      return 3;
    }
    case 'VERIFYING_PACKAGE': {
      return 1;
    }
    default: {
      return lastActiveStepIndex.value;
    }
  }
}

const currentStepIndex = computed(() => {
  if (isSuccess.value) return 5;
  if (
    isRolledBack.value ||
    (isFinished.value && !isSuccess.value) ||
    status.value?.phase === 'ROLLING_BACK'
  ) {
    return lastActiveStepIndex.value;
  }
  return mapPhaseToStepIndex(status.value?.phase);
});

const stepStatus = computed<'error' | 'finish' | 'process'>(() => {
  if (isSuccess.value) return 'finish';
  if (isFinished.value || status.value?.phase === 'ROLLING_BACK') {
    return 'error';
  }
  return 'process';
});

const progressBarStatus = computed<'active' | 'exception' | 'success'>(() => {
  if (isSuccess.value) return 'success';
  if (isFinished.value) return 'exception';
  return 'active';
});

const sourceVersionText = computed(
  () => status.value?.sourceVersion || session.value?.sourceVersion || '-',
);
const targetVersionText = computed(
  () => status.value?.targetVersion || session.value?.targetVersion || '-',
);
const preBackupFileText = computed(
  () =>
    status.value?.preBackupFileName || session.value?.preBackupFileName || '',
);

const bannerMessage = computed(() => {
  if (reconnecting.value && !isFinished.value) {
    return $t('system.versionlog.upgrade.reconnectingMessage', {
      seconds: elapsedSeconds.value,
    });
  }
  if (
    !isFinished.value &&
    status.value?.finished &&
    status.value?.succeeded &&
    !status.value?.versionMatched
  ) {
    return $t('system.versionlog.upgrade.waitingVersionMatch', {
      running: status.value.runningVersion || '-',
      seconds: elapsedSeconds.value,
      target: targetVersionText.value,
    });
  }
  return status.value?.message || '';
});

const errorSummaryText = computed(() => {
  if (pollFatalError.value) return pollFatalError.value;
  return status.value?.errorSummary || '';
});

function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (visible.value && !isFinished.value) {
    event.preventDefault();
    event.returnValue = $t('system.versionlog.upgrade.leaveGuard');
  }
}

function attachBeforeUnload() {
  if (!beforeUnloadAttached) {
    window.addEventListener('beforeunload', handleBeforeUnload);
    beforeUnloadAttached = true;
  }
}

function detachBeforeUnload() {
  if (beforeUnloadAttached) {
    window.removeEventListener('beforeunload', handleBeforeUnload);
    beforeUnloadAttached = false;
  }
}

function clearTimers() {
  if (pollTimer !== null) {
    window.clearTimeout(pollTimer);
    pollTimer = null;
  }
  if (elapsedTimer !== null) {
    window.clearInterval(elapsedTimer);
    elapsedTimer = null;
  }
  if (reloadTimer !== null) {
    window.clearInterval(reloadTimer);
    reloadTimer = null;
  }
}

function stopPolling() {
  if (pollTimer !== null) {
    window.clearTimeout(pollTimer);
    pollTimer = null;
  }
  if (elapsedTimer !== null) {
    window.clearInterval(elapsedTimer);
    elapsedTimer = null;
  }
  detachBeforeUnload();
}

function isTransientReconnectError(error: any): boolean {
  if (!error) return true;
  if (!error.response) {
    // Network disconnect, container restart, ECONNABORTED timeout, CORS blip
    return typeof error.code !== 'number';
  }
  const httpStatus = error.response.status;
  return (
    httpStatus === 408 ||
    httpStatus === 502 ||
    httpStatus === 503 ||
    httpStatus === 504
  );
}

function startReloadCountdown() {
  autoReloadCancelled.value = false;
  reloadCountdown.value = RELOAD_COUNTDOWN_SECONDS;
  if (reloadTimer !== null) {
    window.clearInterval(reloadTimer);
  }
  reloadTimer = window.setInterval(() => {
    if (autoReloadCancelled.value) {
      if (reloadTimer !== null) {
        window.clearInterval(reloadTimer);
        reloadTimer = null;
      }
      return;
    }
    reloadCountdown.value -= 1;
    if (reloadCountdown.value <= 0) {
      if (reloadTimer !== null) {
        window.clearInterval(reloadTimer);
        reloadTimer = null;
      }
      reloadNow();
    }
  }, 1000);
}

function cancelAutoReload() {
  autoReloadCancelled.value = true;
  reloadCountdown.value = 0;
  if (reloadTimer !== null) {
    window.clearInterval(reloadTimer);
    reloadTimer = null;
  }
}

function reloadNow() {
  detachBeforeUnload();
  clearTimers();
  window.location.reload();
}

function scheduleNextPoll(runId: number) {
  if (runId !== pollSessionId || isFinished.value) return;
  if (Date.now() - startedAtMs >= MAX_POLL_DURATION_MS) {
    handleTimeout();
    return;
  }
  pollTimer = window.setTimeout(() => {
    void pollOnce(runId);
  }, POLL_INTERVAL_MS);
}

function handleTimeout() {
  stopPolling();
  clearActiveUpgradeSession();
  isFinished.value = true;
  isSuccess.value = false;
  isRolledBack.value = false;
  isTimedOut.value = true;
  reconnecting.value = false;
}

async function pollOnce(runId: number) {
  if (runId !== pollSessionId || !session.value || isFinished.value) return;
  if (Date.now() - startedAtMs >= MAX_POLL_DURATION_MS) {
    handleTimeout();
    return;
  }

  try {
    const data = await getUpgradeJobStatusSilent(
      session.value.jobId,
      session.value.pollToken,
    );
    if (runId !== pollSessionId) return;

    reconnecting.value = false;
    status.value = data;

    if (
      data.phase !== 'FAILED' &&
      data.phase !== 'ROLLED_BACK' &&
      data.phase !== 'ROLLING_BACK'
    ) {
      lastActiveStepIndex.value = mapPhaseToStepIndex(data.phase);
    }

    const reportedPercent = Number.isFinite(data.progressPercent)
      ? Math.max(0, Math.min(100, data.progressPercent))
      : displayPercent.value;

    if (data.finished && data.succeeded && data.versionMatched) {
      displayPercent.value = 100;
      isFinished.value = true;
      isSuccess.value = true;
      isRolledBack.value = false;
      stopPolling();
      clearActiveUpgradeSession();
      emit('completed', data);
      startReloadCountdown();
      return;
    }

    if (data.finished && (data.rolledBack || !data.succeeded)) {
      displayPercent.value = 100;
      isFinished.value = true;
      isSuccess.value = false;
      isRolledBack.value = Boolean(data.rolledBack);
      stopPolling();
      clearActiveUpgradeSession();
      emit('completed', data);
      return;
    }

    // Still running (or waiting for Nginx to switch to new backend version)
    displayPercent.value = Math.max(
      displayPercent.value,
      data.finished && data.succeeded && !data.versionMatched
        ? 92
        : reportedPercent,
    );
    scheduleNextPoll(runId);
  } catch (error: any) {
    if (runId !== pollSessionId) return;

    if (isTransientReconnectError(error)) {
      reconnecting.value = true;
      reconnectAttempts.value += 1;
      displayPercent.value = Math.max(displayPercent.value, 82);
      if (lastActiveStepIndex.value < 4) {
        lastActiveStepIndex.value = 4;
      }
      scheduleNextPoll(runId);
      return;
    }

    // Non-transient error (e.g. 401/403 invalid token or 404 job missing)
    stopPolling();
    clearActiveUpgradeSession();
    isFinished.value = true;
    isSuccess.value = false;
    isRolledBack.value = false;
    reconnecting.value = false;
    pollFatalError.value =
      error?.response?.data?.message ||
      error?.message ||
      $t('system.versionlog.upgrade.authPollError');
  }
}

function open(newSession: ActiveUpgradeSession) {
  clearTimers();
  pollSessionId += 1;
  const runId = pollSessionId;

  session.value = newSession;
  status.value = null;
  isFinished.value = false;
  isSuccess.value = false;
  isRolledBack.value = false;
  isTimedOut.value = false;
  pollFatalError.value = '';
  reconnecting.value = false;
  reconnectAttempts.value = 0;
  reloadCountdown.value = 0;
  autoReloadCancelled.value = false;
  lastActiveStepIndex.value = 0;
  displayPercent.value = 18;

  startedAtMs = newSession.startedAt || Date.now();
  elapsedSeconds.value = Math.max(
    0,
    Math.floor((Date.now() - startedAtMs) / 1000),
  );

  visible.value = true;
  attachBeforeUnload();

  elapsedTimer = window.setInterval(() => {
    if (!isFinished.value) {
      elapsedSeconds.value = Math.max(
        0,
        Math.floor((Date.now() - startedAtMs) / 1000),
      );
    }
  }, 1000);

  void pollOnce(runId);
}

function handleClose() {
  if (!isFinished.value) return;
  cancelAutoReload();
  clearTimers();
  detachBeforeUnload();
  visible.value = false;
}

onBeforeUnmount(() => {
  pollSessionId += 1;
  clearTimers();
  detachBeforeUnload();
});

defineExpose({ open });
</script>

<template>
  <Modal
    :open="visible"
    :width="720"
    :centered="true"
    :closable="isFinished"
    :keyboard="false"
    :mask-closable="false"
    :footer="null"
    destroy-on-close
    @cancel="handleClose"
  >
    <template #title>
      <div class="flex items-center gap-2.5 pr-6">
        <span
          class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
          :class="
            isSuccess
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : isFinished
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                : 'bg-primary/15 text-primary'
          "
        >
          <IconifyIcon
            :icon="
              isSuccess
                ? 'lucide:circle-check'
                : isFinished
                  ? 'lucide:circle-x'
                  : 'lucide:loader-circle'
            "
            class="text-lg"
            :class="{ 'animate-spin': !isFinished }"
          />
        </span>
        <div class="min-w-0">
          <div class="text-sm font-semibold leading-tight">
            {{ $t('system.versionlog.upgrade.modalTitle') }}
          </div>
          <div class="text-muted-foreground mt-0.5 text-xs font-normal">
            {{ $t('system.versionlog.upgrade.modalSubtitle') }}
          </div>
        </div>
      </div>
    </template>

    <div class="flex flex-col gap-4 pt-2">
      <!-- 版本与快照元信息条 -->
      <div
        class="border-border bg-muted/30 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
      >
        <div class="flex flex-wrap items-center gap-2">
          <Tag color="blue" class="!m-0 font-mono">
            {{
              $t('system.versionlog.upgrade.versionTransition', {
                source: sourceVersionText,
                target: targetVersionText,
              })
            }}
          </Tag>
          <Tag
            v-if="session?.backupReused !== undefined"
            :color="session.backupReused ? 'cyan' : 'geekblue'"
            class="!m-0"
          >
            {{
              session.backupReused
                ? $t('system.versionlog.upgrade.backupReusedTag')
                : $t('system.versionlog.upgrade.backupCreatedTag')
            }}
          </Tag>
          <span
            v-if="preBackupFileText"
            class="text-muted-foreground inline-flex items-center gap-1 font-mono"
          >
            <IconifyIcon icon="lucide:database" class="text-xs" />
            {{
              $t('system.versionlog.upgrade.preBackupFile', {
                name: preBackupFileText,
              })
            }}
          </span>
        </div>

        <div class="text-muted-foreground flex items-center gap-2 font-mono">
          <span class="inline-flex items-center gap-1">
            <IconifyIcon icon="lucide:clock" class="text-xs" />
            {{
              $t('system.versionlog.upgrade.elapsedTime', {
                seconds: elapsedSeconds,
              })
            }}
          </span>
          <Tag v-if="reconnectAttempts > 0" color="processing" class="!m-0">
            {{
              $t('system.versionlog.upgrade.reconnectAttempts', {
                count: reconnectAttempts,
              })
            }}
          </Tag>
        </div>
      </div>

      <!-- 6 步进度追踪器 -->
      <div class="border-border bg-card rounded-lg border px-3 py-4">
        <Steps
          :current="currentStepIndex"
          :status="stepStatus"
          size="small"
          label-placement="vertical"
          :items="steps"
        />
      </div>

      <!-- 平滑进度条与实时消息 -->
      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between text-xs">
          <span class="font-medium">
            {{ status?.phase || 'QUEUED' }}
          </span>
          <span class="font-mono font-semibold">{{ displayPercent }}%</span>
        </div>
        <Progress
          :percent="displayPercent"
          :status="progressBarStatus"
          :show-info="false"
          :stroke-width="10"
        />
      </div>

      <!-- 运行中状态 / 重连提示 -->
      <Alert
        v-if="!isFinished && (reconnecting || bannerMessage)"
        type="info"
        show-icon
      >
        <template #icon>
          <IconifyIcon
            :icon="reconnecting ? 'lucide:wifi-off' : 'lucide:loader-circle'"
            :class="{ 'animate-spin': !reconnecting }"
          />
        </template>
        <template #message>
          <span class="text-xs">{{ bannerMessage }}</span>
        </template>
      </Alert>

      <!-- 成功横幅 + 自动刷新倒计时 -->
      <Alert
        v-if="isFinished && isSuccess"
        type="success"
        show-icon
        :message="$t('system.versionlog.upgrade.successTitle')"
        :description="
          autoReloadCancelled
            ? $t('system.versionlog.upgrade.reloadLater')
            : $t('system.versionlog.upgrade.successDesc', {
                seconds: reloadCountdown,
              })
        "
      />

      <!-- 回滚 / 失败 / 超时横幅 -->
      <Alert
        v-if="isFinished && !isSuccess && isRolledBack"
        type="warning"
        show-icon
        :message="$t('system.versionlog.upgrade.rolledBackTitle')"
        :description="$t('system.versionlog.upgrade.rolledBackDesc')"
      />

      <Alert
        v-else-if="isFinished && !isSuccess && isTimedOut"
        type="warning"
        show-icon
        :message="$t('system.versionlog.upgrade.timeoutTitle')"
        :description="$t('system.versionlog.upgrade.timeoutDesc')"
      />

      <Alert
        v-else-if="isFinished && !isSuccess"
        type="error"
        show-icon
        :message="$t('system.versionlog.upgrade.failedTitle')"
        :description="$t('system.versionlog.upgrade.failedDesc')"
      />

      <!-- 错误摘要详情 -->
      <div v-if="isFinished && !isSuccess && errorSummaryText">
        <div
          class="text-muted-foreground mb-1 flex items-center gap-1.5 text-xs font-medium"
        >
          <IconifyIcon icon="lucide:terminal" class="text-xs" />
          <span>{{ $t('system.versionlog.upgrade.errorSummaryLabel') }}</span>
        </div>
        <pre
          class="border-border bg-muted/60 text-foreground max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-md border p-3 font-mono text-[11px] leading-relaxed"
          >{{ errorSummaryText }}</pre>
      </div>

      <!-- 底部动作按钮 -->
      <div class="flex items-center justify-end gap-2 pt-1">
        <template v-if="isFinished && isSuccess">
          <Button v-if="!autoReloadCancelled" @click="cancelAutoReload">
            {{ $t('system.versionlog.upgrade.reloadLater') }}
          </Button>
          <Button v-else @click="handleClose">
            {{ $t('system.versionlog.upgrade.closeModal') }}
          </Button>
          <Button type="primary" @click="reloadNow">
            <template #icon>
              <IconifyIcon icon="lucide:refresh-cw" />
            </template>
            {{ $t('system.versionlog.upgrade.reloadNow') }}
          </Button>
        </template>
        <template v-else-if="isFinished">
          <Button v-if="isTimedOut" @click="reloadNow">
            <template #icon>
              <IconifyIcon icon="lucide:refresh-cw" />
            </template>
            {{ $t('system.versionlog.upgrade.reloadNow') }}
          </Button>
          <Button type="primary" @click="handleClose">
            {{ $t('system.versionlog.upgrade.closeModal') }}
          </Button>
        </template>
      </div>
    </div>
  </Modal>
</template>
