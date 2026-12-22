<script lang="ts" setup>
import { useRouter } from 'vue-router';

import { $t } from '@vben/locales';

import { Alert, Button, Space } from 'ant-design-vue';

interface Props {
  hasHealthyServer?: boolean;
}

defineOptions({ name: 'MediaServerHealthAlert' });

const props = withDefaults(defineProps<Props>(), {
  hasHealthyServer: true,
});

const router = useRouter();

function goTo(path: string) {
  void router.push(path);
}
</script>

<template>
  <Alert
    v-if="!props.hasHealthyServer"
    :message="$t('media.guide.noHealthyServer')"
    show-icon
    type="warning"
  >
    <template #action>
      <Space :size="8">
        <Button size="small" @click="goTo('/media/guide')">
          {{ $t('media.guide.openGuide') }}
        </Button>
        <Button size="small" type="primary" @click="goTo('/media/server')">
          {{ $t('media.guide.stepServer') }}
        </Button>
      </Space>
    </template>
  </Alert>
</template>
