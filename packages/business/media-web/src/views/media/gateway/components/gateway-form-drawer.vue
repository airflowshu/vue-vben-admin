<script lang="ts" setup>
import type { MediaGateway, MediaServer } from '../../../../api/media/types';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenForm } from '@flexboot4/web-kit/adapter/form';
import { message } from 'ant-design-vue';

import {
  createMediaGateway,
  updateMediaGateway,
} from '../../../../api/media/gateway';
import { getMediaServerList } from '../../../../api/media/server';

interface DrawerData {
  mode: 'create' | 'edit';
  record?: MediaGateway;
}

const emit = defineEmits<{
  success: [];
}>();

const mode = ref<'create' | 'edit'>('create');
const currentRecord = ref<MediaGateway | null>(null);

const drawerTitle = computed(() =>
  mode.value === 'create'
    ? $t('media.gateway.createTitle')
    : $t('media.gateway.editTitle'),
);

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  wrapperClass: 'grid-cols-1 md:grid-cols-2',
  schema: [
    {
      component: 'Select',
      fieldName: 'serverId',
      label: $t('media.gateway.server'),
      formItemClass: 'md:col-span-2',
      componentProps: { allowClear: true, options: [] },
    },
    {
      component: 'Input',
      fieldName: 'gatewayName',
      label: $t('media.gateway.gatewayName'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'gatewayCode',
      label: $t('media.gateway.gatewayCode'),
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
      fieldName: 'localIp',
      label: $t('media.gateway.localIp'),
      componentProps: {
        placeholder: $t('media.gateway.localIpPlaceholder'),
      },
    },
    {
      component: 'InputNumber',
      fieldName: 'localPort',
      label: $t('media.gateway.localPort'),
      defaultValue: 5060,
      componentProps: { max: 65_535, min: 1 },
    },
    {
      component: 'Input',
      fieldName: 'publicIp',
      label: $t('media.gateway.publicIp'),
      componentProps: {
        placeholder: $t('media.gateway.publicIpPlaceholder'),
      },
    },
    {
      component: 'InputNumber',
      fieldName: 'publicPort',
      label: $t('media.gateway.publicPort'),
      defaultValue: 5060,
      componentProps: { max: 65_535, min: 1 },
    },
    {
      component: 'Input',
      fieldName: 'rtpIp',
      label: $t('media.common.rtpIp'),
      formItemClass: 'md:col-span-2',
      componentProps: {
        placeholder: $t('media.gateway.rtpIpPlaceholder'),
      },
    },
    {
      component: 'InputNumber',
      fieldName: 'heartbeatIntervalSeconds',
      label: $t('media.gateway.heartbeatIntervalSeconds'),
      defaultValue: 60,
      componentProps: { min: 5 },
    },
    {
      component: 'InputNumber',
      fieldName: 'registerExpiresSeconds',
      label: $t('media.gateway.registerExpiresSeconds'),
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
      component: 'Switch',
      fieldName: 'active',
      label: $t('media.gateway.activeGateway'),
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

async function loadServerOptions() {
  const servers: MediaServer[] = await getMediaServerList({
    items: [],
    logic: 'AND',
    orders: [{ asc: false, column: 'createTime' }],
    pageNumber: 1,
    pageSize: 200,
  });
  formApi.updateSchema([
    {
      fieldName: 'serverId',
      componentProps: {
        allowClear: true,
        options: servers.map((item) => ({
          label: item.serverName || item.baseUrl || item.id,
          value: item.id,
        })),
      },
    },
  ]);
}

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[660px]',
  onConfirm: async () => {
    const { valid } = await formApi.validate();
    if (!valid) return;
    drawerApi.lock();
    try {
      const values = await formApi.getValues<Partial<MediaGateway>>();
      const payload: Partial<MediaGateway> = { ...values };
      if (mode.value === 'edit') {
        if (!payload.sipPassword?.trim()) delete payload.sipPassword;
        if (currentRecord.value?.id) {
          await updateMediaGateway(currentRecord.value.id, payload);
        }
      } else {
        await createMediaGateway(payload);
      }
      message.success($t('media.common.saveSuccess'));
      emit('success');
      drawerApi.close();
    } catch (error) {
      console.error(error);
      message.error($t('media.common.saveFailed'));
    } finally {
      drawerApi.unlock();
    }
  },
  onOpenChange: async (isOpen) => {
    if (!isOpen) return;
    const data = drawerApi.getData();
    mode.value = data?.mode ?? 'create';
    currentRecord.value = data?.record ?? null;

    await loadServerOptions().catch((error: unknown) => {
      console.error(error);
    });

    formApi.updateSchema([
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
        active: currentRecord.value.active ?? false,
        enabled: currentRecord.value.enabled ?? true,
        gatewayCode: currentRecord.value.gatewayCode || '',
        gatewayName: currentRecord.value.gatewayName || '',
        heartbeatIntervalSeconds:
          currentRecord.value.heartbeatIntervalSeconds ?? 60,
        localIp: currentRecord.value.localIp || '',
        localPort: currentRecord.value.localPort ?? 5060,
        publicIp: currentRecord.value.publicIp || '',
        publicPort: currentRecord.value.publicPort ?? 5060,
        registerExpiresSeconds:
          currentRecord.value.registerExpiresSeconds ?? 3600,
        remark: currentRecord.value.remark || '',
        rtpIp: currentRecord.value.rtpIp || '',
        serverId: currentRecord.value.serverId || undefined,
        sipDomain: currentRecord.value.sipDomain || '',
        sipId: currentRecord.value.sipId || '',
        sipPassword: '',
        transport: currentRecord.value.transport || 'UDP',
      });
    } else {
      formApi.resetForm();
      formApi.setValues({
        active: false,
        enabled: true,
        heartbeatIntervalSeconds: 60,
        localIp: '0.0.0.0',
        localPort: 5060,
        publicPort: 5060,
        registerExpiresSeconds: 3600,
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
