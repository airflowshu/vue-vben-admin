import { createApp, watchEffect } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { registerLoadingDirective } from '@vben/common-ui/es/loading';
import { addCollection } from '@vben/icons';
import { preferences } from '@vben/preferences';
import { initStores } from '@vben/stores';
import '@vben/styles';
import '@vben/styles/antd';

import {
  installFlexbootModules,
  setFlexbootBaseRequestClient,
  setFlexbootRequestClient,
} from '@flexboot4/web-kit';
import { _api as iconifyApi } from '@iconify/vue';
import { useTitle } from '@vueuse/core';

import { baseRequestClient, requestClient } from '#/api/request';
import { $t, setupI18n } from '#/locales';
import { enabledFlexbootModules } from '#/modules/enabled';

import { initComponentAdapter } from './adapter/component';
import { initSetupVbenForm } from './adapter/form';
import App from './app.vue';
import { router } from './router';

// 禁用 Iconify 在线回源，保证离线部署环境零外网图标请求
iconifyApi.setFetch(() =>
  Promise.reject(new Error('Iconify remote fetch is disabled in offline mode')),
);

// 预加载本地图标集合，保证离线环境图标正常显示
async function loadAntDesignIcons() {
  const antDesignIcons = await import('@iconify-json/ant-design');
  addCollection(antDesignIcons.icons);
}

async function loadCarbonIcons() {
  const carbonIcons = await import('@iconify-json/carbon');
  addCollection(carbonIcons.icons);
}

async function loadMdiIcons() {
  const mdiIcons = await import('@iconify-json/mdi');
  addCollection(mdiIcons.icons);
}

async function loadLucideIcons() {
  const lucideIcons = await import('@iconify-json/lucide');
  addCollection(lucideIcons.icons);
}

async function bootstrap(namespace: string) {
  setFlexbootRequestClient(requestClient);
  setFlexbootBaseRequestClient(baseRequestClient);

  // 预加载本地图标集合，解决离线环境图标不显示问题
  await Promise.all([
    loadAntDesignIcons(),
    loadCarbonIcons(),
    loadMdiIcons(),
    loadLucideIcons(),
  ]);

  // 初始化组件适配器
  await initComponentAdapter();

  // 初始化表单组件
  await initSetupVbenForm();

  // // 设置弹窗的默认配置
  // setDefaultModalProps({
  //   fullscreenButton: false,
  // });
  // // 设置抽屉的默认配置
  // setDefaultDrawerProps({
  //   zIndex: 1020,
  // });

  const app = createApp(App);

  await installFlexbootModules(app, enabledFlexbootModules);

  // 注册v-loading指令
  registerLoadingDirective(app, {
    loading: 'loading', // 在这里可以自定义指令名称，也可以明确提供false表示不注册这个指令
    spinning: 'spinning',
  });

  // 国际化 i18n 配置
  await setupI18n(app);

  // 配置 pinia-tore
  await initStores(app, { namespace });

  // 安装权限指令
  registerAccessDirective(app);

  // 初始化 tippy
  const { initTippy } = await import('@vben/common-ui/es/tippy');
  initTippy(app);

  // 配置路由及路由守卫
  app.use(router);

  // 配置Motion插件
  const { MotionPlugin } = await import('@vben/plugins/motion');
  app.use(MotionPlugin);

  // 动态更新标题
  watchEffect(() => {
    if (preferences.app.dynamicTitle) {
      const routeTitle = router.currentRoute.value.meta?.title;
      const pageTitle =
        (routeTitle ? `${$t(routeTitle)} - ` : '') + preferences.app.name;
      useTitle(pageTitle);
    }
  });

  app.mount('#app');
}

export { bootstrap };
