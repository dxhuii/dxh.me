<template>
  <div class="relative flex min-h-dvh flex-col">
    <AppBackground />
    <!-- 工具页比首页更宽，且用 flex 纵向撑满，便于工具内容占满视口 -->
    <main class="mx-auto flex w-full max-w-[1320px] flex-1 flex-col px-3 pt-5 pb-8 sm:px-6 sm:pt-7">
      <slot />
      <AppFooter />
    </main>
  </div>
</template>
