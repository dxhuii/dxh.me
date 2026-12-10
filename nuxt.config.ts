import { pwa } from './config/pwa'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',

  modules: ['@unocss/nuxt', '@nuxtjs/color-mode', '@vite-pwa/nuxt', '@nuxt/scripts'],

  scripts: {
    registry: {
      umamiAnalytics: {
        websiteId: 'e63edd08-9d46-4459-bf75-7c679d845093',
        hostUrl: 'https://stats.dxh.me',
        // 自托管：nuxt/scripts 默认从 cloud.umami.is 取脚本，这里改回自己的实例
        scriptInput: { src: 'https://stats.dxh.me/script.js' },
        // 直连上报，不走 first-party 代理，否则访客 IP 全部变成服务器地址
        proxy: false,
        bundle: false,
        domains: ['dxh.me', 'www.dxh.me'],
        trigger: 'onNuxtReady',
      },
    },
  },

  css: ['@unocss/reset/tailwind.css', '~/assets/css/main.css'],

  devtools: { enabled: false },

  colorMode: {
    classSuffix: '',
    preference: 'system',
    fallback: 'dark',
    storageKey: 'dxh-me-color-mode',
  },

  app: {
    head: {
      htmlAttrs: { lang: 'zh-CN' },
      title: 'dxh',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'description', content: 'dxh 的个人网站，NodeJS Full Stack Developer。' },
        { name: 'author', content: 'dxh' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'dxh.me' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
        { name: 'format-detection', content: 'telephone=no' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/logo.svg' },
        { rel: 'icon', type: 'image/png', href: '/favicon.png', sizes: '32x32' },
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico', sizes: 'any' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png', sizes: '180x180' },
      ],
      script: [
        // Umami 走 scripts.registry.umamiAnalytics（见上），不再手写标签
      ],
    },
  },

  nitro: {
    prerender: {
      // 首页与工具页都是静态内容，预渲染后首屏无需等服务端
      routes: ['/', '/tools/s2t', '/tools/player'],
    },
  },

  pwa,
})
