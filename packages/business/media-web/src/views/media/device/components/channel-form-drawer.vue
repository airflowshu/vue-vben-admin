<script lang="ts" setup>
import type {
  MediaChannel,
  MediaDevice,
  RecordScheduleWindow,
} from '../../../../api/media/types';

import { computed, reactive, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenForm } from '@flexboot4/web-kit/adapter/form';
import {
  Button,
  Input,
  InputNumber,
  message,
  Select,
  Space,
  Switch,
} from 'ant-design-vue';

import {
  createMediaChannel,
  updateMediaChannel,
} from '../../../../api/media/device';

interface DrawerData {
  device: MediaDevice;
  mode: 'create' | 'edit';
  record?: MediaChannel;
}

const emit = defineEmits<{
  success: [];
}>();

const mode = ref<'create' | 'edit'>('create');
const currentDevice = ref<MediaDevice | null>(null);
const currentRecord = ref<MediaChannel | null>(null);

const recordPlan = reactive({
  recordEnabled: false,
  recordMode: 'MANUAL',
  recordRetentionDays: 7,
  recordSliceSeconds: 600,
});
const scheduleWindows = ref<RecordScheduleWindow[]>([]);

const weekOptions = computed(() => [
  { label: $t('media.record.weekMon'), value: 1 },
  { label: $t('media.record.weekTue'), value: 2 },
  { label: $t('media.record.weekWed'), value: 3 },
  { label: $t('media.record.weekThu'), value: 4 },
  { label: $t('media.record.weekFri'), value: 5 },
  { label: $t('media.record.weekSat'), value: 6 },
  { label: $t('media.record.weekSun'), value: 7 },
]);

const recordModeOptions = computed(() => [
  { label: $t('media.record.modeManual'), value: 'MANUAL' },
  { label: $t('media.record.modeContinuous'), value: 'CONTINUOUS' },
  { label: $t('media.record.modeSchedule'), value: 'SCHEDULE' },
]);

const sliceOptions = computed(() => [
  { label: $t('media.record.slice5m'), value: 300 },
  { label: $t('media.record.slice10m'), value: 600 },
  { label: $t('media.record.slice30m'), value: 1800 },
  { label: $t('media.record.slice60m'), value: 3600 },
]);

const drawerTitle = computed(() =>
  mode.value === 'create'
    ? $t('media.device.createChannelTitle')
    : $t('media.device.editChannelTitle'),
);

function parseScheduleJson(raw?: string): RecordScheduleWindow[] {
  if (!raw || !raw.trim()) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === 'object')
      .map((item) => ({
        dayOfWeek: Number(item.dayOfWeek) || 1,
        end: String(item.end || '18:00'),
        start: String(item.start || '08:00'),
      }));
  } catch {
    return [];
  }
}

function addScheduleWindow() {
  scheduleWindows.value.push({
    dayOfWeek: 1,
    end: '18:00',
    start: '08:00',
  });
}

function removeScheduleWindow(index: number) {
  scheduleWindows.value.splice(index, 1);
}

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  wrapperClass: 'grid-cols-1 md:grid-cols-2',
  schema: [
    {
      component: 'Input',
      fieldName: 'channelName',
      label: $t('media.device.channelName'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'channelCode',
      label: $t('media.device.channelCode'),
      rules: 'required',
    },
    {
      component: 'Select',
      fieldName: 'channelType',
      label: $t('media.device.channelType'),
      defaultValue: 'VIDEO',
      componentProps: {
        options: [
          { label: $t('media.device.channelTypeVideo'), value: 'VIDEO' },
          { label: $t('media.device.channelTypeAudio'), value: 'AUDIO' },
          { label: $t('media.device.channelTypeAlarm'), value: 'ALARM' },
        ],
      },
    },
    {
      component: 'Select',
      fieldName: 'ptzType',
      label: $t('media.device.ptzType'),
      defaultValue: 'NONE',
      componentProps: {
        allowClear: true,
        options: [
          { label: 'NONE', value: 'NONE' },
          { label: 'PTZ', value: 'PTZ' },
          { label: 'DOME', value: 'DOME' },
        ],
      },
    },
    {
      component: 'Input',
      fieldName: 'fixedUrl',
      label: $t('media.device.fixedUrl'),
      formItemClass: 'md:col-span-2',
      componentProps: {
        placeholder: $t('media.device.fixedUrlPlaceholder'),
      },
    },
    {
      component: 'Input',
      fieldName: 'streamApp',
      label: $t('media.device.streamApp'),
      defaultValue: 'proxy',
    },
    {
      component: 'Input',
      fieldName: 'streamId',
      label: $t('media.device.streamId'),
    },
    {
      component: 'Switch',
      fieldName: 'hasRecord',
      label: $t('media.device.hasRecord'),
      defaultValue: false,
    },
    {
      component: 'Textarea',
      fieldName: 'remark',
      label: $t('media.common.remark'),
      formItemClass: 'md:col-span-2',
      componentProps: { rows: 2 },
    },
  ],
});

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[620px]',
  onConfirm: async () => {
    const { valid } = await formApi.validate();
    if (!valid || !currentDevice.value?.id) return;

    if (
      recordPlan.recordEnabled &&
      recordPlan.recordMode === 'SCHEDULE' &&
      scheduleWindows.value.length === 0
    ) {
      message.warning($t('media.record.scheduleRequired'));
      return;
    }

    drawerApi.lock();
    try {
      const values = await formApi.getValues<Partial<MediaChannel>>();
      const scheduleJson =
        recordPlan.recordMode === 'SCHEDULE'
          ? JSON.stringify(scheduleWindows.value)
          : '';
      const payload: Partial<MediaChannel> = {
        ...values,
        deviceId: currentDevice.value.id,
        gatewayId: currentDevice.value.gatewayId,
        recordEnabled: recordPlan.recordEnabled,
        recordMode: recordPlan.recordMode,
        recordRetentionDays: recordPlan.recordRetentionDays,
        recordScheduleJson: scheduleJson,
        recordSliceSeconds: recordPlan.recordSliceSeconds,
        serverId: currentDevice.value.serverId,
      };
      await (mode.value === 'edit' && currentRecord.value?.id
        ? updateMediaChannel(currentRecord.value.id, payload)
        : createMediaChannel(payload));
      message.success($t('media.device.saveChannelSuccess'));
      emit('success');
      drawerApi.close();
    } catch (error) {
      console.error(error);
      message.error($t('media.device.saveChannelFailed'));
    } finally {
      drawerApi.unlock();
    }
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) return;
    const data = drawerApi.getData();
    mode.value = data?.mode ?? 'create';
    currentDevice.value = data?.device ?? null;
    currentRecord.value = data?.record ?? null;

    const isFixed = currentDevice.value?.accessType === 'FIXED_ADDRESS';
    if (mode.value === 'edit' && currentRecord.value) {
      formApi.setValues({
        channelCode: currentRecord.value.channelCode || '',
        channelName: currentRecord.value.channelName || '',
        channelType: currentRecord.value.channelType || 'VIDEO',
        fixedUrl: currentRecord.value.fixedUrl || '',
        hasRecord: currentRecord.value.hasRecord ?? false,
        ptzType: currentRecord.value.ptzType || 'NONE',
        remark: currentRecord.value.remark || '',
        streamApp: currentRecord.value.streamApp || (isFixed ? 'proxy' : 'rtp'),
        streamId: currentRecord.value.streamId || '',
      });
      recordPlan.recordEnabled = currentRecord.value.recordEnabled ?? false;
      recordPlan.recordMode = currentRecord.value.recordMode || 'MANUAL';
      recordPlan.recordRetentionDays =
        currentRecord.value.recordRetentionDays ?? 7;
      recordPlan.recordSliceSeconds =
        currentRecord.value.recordSliceSeconds ?? 600;
      scheduleWindows.value = parseScheduleJson(
        currentRecord.value.recordScheduleJson,
      );
    } else {
      formApi.resetForm();
      formApi.setValues({
        channelType: 'VIDEO',
        fixedUrl: isFixed ? currentDevice.value?.mediaUrl || '' : '',
        hasRecord: false,
        ptzType: isFixed ? 'NONE' : 'PTZ',
        streamApp: isFixed ? 'proxy' : 'rtp',
      });
      recordPlan.recordEnabled = false;
      recordPlan.recordMode = 'MANUAL';
      recordPlan.recordRetentionDays = 7;
      recordPlan.recordSliceSeconds = 600;
      scheduleWindows.value = [];
    }
  },
});
</script>

<template>
  <Drawer :title="drawerTitle">
    <Form />

    <div class="mt-4 flex flex-col gap-3 border-t border-border pt-4">
      <div class="text-sm font-semibold">
        {{ $t('media.record.planTitle') }}
      </div>
      <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs text-muted-foreground">
            {{ $t('media.record.planEnabled') }}
          </span>
          <Switch v-model:checked="recordPlan.recordEnabled" />
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-xs text-muted-foreground">
            {{ $t('media.record.planMode') }}
          </span>
          <Select
            v-model:value="recordPlan.recordMode"
            :options="recordModeOptions"
          />
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-xs text-muted-foreground">
            {{ $t('media.record.sliceSeconds') }}
          </span>
          <Select
            v-model:value="recordPlan.recordSliceSeconds"
            :options="sliceOptions"
          />
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-xs text-muted-foreground">
            {{ $t('media.record.retentionDays') }}
          </span>
          <InputNumber
            v-model:value="recordPlan.recordRetentionDays"
            class="w-full"
            :max="3650"
            :min="0"
          />
        </div>
      </div>

      <div
        v-if="recordPlan.recordMode === 'SCHEDULE'"
        class="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium">
            {{ $t('media.record.scheduleWindows') }}
          </span>
          <Button size="small" type="link" @click="addScheduleWindow">
            {{ $t('media.record.addWindow') }}
          </Button>
        </div>
        <div
          v-if="scheduleWindows.length === 0"
          class="text-xs text-muted-foreground"
        >
          {{ $t('media.record.scheduleEmpty') }}
        </div>
        <Space
          v-for="(win, idx) in scheduleWindows"
          :key="idx"
          align="center"
          wrap
        >
          <Select
            v-model:value="win.dayOfWeek"
            :options="weekOptions"
            size="small"
            style="width: 96px"
          />
          <Input
            v-model:value="win.start"
            placeholder="08:00"
            size="small"
            style="width: 84px"
          />
          <span class="text-xs text-muted-foreground">-</span>
          <Input
            v-model:value="win.end"
            placeholder="18:00"
            size="small"
            style="width: 84px"
          />
          <Button
            danger
            size="small"
            type="link"
            @click="removeScheduleWindow(idx)"
          >
            {{ $t('common.delete') }}
          </Button>
        </Space>
      </div>
    </div>
  </Drawer>
</template>
