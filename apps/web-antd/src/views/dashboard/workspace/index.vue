<script lang="ts" setup>
import type {
  WorkbenchProjectItem,
  WorkbenchQuickNavItem,
  WorkbenchTodoItem,
  WorkbenchTrendItem,
} from '@vben/common-ui';

import { computed, reactive } from 'vue';
import { useRouter } from 'vue-router';

import {
  AnalysisChartCard,
  WorkbenchHeader,
  WorkbenchProject,
  WorkbenchQuickNav,
  WorkbenchTodo,
  WorkbenchTrends,
} from '@vben/common-ui';
import { $t } from '@vben/locales';
import { preferences } from '@vben/preferences';
import { useUserStore } from '@vben/stores';
import { openWindow } from '@vben/utils';

import AnalyticsVisitsSource from '../analytics/analytics-visits-source.vue';

const userStore = useUserStore();

const linkText = (text: string) => `<a>${text}</a>`;

// 这是一个示例数据，实际项目中需要根据实际情况进行调整
// url 也可以是内部路由，在 navTo 方法中识别处理，进行内部跳转
// 例如：url: /dashboard/workspace
const projectItems = computed<WorkbenchProjectItem[]>(() => [
  {
    color: '',
    content: $t('app.dashboard.workspace.projects.githubDesc'),
    date: '2021-04-01',
    group: $t('app.dashboard.workspace.groups.openSource'),
    icon: 'carbon:logo-github',
    title: 'Github',
    url: 'https://github.com',
  },
  {
    color: '#3fb27f',
    content: $t('app.dashboard.workspace.projects.vueDesc'),
    date: '2021-04-01',
    group: $t('app.dashboard.workspace.groups.algorithm'),
    icon: 'ion:logo-vue',
    title: 'Vue',
    url: 'https://vuejs.org',
  },
  {
    color: '#e18525',
    content: $t('app.dashboard.workspace.projects.html5Desc'),
    date: '2021-04-01',
    group: $t('app.dashboard.workspace.groups.chill'),
    icon: 'ion:logo-html5',
    title: 'Html5',
    url: 'https://developer.mozilla.org/zh-CN/docs/Web/HTML',
  },
  {
    color: '#bf0c2c',
    content: $t('app.dashboard.workspace.projects.angularDesc'),
    date: '2021-04-01',
    group: $t('app.dashboard.workspace.groups.ui'),
    icon: 'ion:logo-angular',
    title: 'Angular',
    url: 'https://angular.io',
  },
  {
    color: '#00d8ff',
    content: $t('app.dashboard.workspace.projects.reactDesc'),
    date: '2021-04-01',
    group: $t('app.dashboard.workspace.groups.techGuru'),
    icon: 'bx:bxl-react',
    title: 'React',
    url: 'https://reactjs.org',
  },
  {
    color: '#EBD94E',
    content: $t('app.dashboard.workspace.projects.jsDesc'),
    date: '2021-04-01',
    group: $t('app.dashboard.workspace.groups.architecture'),
    icon: 'ion:logo-javascript',
    title: 'Js',
    url: 'https://developer.mozilla.org/zh-CN/docs/Web/JavaScript',
  },
]);

// 同样，这里的 url 也可以使用以 http 开头的外部链接
const quickNavItems = computed<WorkbenchQuickNavItem[]>(() => [
  {
    color: '#1fdaca',
    icon: 'ion:home-outline',
    title: $t('app.dashboard.workspace.quickNav.home'),
    url: '/',
  },
  {
    color: '#bf0c2c',
    icon: 'ion:grid-outline',
    title: $t('app.dashboard.workspace.quickNav.dashboard'),
    url: '/dashboard',
  },
  {
    color: '#e18525',
    icon: 'ion:layers-outline',
    title: $t('app.dashboard.workspace.quickNav.components'),
    url: '/demos/features/icons',
  },
  {
    color: '#3fb27f',
    icon: 'ion:settings-outline',
    title: $t('app.dashboard.workspace.quickNav.systemManagement'),
    url: '/demos/features/login-expired', // 这里的 URL 是示例，实际项目中需要根据实际情况进行调整
  },
  {
    color: '#4daf1bc9',
    icon: 'ion:key-outline',
    title: $t('app.dashboard.workspace.quickNav.accessManagement'),
    url: '/demos/access/page-control',
  },
  {
    color: '#00d8ff',
    icon: 'ion:bar-chart-outline',
    title: $t('app.dashboard.workspace.quickNav.charts'),
    url: '/analytics',
  },
]);

const todoCompleted = reactive({
  codeReview: false,
  dependencyUpdate: false,
  performance: true,
  securityCheck: false,
  uiBugFix: false,
});

const todoItems = computed<WorkbenchTodoItem[]>(() => [
  {
    get completed() {
      return todoCompleted.codeReview;
    },
    set completed(value: boolean) {
      todoCompleted.codeReview = value;
    },
    content: $t('app.dashboard.workspace.todos.codeReviewDesc'),
    date: '2024-07-30 11:00:00',
    title: $t('app.dashboard.workspace.todos.codeReview'),
  },
  {
    get completed() {
      return todoCompleted.performance;
    },
    set completed(value: boolean) {
      todoCompleted.performance = value;
    },
    content: $t('app.dashboard.workspace.todos.performanceDesc'),
    date: '2024-07-30 11:00:00',
    title: $t('app.dashboard.workspace.todos.performance'),
  },
  {
    get completed() {
      return todoCompleted.securityCheck;
    },
    set completed(value: boolean) {
      todoCompleted.securityCheck = value;
    },
    content: $t('app.dashboard.workspace.todos.securityCheckDesc'),
    date: '2024-07-30 11:00:00',
    title: $t('app.dashboard.workspace.todos.securityCheck'),
  },
  {
    get completed() {
      return todoCompleted.dependencyUpdate;
    },
    set completed(value: boolean) {
      todoCompleted.dependencyUpdate = value;
    },
    content: $t('app.dashboard.workspace.todos.dependencyUpdateDesc'),
    date: '2024-07-30 11:00:00',
    title: $t('app.dashboard.workspace.todos.dependencyUpdate'),
  },
  {
    get completed() {
      return todoCompleted.uiBugFix;
    },
    set completed(value: boolean) {
      todoCompleted.uiBugFix = value;
    },
    content: $t('app.dashboard.workspace.todos.uiBugFixDesc'),
    date: '2024-07-30 11:00:00',
    title: $t('app.dashboard.workspace.todos.uiBugFix'),
  },
]);

const trendItems = computed<WorkbenchTrendItem[]>(() => [
  {
    avatar: 'svg:avatar-1',
    content: $t('app.dashboard.workspace.trends.createdProject', [
      linkText($t('app.dashboard.workspace.groups.openSource')),
      linkText('Vue'),
    ]),
    date: $t('app.dashboard.workspace.time.justNow'),
    title: $t('app.dashboard.workspace.users.william'),
  },
  {
    avatar: 'svg:avatar-2',
    content: $t('app.dashboard.workspace.trends.followedUser', [
      linkText($t('app.dashboard.workspace.users.william')),
    ]),
    date: $t('app.dashboard.workspace.time.oneHourAgo'),
    title: $t('app.dashboard.workspace.users.ivan'),
  },
  {
    avatar: 'svg:avatar-3',
    content: $t('app.dashboard.workspace.trends.publishedPost', [
      linkText($t('app.dashboard.workspace.trends.personalPost')),
    ]),
    date: $t('app.dashboard.workspace.time.oneDayAgo'),
    title: $t('app.dashboard.workspace.users.chris'),
  },
  {
    avatar: 'svg:avatar-4',
    content: $t('app.dashboard.workspace.trends.publishedArticle', [
      linkText($t('app.dashboard.workspace.trends.articleVitePlugin')),
    ]),
    date: $t('app.dashboard.workspace.time.twoDaysAgo'),
    title: 'Vben',
  },
  {
    avatar: 'svg:avatar-1',
    content: $t('app.dashboard.workspace.trends.repliedIssue', [
      linkText($t('app.dashboard.workspace.users.jack')),
      linkText($t('app.dashboard.workspace.trends.questionOptimize')),
    ]),
    date: $t('app.dashboard.workspace.time.threeDaysAgo'),
    title: $t('app.dashboard.workspace.users.pete'),
  },
  {
    avatar: 'svg:avatar-2',
    content: $t('app.dashboard.workspace.trends.closedIssue', [
      linkText($t('app.dashboard.workspace.trends.questionRunProject')),
    ]),
    date: $t('app.dashboard.workspace.time.oneWeekAgo'),
    title: $t('app.dashboard.workspace.users.jack'),
  },
  {
    avatar: 'svg:avatar-3',
    content: $t('app.dashboard.workspace.trends.publishedPost', [
      linkText($t('app.dashboard.workspace.trends.personalPost')),
    ]),
    date: $t('app.dashboard.workspace.time.oneWeekAgo'),
    title: $t('app.dashboard.workspace.users.william'),
  },
  {
    avatar: 'svg:avatar-4',
    content: $t('app.dashboard.workspace.trends.pushedCode', [
      linkText('Github'),
    ]),
    date: '2021-04-01 20:00',
    title: $t('app.dashboard.workspace.users.william'),
  },
  {
    avatar: 'svg:avatar-4',
    content: $t('app.dashboard.workspace.trends.publishedArticle', [
      linkText($t('app.dashboard.workspace.trends.articleAdminVben')),
    ]),
    date: '2021-03-01 20:00',
    title: 'Vben',
  },
]);

const router = useRouter();

// 这是一个示例方法，实际项目中需要根据实际情况进行调整
// This is a sample method, adjust according to the actual project requirements
function navTo(nav: WorkbenchProjectItem | WorkbenchQuickNavItem) {
  if (nav.url?.startsWith('http')) {
    openWindow(nav.url);
    return;
  }
  if (nav.url?.startsWith('/')) {
    router.push(nav.url).catch((error) => {
      console.error('Navigation failed:', error);
    });
  } else {
    console.warn(`Unknown URL for navigation item: ${nav.title} -> ${nav.url}`);
  }
}
</script>

<template>
  <div class="p-5">
    <WorkbenchHeader
      :avatar="userStore.userInfo?.avatar || preferences.app.defaultAvatar"
    >
      <template #title>
        {{
          $t('app.dashboard.workspace.greeting', [
            userStore.userInfo?.realName || '',
          ])
        }}
      </template>
      <template #description>
        {{ $t('app.dashboard.workspace.weather') }}
      </template>
    </WorkbenchHeader>

    <div class="flex flex-col lg:flex-row">
      <div class="mr-4 w-full lg:w-3/5">
        <WorkbenchProject
          :items="projectItems"
          :title="$t('app.dashboard.workspace.projectsTitle')"
          @click="navTo"
        />
        <WorkbenchTrends
          :items="trendItems"
          class="mt-5"
          :title="$t('app.dashboard.workspace.trendsTitle')"
        />
      </div>
      <div class="w-full lg:w-2/5">
        <WorkbenchQuickNav
          :items="quickNavItems"
          class="lg:mt-0"
          :title="$t('app.dashboard.workspace.quickNavTitle')"
          @click="navTo"
        />
        <WorkbenchTodo
          :items="todoItems"
          class="mt-5"
          :title="$t('app.dashboard.workspace.todosTitle')"
        />
        <AnalysisChartCard
          class="mt-5"
          :title="$t('app.dashboard.analytics.visitSource')"
        >
          <AnalyticsVisitsSource />
        </AnalysisChartCard>
      </div>
    </div>
  </div>
</template>
