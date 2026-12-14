<script setup lang="ts">
import type { Recordable } from '@vben/types';

import type { VbenFormSchema } from '#/adapter/form';

import { computed, ref } from 'vue';

import { ProfilePasswordSetting, z } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { updateCurrentUserPasswordApi } from '@flexboot4/admin-web';
import { message } from 'ant-design-vue';

import { useAuthStore } from '#/store';

const authStore = useAuthStore();
const loading = ref(false);

const formSchema = computed((): VbenFormSchema[] => {
  return [
    {
      fieldName: 'oldPassword',
      label: $t('app.profile.password.oldPassword'),
      component: 'VbenInputPassword',
      componentProps: {
        placeholder: $t('app.profile.password.oldPasswordPlaceholder'),
      },
      rules: z
        .string()
        .min(1, { message: $t('app.profile.password.oldPasswordPlaceholder') }),
    },
    {
      fieldName: 'newPassword',
      label: $t('app.profile.password.newPassword'),
      component: 'VbenInputPassword',
      componentProps: {
        passwordStrength: true,
        placeholder: $t('app.profile.password.newPasswordPlaceholder'),
      },
      rules: z
        .string()
        .min(1, { message: $t('app.profile.password.newPasswordPlaceholder') })
        .min(8, { message: $t('app.profile.password.minLength') }),
    },
    {
      fieldName: 'confirmPassword',
      label: $t('app.profile.password.confirmPassword'),
      component: 'VbenInputPassword',
      componentProps: {
        passwordStrength: true,
        placeholder: $t('app.profile.password.confirmPasswordPlaceholder'),
      },
      dependencies: {
        rules(values) {
          const { newPassword } = values;
          return z
            .string({
              error: $t('app.profile.password.confirmPasswordPlaceholder'),
            })
            .min(1, {
              message: $t('app.profile.password.confirmPasswordPlaceholder'),
            })
            .min(8, { message: $t('app.profile.password.minLength') })
            .refine((value) => value === newPassword, {
              message: $t('app.profile.password.passwordMismatch'),
            });
        },
        triggerFields: ['newPassword'],
      },
    },
  ];
});

async function handleSubmit(values: Recordable<any>) {
  loading.value = true;
  try {
    await updateCurrentUserPasswordApi({
      confirmPassword: values.confirmPassword,
      newPassword: values.newPassword,
      oldPassword: values.oldPassword,
    });
    message.success($t('app.profile.password.updateSuccess'));
    await authStore.logout(false);
  } finally {
    loading.value = false;
  }
}
</script>
<template>
  <ProfilePasswordSetting
    class="w-1/3"
    :form-schema="formSchema"
    :loading="loading"
    @submit="handleSubmit"
  />
</template>
