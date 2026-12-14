<script setup lang="ts">
import type { UserMfaTotpSetupResult } from '@flexboot4/admin-web';

import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';

import { $t } from '@vben/locales';
import { useUserStore } from '@vben/stores';

import {
  bindSecurityEmailApi,
  bindSecurityPhoneApi,
  confirmMfaTotpApi,
  disableMfaTotpApi,
  sendSecurityEmailCodeApi,
  sendSecurityPhoneCodeApi,
  setupMfaTotpApi,
} from '@flexboot4/admin-web';
import { useQRCode } from '@vueuse/integrations/useQRCode';
import {
  Alert,
  Button,
  Divider,
  Drawer,
  Form,
  Input,
  message,
  Modal,
  Space,
  Tag,
} from 'ant-design-vue';

import { useAuthStore } from '#/store';

const userStore = useUserStore();
const authStore = useAuthStore();

type BindType = 'email' | 'phone';

const activeBindType = ref<BindType>('phone');
const modalOpen = ref(false);
const mfaSetupOpen = ref(false);
const mfaDisableOpen = ref(false);
const sending = ref(false);
const binding = ref(false);
const mfaSettingUp = ref(false);
const mfaConfirming = ref(false);
const mfaDisabling = ref(false);
const mfaSetup = ref<null | UserMfaTotpSetupResult>(null);
const countdown = ref(0);
let countdownTimer: null | ReturnType<typeof setTimeout> = null;

const formModel = reactive({
  code: '',
  email: '',
  phone: '',
});

const mfaBindForm = reactive({
  code: '',
  deviceName: $t('app.profile.security.defaultAuthenticatorApp'),
});

const mfaDisableForm = reactive({
  code: '',
  password: '',
});

const disabledMfaOkButtonProps = computed(() => ({
  disabled: mfaSettingUp.value || !mfaSetup.value,
}));

const securityPhoneBound = computed(
  () => userStore.userInfo?.securityPhoneBound === true,
);

const securityPhoneText = computed(() =>
  securityPhoneBound.value
    ? $t('app.profile.security.phoneBoundDesc', [
        userStore.userInfo?.securityPhoneMasked ?? '-',
      ])
    : $t('app.profile.security.phoneUnboundDesc'),
);

const securityEmailBound = computed(
  () => userStore.userInfo?.securityEmailBound === true,
);

const securityEmailText = computed(() =>
  securityEmailBound.value
    ? $t('app.profile.security.emailBoundDesc', [
        userStore.userInfo?.securityEmailMasked ?? '-',
      ])
    : $t('app.profile.security.emailUnboundDesc'),
);

const mfaEnabled = computed(() => userStore.userInfo?.mfaEnabled === true);

const mfaText = computed(() =>
  mfaEnabled.value
    ? $t('app.profile.security.mfaBoundDesc', [
        userStore.userInfo?.mfaDeviceName ??
          $t('app.profile.security.defaultAuthenticatorApp'),
      ])
    : $t('app.profile.security.mfaUnboundDesc'),
);

const mfaOtpAuthUri = computed(
  () => mfaSetup.value?.otpauthUri ?? 'about:blank',
);
const mfaQrCode = useQRCode(mfaOtpAuthUri);

const codeLength = computed(() =>
  activeBindType.value === 'phone'
    ? (authStore.loginOptions?.methods?.sms?.codeLength ?? 6)
    : 6,
);

const cooldownSeconds = computed(() =>
  activeBindType.value === 'phone'
    ? (authStore.loginOptions?.methods?.sms?.cooldownSeconds ?? 60)
    : 60,
);

const sendButtonText = computed(() =>
  countdown.value > 0
    ? $t('app.profile.security.retryAfterSeconds', [countdown.value])
    : $t('app.profile.security.sendCode'),
);

const securityItems = computed(() => [
  {
    action: securityPhoneBound.value
      ? $t('app.profile.security.actionChange')
      : $t('app.profile.security.actionBind'),
    description: securityPhoneText.value,
    key: 'securityPhone',
    status: securityPhoneBound.value
      ? $t('app.profile.security.statusBound')
      : $t('app.profile.security.statusUnbound'),
    statusColor: securityPhoneBound.value ? 'success' : 'warning',
    title: $t('app.profile.security.phoneTitle'),
  },
  {
    action: securityEmailBound.value
      ? $t('app.profile.security.actionChange')
      : $t('app.profile.security.actionBind'),
    description: securityEmailText.value,
    key: 'securityEmail',
    status: securityEmailBound.value
      ? $t('app.profile.security.statusBound')
      : $t('app.profile.security.statusUnbound'),
    statusColor: securityEmailBound.value ? 'success' : 'warning',
    title: $t('app.profile.security.emailTitle'),
  },
  {
    action: mfaEnabled.value
      ? $t('app.profile.security.actionUnbind')
      : $t('app.profile.security.actionBind'),
    description: mfaText.value,
    key: 'securityMfa',
    status: mfaEnabled.value
      ? $t('app.profile.security.statusBound')
      : $t('app.profile.security.statusUnbound'),
    statusColor: mfaEnabled.value ? 'success' : 'warning',
    title: $t('app.profile.security.mfaTitle'),
  },
]);

watch(modalOpen, (open) => {
  if (!open) {
    resetForm();
  }
});

watch(mfaSetupOpen, (open) => {
  if (!open) {
    resetMfaBindForm();
  }
});

watch(mfaDisableOpen, (open) => {
  if (!open) {
    resetMfaDisableForm();
  }
});

const modalTitle = computed(() => {
  if (activeBindType.value === 'email') {
    return securityEmailBound.value
      ? $t('app.profile.security.changeEmailModalTitle')
      : $t('app.profile.security.bindEmailModalTitle');
  }
  return securityPhoneBound.value
    ? $t('app.profile.security.changePhoneModalTitle')
    : $t('app.profile.security.bindPhoneModalTitle');
});

const inputLabel = computed(() =>
  activeBindType.value === 'email'
    ? $t('app.profile.security.emailLabel')
    : $t('app.profile.security.phoneLabel'),
);

const inputPlaceholder = computed(() =>
  activeBindType.value === 'email'
    ? $t('app.profile.security.emailPlaceholder')
    : $t('app.profile.security.phonePlaceholder'),
);

const codePlaceholder = computed(() =>
  activeBindType.value === 'email'
    ? $t('app.profile.security.emailCodePlaceholder')
    : $t('app.profile.security.smsCodePlaceholder'),
);

function openBindModal(type: BindType) {
  activeBindType.value = type;
  modalOpen.value = true;
  if (type === 'phone') {
    authStore.fetchLoginOptions().catch(() => {});
  }
}

function handleItemAction(key: string) {
  switch (key) {
    case 'securityEmail': {
      openBindModal('email');

      break;
    }
    case 'securityMfa': {
      if (mfaEnabled.value) {
        mfaDisableOpen.value = true;
      } else {
        openMfaSetupModal();
      }

      break;
    }
    case 'securityPhone': {
      openBindModal('phone');

      break;
    }
    // No default
  }
}

async function openMfaSetupModal() {
  mfaBindForm.deviceName = $t('app.profile.security.defaultAuthenticatorApp');
  mfaSetupOpen.value = true;
  mfaSettingUp.value = true;
  try {
    mfaSetup.value = await setupMfaTotpApi();
  } finally {
    mfaSettingUp.value = false;
  }
}

function normalizePhone(value: string) {
  return value.trim().replaceAll(/\s+/g, '');
}

function validatePhone() {
  const phone = normalizePhone(formModel.phone);
  if (!/^1[3-9]\d{9}$/.test(phone)) {
    message.warning($t('app.profile.security.invalidPhone'));
    return '';
  }
  formModel.phone = phone;
  return phone;
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function validateEmail() {
  const email = normalizeEmail(formModel.email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    message.warning($t('app.profile.security.invalidEmail'));
    return '';
  }
  formModel.email = email;
  return email;
}

async function handleSendCode() {
  const target =
    activeBindType.value === 'email' ? validateEmail() : validatePhone();
  if (!target || countdown.value > 0) {
    return;
  }
  try {
    sending.value = true;
    await (activeBindType.value === 'email'
      ? sendSecurityEmailCodeApi(target)
      : sendSecurityPhoneCodeApi(target));
    message.success($t('app.profile.security.codeSent'));
    startCountdown();
  } finally {
    sending.value = false;
  }
}

async function handleBindPhone() {
  const target =
    activeBindType.value === 'email' ? validateEmail() : validatePhone();
  if (!target) {
    return;
  }
  const code = formModel.code.trim();
  if (code.length !== codeLength.value) {
    message.warning(
      $t('app.profile.security.codeLengthRequired', [codeLength.value]),
    );
    return;
  }

  try {
    binding.value = true;
    if (activeBindType.value === 'email') {
      const wasBound = securityEmailBound.value;
      await bindSecurityEmailApi({ code, email: target });
      await authStore.fetchUserInfo();
      message.success(
        wasBound
          ? $t('app.profile.security.emailUpdated')
          : $t('app.profile.security.emailBoundSuccess'),
      );
    } else {
      const wasBound = securityPhoneBound.value;
      await bindSecurityPhoneApi({ code, phone: target });
      await authStore.fetchUserInfo();
      message.success(
        wasBound
          ? $t('app.profile.security.phoneUpdated')
          : $t('app.profile.security.phoneBoundSuccess'),
      );
    }
    modalOpen.value = false;
  } finally {
    binding.value = false;
  }
}

async function handleConfirmMfa() {
  const code = mfaBindForm.code.trim();
  if (!/^\d{6}$/.test(code)) {
    message.warning($t('app.auth.mfaCodeRequired'));
    return;
  }

  try {
    mfaConfirming.value = true;
    await confirmMfaTotpApi({
      code,
      deviceName:
        mfaBindForm.deviceName.trim() ||
        $t('app.profile.security.defaultAuthenticatorApp'),
    });
    await authStore.fetchUserInfo();
    message.success($t('app.profile.security.mfaBoundSuccess'));
    mfaSetupOpen.value = false;
  } finally {
    mfaConfirming.value = false;
  }
}

async function handleDisableMfa() {
  const password = mfaDisableForm.password;
  const code = mfaDisableForm.code.trim();
  if (!password) {
    message.warning($t('app.profile.security.currentPasswordRequired'));
    return;
  }
  if (!/^\d{6}$/.test(code)) {
    message.warning($t('app.auth.mfaCodeRequired'));
    return;
  }

  try {
    mfaDisabling.value = true;
    await disableMfaTotpApi({ code, password });
    await authStore.fetchUserInfo();
    message.success($t('app.profile.security.mfaUnboundSuccess'));
    mfaDisableOpen.value = false;
  } finally {
    mfaDisabling.value = false;
  }
}

function startCountdown() {
  clearCountdown();
  countdown.value = cooldownSeconds.value;
  tickCountdown();
}

function tickCountdown() {
  if (countdown.value <= 0) {
    clearCountdown();
    return;
  }
  countdownTimer = setTimeout(() => {
    countdown.value -= 1;
    tickCountdown();
  }, 1000);
}

function clearCountdown() {
  if (countdownTimer) {
    clearTimeout(countdownTimer);
    countdownTimer = null;
  }
}

function resetForm() {
  formModel.phone = '';
  formModel.email = '';
  formModel.code = '';
  sending.value = false;
  binding.value = false;
  countdown.value = 0;
  clearCountdown();
}

function resetMfaBindForm() {
  mfaSetup.value = null;
  mfaBindForm.code = '';
  mfaBindForm.deviceName = $t('app.profile.security.defaultAuthenticatorApp');
  mfaSettingUp.value = false;
  mfaConfirming.value = false;
}

function resetMfaDisableForm() {
  mfaDisableForm.code = '';
  mfaDisableForm.password = '';
  mfaDisabling.value = false;
}

onBeforeUnmount(() => {
  clearCountdown();
});
</script>

<template>
  <div class="security-settings">
    <div
      v-for="item in securityItems"
      :key="item.key"
      class="security-settings__item"
    >
      <div class="security-settings__content">
        <div class="security-settings__title-row">
          <span class="security-settings__title">{{ item.title }}</span>
          <Tag :color="item.statusColor">{{ item.status }}</Tag>
        </div>
        <div class="security-settings__description">
          {{ item.description }}
        </div>
      </div>
      <Button type="link" @click="handleItemAction(item.key)">
        {{ item.action }}
      </Button>
    </div>

    <Modal
      v-model:open="modalOpen"
      :confirm-loading="binding"
      :title="modalTitle"
      destroy-on-close
      :ok-text="$t('app.profile.security.confirmBind')"
      @ok="handleBindPhone"
    >
      <Form layout="vertical" class="pt-2">
        <Form.Item :label="inputLabel" required>
          <Input
            v-if="activeBindType === 'phone'"
            v-model:value="formModel.phone"
            :disabled="binding"
            allow-clear
            :maxlength="11"
            :placeholder="inputPlaceholder"
          />
          <Input
            v-else
            v-model:value="formModel.email"
            :disabled="binding"
            allow-clear
            :maxlength="120"
            :placeholder="inputPlaceholder"
          />
        </Form.Item>
        <Form.Item :label="$t('app.profile.security.codeLabel')" required>
          <Space.Compact class="w-full">
            <Input
              v-model:value="formModel.code"
              :disabled="binding"
              :maxlength="codeLength"
              :placeholder="codePlaceholder"
            />
            <Button
              :disabled="countdown > 0 || binding"
              :loading="sending"
              @click="handleSendCode"
            >
              {{ sendButtonText }}
            </Button>
          </Space.Compact>
        </Form.Item>
      </Form>
    </Modal>

    <Drawer
      v-model:open="mfaSetupOpen"
      destroy-on-close
      :title="$t('app.profile.security.bindMfaTitle')"
      width="560px"
    >
      <div v-if="mfaSettingUp" class="security-settings__mfa-loading">
        {{ $t('app.profile.security.generatingMfaQr') }}
      </div>
      <div v-else-if="mfaSetup" class="security-settings__mfa-setup">
        <Alert
          :message="$t('app.profile.security.mfaReplaceNotice')"
          show-icon
          type="info"
        />
        <div class="security-settings__mfa-qr">
          <img :src="mfaQrCode" :alt="$t('app.profile.security.mfaQrAlt')" />
        </div>
        <div class="security-settings__mfa-copy">
          {{ $t('app.profile.security.mfaScanTip') }}
        </div>
        <Divider>{{ $t('app.profile.security.mfaAccountName') }}</Divider>
        <Input :value="mfaSetup.accountName" readonly />
        <Divider>{{ $t('app.profile.security.mfaManualKey') }}</Divider>
        <Input :value="mfaSetup.manualKey" readonly />
        <Form class="mt-4" layout="vertical">
          <Form.Item :label="$t('app.profile.security.mfaDeviceName')">
            <Input
              v-model:value="mfaBindForm.deviceName"
              :maxlength="120"
              :placeholder="$t('app.profile.security.mfaDeviceNamePlaceholder')"
            />
          </Form.Item>
          <Form.Item :label="$t('app.profile.security.mfaCodeLabel')" required>
            <Input
              v-model:value="mfaBindForm.code"
              :maxlength="6"
              autocomplete="one-time-code"
              :placeholder="$t('app.auth.mfaCodePlaceholder')"
            />
          </Form.Item>
        </Form>
      </div>
      <template #footer>
        <Space>
          <Button @click="mfaSetupOpen = false">
            {{ $t('app.profile.security.cancel') }}
          </Button>
          <Button
            :disabled="disabledMfaOkButtonProps.disabled"
            :loading="mfaConfirming"
            type="primary"
            @click="handleConfirmMfa"
          >
            {{ $t('app.profile.security.confirmBind') }}
          </Button>
        </Space>
      </template>
    </Drawer>

    <Modal
      v-model:open="mfaDisableOpen"
      :confirm-loading="mfaDisabling"
      destroy-on-close
      :ok-text="$t('app.profile.security.confirmUnbind')"
      :title="$t('app.profile.security.unbindMfaTitle')"
      @ok="handleDisableMfa"
    >
      <Form class="pt-2" layout="vertical">
        <Alert
          class="mb-4"
          :message="$t('app.profile.security.mfaUnbindWarning')"
          show-icon
          type="warning"
        />
        <Form.Item
          :label="$t('app.profile.security.currentPasswordLabel')"
          required
        >
          <Input.Password
            v-model:value="mfaDisableForm.password"
            autocomplete="current-password"
            :placeholder="$t('app.profile.security.currentPasswordPlaceholder')"
          />
        </Form.Item>
        <Form.Item :label="$t('app.profile.security.mfaCodeLabel')" required>
          <Input
            v-model:value="mfaDisableForm.code"
            :maxlength="6"
            autocomplete="one-time-code"
            :placeholder="$t('app.auth.mfaCodePlaceholder')"
          />
        </Form.Item>
      </Form>
    </Modal>
  </div>
</template>

<style scoped>
.security-settings {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.security-settings__item {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  border: 1px solid hsl(var(--border));
  border-radius: 8px;
}

.security-settings__content {
  min-width: 0;
}

.security-settings__title-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.security-settings__title {
  font-size: 16px;
  font-weight: 500;
}

.security-settings__description {
  margin-top: 6px;
  color: hsl(var(--muted-foreground));
}

.security-settings__mfa-loading {
  padding: 32px 0;
  color: hsl(var(--muted-foreground));
  text-align: center;
}

.security-settings__mfa-setup {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.security-settings__mfa-qr {
  display: flex;
  justify-content: center;
}

.security-settings__mfa-qr img {
  width: 196px;
  height: 196px;
  padding: 8px;
  background: #fff;
  border: 1px solid hsl(var(--border));
  border-radius: 8px;
}

.security-settings__mfa-copy {
  color: hsl(var(--muted-foreground));
  text-align: center;
}
</style>
