<script setup lang="ts">
import { computed } from 'vue';

import { ProfileNotificationSetting } from '@vben/common-ui';
import { $t } from '@vben/locales';

const formSchema = computed(() => {
  return [
    {
      value: true,
      fieldName: 'accountPassword',
      label: $t('app.profile.notification.accountPassword'),
      description: $t('app.profile.notification.accountPasswordDesc'),
    },
    {
      value: true,
      fieldName: 'systemMessage',
      label: $t('app.profile.notification.systemMessage'),
      description: $t('app.profile.notification.systemMessageDesc'),
    },
    {
      value: true,
      fieldName: 'todoTask',
      label: $t('app.profile.notification.todoTask'),
      description: $t('app.profile.notification.todoTaskDesc'),
    },
  ];
});
</script>
<template>
  <ProfileNotificationSetting :form-schema="formSchema" />
</template>
