<script lang="ts" setup>
import type {
  MediaChannel,
  MediaScreenDetail,
  MediaScreenSlot,
} from '../../../../api/media/types';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useVbenForm } from '@flexboot4/web-kit/adapter/form';
import { message, Select } from 'ant-design-vue';

import { saveMediaScreenLayout } from '../../../../api/media/screen';

interface DrawerData {
  channels: MediaChannel[];
  detail?: MediaScreenDetail;
  mode: 'create' | 'edit';
}

const emit = defineEmits<{
  success: [detail: MediaScreenDetail];
}>();

const mode = ref<'create' | 'edit'>('create');
const currentId = ref<string | undefined>(undefined);
const channels = ref<MediaChannel[]>([]);
const slots = ref<MediaScreenSlot[]>([]);

const drawerTitle = computed(() =>
  mode.value === 'create'
    ? $t('media.screen.createTitle')
    : $t('media.screen.editTitle'),
);

const channelOptions = computed(() =>
  channels.value.map((item) => ({
    label: `${item.channelName || item.channelCode} (${item.channelCode || item.id})`,
    value: item.id,
  })),
);

function layoutSize(layoutType: string): number {
  if (layoutType === 'ONE') return 1;
  if (layoutType === 'NINE') return 9;
  return 4;
}

// 切换布局时保留已有槽位上的通道绑定，避免误清空用户配置
function resizeSlotsPreservingBindings(layoutType: string) {
  const size = layoutSize(layoutType);
  const byIndex = new Map<number, MediaScreenSlot>();
  for (const slot of slots.value) {
    if (typeof slot.slotIndex === 'number') {
      byIndex.set(slot.slotIndex, slot);
    }
  }
  const cols = Math.round(Math.sqrt(size));
  slots.value = Array.from({ length: size }).map((_, index) => {
    const existing = byIndex.get(index);
    return {
      channelId: existing?.channelId,
      height: 1,
      id: existing?.id,
      optionsJson: existing?.optionsJson || '',
      sessionType: existing?.sessionType || 'LIVE',
      slotIndex: index,
      slotName:
        existing?.slotName ||
        $t('media.screen.slotIndex', { index: index + 1 }),
      width: 1,
      x: index % cols,
      y: Math.floor(index / cols),
    };
  });
}

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  wrapperClass: 'grid-cols-1 md:grid-cols-2',
  schema: [
    {
      component: 'Input',
      fieldName: 'screenName',
      label: $t('media.screen.screenName'),
      rules: 'required',
    },
    {
      component: 'Select',
      fieldName: 'layoutType',
      label: $t('media.screen.layoutType'),
      defaultValue: 'FOUR',
      rules: 'selectRequired',
      componentProps: {
        onChange: (value: unknown) => {
          resizeSlotsPreservingBindings(String(value || 'FOUR'));
        },
        options: [
          { label: $t('media.screen.layoutOne'), value: 'ONE' },
          { label: $t('media.screen.layoutFour'), value: 'FOUR' },
          { label: $t('media.screen.layoutNine'), value: 'NINE' },
        ],
      },
    },
    {
      component: 'Switch',
      fieldName: 'enabled',
      label: $t('media.common.enabled'),
      defaultValue: true,
    },
    {
      component: 'Switch',
      fieldName: 'isDefault',
      label: $t('media.screen.defaultScreen'),
      defaultValue: false,
    },
    {
      component: 'Textarea',
      fieldName: 'layoutJson',
      label: $t('media.screen.layoutJson'),
      formItemClass: 'md:col-span-2',
      componentProps: { rows: 2 },
    },
  ],
});

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[680px]',
  onConfirm: async () => {
    const { valid } = await formApi.validate();
    if (!valid) return;
    drawerApi.lock();
    try {
      const values = await formApi.getValues<{
        enabled?: boolean;
        isDefault?: boolean;
        layoutJson?: string;
        layoutType?: string;
        screenName?: string;
      }>();
      const saved = await saveMediaScreenLayout({
        enabled: values.enabled ?? true,
        id: currentId.value,
        isDefault: values.isDefault ?? false,
        layoutJson: values.layoutJson,
        layoutType: values.layoutType || 'FOUR',
        screenName: values.screenName?.trim() || '',
        slots: slots.value.map((slot, idx) => ({
          channelId: slot.channelId || undefined,
          height: slot.height ?? 1,
          id: slot.id,
          optionsJson: slot.optionsJson,
          sessionType: slot.sessionType || 'LIVE',
          slotIndex: slot.slotIndex ?? idx,
          slotName: slot.slotName,
          width: slot.width ?? 1,
          x: slot.x ?? 0,
          y: slot.y ?? 0,
        })),
      });
      message.success($t('media.screen.saveSuccess'));
      emit('success', saved);
      drawerApi.close();
    } catch (error) {
      console.error(error);
      message.error($t('media.screen.saveFailed'));
    } finally {
      drawerApi.unlock();
    }
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) return;
    const data = drawerApi.getData();
    mode.value = data?.mode ?? 'create';
    channels.value = data?.channels ?? [];

    if (mode.value === 'edit' && data?.detail) {
      const { screen, slots: detailSlots } = data.detail;
      currentId.value = screen.id;
      slots.value = detailSlots.map((item) => ({ ...item }));
      const layoutType = screen.layoutType || 'FOUR';
      resizeSlotsPreservingBindings(layoutType);
      formApi.setValues({
        enabled: screen.enabled ?? true,
        isDefault: screen.isDefault ?? false,
        layoutJson: screen.layoutJson || '',
        layoutType,
        screenName: screen.screenName || '',
      });
    } else {
      currentId.value = undefined;
      slots.value = [];
      resizeSlotsPreservingBindings('FOUR');
      formApi.resetForm();
      formApi.setValues({
        enabled: true,
        isDefault: false,
        layoutType: 'FOUR',
      });
    }
  },
});
</script>

<template>
  <Drawer :title="drawerTitle">
    <Form />
    <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div
        v-for="slot in slots"
        :key="slot.slotIndex"
        class="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3"
      >
        <strong class="text-xs font-medium text-foreground">
          {{
            $t('media.screen.slotIndex', { index: (slot.slotIndex || 0) + 1 })
          }}
        </strong>
        <Select
          v-model:value="slot.channelId"
          allow-clear
          class="w-full"
          option-filter-prop="label"
          :options="channelOptions"
          :placeholder="$t('media.screen.unboundChannel')"
          show-search
        />
      </div>
    </div>
  </Drawer>
</template>
