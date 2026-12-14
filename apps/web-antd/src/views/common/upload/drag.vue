<script setup lang="ts">
import { $t } from '@vben/locales';

import { InboxOutlined } from '@ant-design/icons-vue';
import { message } from 'ant-design-vue';
import Upload from 'ant-design-vue/es/upload';

const handleChange = (info: any) => {
  const { fileList } = info;
  const status = fileList[fileList.length - 1]?.status;
  if (status === 'done') {
    message.success(
      $t('app.upload.common.fileUploadSuccess', [
        fileList[fileList.length - 1].name,
      ]),
    );
  } else if (status === 'error') {
    message.error(
      $t('app.upload.common.fileUploadFailed', [
        fileList[fileList.length - 1].name,
      ]),
    );
  }
};

const beforeUpload = (file: any) => {
  const isLt2M = file.size / 1024 / 1024 < 2;
  if (!isLt2M) {
    message.error($t('app.upload.common.fileSizeLimit2M'));
  }
  return false; // 阻止自动上传，改为手动控制
};
</script>

<template>
  <Upload
    name="file"
    multiple
    directory
    action="https://www.mocky.io/v2/5cc8019a300000980a055e76"
    @change="handleChange"
    :before-upload="beforeUpload"
  >
    <a-button type="primary" ghost>
      <InboxOutlined />
      {{ $t('app.upload.drag.clickOrDragHere') }}
    </a-button>
  </Upload>

  <div
    class="mt-4 rounded-lg border p-8 text-center transition-colors hover:border-blue-500 hover:bg-blue-50"
  >
    <Upload
      name="file"
      drag
      multiple
      action="https://www.mocky.io/v2/5cc8019a300000980a055e76"
      @change="handleChange"
    >
      <p class="ant-upload-drag-icon">
        <InboxOutlined />
      </p>
      <p class="ant-upload-text">
        {{ $t('app.upload.common.clickOrDragArea') }}
      </p>
      <p class="ant-upload-hint">
        {{ $t('app.upload.drag.hint') }}
      </p>
    </Upload>
  </div>
</template>
