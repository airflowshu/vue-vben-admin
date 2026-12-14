<script setup lang="ts">
import { ref, watch } from 'vue';

import { $t } from '@vben/locales';

import {
  CameraOutlined,
  DeleteOutlined,
  EyeOutlined,
  FileImageOutlined,
  PlusOutlined,
} from '@ant-design/icons-vue';
import { uploadCurrentUserAvatarApi } from '@flexboot4/admin-web';
import { Button, message, Modal, Tooltip } from 'ant-design-vue';
import Upload from 'ant-design-vue/es/upload';

const props = defineProps<{
  value?: string;
}>();

const emit = defineEmits<{
  'update:fileId': [fileId: string];
  'update:value': [value: string];
}>();

const imageUrl = ref(props.value || '');
const modalVisible = ref(false);
const uploadLoading = ref(false);
const previewVisible = ref(false);
const previewImage = ref('');

// 支持的图片格式
const acceptTypes = new Set([
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

// 待上传的文件
const pendingFile = ref<File | null>(null);

watch(
  () => props.value,
  (newVal) => {
    imageUrl.value = newVal || '';
  },
);

// 打开更换头像弹窗
const openModal = () => {
  modalVisible.value = true;
};

// 关闭弹窗
const closeModal = () => {
  modalVisible.value = false;
  pendingFile.value = null;
};

// 预览图片
const handlePreview = () => {
  previewImage.value = imageUrl.value;
  previewVisible.value = true;
};

// 删除头像
const handleDelete = () => {
  Modal.confirm({
    content: $t('app.upload.avatar.deleteConfirm'),
    okText: $t('app.upload.common.delete'),
    okType: 'danger',
    onOk: () => {
      imageUrl.value = '';
      emit('update:value', '');
      emit('update:fileId', '');
      message.success($t('app.upload.avatar.deleteSuccess'));
    },
  });
};

// 文件选择前处理（校验 + 赋值）
const handleBeforeUpload = (file: File) => {
  // 验证文件类型
  if (!acceptTypes.has(file.type)) {
    message.error($t('app.upload.avatar.invalidFormat'));
    return false;
  }

  // 验证文件大小 (2MB)
  const isLt2M = file.size / 1024 / 1024 < 2;
  if (!isLt2M) {
    message.error($t('app.upload.common.imageSizeLimit2M'));
    return false;
  }

  pendingFile.value = file;

  // 生成预览图
  const reader = new FileReader();
  reader.readAsDataURL(file);
  reader.addEventListener('load', (e) => {
    if (e.target?.result) {
      previewImage.value = e.target.result as string;
    }
  });

  return false; // 阻止自动上传
};

// 提交上传
const handleUpload = async () => {
  if (!pendingFile.value) {
    if (modalVisible.value) {
      message.warning($t('app.upload.avatar.selectImageFirst'));
    }
    return;
  }

  uploadLoading.value = true;
  try {
    const uploadResult = await uploadCurrentUserAvatarApi(pendingFile.value);

    const fileUrl = uploadResult.url || '';

    if (fileUrl) {
      imageUrl.value = fileUrl;
      emit('update:value', fileUrl);
      // 将文件 ID 传递给父组件，用于更新用户信息的 profileFileId
      if (uploadResult.fileId) {
        emit('update:fileId', uploadResult.fileId);
      }
      message.success($t('app.upload.avatar.uploadSuccess'));
      closeModal();
    } else {
      message.error($t('app.upload.avatar.getFileUrlFailed'));
    }
  } catch (error) {
    console.error('上传失败:', error);
    // 错误信息由 requestClient 的拦截器处理，这里只需处理 loading
  } finally {
    uploadLoading.value = false;
  }
};
</script>

<template>
  <div class="avatar-upload-container">
    <!-- 头像展示区域 -->
    <div class="avatar-wrapper" @click="!imageUrl ? openModal() : undefined">
      <div class="avatar-image-wrapper">
        <img
          v-if="imageUrl"
          :src="imageUrl"
          :alt="$t('app.upload.avatar.alt')"
          class="avatar-image"
        />
        <div v-else class="avatar-placeholder">
          <PlusOutlined class="placeholder-icon" />
          <span class="placeholder-text">
            {{ $t('app.upload.avatar.uploadAvatar') }}
          </span>
        </div>
      </div>

      <!-- 悬浮操作按钮 -->
      <div v-if="imageUrl" class="avatar-actions">
        <Tooltip :title="$t('app.upload.common.preview')">
          <EyeOutlined class="action-icon" @click.stop="handlePreview" />
        </Tooltip>
        <Tooltip :title="$t('app.upload.avatar.formatHint')">
          <CameraOutlined class="action-icon" @click.stop="openModal" />
        </Tooltip>
        <Tooltip :title="$t('app.upload.common.delete')">
          <DeleteOutlined class="action-icon" @click.stop="handleDelete" />
        </Tooltip>
      </div>
    </div>

    <!-- 更换头像弹窗 -->
    <Modal
      v-model:open="modalVisible"
      :title="$t('app.upload.avatar.changeAvatar')"
      :confirm-loading="uploadLoading"
      :ok-text="pendingFile ? $t('app.upload.common.upload') : undefined"
      :cancel-text="
        pendingFile
          ? $t('app.upload.common.cancel')
          : $t('app.upload.common.close')
      "
      @ok="handleUpload"
      @cancel="closeModal"
    >
      <div class="upload-content">
        <!-- 裁剪预览区域 -->
        <div class="preview-area">
          <img
            v-if="imageUrl && !pendingFile"
            :src="imageUrl"
            :alt="$t('app.upload.avatar.currentAvatarAlt')"
            class="current-avatar"
          />
          <div v-else-if="!pendingFile" class="no-image">
            <CameraOutlined style="font-size: 64px; color: #d9d9d9" />
            <p class="mt-2 text-gray-500">
              {{ $t('app.upload.avatar.chooseOneImage') }}
            </p>
          </div>
          <div v-else class="pending-preview-content">
            <img
              v-if="previewImage"
              :src="previewImage"
              class="current-avatar"
              :alt="$t('app.upload.avatar.pendingAvatarAlt')"
            />
            <FileImageOutlined v-else style="font-size: 32px; color: #1677ff" />
            <p v-if="!previewImage" class="mt-2">{{ pendingFile.name }}</p>
          </div>
        </div>

        <!-- 文件选择 -->
        <div v-if="!pendingFile" class="upload-area">
          <Upload
            name="file"
            :show-upload-list="false"
            :before-upload="handleBeforeUpload"
            accept="image/*"
          >
            <Button type="primary" ghost>
              {{ $t('app.upload.avatar.chooseImage') }}
            </Button>
          </Upload>
          <p class="hint-text">{{ $t('app.upload.avatar.formatHint') }}</p>
        </div>

        <!-- 待上传预览操作 -->
        <div v-else class="pending-actions">
          <Button
            type="link"
            danger
            @click="
              () => {
                pendingFile = null;
              }
            "
          >
            {{ $t('app.upload.avatar.reselect') }}
          </Button>
        </div>
      </div>
    </Modal>

    <!-- 图片预览弹窗 -->
    <Modal
      v-model:open="previewVisible"
      :title="$t('app.upload.avatar.previewTitle')"
      :footer="null"
      :width="400"
    >
      <img
        v-if="previewImage"
        style="display: block; width: 100%"
        :src="previewImage"
        :alt="$t('app.upload.avatar.previewTitle')"
      />
    </Modal>
  </div>
</template>

<style scoped>
.avatar-upload-container {
  display: flex;
  align-items: center;
  justify-content: flex-start;
}

.avatar-wrapper {
  position: relative;
  width: 100px;
  height: 100px;
  overflow: hidden;
  cursor: pointer;
  border: 1px solid #d9d9d9;
  border-radius: 50%;
  transition: border-color 0.3s;
}

.avatar-wrapper:hover {
  border-color: #1677ff;
}

.avatar-image-wrapper {
  width: 100%;
  height: 100%;
}

.avatar-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: #999;
  background: #fafafa;
  transition: background-color 0.3s;
}

.avatar-wrapper:hover .avatar-placeholder {
  background-color: #f5f5f5;
}

.placeholder-icon {
  margin-bottom: 4px;
  font-size: 24px;
}

.placeholder-text {
  font-size: 12px;
}

.avatar-actions {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background-color: rgb(0 0 0 / 50%);
  border-radius: 50%;
  opacity: 0;
  transition: opacity 0.3s;
}

.avatar-wrapper:hover .avatar-actions {
  opacity: 1;
}

.action-icon {
  font-size: 18px;
  color: #fff;
  cursor: pointer;
  transition: transform 0.2s;
}

.action-icon:hover {
  transform: scale(1.1);
}

.upload-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
  align-items: center;
  padding: 20px 0;
}

.preview-area {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 150px;
  height: 150px;
  overflow: hidden;
  background: #fafafa;
  border: 2px dashed #d9d9d9;
  border-radius: 50%;
}

.current-avatar {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.no-image {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.pending-preview-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  text-align: center;
}

.upload-area,
.pending-actions {
  text-align: center;
}

.hint-text {
  margin-top: 8px;
  font-size: 12px;
  color: #999;
}
</style>
