import { defineConfig } from '@vben/vite-config';

export default defineConfig(async () => {
  return {
    // ant-design-vue 的组件样式是运行时 CSS-in-JS 注入（非静态 css 文件），
    // 共享的 loadApplicationPlugins 已为所有应用注册 viteCssLayerPlugin
    // （包 vxe / tippy 等静态第三方样式），但包不住这些运行时样式；
    // 详见 theme.css 层序注释与 adapter/component 中 InputNumber 的说明。
    application: {},
    vite: {
      resolve: {
        dedupe: ['vue-router'],
      },
      server: {
        proxy: {
          '/api/admin': {
            target: 'http://192.168.6.7:8080/api/admin',
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/api\/admin/, ''),
            ws: true,
          },
          '/api/ai': {
            changeOrigin: true,
            target: 'http://192.168.6.7:8081/api/ai',
            rewrite: (path: string) => path.replace(/^\/api\/ai/, ''),
          },
        },
      },
    },
  };
}) as any;
