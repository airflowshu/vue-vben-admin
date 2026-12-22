<script lang="ts" setup>
import type {
  MediaDevice,
  MediaGateway,
  MediaServer,
} from '../../../../api/media/types';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenForm } from '@flexboot4/web-kit/adapter/form';
import { message } from 'ant-design-vue';

import {
  createMediaDevice,
  updateMediaDevice,
} from '../../../../api/media/device';

interface DrawerData {
  gateways: MediaGateway[];
  mode: 'create' | 'edit';
  record?: MediaDevice;
  servers: MediaServer[];
}

const emit = defineEmits<{
  success: [];
}>();

const mode = ref<'create' | 'edit'>('create');
const currentRecord = ref<MediaDevice | null>(null);

const drawerTitle = computed(() =>
  mode.value === 'create'
    ? $t('media.device.createDeviceTitle')
    : $t('media.device.editDeviceTitle'),
);

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  wrapperClass: 'grid-cols-1 md:grid-cols-2',
  schema: [
    {
      component: 'Select',
      fieldName: 'accessType',
      label: $t('media.device.accessType'),
      defaultValue: 'FIXED_ADDRESS',
      rules: 'selectRequired',
      componentProps: {
        options: [
          {
            label: $t('media.device.accessTypeFixedAddress'),
            value: 'FIXED_ADDRESS',
          },
          { label: 'GB28181', value: 'GB28181' },
        ],
      },
    },
    {
      component: 'Select',
      fieldName: 'streamMode',
      label: $t('media.device.streamMode'),
      defaultValue: 'TCP',
      componentProps: {
        options: [
          { label: 'TCP', value: 'TCP' },
          { label: 'UDP', value: 'UDP' },
          { label: 'AUTO', value: 'AUTO' },
        ],
      },
    },
    {
      component: 'Select',
      fieldName: 'serverId',
      label: $t('media.common.server'),
      componentProps: { allowClear: true, options: [] },
    },
    {
      component: 'Select',
      fieldName: 'gatewayId',
      label: $t('media.common.gateway'),
      componentProps: { allowClear: true, options: [] },
      dependencies: {
        show: (values) => values.accessType === 'GB28181',
        triggerFields: ['accessType'],
      },
    },
    {
      component: 'Input',
      fieldName: 'deviceName',
      label: $t('media.device.deviceName'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'deviceCode',
      label: $t('media.device.deviceCode'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'mediaUrl',
      label: $t('media.device.mediaUrl'),
      formItemClass: 'md:col-span-2',
      componentProps: {
        placeholder: $t('media.device.mediaUrlPlaceholder'),
      },
      dependencies: {
        show: (values) => values.accessType === 'FIXED_ADDRESS',
        triggerFields: ['accessType'],
      },
    },
    {
      component: 'Input',
      fieldName: 'ip',
      label: $t('media.device.ip'),
    },
    {
      component: 'InputNumber',
      fieldName: 'port',
      label: $t('media.common.port'),
      componentProps: { max: 65_535, min: 0 },
    },
    {
      component: 'Input',
      fieldName: 'username',
      label: $t('media.device.username'),
    },
    {
      component: 'InputPassword',
      fieldName: 'password',
      label: $t('media.device.password'),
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
    if (!valid) return;
    drawerApi.lock();
    try {
      const values = await formApi.getValues<Partial<MediaDevice>>();
      const payload: Partial<MediaDevice> = { ...values };
      if (mode.value === 'edit') {
        if (!payload.password?.trim()) delete payload.password;
        if (currentRecord.value?.id) {
          await updateMediaDevice(currentRecord.value.id, payload);
        }
      } else {
        await createMediaDevice(payload);
      }
      message.success($t('media.device.saveDeviceSuccess'));
      emit('success');
      drawerApi.close();
    } catch (error) {
      console.error(error);
      message.error($t('media.device.saveDeviceFailed'));
    } finally {
      drawerApi.unlock();
    }
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) return;
    const data = drawerApi.getData();
    mode.value = data?.mode ?? 'create';
    currentRecord.value = data?.record ?? null;

    formApi.updateSchema([
      {
        fieldName: 'serverId',
        componentProps: {
          allowClear: true,
          options: (data?.servers ?? []).map((item) => ({
            label: item.serverName || item.baseUrl || item.id,
            value: item.id,
          })),
        },
      },
      {
        fieldName: 'gatewayId',
        componentProps: {
          allowClear: true,
          options: (data?.gateways ?? []).map((item) => ({
            label: item.gatewayName || item.gatewayCode || item.id,
            value: item.id,
          })),
        },
      },
      {
        fieldName: 'password',
        componentProps: {
          placeholder:
            mode.value === 'edit' && currentRecord.value?.passwordConfigured
              ? $t('media.common.secretKeepTip')
              : '',
        },
      },
    ]);

    if (mode.value === 'edit' && currentRecord.value) {
      formApi.setValues({
        accessType: currentRecord.value.accessType || 'GB28181',
        deviceCode: currentRecord.value.deviceCode || '',
        deviceName: currentRecord.value.deviceName || '',
        gatewayId: currentRecord.value.gatewayId || undefined,
        ip: currentRecord.value.ip || '',
        mediaUrl: currentRecord.value.mediaUrl || '',
        password: '',
        port: currentRecord.value.port ?? undefined,
        remark: currentRecord.value.remark || '',
        serverId: currentRecord.value.serverId || undefined,
        streamMode: currentRecord.value.streamMode || 'AUTO',
        username: currentRecord.value.username || '',
      });
    } else {
      formApi.resetForm();
      formApi.setValues({
        accessType: 'FIXED_ADDRESS',
        serverId: data?.servers?.[0]?.id,
        streamMode: 'TCP',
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
