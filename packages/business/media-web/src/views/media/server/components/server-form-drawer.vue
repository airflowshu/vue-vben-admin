<script lang="ts" setup>
import type { MediaServer } from '../../../../api/media/types';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenForm, z } from '@flexboot4/web-kit/adapter/form';
import { message } from 'ant-design-vue';

import {
  createMediaServer,
  updateMediaServer,
} from '../../../../api/media/server';

interface DrawerData {
  mode: 'create' | 'edit';
  record?: MediaServer;
}

const emit = defineEmits<{
  success: [];
}>();

const mode = ref<'create' | 'edit'>('create');
const currentRecord = ref<MediaServer | null>(null);

const drawerTitle = computed(() =>
  mode.value === 'create'
    ? $t('media.server.createTitle')
    : $t('media.server.editTitle'),
);

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  wrapperClass: 'grid-cols-1 md:grid-cols-2',
  schema: [
    {
      component: 'Input',
      fieldName: 'serverName',
      label: $t('media.server.serverName'),
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'defaultStreamApp',
      label: $t('media.server.defaultStreamApp'),
      defaultValue: 'rtp',
    },
    {
      component: 'Input',
      fieldName: 'baseUrl',
      label: $t('media.server.baseUrl'),
      formItemClass: 'md:col-span-2',
      componentProps: {
        placeholder: $t('media.server.baseUrlPlaceholder'),
      },
      rules: z
        .string()
        .min(1, $t('media.server.baseUrl'))
        .refine(
          (val) => /^https?:\/\/.+/.test(val.trim()),
          $t('media.server.baseUrlInvalid'),
        ),
    },
    {
      component: 'InputPassword',
      fieldName: 'apiSecret',
      label: $t('media.server.apiSecret'),
    },
    {
      component: 'InputPassword',
      fieldName: 'hookSecret',
      label: $t('media.server.hookSecret'),
    },
    {
      component: 'Input',
      fieldName: 'playDomain',
      label: $t('media.server.playDomain'),
      formItemClass: 'md:col-span-2',
      componentProps: {
        placeholder: $t('media.server.playDomainPlaceholder'),
      },
    },
    {
      component: 'Input',
      fieldName: 'publicHost',
      label: $t('media.server.publicHost'),
    },
    {
      component: 'Input',
      fieldName: 'rtpIp',
      label: $t('media.common.rtpIp'),
    },
    {
      component: 'InputNumber',
      fieldName: 'rtpPortStart',
      label: $t('media.common.rtpPortStart'),
      componentProps: { max: 65_535, min: 0 },
    },
    {
      component: 'InputNumber',
      fieldName: 'rtpPortEnd',
      label: $t('media.common.rtpPortEnd'),
      componentProps: { max: 65_535, min: 0 },
    },
    {
      component: 'Switch',
      fieldName: 'enabled',
      label: $t('media.common.enabled'),
      defaultValue: true,
    },
    {
      component: 'Switch',
      fieldName: 'hookEnabled',
      label: $t('media.server.hookEnabled'),
      defaultValue: true,
    },
    {
      component: 'Textarea',
      fieldName: 'remark',
      label: $t('media.common.remark'),
      formItemClass: 'md:col-span-2',
      componentProps: { rows: 3 },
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
      const values = await formApi.getValues<Partial<MediaServer>>();
      const payload: Partial<MediaServer> = {
        ...values,
        serverType: currentRecord.value?.serverType || 'ZLMEDIAKIT',
      };
      if (mode.value === 'edit') {
        if (!payload.apiSecret?.trim()) delete payload.apiSecret;
        if (!payload.hookSecret?.trim()) delete payload.hookSecret;
        if (currentRecord.value?.id) {
          await updateMediaServer(currentRecord.value.id, payload);
        }
      } else {
        await createMediaServer(payload);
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
  onOpenChange: (isOpen) => {
    if (!isOpen) return;
    const data = drawerApi.getData();
    mode.value = data?.mode ?? 'create';
    currentRecord.value = data?.record ?? null;

    formApi.updateSchema([
      {
        fieldName: 'apiSecret',
        componentProps: {
          placeholder:
            mode.value === 'edit' && currentRecord.value?.apiSecretConfigured
              ? $t('media.common.secretKeepTip')
              : '',
        },
      },
      {
        fieldName: 'hookSecret',
        componentProps: {
          placeholder:
            mode.value === 'edit' && currentRecord.value?.hookSecretConfigured
              ? $t('media.common.secretKeepTip')
              : '',
        },
      },
    ]);

    if (mode.value === 'edit' && currentRecord.value) {
      formApi.setValues({
        apiSecret: '',
        baseUrl: currentRecord.value.baseUrl || '',
        defaultStreamApp: currentRecord.value.defaultStreamApp || 'rtp',
        enabled: currentRecord.value.enabled ?? true,
        hookEnabled: currentRecord.value.hookEnabled ?? true,
        hookSecret: '',
        playDomain: currentRecord.value.playDomain || '',
        publicHost: currentRecord.value.publicHost || '',
        remark: currentRecord.value.remark || '',
        rtpIp: currentRecord.value.rtpIp || '',
        rtpPortEnd: currentRecord.value.rtpPortEnd ?? undefined,
        rtpPortStart: currentRecord.value.rtpPortStart ?? undefined,
        serverName: currentRecord.value.serverName || '',
      });
    } else {
      formApi.resetForm();
      formApi.setValues({
        defaultStreamApp: 'rtp',
        enabled: true,
        hookEnabled: true,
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
