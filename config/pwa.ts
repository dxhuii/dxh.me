import { definePwaConfig } from '@vite-pwa/nuxt'

const scope = '/'

// v2 的 ModuleOptions 是完整配置类型（injectRegister、workbox 等为必填），
// 直接标注会导致「缺少属性」的报错，用官方提供的 definePwaConfig 接收部分配置。
export const pwa = definePwaConfig({
  registerType: 'autoUpdate',
  scope,
  base: scope,

  // v2 起 Service Worker 的注册由内置 client 插件负责（client.registerPlugin 默认开启），
  // 因此不再设置 injectRegister: 'auto'，否则会出现脚本注入 + 插件两条注册路径。
  client: {
    registerPlugin: true,
  },

  manifest: {
    id: scope,
    scope,
    name: 'dxh.me',
    short_name: 'dxh',
    description: 'dxh 的个人网站 · NodeJS Full Stack Developer',
    lang: 'zh-CN',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    theme_color: '#0b0d12',
    background_color: '#0b0d12',
    icons: [
      {
        src: 'pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: 'pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
      },
      {
        src: 'maskable-icon.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  },

  // v2 用 generateSW 取代已弃用的 workbox 字段
  generateSW: {
    globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2,txt}'],
    // 预渲染的 HTML 由 nitro 在 SW 清单生成之后才产出，不会进入预缓存，
    // 因此 navigateFallback 只能兜底根路径；否则 /tools/* 这类深链会被
    // 统一回退成首页 HTML，客户端路由再纠正成 /，导致链接失效。
    navigateFallback: '/',
    navigateFallbackAllowlist: [/^\/$/],
    cleanupOutdatedCaches: true,
  },

  // 工具页的重型依赖不进入预缓存，访问对应页面时再按需下载：
  //   - 简繁转换短语库 ≈ 910KB
  //   - hls.js ≈ 564KB（播放器本来就需要联网拉流，离线意义不大）
  // v2 使用的 workbox-build 8 默认在超限时直接抛错中断构建，
  // 必须把 throwMaximumFileSizeToCacheInBytes 关掉才会「跳过」而不是「报错」。
  maximumFileSizeToCacheInBytes: 400 * 1024,
  throwMaximumFileSizeToCacheInBytes: false,

  registerWebManifestInRouteRules: true,

  devOptions: {
    // 开发环境不注册 Service Worker：否则浏览器会反复请求并不存在的 /sw.js，
    // 请求回退到 SPA 后触发 [VUE_ROUTER_R0004] 日志刷屏。PWA 只在构建产物里生效。
    enabled: false,
  },
})
