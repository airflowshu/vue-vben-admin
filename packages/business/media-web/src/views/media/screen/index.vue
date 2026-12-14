<script lang="ts" setup>
import type {
  MediaChannel,
  MediaScreen,
  MediaScreenDetail,
} from '../../../api/media/types';

import { computed, onMounted, reactive, ref } from 'vue';

import { Page } from '@vben/common-ui';
import { $t } from '@vben/locales';

import {
  Button,
  Drawer,
  Empty,
  Form,
  Input,
  message,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
} from 'ant-design-vue';

import { getMediaChannelList } from '../../../api/media/device';
import {
  deleteMediaScreen,
  getMediaScreenDetail,
  getMediaScreenList,
  saveMediaScreenLayout,
} from '../../../api/media/screen';

defineOptions({ name: 'MediaScreenPage' });

const loading = ref(false);
const saving = ref(false);
const open = ref(false);
const rows = ref<MediaScreen[]>([]);
const channels = ref<MediaChannel[]>([]);
const currentDetail = ref<MediaScreenDetail | null>(null);

const formModel = reactive<MediaScreenDetail>({
  screen: {
    screenName: '',
    layoutType: 'FOUR',
    enabled: true,
    isDefault: false,
  },
  slots: [],
});

const columns = computed(() => [
  { title: $t('media.screen.screenName'), dataIndex: 'screenName' },
  { title: $t('media.screen.layout'), dataIndex: 'layoutType' },
  { title: $t('media.screen.isDefault'), dataIndex: 'isDefault' },
  { title: $t('media.common.enabled'), dataIndex: 'enabled' },
  { title: $t('media.common.action'), key: 'action', width: 180 },
]);

const layoutOptions = computed(() => [
  { label: $t('media.screen.layoutOne'), value: 'ONE' },
  { label: $t('media.screen.layoutFour'), value: 'FOUR' },
  { label: $t('media.screen.layoutNine'), value: 'NINE' },
]);

function getLayoutTypeLabel(layoutType?: string) {
  if (layoutType === 'ONE') {
    return $t('media.screen.layoutOne');
  }
  if (layoutType === 'FOUR') {
    return $t('media.screen.layoutFour');
  }
  if (layoutType === 'NINE') {
    return $t('media.screen.layoutNine');
  }
  return layoutType || '-';
}

function createSearch() {
  return {
    pageNumber: 1,
    pageSize: 200,
    logic: 'AND' as const,
    orders: [{ column: 'createTime', asc: false }],
    items: [],
  };
}

function buildSlotsByLayout(layoutType: string) {
  let size = 9;
  if (layoutType === 'ONE') {
    size = 1;
  } else if (layoutType === 'FOUR') {
    size = 4;
  }
  return Array.from({ length: size }).map((_, index) => ({
    slotIndex: index,
    slotName: $t('media.screen.slotIndex', { index: index + 1 }),
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    sessionType: 'LIVE',
    channelId: undefined,
    optionsJson: '',
  }));
}

async function loadData() {
  loading.value = true;
  try {
    const [screenRows, channelRows] = await Promise.all([
      getMediaScreenList(createSearch()),
      getMediaChannelList(createSearch()),
    ]);
    rows.value = screenRows;
    channels.value = channelRows;
    if (screenRows[0]?.id) {
      await selectScreen(screenRows[0]);
    }
  } catch (error) {
    console.error(error);
    message.error($t('media.screen.loadFailed'));
  } finally {
    loading.value = false;
  }
}

async function selectScreen(row: MediaScreen) {
  if (!row.id) return;
  currentDetail.value = await getMediaScreenDetail(row.id);
}

function openForm(row?: MediaScreenDetail) {
  if (row) {
    formModel.screen = { ...row.screen };
    formModel.slots = row.slots.map((item) => ({ ...item }));
  } else {
    formModel.screen = {
      screenName: '',
      layoutType: 'FOUR',
      enabled: true,
      isDefault: false,
    };
    formModel.slots = buildSlotsByLayout('FOUR');
  }
  open.value = true;
}

function onLayoutChange(layoutType: string) {
  formModel.screen.layoutType = layoutType;
  formModel.slots = buildSlotsByLayout(layoutType);
}

async function submitForm() {
  saving.value = true;
  try {
    await saveMediaScreenLayout({
      id: formModel.screen.id,
      screenName: formModel.screen.screenName || '',
      layoutType: formModel.screen.layoutType || 'FOUR',
      layoutJson: formModel.screen.layoutJson,
      enabled: formModel.screen.enabled,
      isDefault: formModel.screen.isDefault,
      slots: formModel.slots.map((slot) => ({
        id: slot.id,
        slotIndex: slot.slotIndex || 0,
        slotName: slot.slotName,
        x: slot.x,
        y: slot.y,
        width: slot.width,
        height: slot.height,
        channelId: slot.channelId,
        sessionType: slot.sessionType,
        optionsJson: slot.optionsJson,
      })),
    });
    open.value = false;
    message.success($t('media.screen.saveSuccess'));
    await loadData();
  } catch (error) {
    console.error(error);
    message.error($t('media.common.saveFailed'));
  } finally {
    saving.value = false;
  }
}

async function removeScreen(row: MediaScreen) {
  if (!row.id) return;
  await deleteMediaScreen(row.id);
  message.success($t('media.common.deleteSuccess'));
  if (currentDetail.value?.screen.id === row.id) {
    currentDetail.value = null;
  }
  await loadData();
}

onMounted(() => {
  loadData();
});
</script>

<template>
  <Page auto-content-height>
    <div class="screen-page">
      <div class="screen-page__header">
        <div>
          <h3>{{ $t('media.screen.title') }}</h3>
          <p>{{ $t('media.screen.description') }}</p>
        </div>
        <Space>
          <Button @click="loadData">{{ $t('common.refresh') }}</Button>
          <Button type="primary" @click="openForm()">
            {{ $t('media.screen.addScreen') }}
          </Button>
        </Space>
      </div>

      <div class="screen-page__layout">
        <div class="screen-page__panel">
          <Table
            :columns="columns"
            :data-source="rows"
            :loading="loading"
            row-key="id"
            size="small"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.dataIndex === 'layoutType'">
                {{ getLayoutTypeLabel(record.layoutType) }}
              </template>
              <template v-else-if="column.dataIndex === 'isDefault'">
                {{ record.isDefault ? $t('common.yes') : $t('common.no') }}
              </template>
              <template v-else-if="column.dataIndex === 'enabled'">
                {{
                  record.enabled
                    ? $t('media.common.enabled')
                    : $t('media.common.disabled')
                }}
              </template>
              <template v-else-if="column.key === 'action'">
                <Space>
                  <Button size="small" @click="selectScreen(record)">
                    {{ $t('media.common.view') }}
                  </Button>
                  <Button
                    size="small"
                    @click="
                      openForm(
                        currentDetail && currentDetail.screen.id === record.id
                          ? currentDetail
                          : { screen: record, slots: [] },
                      )
                    "
                  >
                    {{ $t('media.common.edit') }}
                  </Button>
                  <Popconfirm
                    :title="$t('media.common.deleteConfirm')"
                    @confirm="removeScreen(record)"
                  >
                    <Button size="small" danger>
                      {{ $t('common.delete') }}
                    </Button>
                  </Popconfirm>
                </Space>
              </template>
            </template>
          </Table>
        </div>

        <div class="screen-page__panel">
          <template v-if="currentDetail">
            <div class="screen-page__preview">
              <div
                v-for="slot in currentDetail.slots"
                :key="slot.id || slot.slotIndex"
                class="screen-page__slot"
              >
                <div class="screen-page__slot-index">
                  {{
                    $t('media.screen.slotIndex', {
                      index: (slot.slotIndex || 0) + 1,
                    })
                  }}
                </div>
                <div>
                  {{
                    channels.find((item) => item.id === slot.channelId)
                      ?.channelName || $t('media.screen.unboundChannel')
                  }}
                </div>
              </div>
            </div>
          </template>
          <Empty v-else :description="$t('media.screen.selectScreenTip')" />
        </div>
      </div>

      <Drawer
        v-model:open="open"
        :title="
          formModel.screen.id
            ? $t('media.screen.editTitle')
            : $t('media.screen.createTitle')
        "
        :loading="saving"
        width="640px"
        @confirm="submitForm"
      >
        <Form layout="horizontal" label-class="drawer-form-label">
          <div class="screen-page__grid">
            <Form.Item :label="$t('media.screen.screenName')">
              <Input v-model:value="formModel.screen.screenName" />
            </Form.Item>
            <Form.Item :label="$t('media.screen.layoutType')">
              <Select
                v-model:value="formModel.screen.layoutType"
                :options="layoutOptions"
                @change="(value) => onLayoutChange(String(value || 'FOUR'))"
              />
            </Form.Item>
          </div>
          <div class="screen-page__grid">
            <Form.Item :label="$t('media.common.enabled')">
              <Switch v-model:checked="formModel.screen.enabled" />
            </Form.Item>
            <Form.Item :label="$t('media.screen.defaultScreen')">
              <Switch v-model:checked="formModel.screen.isDefault" />
            </Form.Item>
          </div>
          <Form.Item :label="$t('media.screen.layoutJson')">
            <Input.TextArea
              v-model:value="formModel.screen.layoutJson"
              :rows="3"
            />
          </Form.Item>
          <div class="screen-page__slots">
            <div
              v-for="slot in formModel.slots"
              :key="slot.slotIndex"
              class="screen-page__slot-form"
            >
              <strong>
                {{
                  $t('media.screen.slotIndex', {
                    index: (slot.slotIndex || 0) + 1,
                  })
                }}
              </strong>
              <Select
                v-model:value="slot.channelId"
                :options="
                  channels.map((item) => ({
                    label: `${item.channelName} (${item.channelCode})`,
                    value: item.id,
                  }))
                "
                allow-clear
                show-search
              />
            </div>
          </div>
        </Form>
      </Drawer>
    </div>
  </Page>
</template>

<style scoped>
.screen-page {
  --screen-panel-bg: hsl(var(--card));
  --screen-panel-border: hsl(var(--border));
  --screen-subtle-bg: hsl(var(--muted));
  --screen-subtle-border: hsl(var(--border));
  --screen-text: hsl(var(--foreground));
  --screen-muted-text: hsl(var(--muted-foreground));
  --screen-slot-bg: linear-gradient(135deg, #0f172a, #1f2937);
  --screen-slot-border: rgb(148 163 184 / 24%);
  --screen-slot-text: #f8fafc;
  --screen-slot-muted: rgb(248 250 252 / 72%);

  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--screen-text);
}

.screen-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.screen-page__header h3 {
  margin: 0;
  font-size: 20px;
}

.screen-page__header p {
  margin: 8px 0 0;
  color: var(--screen-muted-text);
}

.screen-page__layout {
  display: grid;
  grid-template-columns: 42% 1fr;
  gap: 16px;
}

.screen-page__panel {
  min-height: 420px;
  padding: 16px;
  background: var(--screen-panel-bg);
  border: 1px solid var(--screen-panel-border);
  border-radius: 16px;
}

.screen-page__preview {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.screen-page__slot {
  min-height: 120px;
  padding: 16px;
  color: var(--screen-slot-text);
  background: var(--screen-slot-bg);
  border: 1px solid var(--screen-slot-border);
  border-radius: 12px;
}

.screen-page__slot-index {
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--screen-slot-muted);
}

.screen-page__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.screen-page__slots {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.screen-page__slot-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  background: var(--screen-subtle-bg);
  border: 1px solid var(--screen-subtle-border);
  border-radius: 12px;
}

:global(.dark) .screen-page {
  --screen-panel-bg: color-mix(
    in srgb,
    hsl(var(--card)),
    hsl(var(--background)) 12%
  );
  --screen-subtle-bg: color-mix(
    in srgb,
    hsl(var(--muted)),
    hsl(var(--card)) 32%
  );
  --screen-subtle-border: color-mix(
    in srgb,
    hsl(var(--border)),
    hsl(var(--foreground)) 10%
  );
  --screen-slot-bg: linear-gradient(
    135deg,
    color-mix(in srgb, hsl(var(--primary)), hsl(var(--card)) 74%),
    color-mix(in srgb, hsl(var(--card)), #020617 34%)
  );
  --screen-slot-border: color-mix(
    in srgb,
    hsl(var(--primary)),
    hsl(var(--border)) 62%
  );
  --screen-slot-text: hsl(var(--foreground));
  --screen-slot-muted: hsl(var(--muted-foreground));
}

@media (width <= 1280px) {
  .screen-page__layout {
    grid-template-columns: 1fr;
  }
}

.drawer-form-label :deep(.ant-form-item-label) {
  flex-shrink: 0;
  width: 96px;
}

.drawer-form-label :deep(.ant-form-item-label > label) {
  width: 96px;
}
</style>
