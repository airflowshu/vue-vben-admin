<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';

import { $t } from '@vben/locales';

import {
  AudioMutedOutlined,
  FullscreenOutlined,
  ReloadOutlined,
  SoundOutlined,
  VideoCameraOutlined,
} from '@ant-design/icons-vue';
import { Button, Select, Spin, Tooltip } from 'ant-design-vue';
import Hls from 'hls.js';
import mpegts from 'mpegts.js';

interface Props {
  autoplay?: boolean;
  compact?: boolean;
  emptyText?: string;
  muted?: boolean;
  preferredProtocol?: string;
  title?: string;
  urls?: Record<string, string>;
}

defineOptions({ name: 'MediaPlayer' });

const props = withDefaults(defineProps<Props>(), {
  autoplay: true,
  compact: false,
  emptyText: '',
  muted: true,
  preferredProtocol: 'ws-flv',
  title: '',
  urls: () => ({}),
});

const emit = defineEmits<{
  error: [message: string];
  playing: [];
  protocolChange: [protocol: string];
}>();

const PROTOCOL_ORDER = [
  'ws-flv',
  'http-flv',
  'hls',
  'http-fmp4',
  'mp4',
] as const;
const MAX_RETRIES = 3;

const containerRef = ref<HTMLElement | null>(null);
const videoRef = ref<HTMLVideoElement | null>(null);
const activeProtocol = ref('');
const status = ref<'error' | 'idle' | 'loading' | 'playing'>('idle');
const errorText = ref('');
const isMuted = ref(props.muted);
const retryCount = ref(0);

let mpegtsPlayer: mpegts.Player | null = null;
let hlsPlayer: Hls | null = null;
let retryTimer: null | ReturnType<typeof setTimeout> = null;
let loadGeneration = 0;

const availableProtocols = computed(() => {
  const keys = Object.keys(props.urls ?? {}).filter((key) =>
    Boolean(props.urls?.[key]),
  );
  const ordered = PROTOCOL_ORDER.filter((p) => keys.includes(p));
  const extras = keys.filter(
    (k) =>
      !PROTOCOL_ORDER.includes(k as (typeof PROTOCOL_ORDER)[number]) &&
      !['rtmp', 'rtsp', 'ws-fmp4'].includes(k),
  );
  return [...ordered, ...extras];
});

const protocolOptions = computed(() =>
  availableProtocols.value.map((protocol) => ({
    label: protocol.toUpperCase(),
    value: protocol,
  })),
);

const activeUrl = computed(() =>
  activeProtocol.value ? props.urls?.[activeProtocol.value] || '' : '',
);

const isMp4Mode = computed(() => activeProtocol.value === 'mp4');

function pickInitialProtocol(): string {
  const list = availableProtocols.value;
  if (list.length === 0) return '';
  if (props.preferredProtocol && list.includes(props.preferredProtocol)) {
    return props.preferredProtocol;
  }
  return list[0] || '';
}

function clearRetryTimer() {
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function destroyPlayers() {
  clearRetryTimer();
  if (mpegtsPlayer) {
    try {
      mpegtsPlayer.pause();
      mpegtsPlayer.unload();
      mpegtsPlayer.detachMediaElement();
      mpegtsPlayer.destroy();
    } catch (error) {
      console.warn('mpegts player cleanup warning:', error);
    }
    mpegtsPlayer = null;
  }
  if (hlsPlayer) {
    try {
      hlsPlayer.destroy();
    } catch (error) {
      console.warn('hls player cleanup warning:', error);
    }
    hlsPlayer = null;
  }
  const video = videoRef.value;
  if (video) {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
}

function scheduleReconnect(reason: string, gen: number) {
  if (gen !== loadGeneration || !activeUrl.value) return;
  if (retryCount.value >= MAX_RETRIES) {
    status.value = 'error';
    errorText.value = reason;
    emit('error', reason);
    return;
  }
  retryCount.value += 1;
  status.value = 'loading';
  errorText.value = $t('media.player.reconnecting', {
    count: retryCount.value,
  });
  const delayMs = 1500 * retryCount.value;
  retryTimer = setTimeout(() => {
    if (gen === loadGeneration) {
      void startPlayback(false);
    }
  }, delayMs);
}

async function startPlayback(resetRetries = true) {
  const gen = ++loadGeneration;
  destroyPlayers();

  if (resetRetries) {
    retryCount.value = 0;
  }

  const url = activeUrl.value;
  const protocol = activeProtocol.value;
  if (!url || !protocol) {
    status.value = 'idle';
    errorText.value = '';
    return;
  }

  await nextTick();
  const video = videoRef.value;
  if (!video || gen !== loadGeneration) return;

  status.value = 'loading';
  errorText.value = '';
  video.muted = isMuted.value;

  const tryAutoPlay = () => {
    if (!props.autoplay) return;
    video.play().catch((error: unknown) => {
      console.warn('Autoplay blocked or deferred:', error);
    });
  };

  if (protocol === 'ws-flv' || protocol === 'http-flv') {
    if (!mpegts.isSupported()) {
      const msg = $t('media.player.unsupported', {
        protocol: protocol.toUpperCase(),
      });
      status.value = 'error';
      errorText.value = msg;
      emit('error', msg);
      return;
    }
    try {
      const player = mpegts.createPlayer(
        {
          isLive: true,
          type: 'flv',
          url,
        },
        {
          enableStashBuffer: false,
          enableWorker: false,
          liveBufferLatencyChasing: true,
          stashInitialSize: 128,
        },
      );
      player.attachMediaElement(video);
      player.on(mpegts.Events.ERROR, (errorType: string, detail: string) => {
        if (gen !== loadGeneration) return;
        const reason = `${errorType || 'flvError'}${detail ? `: ${detail}` : ''}`;
        scheduleReconnect(reason, gen);
      });
      player.load();
      mpegtsPlayer = player;
      tryAutoPlay();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      scheduleReconnect(reason, gen);
    }
    return;
  }

  if (protocol === 'hls') {
    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
      });
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (gen !== loadGeneration) return;
        tryAutoPlay();
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (gen !== loadGeneration || !data.fatal) return;
        scheduleReconnect(data.details || data.type || 'hlsError', gen);
      });
      hls.loadSource(url);
      hls.attachMedia(video);
      hlsPlayer = hls;
      return;
    }
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
      tryAutoPlay();
      return;
    }
    const msg = $t('media.player.unsupported', {
      protocol: protocol.toUpperCase(),
    });
    status.value = 'error';
    errorText.value = msg;
    emit('error', msg);
    return;
  }

  // http-fmp4 / native fallback
  video.src = url;
  tryAutoPlay();
}

function handleVideoPlaying() {
  retryCount.value = 0;
  status.value = 'playing';
  errorText.value = '';
  emit('playing');
}

function handleVideoError() {
  if (!activeUrl.value) return;
  if (mpegtsPlayer || hlsPlayer) return;
  if (isMp4Mode.value) {
    const msg = $t('media.player.streamDead');
    status.value = 'error';
    errorText.value = msg;
    emit('error', msg);
    return;
  }
  scheduleReconnect($t('media.player.streamDead'), loadGeneration);
}

function handleProtocolSelect(value: unknown) {
  const next = String(value || '');
  if (!next || next === activeProtocol.value) return;
  activeProtocol.value = next;
  emit('protocolChange', next);
  void startPlayback(true);
}

function toggleMute() {
  isMuted.value = !isMuted.value;
  if (videoRef.value) {
    videoRef.value.muted = isMuted.value;
  }
}

function toggleFullscreen() {
  const el = containerRef.value;
  if (!el) return;
  if (document.fullscreenElement) {
    void document.exitFullscreen();
  } else {
    void el.requestFullscreen?.();
  }
}

function reload() {
  void startPlayback(true);
}

function getVideoElement(): HTMLVideoElement | null {
  return videoRef.value;
}

async function captureSnapshot(): Promise<Blob | null> {
  const video = videoRef.value;
  if (!video || video.readyState < 2 || video.videoWidth <= 0) {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  );
}

watch(
  () => [props.urls, props.preferredProtocol] as const,
  () => {
    const nextProtocol = pickInitialProtocol();
    if (!nextProtocol) {
      activeProtocol.value = '';
      destroyPlayers();
      status.value = 'idle';
      errorText.value = '';
      return;
    }
    activeProtocol.value = nextProtocol;
    void startPlayback(true);
  },
  { deep: true, immediate: true },
);

watch(
  () => props.muted,
  (val) => {
    isMuted.value = val;
    if (videoRef.value) {
      videoRef.value.muted = val;
    }
  },
);

onBeforeUnmount(() => {
  loadGeneration += 1;
  destroyPlayers();
});

defineExpose({
  captureSnapshot,
  getVideoElement,
  reload,
});
</script>

<template>
  <div
    ref="containerRef"
    class="media-player"
    :class="{ 'media-player--compact': props.compact }"
  >
    <video
      v-show="activeUrl"
      ref="videoRef"
      class="media-player__video"
      crossorigin="anonymous"
      playsinline
      :controls="isMp4Mode || !props.compact"
      :muted="isMuted"
      @error="handleVideoError"
      @playing="handleVideoPlaying"
    ></video>

    <div v-if="!activeUrl" class="media-player__overlay">
      <VideoCameraOutlined class="media-player__empty-icon" />
      <span class="media-player__overlay-text">
        {{ props.emptyText || $t('media.player.empty') }}
      </span>
    </div>

    <div
      v-else-if="status === 'loading'"
      class="media-player__overlay media-player__overlay--translucent"
    >
      <Spin />
      <span class="media-player__overlay-text">
        {{ errorText || $t('media.player.loading') }}
      </span>
    </div>

    <div
      v-else-if="status === 'error'"
      class="media-player__overlay media-player__overlay--error"
    >
      <span class="media-player__overlay-text">
        {{ $t('media.player.failed', { reason: errorText }) }}
      </span>
      <Button size="small" type="primary" @click="reload">
        {{ $t('media.player.retry') }}
      </Button>
    </div>

    <div v-if="activeUrl" class="media-player__toolbar">
      <span v-if="props.title" class="media-player__title truncate">
        {{ props.title }}
      </span>
      <div class="media-player__controls">
        <Select
          v-if="protocolOptions.length > 1"
          :options="protocolOptions"
          size="small"
          class="media-player__proto-select"
          :value="activeProtocol"
          @change="handleProtocolSelect"
        />
        <Tooltip
          :title="isMuted ? $t('media.player.unmute') : $t('media.player.mute')"
        >
          <Button size="small" type="text" @click="toggleMute">
            <template #icon>
              <AudioMutedOutlined
                v-if="isMuted"
                class="media-player__ctrl-icon"
              />
              <SoundOutlined v-else class="media-player__ctrl-icon" />
            </template>
          </Button>
        </Tooltip>
        <Tooltip :title="$t('media.player.reload')">
          <Button size="small" type="text" @click="reload">
            <template #icon>
              <ReloadOutlined class="media-player__ctrl-icon" />
            </template>
          </Button>
        </Tooltip>
        <Tooltip :title="$t('media.player.fullscreen')">
          <Button size="small" type="text" @click="toggleFullscreen">
            <template #icon>
              <FullscreenOutlined class="media-player__ctrl-icon" />
            </template>
          </Button>
        </Tooltip>
      </div>
    </div>
  </div>
</template>

<style scoped>
.media-player {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 320px;
  overflow: hidden;
  background: #05070d;
  border: 1px solid hsl(var(--border));
  border-radius: 12px;
}

.media-player--compact {
  min-height: 180px;
  aspect-ratio: 16 / 9;
  border-radius: 8px;
}

.media-player__video {
  width: 100%;
  height: 100%;
  max-height: 480px;
  object-fit: contain;
  background: #05070d;
}

.media-player--compact .media-player__video {
  max-height: none;
  object-fit: cover;
}

.media-player__overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
  justify-content: center;
  padding: 16px;
  color: rgb(248 250 252 / 80%);
  text-align: center;
  background: #05070d;
}

.media-player__overlay--translucent {
  background: rgb(5 7 13 / 68%);
}

.media-player__overlay--error {
  background: rgb(24 9 11 / 86%);
}

.media-player__empty-icon {
  font-size: 30px;
  opacity: 0.55;
}

.media-player__overlay-text {
  max-width: 90%;
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: break-word;
}

.media-player__toolbar {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  color: #f8fafc;
  background: linear-gradient(180deg, rgb(2 6 23 / 78%), transparent);
  opacity: 0;
  transition: opacity 0.2s ease;
}

.media-player:hover .media-player__toolbar,
.media-player:focus-within .media-player__toolbar {
  opacity: 1;
}

.media-player__title {
  font-size: 12px;
  font-weight: 500;
}

.media-player__controls {
  display: flex;
  gap: 2px;
  align-items: center;
  margin-left: auto;
}

.media-player__proto-select {
  width: 96px;
}

.media-player__ctrl-icon {
  color: #f8fafc;
}
</style>
