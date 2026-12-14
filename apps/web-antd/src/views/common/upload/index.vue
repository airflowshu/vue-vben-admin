<script setup lang="ts">
import { ref } from 'vue';

import { $t } from '@vben/locales';

import { Card, Radio } from 'ant-design-vue';

import AvatarUpload from './avatar.vue';
import BasicUpload from './basic.vue';
import CustomButtonUpload from './custom-button.vue';
import DirectoryUpload from './directory.vue';
import DragUpload from './drag.vue';
import ManualUpload from './manual.vue';
import PictureWallUpload from './picture-wall.vue';
import PreviewUpload from './preview.vue';

const uploadType = ref('basic');
</script>

<template>
  <div class="p-4">
    <Card :title="$t('app.upload.demo.title')" class="mb-4">
      <Radio.Group v-model:value="uploadType" button-style="solid">
        <Radio.Button value="basic">
          {{ $t('app.upload.demo.basic') }}
        </Radio.Button>
        <Radio.Button value="drag">
          {{ $t('app.upload.demo.drag') }}
        </Radio.Button>
        <Radio.Button value="manual">
          {{ $t('app.upload.demo.manual') }}
        </Radio.Button>
        <Radio.Button value="picture-wall">
          {{ $t('app.upload.demo.pictureWall') }}
        </Radio.Button>
        <Radio.Button value="avatar">
          {{ $t('app.upload.demo.avatar') }}
        </Radio.Button>
        <Radio.Button value="preview">
          {{ $t('app.upload.demo.preview') }}
        </Radio.Button>
        <Radio.Button value="custom-button">
          {{ $t('app.upload.demo.customButton') }}
        </Radio.Button>
        <Radio.Button value="directory">
          {{ $t('app.upload.demo.directory') }}
        </Radio.Button>
      </Radio.Group>
    </Card>

    <Card :title="$t('app.upload.demo.previewCardTitle')">
      <BasicUpload v-if="uploadType === 'basic'" />
      <DragUpload v-if="uploadType === 'drag'" />
      <ManualUpload v-if="uploadType === 'manual'" />
      <PictureWallUpload v-if="uploadType === 'picture-wall'" />
      <AvatarUpload v-if="uploadType === 'avatar'" />
      <PreviewUpload v-if="uploadType === 'preview'" />
      <CustomButtonUpload v-if="uploadType === 'custom-button'" />
      <DirectoryUpload v-if="uploadType === 'directory'" />
    </Card>
  </div>
</template>
