<script lang="ts" setup>
import type {
  ActiveUpgradeSession,
  UpgradeChunkProgress,
  UpgradeExecutorStatus,
  UpgradePrecheckResult,
} from '../../../api/devops/upgrade';
import type { SysVersionLog } from '../../../api/system/versionlog';

import { computed, ref } from 'vue';

import { AccessControl, useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';
import { $t } from '@vben/locales';

import { useVbenForm, z } from '@flexboot4/web-kit/adapter/form';
import {
  Alert,
  Button,
  Checkbox,
  message,
  Progress,
  Switch,
  Tag,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import {
  deleteUpgradeUpload,
  deployVersionUpgrade,
  formatUpgradeBytes,
  getUpgradeExecutorStatus,
  saveActiveUpgradeSession,
  uploadUpgradePackageInChunks,
} from '../../../api/devops/upgrade';
import {
  createVersionLog,
  updateVersionLog,
} from '../../../api/system/versionlog';

const emit = defineEmits<{
  (e: 'success'): void;
  (e: 'upgradeLaunched', session: ActiveUpgradeSession): void;
}>();

const { hasAccessByCodes } = useAccess();
const canDeployUpgrade = computed(() =>
  hasAccessByCodes(['sys:version:upgrade:deploy']),
);

const isUpdate = ref(false);
const recordId = ref<null | string>(null);
const editingRecord = ref<null | SysVersionLog>(null);
const formStatus = ref<number>(1);
const formVersionNo = ref<string>('');
const submittedSuccessfully = ref(false);

// 离线升级包联动状态
const enablePackageUpgrade = ref(false);
const checkingExecutor = ref(false);
const executorStatus = ref<null | UpgradeExecutorStatus>(null);

const fileInputRef = ref<HTMLInputElement | null>(null);
const isDragOver = ref(false);
const uploading = ref(false);
const uploadProgress = ref<null | UpgradeChunkProgress>(null);
const uploadError = ref('');
let uploadAbortController: AbortController | null = null;

// 新上传的预检结果
const precheck = ref<null | UpgradePrecheckResult>(null);
const freshUploadedJobId = ref<null | string>(null);

// 编辑已有 STAGED 草稿时绑定的暂存包
const existingStagedJobId = ref<null | string>(null);
const existingStagedPackageName = ref<string>('');
const replaceStagedMode = ref(false);

// 发布选项
const allowModuleShrink = ref(false);
const autoRollbackDb = ref(false);

const activeJobId = computed(() => {
  if (!enablePackageUpgrade.value) return null;
  if (precheck.value?.jobId) return precheck.value.jobId;
  if (!replaceStagedMode.value && existingStagedJobId.value) {
    return existingStagedJobId.value;
  }
  return null;
});

const activePackageName = computed(() => {
  if (precheck.value?.fileName) return precheck.value.fileName;
  if (!replaceStagedMode.value && existingStagedPackageName.value) {
    return existingStagedPackageName.value;
  }
  return '';
});

const hasAttachedPackage = computed(() => Boolean(activeJobId.value));
const isUsingExistingStagedOnly = computed(
  () =>
    enablePackageUpgrade.value &&
    !precheck.value &&
    !replaceStagedMode.value &&
    Boolean(existingStagedJobId.value),
);

const shouldDeployOnSubmit = computed(
  () =>
    canDeployUpgrade.value &&
    hasAttachedPackage.value &&
    formStatus.value === 1,
);

const uploadStatusLabel = computed(() => {
  if (!uploadProgress.value) return '';
  if (uploadProgress.value.phase === 'init') {
    return $t('system.versionlog.upgrade.uploadingInit');
  }
  if (uploadProgress.value.phase === 'completing') {
    return $t('system.versionlog.upgrade.uploadingCompleting');
  }
  return $t('system.versionlog.upgrade.uploadingChunk', {
    current: uploadProgress.value.currentChunk,
    percent: uploadProgress.value.percent,
    total: uploadProgress.value.totalChunks,
  });
});

let lastConfirmText: string | undefined;
function syncConfirmButtonText() {
  const nextText = shouldDeployOnSubmit.value
    ? $t('system.versionlog.upgrade.confirmDeploy')
    : undefined;
  if (nextText !== lastConfirmText) {
    lastConfirmText = nextText;
    drawerApi.setState({ confirmText: nextText });
  }
}

function splitLines(value: null | string | undefined) {
  if (!value) {
    return [];
  }
  return value
    .split('\n')
    .map((item) => item.trim())
    .filter((item) => !!item);
}

function resetUpgradeState() {
  if (uploadAbortController) {
    uploadAbortController.abort();
    uploadAbortController = null;
  }
  enablePackageUpgrade.value = false;
  checkingExecutor.value = false;
  executorStatus.value = null;
  isDragOver.value = false;
  uploading.value = false;
  uploadProgress.value = null;
  uploadError.value = '';
  precheck.value = null;
  freshUploadedJobId.value = null;
  existingStagedJobId.value = null;
  existingStagedPackageName.value = '';
  replaceStagedMode.value = false;
  allowModuleShrink.value = false;
  autoRollbackDb.value = false;
  submittedSuccessfully.value = false;
  lastConfirmText = undefined;
}

async function fetchExecutorStatus() {
  if (!canDeployUpgrade.value) return;
  checkingExecutor.value = true;
  try {
    executorStatus.value = await getUpgradeExecutorStatus();
  } catch {
    executorStatus.value = {
      message: $t('system.versionlog.upgrade.executorUnavailable'),
      ready: false,
    };
  } finally {
    checkingExecutor.value = false;
  }
}

async function handleTogglePackageUpgrade(checked: boolean | number | string) {
  const enabled = Boolean(checked);
  enablePackageUpgrade.value = enabled;
  if (enabled) {
    await fetchExecutorStatus();
  }
  syncConfirmButtonText();
}

function isSupportedBundleFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return lower.endsWith('.tar.gz') || lower.endsWith('.tgz');
}

function triggerFileSelect() {
  if (uploading.value) return;
  fileInputRef.value?.click();
}

function handleFileInputChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) {
    void startUpload(file);
  }
}

function handleDrop(event: DragEvent) {
  event.preventDefault();
  isDragOver.value = false;
  if (uploading.value) return;
  const file = event.dataTransfer?.files?.[0];
  if (file) {
    void startUpload(file);
  }
}

async function startUpload(file: File) {
  if (!isSupportedBundleFile(file)) {
    message.warning($t('system.versionlog.upgrade.invalidFileType'));
    return;
  }

  // Cleanup previous unsaved fresh upload before starting a new one
  if (freshUploadedJobId.value) {
    const oldJobId = freshUploadedJobId.value;
    freshUploadedJobId.value = null;
    precheck.value = null;
    void deleteUpgradeUpload(oldJobId).catch(() => undefined);
  }

  uploadError.value = '';
  allowModuleShrink.value = false;
  uploading.value = true;
  uploadAbortController = new AbortController();

  try {
    const result = await uploadUpgradePackageInChunks(
      file,
      (progress) => {
        uploadProgress.value = progress;
      },
      uploadAbortController.signal,
    );
    precheck.value = result;
    freshUploadedJobId.value = result.jobId;
    replaceStagedMode.value = false;

    if (result.targetVersion && !formVersionNo.value.trim()) {
      await syncVersionFromPackage(result.targetVersion);
    }
    syncConfirmButtonText();
  } catch (error: any) {
    if (error?.name === 'AbortError' || error?.code === 'ERR_CANCELED') {
      message.info($t('system.versionlog.upgrade.uploadCancelled'));
    } else {
      uploadError.value =
        error?.response?.data?.message ||
        error?.message ||
        $t('system.versionlog.upgrade.uploadFailed');
    }
  } finally {
    uploading.value = false;
    uploadAbortController = null;
    syncConfirmButtonText();
  }
}

function cancelUpload() {
  uploadAbortController?.abort();
}

async function removeUploadedPackage() {
  const jobIdToRemove = freshUploadedJobId.value;
  if (jobIdToRemove) {
    try {
      await deleteUpgradeUpload(jobIdToRemove);
    } catch {
      // ignore cleanup error
    }
  }
  freshUploadedJobId.value = null;
  precheck.value = null;
  uploadProgress.value = null;
  uploadError.value = '';
  allowModuleShrink.value = false;
  if (existingStagedJobId.value) {
    replaceStagedMode.value = true;
  }
  message.info($t('system.versionlog.upgrade.packageRemoved'));
  syncConfirmButtonText();
}

function enterReplaceStagedMode() {
  replaceStagedMode.value = true;
  uploadError.value = '';
  uploadProgress.value = null;
  syncConfirmButtonText();
}

function restoreExistingStaged() {
  replaceStagedMode.value = false;
  uploadError.value = '';
  syncConfirmButtonText();
}

async function syncVersionFromPackage(target?: null | string) {
  const nextVersion = (target ?? precheck.value?.targetVersion ?? '').trim();
  if (!nextVersion) return;
  formVersionNo.value = nextVersion;
  await formApi.setFieldValue('versionNo', nextVersion);
}

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  commonConfig: {
    colon: true,
    componentProps: {
      class: 'w-full',
    },
  },
  handleSubmit: onSubmit,
  handleValuesChange(values) {
    if (typeof values.status === 'number') {
      formStatus.value = values.status;
    }
    if (typeof values.versionNo === 'string') {
      formVersionNo.value = values.versionNo;
    }
    syncConfirmButtonText();
  },
  layout: 'vertical',
  // 禁用表单内部的按钮，只使用抽屉底部的按钮
  schema: [
    {
      component: 'Input',
      componentProps: {
        placeholder: $t('system.versionlog.versionNoPlaceholder'),
      },
      fieldName: 'versionNo',
      label: $t('system.versionlog.versionNo'),
      rules: z
        .string()
        .min(
          1,
          $t('ui.formRules.required', [$t('system.versionlog.versionNo')]),
        ),
    },
    {
      component: 'DatePicker',
      componentProps: {
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: $t('ui.formRules.selectRequired', [
          $t('system.versionlog.releaseDate'),
        ]),
        showTime: true,
        valueFormat: 'YYYY-MM-DDTHH:mm:ss',
      },
      fieldName: 'releaseDate',
      label: $t('system.versionlog.releaseDate'),
      rules: z
        .string()
        .min(
          1,
          $t('ui.formRules.selectRequired', [
            $t('system.versionlog.releaseDate'),
          ]),
        ),
    },
    {
      component: 'Select',
      componentProps: {
        options: [
          { label: $t('system.versionlog.typeMajorOption'), value: 'major' },
          { label: $t('system.versionlog.typeMinorOption'), value: 'minor' },
          { label: $t('system.versionlog.typePatchOption'), value: 'patch' },
        ],
        placeholder: $t('ui.formRules.selectRequired', [
          $t('system.versionlog.updateType'),
        ]),
      },
      fieldName: 'type',
      label: $t('system.versionlog.updateType'),
      rules: z
        .string()
        .min(
          1,
          $t('ui.formRules.selectRequired', [
            $t('system.versionlog.updateType'),
          ]),
        ),
    },
    {
      component: 'Input',
      componentProps: {
        placeholder: $t('system.versionlog.logTitlePlaceholder'),
      },
      fieldName: 'title',
      label: $t('system.versionlog.logTitle'),
      rules: z
        .string()
        .min(
          1,
          $t('ui.formRules.required', [$t('system.versionlog.logTitle')]),
        ),
    },
    {
      component: 'Textarea',
      componentProps: {
        placeholder: $t('system.versionlog.descriptionPlaceholder'),
        rows: 3,
      },
      fieldName: 'description',
      label: $t('system.versionlog.description'),
    },
    {
      component: 'Textarea',
      componentProps: {
        placeholder: $t('system.versionlog.featuresPlaceholder'),
        rows: 4,
      },
      fieldName: 'features',
      label: $t('system.versionlog.featuresLabel'),
    },
    {
      component: 'Textarea',
      componentProps: {
        placeholder: $t('system.versionlog.fixesPlaceholder'),
        rows: 4,
      },
      fieldName: 'fixes',
      label: $t('system.versionlog.fixesLabel'),
    },
    {
      component: 'RadioGroup',
      componentProps: {
        options: [
          { label: $t('system.versionlog.statusDraft'), value: 0 },
          { label: $t('system.versionlog.statusPublished'), value: 1 },
        ],
      },
      defaultValue: 1,
      fieldName: 'status',
      label: $t('system.versionlog.status'),
    },
  ],
});

const [Drawer, drawerApi] = useVbenDrawer<{
  quickDeploy?: boolean;
  record?: SysVersionLog;
}>({
  onCancel() {
    drawerApi.close();
  },
  onConfirm: async () => {
    await formApi.validate();
    await formApi.submitForm();
  },
  onOpenChange(isOpen: boolean) {
    if (isOpen) {
      resetUpgradeState();
      const { quickDeploy, record } = drawerApi.getData() || {};
      editingRecord.value = record || null;

      if (record) {
        isUpdate.value = true;
        recordId.value = record.id || null;
        drawerApi.setState({ title: $t('system.versionlog.editVersion') });

        const featuresStr = Array.isArray(record.features)
          ? record.features.join('\n')
          : record.features || '';
        const fixesStr = Array.isArray(record.fixes)
          ? record.fixes.join('\n')
          : record.fixes || '';

        const initialStatus = quickDeploy ? 1 : (record.status ?? 1);
        formStatus.value = initialStatus;
        formVersionNo.value = record.versionNo || '';

        formApi.setValues({
          ...record,
          features: featuresStr,
          fixes: fixesStr,
          releaseDate: record.releaseDate
            ? dayjs(record.releaseDate).format('YYYY-MM-DDTHH:mm:ss')
            : undefined,
          status: initialStatus,
        });

        if (
          record.upgradeJobId &&
          record.upgradeStatus === 'STAGED' &&
          canDeployUpgrade.value
        ) {
          existingStagedJobId.value = record.upgradeJobId;
          existingStagedPackageName.value = record.upgradePackageName || '';
          enablePackageUpgrade.value = true;
          void fetchExecutorStatus();
        }
      } else {
        isUpdate.value = false;
        recordId.value = null;
        formStatus.value = 1;
        formVersionNo.value = '';
        drawerApi.setState({ title: $t('system.versionlog.createVersion') });
        formApi.resetForm();
        formApi.setValues({
          releaseDate: dayjs().format('YYYY-MM-DDTHH:mm:ss'),
          status: 1,
          type: 'minor',
        });
      }
      syncConfirmButtonText();
    } else {
      if (uploadAbortController) {
        uploadAbortController.abort();
        uploadAbortController = null;
      }
      if (freshUploadedJobId.value && !submittedSuccessfully.value) {
        const orphanJobId = freshUploadedJobId.value;
        freshUploadedJobId.value = null;
        void deleteUpgradeUpload(orphanJobId).catch(() => undefined);
      }
      drawerApi.setState({ confirmText: undefined });
    }
  },
});

async function onSubmit(values: Record<string, any>) {
  if (uploading.value) {
    message.warning($t('system.versionlog.upgrade.waitUploadFinish'));
    return;
  }

  const normalizedFeatures = splitLines(values.features);
  const normalizedFixes = splitLines(values.fixes);
  const statusVal = Number(values.status ?? 1);
  const jobId = activeJobId.value;

  // 发布并联动执行容器升级
  if (canDeployUpgrade.value && jobId && statusVal === 1) {
    if (precheck.value && !precheck.value.precheckPassed) {
      message.error($t('system.versionlog.upgrade.precheckBlockDeploy'));
      return;
    }
    if (precheck.value?.hasModuleShrinkWarning && !allowModuleShrink.value) {
      message.warning($t('system.versionlog.upgrade.shrinkConsentRequired'));
      return;
    }
    if (executorStatus.value && !executorStatus.value.ready) {
      message.warning($t('system.versionlog.upgrade.executorRequiredToDeploy'));
      return;
    }

    try {
      drawerApi.setState({ confirmLoading: true });
      const launch = await deployVersionUpgrade({
        allowModuleShrink: allowModuleShrink.value,
        autoRollbackDb: autoRollbackDb.value,
        description: values.description || undefined,
        features: normalizedFeatures,
        fixes: normalizedFixes,
        jobId,
        releaseDate: values.releaseDate || undefined,
        remark: values.remark || undefined,
        title: values.title,
        type: values.type,
        versionLogId: recordId.value || undefined,
        versionNo: values.versionNo,
      });

      const session: ActiveUpgradeSession = {
        backupReused: launch.backupReused,
        jobId: launch.jobId,
        pollToken: launch.pollToken,
        preBackupFileName: launch.preBackupFileName ?? null,
        sourceVersion: launch.sourceVersion ?? null,
        startedAt: Date.now(),
        targetVersion: launch.targetVersion ?? values.versionNo,
        versionLogId: launch.versionLogId,
      };
      saveActiveUpgradeSession(session);
      submittedSuccessfully.value = true;
      freshUploadedJobId.value = null;

      message.success($t('system.versionlog.upgrade.deployLaunched'));
      emit('upgradeLaunched', session);
      emit('success');
      await drawerApi.close();
    } catch (error) {
      console.error(error);
    } finally {
      drawerApi.setState({ confirmLoading: false });
    }
    return;
  }

  // 普通新增/更新 或 暂存待升级草稿
  try {
    drawerApi.setState({ confirmLoading: true });

    const payload: Partial<SysVersionLog> = {
      ...values,
      features: normalizedFeatures,
      fixes: normalizedFixes,
    };

    if (canDeployUpgrade.value && jobId && statusVal === 0) {
      payload.upgradeJobId = jobId;
      payload.upgradePackageName = activePackageName.value || undefined;
      payload.upgradeStatus = 'STAGED';
      if (editingRecord.value?.preBackupId) {
        payload.preBackupId = editingRecord.value.preBackupId;
      }
    }

    if (isUpdate.value && recordId.value) {
      await updateVersionLog(recordId.value, payload);
      message.success(
        jobId && statusVal === 0
          ? $t('system.versionlog.upgrade.draftStagedSaved')
          : $t('system.versionlog.updateSuccess'),
      );
    } else {
      await createVersionLog(payload);
      message.success(
        jobId && statusVal === 0
          ? $t('system.versionlog.upgrade.draftStagedSaved')
          : $t('system.versionlog.createSuccess'),
      );
    }
    submittedSuccessfully.value = true;
    freshUploadedJobId.value = null;
    emit('success');
    await drawerApi.close();
  } catch (error) {
    console.error(error);
  } finally {
    drawerApi.setState({ confirmLoading: false });
  }
}
</script>

<template>
  <Drawer class="w-[640px]">
    <Form />

    <AccessControl type="code" :codes="['sys:version:upgrade:deploy']">
      <div
        class="border-border bg-muted/25 mt-4 rounded-lg border p-3.5 transition-colors"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2 text-sm font-semibold">
              <IconifyIcon icon="lucide:package" class="text-primary" />
              <span>{{ $t('system.versionlog.upgrade.sectionTitle') }}</span>
            </div>
            <p class="text-muted-foreground mt-1 text-xs leading-relaxed">
              {{ $t('system.versionlog.upgrade.sectionHint') }}
            </p>
          </div>
          <Switch
            :checked="enablePackageUpgrade"
            :disabled="uploading"
            @change="handleTogglePackageUpgrade"
          />
        </div>

        <div v-if="enablePackageUpgrade" class="mt-3 flex flex-col gap-3">
          <!-- 执行器就绪状态条 -->
          <div
            class="border-border bg-card flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs"
          >
            <div class="flex flex-wrap items-center gap-2">
              <Tag v-if="checkingExecutor" color="processing" class="!m-0">
                <span class="inline-flex items-center gap-1">
                  <IconifyIcon
                    icon="lucide:loader-circle"
                    class="animate-spin"
                  />
                  {{ $t('system.versionlog.upgrade.executorChecking') }}
                </span>
              </Tag>
              <Tag
                v-else-if="executorStatus?.ready"
                color="success"
                class="!m-0"
              >
                <span class="inline-flex items-center gap-1">
                  <IconifyIcon icon="lucide:shield-check" />
                  {{ $t('system.versionlog.upgrade.executorReady') }}
                </span>
              </Tag>
              <Tag v-else color="warning" class="!m-0">
                <span class="inline-flex items-center gap-1">
                  <IconifyIcon icon="lucide:alert-triangle" />
                  {{ $t('system.versionlog.upgrade.executorUnavailable') }}
                </span>
              </Tag>
              <span
                v-if="executorStatus?.mode"
                class="text-muted-foreground font-mono"
              >
                {{
                  $t('system.versionlog.upgrade.executorMode', {
                    mode: executorStatus.mode,
                  })
                }}
              </span>
              <span
                v-if="
                  executorStatus?.diskFreeBytes !== undefined &&
                  executorStatus.diskFreeBytes !== null
                "
                class="text-muted-foreground font-mono"
              >
                {{ formatUpgradeBytes(executorStatus.diskFreeBytes) }}
              </span>
            </div>
            <Button
              type="link"
              size="small"
              class="!h-auto !p-0 text-xs"
              :loading="checkingExecutor"
              @click="fetchExecutorStatus"
            >
              {{ $t('system.versionlog.upgrade.executorRefresh') }}
            </Button>
          </div>

          <!-- 编辑已有 STAGED 草稿的绑定包信息 -->
          <div
            v-if="isUsingExistingStagedOnly"
            class="border-primary/30 bg-primary/5 flex flex-col gap-2.5 rounded-md border p-3"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 text-xs font-semibold">
                  <IconifyIcon
                    icon="lucide:file-archive"
                    class="text-primary"
                  />
                  <span>{{
                    $t('system.versionlog.upgrade.stagedBoundTitle')
                  }}</span>
                </div>
                <div
                  class="text-foreground mt-1 break-all font-mono text-xs font-medium"
                >
                  {{ existingStagedPackageName || existingStagedJobId }}
                </div>
                <p class="text-muted-foreground mt-1 text-[11px] leading-snug">
                  {{ $t('system.versionlog.upgrade.stagedBoundDesc') }}
                </p>
              </div>
              <Button size="small" @click="enterReplaceStagedMode">
                {{ $t('system.versionlog.upgrade.reuploadPackage') }}
              </Button>
            </div>

            <div class="border-border/70 flex flex-col gap-1.5 border-t pt-2">
              <Checkbox v-model:checked="autoRollbackDb" class="text-xs">
                {{ $t('system.versionlog.upgrade.autoRollbackDb') }}
              </Checkbox>
              <Checkbox v-model:checked="allowModuleShrink" class="text-xs">
                {{ $t('system.versionlog.upgrade.allowModuleShrinkStaged') }}
              </Checkbox>
            </div>
          </div>

          <!-- 上传拖拽区 -->
          <div v-else-if="!precheck">
            <input
              ref="fileInputRef"
              type="file"
              accept=".tar.gz,.tgz,application/gzip"
              class="hidden"
              @change="handleFileInputChange"
            />
            <div
              v-if="!uploading"
              class="hover:border-primary hover:bg-primary/5 flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-5 text-center transition-colors"
              :class="
                isDragOver
                  ? 'border-primary bg-primary/10'
                  : 'border-border bg-card'
              "
              @click="triggerFileSelect"
              @dragover.prevent="isDragOver = true"
              @dragleave.prevent="isDragOver = false"
              @drop="handleDrop"
            >
              <IconifyIcon
                icon="lucide:cloud-upload"
                class="text-primary mb-1.5 text-2xl"
              />
              <div class="text-xs font-medium">
                {{ $t('system.versionlog.upgrade.dropzoneTitle') }}
              </div>
              <div class="text-muted-foreground mt-1 text-[11px]">
                {{ $t('system.versionlog.upgrade.dropzoneHint') }}
              </div>
            </div>

            <!-- 上传进度 -->
            <div
              v-else
              class="border-border bg-card flex flex-col gap-2 rounded-md border p-3"
            >
              <div class="flex items-center justify-between gap-2 text-xs">
                <span class="inline-flex min-w-0 items-center gap-1.5">
                  <IconifyIcon
                    icon="lucide:loader-circle"
                    class="text-primary shrink-0 animate-spin"
                  />
                  <span class="truncate">{{ uploadStatusLabel }}</span>
                </span>
                <Button size="small" danger @click="cancelUpload">
                  {{ $t('system.versionlog.upgrade.uploadCancel') }}
                </Button>
              </div>
              <Progress
                :percent="uploadProgress?.percent ?? 0"
                status="active"
                size="small"
              />
              <div
                v-if="uploadProgress"
                class="text-muted-foreground flex justify-between font-mono text-[11px]"
              >
                <span>
                  {{ formatUpgradeBytes(uploadProgress.loadedBytes) }} /
                  {{ formatUpgradeBytes(uploadProgress.totalBytes) }}
                </span>
                <span>
                  {{ uploadProgress.currentChunk }} /
                  {{ uploadProgress.totalChunks }}
                </span>
              </div>
            </div>

            <div v-if="replaceStagedMode && !uploading" class="mt-2 text-right">
              <Button type="link" size="small" @click="restoreExistingStaged">
                {{ $t('common.cancel') }}
              </Button>
            </div>

            <Alert
              v-if="uploadError"
              type="error"
              show-icon
              class="mt-2"
              :message="uploadError"
            />
          </div>

          <!-- 预检报告网格 -->
          <div
            v-if="precheck"
            class="border-border bg-card flex flex-col gap-3 rounded-md border p-3"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-2">
                <Tag
                  :color="precheck.precheckPassed ? 'success' : 'error'"
                  class="!m-0"
                >
                  <span class="inline-flex items-center gap-1">
                    <IconifyIcon
                      :icon="
                        precheck.precheckPassed
                          ? 'lucide:package-check'
                          : 'lucide:package-x'
                      "
                    />
                    {{
                      precheck.precheckPassed
                        ? $t('system.versionlog.upgrade.precheckPassed')
                        : $t('system.versionlog.upgrade.precheckFailed')
                    }}
                  </span>
                </Tag>
                <span
                  class="truncate font-mono text-xs font-medium"
                  :title="precheck.fileName"
                >
                  {{ precheck.fileName }}
                </span>
              </div>
              <Button
                type="link"
                size="small"
                danger
                class="!h-auto !p-0 text-xs"
                @click="removeUploadedPackage"
              >
                <template #icon>
                  <IconifyIcon icon="lucide:trash" />
                </template>
                {{ $t('system.versionlog.upgrade.removePackage') }}
              </Button>
            </div>

            <div class="grid grid-cols-2 gap-2 text-xs">
              <div class="bg-muted/35 rounded px-2.5 py-1.5">
                <div class="text-muted-foreground text-[11px]">
                  {{ $t('system.versionlog.upgrade.targetVersion') }}
                </div>
                <div class="mt-0.5 flex items-center justify-between gap-1">
                  <span class="font-mono font-semibold">
                    {{ precheck.sourceVersion || '-' }}
                    <IconifyIcon
                      icon="lucide:arrow-right"
                      class="mx-0.5 inline text-[10px]"
                    />
                    {{ precheck.targetVersion || '-' }}
                  </span>
                  <Button
                    v-if="
                      precheck.targetVersion &&
                      formVersionNo.trim() !== precheck.targetVersion
                    "
                    type="link"
                    size="small"
                    class="!h-auto !p-0 text-[11px]"
                    @click="syncVersionFromPackage(precheck.targetVersion)"
                  >
                    {{ $t('system.versionlog.upgrade.syncVersion') }}
                  </Button>
                </div>
              </div>

              <div class="bg-muted/35 rounded px-2.5 py-1.5">
                <div class="text-muted-foreground text-[11px]">
                  {{ $t('system.versionlog.upgrade.packageMode') }}
                </div>
                <div class="mt-0.5 font-mono font-semibold">
                  {{ precheck.packageMode || '-' }} ·
                  {{ formatUpgradeBytes(precheck.fileSize) }}
                </div>
              </div>

              <div class="bg-muted/35 rounded px-2.5 py-1.5">
                <div class="text-muted-foreground text-[11px]">
                  {{ $t('system.versionlog.upgrade.archCheck') }}
                </div>
                <div class="mt-0.5 flex items-center gap-1.5">
                  <Tag
                    :color="precheck.archMatched ? 'success' : 'error'"
                    class="!m-0"
                  >
                    {{
                      precheck.archMatched
                        ? $t('system.versionlog.upgrade.archMatched')
                        : $t('system.versionlog.upgrade.archMismatch')
                    }}
                  </Tag>
                  <span class="font-mono text-[11px]">
                    {{ precheck.packageArch || '-' }} /
                    {{ precheck.hostArch || '-' }}
                  </span>
                </div>
              </div>

              <div class="bg-muted/35 rounded px-2.5 py-1.5">
                <div class="text-muted-foreground text-[11px]">
                  {{ $t('system.versionlog.upgrade.checksum') }}
                </div>
                <div class="mt-0.5 flex items-center gap-1.5">
                  <Tag
                    :color="precheck.checksumVerified ? 'success' : 'error'"
                    class="!m-0"
                  >
                    {{
                      precheck.checksumVerified
                        ? $t('system.versionlog.upgrade.checksumOk')
                        : $t('system.versionlog.upgrade.checksumFail')
                    }}
                  </Tag>
                  <Tag
                    :color="precheck.appImagesPresent ? 'success' : 'error'"
                    class="!m-0"
                  >
                    {{
                      precheck.appImagesPresent
                        ? $t('system.versionlog.upgrade.appImagesPresent')
                        : $t('system.versionlog.upgrade.appImagesMissing')
                    }}
                  </Tag>
                </div>
              </div>

              <div class="bg-muted/35 col-span-2 rounded px-2.5 py-1.5">
                <div class="text-muted-foreground text-[11px]">
                  {{ $t('system.versionlog.upgrade.diskSpace') }}
                </div>
                <div class="mt-0.5 flex items-center gap-1.5 font-mono text-xs">
                  <IconifyIcon
                    icon="lucide:hard-drive"
                    :class="
                      precheck.diskSpacePassed
                        ? 'text-emerald-600'
                        : 'text-rose-600'
                    "
                  />
                  <span>
                    {{
                      precheck.diskSpacePassed
                        ? $t('system.versionlog.upgrade.diskSpaceOk', {
                            free: formatUpgradeBytes(precheck.diskFreeBytes),
                            required: formatUpgradeBytes(
                              precheck.diskRequiredBytes,
                            ),
                          })
                        : $t('system.versionlog.upgrade.diskSpaceLow', {
                            free: formatUpgradeBytes(precheck.diskFreeBytes),
                            required: formatUpgradeBytes(
                              precheck.diskRequiredBytes,
                            ),
                          })
                    }}
                  </span>
                </div>
              </div>

              <div class="bg-muted/35 col-span-2 rounded px-2.5 py-1.5">
                <div class="text-muted-foreground text-[11px]">
                  {{ $t('system.versionlog.upgrade.modules') }}
                </div>
                <div class="mt-1 flex flex-wrap gap-1">
                  <Tag
                    v-for="mod in precheck.packageModules"
                    :key="mod"
                    color="blue"
                    class="!m-0 font-mono text-[11px]"
                  >
                    {{ mod }}
                  </Tag>
                  <span
                    v-if="!precheck.packageModules?.length"
                    class="text-muted-foreground"
                  >
                    -
                  </span>
                </div>
              </div>

              <div class="bg-muted/35 col-span-2 rounded px-2.5 py-1.5">
                <div class="text-muted-foreground text-[11px]">
                  {{ $t('system.versionlog.upgrade.backupStatus') }}
                </div>
                <div class="mt-0.5 flex items-center gap-1.5 text-xs">
                  <IconifyIcon
                    icon="lucide:database"
                    :class="
                      precheck.freshBackupAvailable
                        ? 'text-emerald-600'
                        : 'text-primary'
                    "
                  />
                  <span>
                    {{
                      precheck.freshBackupAvailable
                        ? $t('system.versionlog.upgrade.backupFresh', {
                            name: precheck.freshBackupFileName || '-',
                          })
                        : $t('system.versionlog.upgrade.backupWillCreate')
                    }}
                  </span>
                </div>
              </div>
            </div>

            <!-- 模块收缩警告与授权勾选 -->
            <Alert
              v-if="precheck.hasModuleShrinkWarning"
              type="warning"
              show-icon
            >
              <template #message>
                <div class="flex flex-col gap-1.5 text-xs">
                  <span>
                    {{
                      $t('system.versionlog.upgrade.moduleShrinkWarning', {
                        modules: (precheck.missingModules || []).join(', '),
                      })
                    }}
                  </span>
                  <Checkbox v-model:checked="allowModuleShrink" class="text-xs">
                    {{ $t('system.versionlog.upgrade.allowModuleShrink') }}
                  </Checkbox>
                </div>
              </template>
            </Alert>

            <!-- 警告 / 错误列表 -->
            <Alert
              v-if="precheck.warnings?.length"
              type="warning"
              show-icon
              :message="$t('system.versionlog.upgrade.precheckWarnings')"
            >
              <template #description>
                <ul class="m-0 list-disc pl-4 text-xs">
                  <li v-for="(warn, idx) in precheck.warnings" :key="idx">
                    {{ warn }}
                  </li>
                </ul>
              </template>
            </Alert>

            <Alert
              v-if="precheck.errors?.length"
              type="error"
              show-icon
              :message="$t('system.versionlog.upgrade.precheckErrors')"
            >
              <template #description>
                <ul class="m-0 list-disc pl-4 text-xs">
                  <li v-for="(err, idx) in precheck.errors" :key="idx">
                    {{ err }}
                  </li>
                </ul>
              </template>
            </Alert>

            <Checkbox v-model:checked="autoRollbackDb" class="text-xs">
              {{ $t('system.versionlog.upgrade.autoRollbackDb') }}
            </Checkbox>
          </div>
        </div>
      </div>
    </AccessControl>
  </Drawer>
</template>
