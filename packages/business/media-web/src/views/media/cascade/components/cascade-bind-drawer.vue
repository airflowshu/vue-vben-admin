<script lang="ts" setup>
import type {
  MediaCascadePlatform,
  MediaChannel,
} from '../../../../api/media/types';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import {
  Button,
  Empty,
  Input,
  message,
  Space,
  Switch,
  Table,
} from 'ant-design-vue';

import {
  getCascadeBindings,
  saveCascadeBindings,
} from '../../../../api/media/cascade';

interface BindingRow {
  channelCode: string;
  channelId: string;
  channelName: string;
  enabled: boolean;
  gbChannelCode: string;
  id?: string;
  liveEnabled: boolean;
  playbackEnabled: boolean;
}

interface DrawerData {
  channels: MediaChannel[];
  platform: MediaCascadePlatform;
}

const emit = defineEmits<{
  success: [];
}>();

const loading = ref(false);
const keyword = ref('');
const platform = ref<MediaCascadePlatform | null>(null);
const rows = ref<BindingRow[]>([]);

const filteredRows = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  if (!q) return rows.value;
  return rows.value.filter(
    (item) =>
      item.channelName.toLowerCase().includes(q) ||
      item.channelCode.toLowerCase().includes(q) ||
      item.gbChannelCode.toLowerCase().includes(q),
  );
});

const columns = computed(() => [
  {
    dataIndex: 'channelName',
    key: 'channel',
    title: $t('media.cascade.bindChannelColumn'),
  },
  {
    align: 'center' as const,
    key: 'enabled',
    title: $t('media.cascade.bindEnabledColumn'),
    width: 90,
  },
  {
    align: 'center' as const,
    key: 'liveEnabled',
    title: $t('media.cascade.bindLiveColumn'),
    width: 90,
  },
  {
    align: 'center' as const,
    key: 'playbackEnabled',
    title: $t('media.cascade.bindPlaybackColumn'),
    width: 90,
  },
  {
    key: 'gbChannelCode',
    title: $t('media.cascade.bindCodeColumn'),
    width: 240,
  },
]);

function setAll(enabled: boolean) {
  for (const row of filteredRows.value) {
    row.enabled = enabled;
    if (enabled) {
      row.liveEnabled = true;
      row.playbackEnabled = true;
    }
  }
}

function onToggleEnabled(channelId: string, checked: boolean) {
  const row = rows.value.find((item) => item.channelId === channelId);
  if (!row) return;
  row.enabled = checked;
  if (checked && !row.liveEnabled && !row.playbackEnabled) {
    row.liveEnabled = true;
    row.playbackEnabled = true;
  }
}

function onGbCodeChange(channelId: string, value: string) {
  const row = rows.value.find((item) => item.channelId === channelId);
  if (!row) return;
  row.gbChannelCode = value;
  if (!row.enabled && value.trim()) {
    row.enabled = true;
    row.liveEnabled = true;
  }
}

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[760px]',
  onConfirm: async () => {
    if (!platform.value?.id) return;
    drawerApi.lock();
    try {
      await saveCascadeBindings({
        bindings: rows.value
          .filter((item) => item.enabled)
          .map((item) => ({
            channelId: item.channelId,
            enabled: true,
            gbChannelCode: item.gbChannelCode.trim() || item.channelCode,
            id: item.id,
            liveEnabled: item.liveEnabled,
            playbackEnabled: item.playbackEnabled,
          })),
        platformId: platform.value.id,
      });
      message.success($t('media.cascade.bindingSaveSuccess'));
      emit('success');
      drawerApi.close();
    } catch (error) {
      console.error(error);
      message.error($t('media.cascade.bindingSaveFailed'));
    } finally {
      drawerApi.unlock();
    }
  },
  onOpenChange: async (isOpen) => {
    if (!isOpen) return;
    const data = drawerApi.getData();
    platform.value = data?.platform ?? null;
    keyword.value = '';
    if (!platform.value?.id) return;

    loading.value = true;
    try {
      const existing = await getCascadeBindings(platform.value.id);
      const map = new Map(
        existing.map((item) => [item.binding.channelId, item.binding]),
      );
      rows.value = (data?.channels ?? [])
        .filter((ch): ch is MediaChannel & { id: string } => Boolean(ch.id))
        .map((ch) => {
          const found = map.get(ch.id);
          return {
            channelCode: ch.channelCode || '',
            channelId: ch.id,
            channelName: ch.channelName || ch.channelCode || ch.id,
            enabled: Boolean(found?.enabled),
            gbChannelCode: found?.gbChannelCode || ch.channelCode || ch.id,
            id: found?.id,
            liveEnabled: found ? Boolean(found.liveEnabled) : true,
            playbackEnabled: found ? Boolean(found.playbackEnabled) : true,
          };
        });
    } catch (error) {
      console.error(error);
      message.error($t('media.cascade.bindingLoadFailed'));
    } finally {
      loading.value = false;
    }
  },
});
</script>

<template>
  <Drawer
    :title="`${$t('media.cascade.bind')}${platform?.platformName ? ` - ${platform.platformName}` : ''}`"
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <Input.Search
        v-model:value="keyword"
        allow-clear
        class="max-w-xs"
        :placeholder="$t('media.cascade.bindSearchPlaceholder')"
      />
      <Space>
        <Button size="small" @click="setAll(true)">
          {{ $t('media.cascade.selectAll') }}
        </Button>
        <Button size="small" @click="setAll(false)">
          {{ $t('media.cascade.unselectAll') }}
        </Button>
      </Space>
    </div>

    <Table
      v-if="rows.length > 0"
      :columns="columns"
      :data-source="filteredRows"
      :loading="loading"
      :pagination="{ pageSize: 10 }"
      row-key="channelId"
      size="small"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'channel'">
          <div class="flex flex-col">
            <span class="font-medium">{{ record.channelName }}</span>
            <span class="text-xs text-muted-foreground">
              {{ record.channelCode }}
            </span>
          </div>
        </template>
        <template v-else-if="column.key === 'enabled'">
          <Switch
            :checked="record.enabled"
            size="small"
            @update:checked="
              (val) =>
                onToggleEnabled(String(record.channelId ?? ''), Boolean(val))
            "
          />
        </template>
        <template v-else-if="column.key === 'liveEnabled'">
          <Switch
            v-model:checked="record.liveEnabled"
            :disabled="!record.enabled"
            size="small"
          />
        </template>
        <template v-else-if="column.key === 'playbackEnabled'">
          <Switch
            v-model:checked="record.playbackEnabled"
            :disabled="!record.enabled"
            size="small"
          />
        </template>
        <template v-else-if="column.key === 'gbChannelCode'">
          <Input
            size="small"
            :value="record.gbChannelCode"
            @update:value="
              (val) =>
                onGbCodeChange(String(record.channelId ?? ''), String(val))
            "
          />
        </template>
      </template>
    </Table>
    <Empty v-else :description="$t('media.cascade.noChannelsToBind')" />
  </Drawer>
</template>
