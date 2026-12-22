<script lang="ts" setup>
import { ref, watch } from 'vue';

import { $t } from '@vben/locales';

import { Input, Modal } from 'ant-design-vue';

interface Props {
  action: 'approve' | 'reject';
  loading?: boolean;
  open: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
});

const emit = defineEmits<{
  cancel: [];
  submit: [comment: string];
}>();

const reviewComment = ref('');

watch(
  () => props.open,
  (value) => {
    if (value) {
      reviewComment.value = '';
    }
  },
);

function handleOk() {
  emit('submit', reviewComment.value);
}

function handleCancel() {
  emit('cancel');
}
</script>

<template>
  <Modal
    :open="open"
    :confirm-loading="loading"
    :title="
      action === 'approve'
        ? $t('cms.article.reviewApproveTitle')
        : $t('cms.article.reviewRejectTitle')
    "
    @ok="handleOk"
    @cancel="handleCancel"
  >
    <Input.TextArea
      v-model:value="reviewComment"
      :rows="4"
      :placeholder="$t('cms.article.reviewCommentPlaceholder')"
    />
  </Modal>
</template>
