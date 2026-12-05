<script setup lang="ts">
defineProps<{
  title: string
  desc: string
  icon: string
  accent: string
}>()
</script>

<template>
  <header class="mb-4 flex flex-wrap items-center gap-3 sm:mb-5 sm:gap-4">
    <NuxtLink
      to="/"
      class="flex h-9 items-center gap-1.5 rounded-full border border-black/5 bg-white/70 pr-3.5 pl-2.5 text-xs font-medium text-black/60 shadow-sm backdrop-blur-xl transition-all duration-300 hover:-translate-x-0.5 hover:text-black/85 dark:border-white/10 dark:bg-white/5 dark:text-white/60 dark:hover:text-white/85"
      aria-label="返回首页"
    >
      <i class="i-ri-arrow-left-line text-sm" />
      首页
    </NuxtLink>

    <div class="flex items-center gap-3">
      <span
        class="flex h-10 w-10 items-center justify-center rounded-2xl text-lg text-white shadow-lg"
        :style="{
          background: `linear-gradient(145deg, ${accent}, ${accent}bb)`,
          boxShadow: `0 10px 26px -14px ${accent}`,
        }"
      >
        <i :class="icon" />
      </span>
      <div class="min-w-0">
        <h1 class="text-lg leading-tight font-semibold tracking-wide sm:text-xl">{{ title }}</h1>
        <p class="mt-0.5 text-xs text-black/45 dark:text-white/40">{{ desc }}</p>
      </div>
    </div>

    <div class="ml-auto flex items-center gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
