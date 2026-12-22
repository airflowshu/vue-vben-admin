<script lang="ts" setup>
import type {
  MediaChannel,
  MediaPlayResponse,
  MediaScreen,
  MediaScreenDetail,
  MediaScreenSlot,
} from '../../../api/media/types';

import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';

import { AccessControl } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import {
  Button,
  Empty,
  Input,
  message,
  Popconfirm,
  Space,
  Table,
  Tag,
} from 'ant-design-vue';

import {
  getMediaChannelList,
  startChannelLive,
  stopChannelLive,
} from '../../../api/media/device';
import {
  deleteMediaScreen,
  getMediaScreenDetail,
  getMediaScreenPage,
} from '../../../api/media/screen';
import { getMediaServerList } from '../../../api/media/server';
import MediaPlayer from '../../../components/MediaPlayer.vue';
import MediaServerHealthAlert from '../../../components/MediaServerHealthAlert.vue';
import ScreenFormDrawer from './components/screen-form-drawer.vue';

defineOptions({ name: 'MediaScreenPage' });

const loading = ref(false);
const hasHealthyServer = ref(true);
const keyword = ref('');
const pagination = reactive({ current: 1, pageSize: 10, total: 0 });
const rows = ref<MediaScreen[]>([]);
const channels = ref<MediaChannel[]>([]);
const currentDetail = ref<MediaScreenDetail | null>(null);
const slotSessions = reactive<Record<number, MediaPlayResponse>>({});
const slotLoading = reactive<Record<number, boolean>>({});

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: ScreenFormDrawer,
});

const columns = computed(() => [
  { dataIndex: 'screenName', title: $t('media.screen.screenName') },
  { dataIndex: 'layoutType', title: $t('media.screen.layout'), width: 120 },
  { dataIndex: 'isDefault', title: $t('media.screen.isDefault'), width: 70 },
  { key: 'action', title: $t('media.common.action'), width: 165 },
]);

const channelMap = computed(
  () => new Map(channels.value.map((item) => [item.id, item])),
);

const gridColumns = computed(() => {
  const layout = currentDetail.value?.screen.layoutType;
  if (layout === 'ONE') return 1;
  if (layout === 'NINE') return 3;
  return 2;
});

function getLayoutLabel(layoutType?: string) {
  if (layoutType === 'ONE') return $t('media.screen.layoutOne');
  if (layoutType === 'NINE') return $t('media.screen.layoutNine');
  return $t('media.screen.layoutFour');
}

async function stopAllSlots() {
  const entries = Object.entries(slotSessions);
  for (const [key] of entries) {
    Reflect.deleteProperty(slotSessions, Number(key));
  }
  await Promise.allSettled(
    entries
      .map(([, session]) => session.sessionId)
      .filter(Boolean)
      .map((id) => stopChannelLive(id)),
  );
}

async function stopSlot(slotIndex: number) {
  const active = slotSessions[slotIndex];
  if (!active) return;
  Reflect.deleteProperty(slotSessions, slotIndex);
  try {
    if (active.sessionId) {
      await stopChannelLive(active.sessionId);
    }
  } catch (error) {
    console.error(error);
  }
}

async function playSlot(slot: MediaScreenSlot) {
  const idx = slot.slotIndex ?? 0;
  if (!slot.channelId) return;
  slotLoading[idx] = true;
  try {
    await stopSlot(idx);
    const resp = await startChannelLive({
      channelId: slot.channelId,
      protocol: 'ws-flv',
    });
    slotSessions[idx] = resp;
  } catch (error) {
    console.error(error);
    message.error($t('media.screen.playSlotFailed', { index: idx + 1 }));
  } finally {
    slotLoading[idx] = false;
  }
}

async function playAllSlots() {
  const slots = currentDetail.value?.slots ?? [];
  await Promise.allSettled(
    slots
      .filter((slot) => Boolean(slot.channelId))
      .map((slot) => playSlot(slot)),
  );
}

async function loadMeta() {
  try {
    const [channelRows, serverRows] = await Promise.all([
      getMediaChannelList({
        items: [],
        logic: 'AND',
        orders: [{ asc: false, column: 'createTime' }],
        pageNumber: 1,
        pageSize: 500,
      }),
      getMediaServerList({
        items: [],
        logic: 'AND',
        orders: [{ asc: false, column: 'createTime' }],
        pageNumber: 1,
        pageSize: 50,
      }),
    ]);
    channels.value = channelRows ?? [];
    hasHealthyServer.value = (serverRows ?? []).some(
      (item) => item.enabled && item.status === 'HEALTHY',
    );
  } catch (error) {
    console.error(error);
  }
}

async function selectScreen(row: MediaScreen) {
  if (!row.id) return;
  await stopAllSlots();
  try {
    currentDetail.value = await getMediaScreenDetail(row.id);
  } catch (error) {
    console.error(error);
    message.error($t('media.screen.loadDetailFailed'));
  }
}

async function loadRows() {
  loading.value = true;
  try {
    const kw = keyword.value.trim();
    const res = await getMediaScreenPage({
      items: kw ? [{ field: 'screenName', op: 'like', val: kw }] : [],
      logic: 'AND',
      orders: [{ asc: false, column: 'createTime' }],
      pageNumber: pagination.current,
      pageSize: pagination.pageSize,
    });
    rows.value = res.records ?? [];
    pagination.total = res.totalRow ?? 0;

    if (!currentDetail.value && rows.value[0]?.id) {
      await selectScreen(rows.value[0]);
    }
  } catch (error) {
    console.error(error);
    message.error($t('media.screen.loadFailed'));
  } finally {
    loading.value = false;
  }
}

function handleTableChange(page: { current?: number; pageSize?: number }) {
  pagination.current = page.current ?? 1;
  pagination.pageSize = page.pageSize ?? 10;
  void loadRows();
}

function handleSearch() {
  pagination.current = 1;
  void loadRows();
}

function openCreate() {
  formDrawerApi.setData({ channels: channels.value, mode: 'create' }).open();
}

// 编辑任意行前先加载最新详情，避免清空未选中方案的槽位配置
async function openEdit(row: MediaScreen) {
  if (!row.id) return;
  try {
    const detail = await getMediaScreenDetail(row.id);
    formDrawerApi
      .setData({ channels: channels.value, detail, mode: 'edit' })
      .open();
  } catch (error) {
    console.error(error);
    message.error($t('media.screen.loadDetailFailed'));
  }
}

async function handleSaved(saved: MediaScreenDetail) {
  currentDetail.value = saved;
  await loadRows();
}

async function removeScreen(row: MediaScreen) {
  if (!row.id) return;
  try {
    if (currentDetail.value?.screen.id === row.id) {
      await stopAllSlots();
      currentDetail.value = null;
    }
    await deleteMediaScreen(row.id);
    message.success($t('media.common.deleteSuccess'));
    await loadRows();
  } catch (error) {
    console.error(error);
    message.error($t('media.common.deleteFailed'));
  }
}

onMounted(async () => {
  await Promise.all([loadMeta(), loadRows()]);
});

onBeforeUnmount(() => {
  void stopAllSlots();
});
</script>

<template>
  <Page auto-content-height>
    <div class="flex flex-col gap-3">
      <MediaServerHealthAlert :has-healthy-server="hasHealthyServer" />

      <div class="grid grid-cols-1 gap-4 xl:grid-cols-[420px_1fr]">
        <div class="rounded-xl border border-border bg-card p-4">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Input.Search
              v-model:value="keyword"
              allow-clear
              class="w-48"
              :placeholder="$t('media.screen.searchPlaceholder')"
              @search="handleSearch"
            />
            <AccessControl type="code" :codes="['media:screen:add']">
              <Button size="small" type="primary" @click="openCreate">
                {{ $t('media.screen.addScreen') }}
              </Button>
            </AccessControl>
          </div>

          <Table
            :columns="columns"
            :data-source="rows"
            :loading="loading"
            :pagination="{
              current: pagination.current,
              pageSize: pagination.pageSize,
              size: 'small',
              total: pagination.total,
            }"
            row-key="id"
            size="small"
            @change="handleTableChange"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.dataIndex === 'layoutType'">
                <Tag color="blue">{{ getLayoutLabel(record.layoutType) }}</Tag>
              </template>
              <template v-else-if="column.dataIndex === 'isDefault'">
                <Tag v-if="record.isDefault" color="gold">
                  {{ $t('common.yes') }}
                </Tag>
                <span v-else>-</span>
              </template>
              <template v-else-if="column.key === 'action'">
                <Space :size="2">
                  <Button
                    size="small"
                    type="link"
                    @click="selectScreen(record)"
                  >
                    {{ $t('media.common.view') }}
                  </Button>
                  <AccessControl
                    type="code"
                    :codes="['media:screen:edit', 'media:screen:save']"
                  >
                    <Button size="small" type="link" @click="openEdit(record)">
                      {{ $t('media.common.edit') }}
                    </Button>
                  </AccessControl>
                  <AccessControl type="code" :codes="['media:screen:delete']">
                    <Popconfirm
                      :title="$t('media.common.deleteConfirm')"
                      @confirm="removeScreen(record)"
                    >
                      <Button danger size="small" type="link">
                        {{ $t('common.delete') }}
                      </Button>
                    </Popconfirm>
                  </AccessControl>
                </Space>
              </template>
            </template>
          </Table>
        </div>

        <div class="rounded-xl border border-border bg-card p-4">
          <template v-if="currentDetail">
            <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="font-semibold">
                  {{ currentDetail.screen.screenName }}
                </span>
                <Tag color="blue">
                  {{ getLayoutLabel(currentDetail.screen.layoutType) }}
                </Tag>
              </div>
              <Space>
                <AccessControl type="code" :codes="['media:channel:live']">
                  <Button size="small" type="primary" @click="playAllSlots">
                    {{ $t('media.screen.playAll') }}
                  </Button>
                </AccessControl>
                <Button size="small" @click="stopAllSlots">
                  {{ $t('media.screen.stopAll') }}
                </Button>
              </Space>
            </div>

            <div
              class="grid gap-3"
              :style="{
                gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))`,
              }"
            >
              <div
                v-for="slot in currentDetail.slots"
                :key="slot.id || slot.slotIndex"
                class="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-2"
              >
                <div class="flex items-center justify-between gap-2 px-1">
                  <span class="truncate text-xs font-medium">
                    {{
                      $t('media.screen.slotIndex', {
                        index: (slot.slotIndex || 0) + 1,
                      })
                    }}
                    ·
                    {{
                      slot.channelId
                        ? channelMap.get(slot.channelId)?.channelName ||
                          slot.channelId
                        : $t('media.screen.unboundChannel')
                    }}
                  </span>
                  <Space v-if="slot.channelId" :size="2">
                    <AccessControl type="code" :codes="['media:channel:live']">
                      <Button
                        :loading="Boolean(slotLoading[slot.slotIndex ?? 0])"
                        size="small"
                        type="link"
                        @click="playSlot(slot)"
                      >
                        {{ $t('media.screen.playSlot') }}
                      </Button>
                    </AccessControl>
                    <Button
                      v-if="slotSessions[slot.slotIndex ?? 0]"
                      danger
                      size="small"
                      type="link"
                      @click="stopSlot(slot.slotIndex ?? 0)"
                    >
                      {{ $t('media.screen.stopSlot') }}
                    </Button>
                  </Space>
                </div>

                <MediaPlayer
                  compact
                  :empty-text="
                    slot.channelId
                      ? $t('media.player.empty')
                      : $t('media.screen.unboundChannel')
                  "
                  preferred-protocol="ws-flv"
                  :title="
                    slot.channelId
                      ? channelMap.get(slot.channelId)?.channelName || ''
                      : ''
                  "
                  :urls="slotSessions[slot.slotIndex ?? 0]?.urls || {}"
                />
              </div>
            </div>
          </template>
          <Empty v-else :description="$t('media.screen.selectScreenTip')" />
        </div>
      </div>

      <FormDrawer @success="handleSaved" />
    </div>
  </Page>
</template>
