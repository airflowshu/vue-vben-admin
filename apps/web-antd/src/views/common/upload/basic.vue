<script setup lang="ts">
import { $t } from '@vben/locales';

import { message } from 'ant-design-vue';
import Upload from 'ant-design-vue/es/upload';

const props = defineProps<{
  maxCount?: number;
}>();

const emit = defineEmits<{
  change: [fileList: any[]];
}>();

const handleChange = (info: any) => {
  const { fileList, file } = info;

  // 状态包括：uploading done error removed
  if (file.status === 'uploading') {
    // 上传中
  }
  if (file.status === 'done') {
    message.success($t('app.upload.common.fileUploadSuccess', [file.name]));
    emit('change', fileList);
  } else if (file.status === 'error') {
    message.error($t('app.upload.common.fileUploadFailed', [file.name]));
  }
};

const handleDrop = (e: DragEvent) => {
  console.warn(e.dataTransfer?.files);
};
</script>

<template>
  <div>
    <Upload
      name="file"
      :max-count="props.maxCount"
      multiple
      action="https://www.mocky.io/v2/5cc8019a300000980a055e76"
      @change="handleChange"
      @drop="handleDrop"
    >
      <a-button type="primary">
        <UploadOutlined />
        {{ $t('app.upload.basic.clickToUpload') }}
      </a-button>
    </Upload>
    <div class="mt-2 text-gray-500 text-sm">
      {{ $t('app.upload.basic.hint') }}
    </div>
  </div>
</template>
