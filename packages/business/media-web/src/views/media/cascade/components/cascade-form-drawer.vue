<script lang="ts" setup>
import type {
  MediaCascadePlatform,
  MediaGateway,
  MediaServer,
} from '../../../../api/media/types';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenForm } from '@flexboot4/web-kit/adapter/form';
import { message } from 'ant-design-vue';

import {
  createMediaCascadePlatform,
  updateMediaCascadePlatform,
} from '../../../../api/media/cascade';

interface DrawerData {
  gateways: MediaGateway[];
  mode: 'create' | 'edit';
  record?: MediaCascadePlatform;
  servers: MediaServer[];
}

const emit = defineEmits<{
  success: [];
}>();

const mode = ref<'create' | 'edit'>('create');
const currentRecord = ref<MediaCascadePlatform | null>(null);

const drawerTitle = computed(() =>
  mode.value === 'create'
    ? $t('media.cascade.createTitle')
    : $t('media.cascade.editTitle'),
);

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  wrapperClass: 'grid-cols-1 md:grid-cols-2',
  schema: [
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
      rules: 'selectRequired',
      componentProps: { allowClear: true, options: [] },
    },
    {
      component: 'Input',
      fieldName: 'platformName',
      label: $t('media.cascade.platformName'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'platformCode',
      label: $t('media.cascade.platformCode'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'sipId',
      label: $t('media.common.sipId'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'sipDomain',
      label: $t('media.common.sipDomain'),
      rules: 'required',
    },
    {
      component: 'InputPassword',
      fieldName: 'sipPassword',
      label: $t('media.common.sipPassword'),
      formItemClass: 'md:col-span-2',
    },
    {
      component: 'Input',
      fieldName: 'host',
      label: $t('media.cascade.host'),
      rules: 'required',
    },
    {
      component: 'InputNumber',
      fieldName: 'port',
      label: $t('media.common.port'),
      defaultValue: 5060,
      componentProps: { max: 65_535, min: 1 },
    },
    {
      component: 'Select',
      fieldName: 'transport',
      label: $t('media.common.transport'),
      defaultValue: 'UDP',
      componentProps: {
        options: [
          { label: 'UDP', value: 'UDP' },
          { label: 'TCP', value: 'TCP' },
        ],
      },
    },
    {
      component: 'Input',
      fieldName: 'manufacturer',
      label: $t('media.common.manufacturer'),
    },
    {
      component: 'InputNumber',
      fieldName: 'heartbeatIntervalSeconds',
      label: $t('media.cascade.heartbeatInterval'),
      defaultValue: 60,
      componentProps: { min: 5 },
    },
    {
      component: 'InputNumber',
      fieldName: 'registerExpiresSeconds',
      label: $t('media.cascade.registerExpires'),
      defaultValue: 3600,
      componentProps: { min: 30 },
    },
    {
      component: 'Switch',
      fieldName: 'enabled',
      label: $t('media.common.enabled'),
      defaultValue: true,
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
      const values = await formApi.getValues<Partial<MediaCascadePlatform>>();
      const payload: Partial<MediaCascadePlatform> = { ...values };
      if (mode.value === 'edit') {
        if (!payload.sipPassword?.trim()) delete payload.sipPassword;
        if (currentRecord.value?.id) {
          await updateMediaCascadePlatform(currentRecord.value.id, payload);
        }
      } else {
        await createMediaCascadePlatform(payload);
      }
      message.success($t('media.cascade.saveSuccess'));
      emit('success');
      drawerApi.close();
    } catch (error) {
      console.error(error);
      message.error($t('media.common.saveFailed'));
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
        fieldName: 'sipPassword',
        componentProps: {
          placeholder:
            mode.value === 'edit' && currentRecord.value?.sipPasswordConfigured
              ? $t('media.common.secretKeepTip')
              : '',
        },
      },
    ]);

    if (mode.value === 'edit' && currentRecord.value) {
      formApi.setValues({
        enabled: currentRecord.value.enabled ?? true,
        gatewayId: currentRecord.value.gatewayId || undefined,
        heartbeatIntervalSeconds:
          currentRecord.value.heartbeatIntervalSeconds ?? 60,
        host: currentRecord.value.host || '',
        manufacturer: currentRecord.value.manufacturer || '',
        platformCode: currentRecord.value.platformCode || '',
        platformName: currentRecord.value.platformName || '',
        port: currentRecord.value.port ?? 5060,
        registerExpiresSeconds:
          currentRecord.value.registerExpiresSeconds ?? 3600,
        remark: currentRecord.value.remark || '',
        serverId: currentRecord.value.serverId || undefined,
        sipDomain: currentRecord.value.sipDomain || '',
        sipId: currentRecord.value.sipId || '',
        sipPassword: '',
        transport: currentRecord.value.transport || 'UDP',
      });
    } else {
      formApi.resetForm();
      formApi.setValues({
        enabled: true,
        gatewayId: data?.gateways?.[0]?.id,
        heartbeatIntervalSeconds: 60,
        port: 5060,
        registerExpiresSeconds: 3600,
        serverId: data?.servers?.[0]?.id,
        transport: 'UDP',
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
