import type { Locale } from 'ant-design-vue/es/locale';

import type { App } from 'vue';

import type { LocaleSetupOptions } from '@vben/locales';

import {
  $t,
  setupI18n as coreSetup,
  createDayjsLocale,
  createMessageLoader,
  createUiLocale,
  defineLocaleConfig,
} from '@vben/locales';
import { vxeLocaleAdapter, vxeLocales } from '@vben/plugins/vxe-table/locales';
import {
  preferences,
  preferencesManager,
  updatePreferences,
} from '@vben/preferences';

import { loadFlexbootModuleMessages } from '@flexboot4/web-kit';
import dayjs from 'dayjs';

import { enabledFlexbootModules } from '#/modules/enabled';

const { adapter: ui, locale: antdLocale } = createUiLocale<Locale>();
const loadAppMessages = createMessageLoader(
  import.meta.glob('./langs/**/*.json'),
);

async function loadMessages(lang: string) {
  const [appLocaleMessages, moduleLocaleMessages] = await Promise.all([
    loadAppMessages(lang),
    loadFlexbootModuleMessages(enabledFlexbootModules, lang),
  ]);
  return {
    ...appLocaleMessages,
    ...moduleLocaleMessages,
  };
}

const localeConfig = defineLocaleConfig({
  adapters: {
    dayjs: createDayjsLocale(dayjs.locale),
    ui,
    vxe: vxeLocaleAdapter,
  },
  languages: {
    'zh-CN': {
      label: '简体中文',
      resources: {
        dayjs: () => import('dayjs/locale/zh-cn'),
        ui: () => import('ant-design-vue/es/locale/zh_CN'),
        vxe: vxeLocales['zh-CN'],
      },
    },
    'en-US': {
      label: 'English',
      resources: {
        dayjs: () => import('dayjs/locale/en'),
        ui: () => import('ant-design-vue/es/locale/en_US'),
        vxe: vxeLocales['en-US'],
      },
    },
  },
  loadMessages,
});

export type AppLocale = keyof typeof localeConfig.languages;

async function setupI18n(app: App, options: LocaleSetupOptions = {}) {
  await coreSetup(app, {
    ...localeConfig,
    defaultLocale: preferencesManager.getInitialPreferences().app.locale,
    initialLocale: preferences.app.locale,
    missingWarn: !import.meta.env.PROD,
    ...options,
    onLocaleChanged(locale) {
      if (preferences.app.locale !== locale) {
        updatePreferences({ app: { locale } });
      }
      return options.onLocaleChanged?.(locale);
    },
  });
}

export { $t, antdLocale, setupI18n };
