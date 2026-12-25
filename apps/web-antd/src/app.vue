<script lang="ts" setup>
import { computed } from 'vue';

import { useAntdDesignTokens } from '@vben/hooks';
import { i18n, localeDirection } from '@vben/locales';
import { preferences, usePreferences } from '@vben/preferences';

import { App, ConfigProvider, theme } from 'ant-design-vue';

import { antdLocale } from '#/locales';

defineOptions({ name: 'App' });

const { isDark } = usePreferences();
const { tokens } = useAntdDesignTokens();
const direction = computed(() => localeDirection(i18n.global.locale.value));

const tokenTheme = computed(() => {
  const algorithm = isDark.value
    ? [theme.darkAlgorithm]
    : [theme.defaultAlgorithm];

  // antd 紧凑模式算法
  if (preferences.app.compact) {
    algorithm.push(theme.compactAlgorithm);
  }

  return {
    algorithm,
    token: tokens,
  };
});
</script>

<template>
  <ConfigProvider
    :direction="direction"
    :locale="antdLocale"
    :theme="tokenTheme"
  >
    <App>
      <RouterView />
    </App>
  </ConfigProvider>
</template>

<style>
/* 收紧全局业务页面与左侧菜单栏、顶部标签栏的外边距（保留显式传入 p-0 等 contentClass 的页面） */
[data-layout-region='page-content'].p-4 {
  padding: 10px 12px;
}
</style>
