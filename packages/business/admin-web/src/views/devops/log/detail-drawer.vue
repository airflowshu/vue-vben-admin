<script lang="ts" setup>
import { computed } from 'vue';

import { JsonViewer, useVbenDrawer } from '@vben/common-ui';
import { $t } from '@vben/locales';

import {
  DesktopOutlined,
  MobileOutlined,
  TabletOutlined,
} from '@ant-design/icons-vue';
import { Card, Empty } from 'ant-design-vue';

interface OperLogDetail {
  [key: string]: any;
  jsonResult?: Record<string, any>;
  operParam?: Record<string, any>;
}

const detailData = computed<Partial<OperLogDetail>>(() => {
  return drawerApi.getData() || {};
});

// 获取实际的请求参数，如果最外层有args则取args内部数据
const operParamValue = computed(() => {
  const { operParam } = detailData.value;
  if (!operParam) return null;
  // 如果最外层有 args 字段，则只渲染 args 内部
  if ('args' in operParam && operParam.args) {
    return operParam.args;
  }
  return operParam;
});

// 获取实际的返回结果，如果最外层有args则取args内部数据
const jsonResultValue = computed(() => {
  const { jsonResult } = detailData.value;
  if (!jsonResult) return null;
  // 如果最外层有 args 字段，则只渲染 args 内部
  if ('args' in jsonResult && jsonResult.args) {
    return jsonResult.args;
  }
  return jsonResult;
});

// 错误信息
const errorMsgValue = computed(() => {
  const { errorMsg } = detailData.value;
  if (errorMsg && errorMsg.trim()) {
    return errorMsg;
  }
  return null;
});

// 扩展参数
const extParamsValue = computed(() => {
  const { extParams } = detailData.value;
  if (extParams && Object.keys(extParams).length > 0) {
    return extParams;
  }
  return null;
});

// 终端信息
interface TerminalInfo {
  agentName?: string;
  agentVersion?: string;
  deviceBrand?: string;
  deviceName?: string;
  osName?: string;
  osVersion?: string;
}

const terminalValue = computed(() => {
  const { terminal } = detailData.value;
  if (terminal && typeof terminal === 'object') {
    return terminal as TerminalInfo;
  }
  return null;
});

// 判断设备类型
const terminalType = computed(() => {
  const { deviceBrand, deviceName, osName } = terminalValue.value || {};
  const lowerBrand = (deviceBrand || '').toLowerCase();
  const lowerName = (deviceName || '').toLowerCase();
  const lowerOs = (osName || '').toLowerCase();

  // 常见手机品牌
  const mobileBrands = [
    'apple',
    'samsung',
    'xiaomi',
    'huawei',
    'oppo',
    'vivo',
    'oneplus',
    'realme',
    'iqoo',
    'google',
    'nokia',
    'motorola',
    'sony',
    'lg',
  ];

  // 常见平板关键词
  const padKeywords = ['ipad', 'tablet', 'pad', 'tab'];

  // 判断是否为手机
  if (
    mobileBrands.some((brand) => lowerBrand.includes(brand)) ||
    (lowerOs.includes('android') &&
      !padKeywords.some((k) => lowerName.includes(k)))
  ) {
    return 'mobile';
  }

  // 判断是否为平板
  if (
    padKeywords.some((k) => lowerName.includes(k)) ||
    lowerName.includes('tab') ||
    lowerBrand.includes('ipad') ||
    lowerBrand.includes('tablet')
  ) {
    return 'pad';
  }

  return 'pc';
});

const terminalIconComponent = computed(() => {
  switch (terminalType.value) {
    case 'mobile': {
      return MobileOutlined;
    }
    case 'pad': {
      return TabletOutlined;
    }
    default: {
      return DesktopOutlined;
    }
  }
});

const [Drawer, drawerApi] = useVbenDrawer<OperLogDetail>({
  connectedComponent: undefined,
  destroyOnClose: true,
  placement: 'right',
  showCancelButton: false,
  showConfirmButton: false,
  width: '600px',
} as any);
</script>

<template>
  <Drawer :title="$t('devops.log.detailTitle')" class="w-[600px]">
    <div class="flex flex-col gap-4">
      <!-- 请求参数 -->
      <Card :title="$t('devops.log.requestParams')" size="small">
        <JsonViewer
          v-if="operParamValue && Object.keys(operParamValue).length > 0"
          :value="operParamValue"
          copyable
          :expand-depth="2"
          boxed
        />
        <Empty v-else :description="$t('devops.log.noRequestParams')" />
      </Card>

      <!-- 返回结果 -->
      <Card
        v-if="jsonResultValue && Object.keys(jsonResultValue).length > 0"
        :title="$t('devops.log.responseResult')"
        size="small"
      >
        <JsonViewer :value="jsonResultValue" copyable :expand-depth="2" boxed />
      </Card>

      <!-- 错误信息 -->
      <Card
        v-if="errorMsgValue"
        :title="$t('devops.log.errorMessage')"
        size="small"
      >
        <div class="error-message text-red-600">{{ errorMsgValue }}</div>
      </Card>

      <!-- 扩展参数 -->
      <Card
        v-if="extParamsValue"
        :title="$t('devops.log.extParams')"
        size="small"
      >
        <JsonViewer :value="extParamsValue" copyable :expand-depth="2" boxed />
      </Card>

      <!-- 终端信息 -->
      <Card
        v-if="terminalValue"
        :title="$t('devops.log.terminalInfo')"
        size="small"
      >
        <div class="terminal-card">
          <div class="terminal-header">
            <div class="terminal-icon" :class="`icon-${terminalType}`">
              <component :is="terminalIconComponent" />
            </div>
            <div class="terminal-title">
              <span class="device-name">
                {{ terminalValue.agentName }}
                {{ terminalValue.agentVersion }}
              </span>
              <span class="device-brand">
                {{ terminalValue.deviceBrand }}
                {{ terminalValue.deviceName }}
              </span>
            </div>
          </div>
          <div class="terminal-info">
            <div class="info-item">
              <span class="label">{{ $t('devops.log.operatingSystem') }}</span>
              <span class="value"
                >{{ terminalValue.osName }} {{ terminalValue.osVersion }}</span
              >
            </div>
          </div>
        </div>
      </Card>
    </div>
  </Drawer>
</template>

<style lang="scss" scoped>
.terminal-card {
  .terminal-header {
    display: flex;
    gap: 12px;
    align-items: center;
    padding-bottom: 12px;
    margin-bottom: 12px;
    border-bottom: 1px solid hsl(var(--border));

    .terminal-icon {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      color: white;
      border-radius: 12px;

      &.icon-mobile {
        background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);
      }

      &.icon-pad {
        background: linear-gradient(135deg, #fc4a1a 0%, #f7b733 100%);
      }

      &.icon-pc {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      }
    }

    .terminal-title {
      display: flex;
      flex-direction: column;
      gap: 4px;

      .device-name {
        font-size: 16px;
        font-weight: 600;
        color: hsl(var(--foreground));
      }

      .device-brand {
        font-size: 13px;
        color: hsl(var(--muted-foreground));
      }
    }
  }

  .terminal-info {
    .info-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 0;

      .label {
        font-size: 14px;
        color: hsl(var(--muted-foreground));
      }

      .value {
        font-size: 14px;
        font-weight: 500;
        color: hsl(var(--foreground));
      }
    }
  }
}

.error-message {
  max-height: 300px;
  overflow-y: auto;
  word-break: break-all;
  overflow-wrap: break-word;
  white-space: pre-wrap;
}
</style>
