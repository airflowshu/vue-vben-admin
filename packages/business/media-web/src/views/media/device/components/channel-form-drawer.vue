<script lang="ts" setup>
import type { MediaChannel, MediaDevice } from '../../../../api/media/types';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenForm } from '@flexboot4/web-kit/adapter/form';
import { message } from 'ant-design-vue';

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

const drawerTitle = computed(() =>
  mode.value === 'create'
    ? $t('media.device.createChannelTitle')
    : $t('media.device.editChannelTitle'),
);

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
  class: 'w-[580px]',
  onConfirm: async () => {
    const { valid } = await formApi.validate();
    if (!valid || !currentDevice.value?.id) return;
    drawerApi.lock();
    try {
      const values = await formApi.getValues<Partial<MediaChannel>>();
      const payload: Partial<MediaChannel> = {
        ...values,
        deviceId: currentDevice.value.id,
        gatewayId: currentDevice.value.gatewayId,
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
    } else {
      formApi.resetForm();
      formApi.setValues({
        channelType: 'VIDEO',
        fixedUrl: isFixed ? currentDevice.value?.mediaUrl || '' : '',
        hasRecord: false,
        ptzType: isFixed ? 'NONE' : 'PTZ',
        streamApp: isFixed ? 'proxy' : 'rtp',
      });
    }
  },
});
</script>

<template>
  <Drawer :title="drawerTitle">
    <Form />
  </Drawer>
</template>
