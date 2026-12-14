<script lang="ts" setup>
import type { EchartsUIType } from '@vben/plugins/echarts';

import { onMounted, ref, watch } from 'vue';

import { $t, i18n } from '@vben/locales';
import { EchartsUI, useEcharts } from '@vben/plugins/echarts';

const chartRef = ref<EchartsUIType>();
const { renderEcharts } = useEcharts(chartRef);

function renderChart() {
  const visitLabel = $t('app.dashboard.analytics.visit');
  const trendLabel = $t('app.dashboard.analytics.trend');

  renderEcharts({
    legend: {
      bottom: 0,
      data: [visitLabel, trendLabel],
    },
    radar: {
      indicator: [
        {
          name: $t('app.dashboard.analytics.channels.web'),
        },
        {
          name: $t('app.dashboard.analytics.channels.mobile'),
        },
        {
          name: $t('app.dashboard.analytics.channels.ipad'),
        },
        {
          name: $t('app.dashboard.analytics.channels.client'),
        },
        {
          name: $t('app.dashboard.analytics.channels.thirdParty'),
        },
        {
          name: $t('app.dashboard.analytics.channels.other'),
        },
      ],
      radius: '60%',
      splitNumber: 8,
    },
    series: [
      {
        areaStyle: {
          opacity: 1,
          shadowBlur: 0,
          shadowColor: 'rgba(0,0,0,.2)',
          shadowOffsetX: 0,
          shadowOffsetY: 10,
        },
        data: [
          {
            itemStyle: {
              color: '#b6a2de',
            },
            name: visitLabel,
            value: [90, 50, 86, 40, 50, 20],
          },
          {
            itemStyle: {
              color: '#5ab1ef',
            },
            name: trendLabel,
            value: [70, 75, 70, 76, 20, 85],
          },
        ],
        itemStyle: {
          // borderColor: '#fff',
          borderRadius: 10,
          borderWidth: 2,
        },
        symbolSize: 0,
        type: 'radar',
      },
    ],
    tooltip: {},
  });
}

onMounted(() => {
  renderChart();
});

watch(
  () => i18n.global.locale.value,
  () => {
    renderChart();
  },
);
</script>

<template>
  <EchartsUI ref="chartRef" />
</template>
