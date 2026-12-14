<script setup lang="ts">
import { ref } from 'vue';

import { $t } from '@vben/locales';

import {
  CameraOutlined,
  CloudUploadOutlined,
  UploadOutlined,
} from '@ant-design/icons-vue';
import { message } from 'ant-design-vue';
import Upload from 'ant-design-vue/es/upload';

const fileList = ref<any[]>([]);

const handleChange = (info: any) => {
  const { fileList: newFileList } = info;
  fileList.value = newFileList;

  if (info.file.status === 'done') {
    message.success(
      $t('app.upload.common.fileUploadSuccess', [info.file.name]),
    );
  } else if (info.file.status === 'error') {
    message.error($t('app.upload.common.fileUploadFailed', [info.file.name]));
  }
};

// 自定义上传按钮组件
</script>

<template>
  <div>
    <!-- 方式一：使用 a-button 作为上传按钮 -->
    <div class="mb-4">
      <h4>{{ $t('app.upload.customButton.method1') }}</h4>
      <Upload
        name="file"
        :file-list="fileList"
        multiple
        action="https://www.mocky.io/v2/5cc8019a300000980a055e76"
        @change="handleChange"
      >
        <a-button type="primary">
          <UploadOutlined />
          {{ $t('app.upload.customButton.customButtonUpload') }}
        </a-button>
      </Upload>
    </div>

    <!-- 方式二：使用自定义图标按钮 -->
    <div class="mb-4">
      <h4>{{ $t('app.upload.customButton.method2') }}</h4>
      <Upload
        name="file"
        :show-upload-list="false"
        multiple
        action="https://www.mocky.io/v2/5cc8019a300000980a055e76"
        @change="handleChange"
      >
        <a-button shape="circle" size="large">
          <CameraOutlined />
        </a-button>
        <a-button class="ml-2">
          <CloudUploadOutlined />
          {{ $t('app.upload.common.upload') }}
        </a-button>
      </Upload>
    </div>

    <!-- 方式三：完全自定义上传区域 -->
    <div>
      <h4>{{ $t('app.upload.customButton.method3') }}</h4>
      <Upload
        name="file"
        :show-upload-list="false"
        multiple
        action="https://www.mocky.io/v2/5cc8019a300000980a055e76"
        @change="handleChange"
      >
        <div class="custom-upload-area">
          <CloudUploadOutlined style="font-size: 48px; color: #1890ff" />
          <p class="mt-2">{{ $t('app.upload.common.clickOrDragArea') }}</p>
        </div>
      </Upload>
    </div>

    <!-- 已上传文件列表 -->
    <div v-if="fileList.length > 0" class="mt-4">
      <h4>{{ $t('app.upload.common.uploadedFiles') }}</h4>
      <a-list :data-source="fileList" size="small">
        <template #renderItem="{ item }">
          <a-list-item>
            <a-list-item-meta :title="item.name">
              <template #avatar>
                <a-avatar :src="item.thumbUrl || item.url" />
              </template>
            </a-list-item-meta>
            <template #actions>
              <span :class="item.status === 'uploading' ? 'text-blue-500' : ''">
                {{
                  item.status === 'uploading'
                    ? $t('app.upload.common.uploadingEllipsis')
                    : item.status
                }}
              </span>
            </template>
          </a-list-item>
        </template>
      </a-list>
    </div>
  </div>
</template>

<style scoped>
.custom-upload-area {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  max-width: 400px;
  height: 200px;
  text-align: center;
  cursor: pointer;
  border: 2px dashed #d9d9d9;
  border-radius: 8px;
  transition: all 0.3s;
}

.custom-upload-area:hover {
  background: #f0f8ff;
  border-color: #1890ff;
}
</style>
