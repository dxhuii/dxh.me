<script setup lang="ts">
// 这里刻意用内联类型：defineProps 引用外部导入的类型需要项目安装 typescript 才能解析
defineProps<{
  title: string
  desc: string
  to: string
  icon: string
  accent: string
  tag: string
  points: string[]
}>()

/** 聚光灯跟随鼠标：坐标写到根节点，光色由 --accent 继承下去 */
function handlePointerMove(event: PointerEvent) {
  const el = event.currentTarget as HTMLElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  el.style.setProperty('--mx', `${event.clientX - rect.left}px`)
  el.style.setProperty('--my', `${event.clientY - rect.top}px`)
}
</script>

<template>
  <NuxtLink
    :to="to"
    class="card group"
    :style="{ '--accent': accent }"
    @pointermove="handlePointerMove"
  >
    <span class="spotlight" aria-hidden="true" />

    <div class="relative flex flex-1 items-start gap-3.5 px-3.5 pt-4 pb-3.5">
      <!-- 图标：品牌色渐变底 + 光晕 -->
      <div class="relative shrink-0">
        <div
          class="pointer-events-none absolute inset-0 rounded-2xl opacity-45 blur-[18px] transition-opacity duration-500 group-hover:opacity-70"
          :style="{ background: accent }"
        />
        <div
          class="relative flex h-12 w-12 items-center justify-center rounded-2xl text-xl text-white shadow-lg transition-transform duration-300 group-hover:scale-105"
          :style="{
            background: `linear-gradient(145deg, ${accent}, ${accent}bb)`,
            boxShadow: `0 10px 26px -12px ${accent}`,
          }"
        >
          <i :class="icon" />
        </div>
      </div>

      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2">
          <h3 class="truncate text-[15px] font-semibold tracking-wide">{{ title }}</h3>
          <span
            class="shrink-0 rounded-full border border-black/5 px-2 py-0.5 text-[10px] font-medium tracking-wider dark:border-white/10"
            :style="{ color: accent }"
          >
            {{ tag }}
          </span>
        </div>
        <p class="mt-1.5 text-xs leading-relaxed text-black/50 dark:text-white/45">
          {{ desc }}
        </p>
        <div class="mt-2.5 flex flex-wrap gap-1.5">
          <span
            v-for="point in points"
            :key="point"
            class="rounded-md bg-black/5 px-2 py-0.5 text-[10px] font-medium tracking-wide text-black/45 dark:bg-white/5 dark:text-white/40"
          >
            {{ point }}
          </span>
        </div>
      </div>
    </div>

    <div class="card-pill">
      <span class="truncate">打开工具</span>
      <i
        class="i-ri-arrow-right-line shrink-0 text-sm opacity-50 transition-all duration-300 group-hover:translate-x-0.5 group-hover:opacity-100"
      />
    </div>
  </NuxtLink>
</template>

<style scoped>
.card::after {
  content: '';
  position: absolute;
  top: 0;
  right: 14%;
  left: 14%;
  height: 1px;
  pointer-events: none;
  background: linear-gradient(90deg, transparent, var(--dxh-highlight), transparent);
}

.spotlight {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  border-radius: inherit;
  opacity: 0;
  transition: opacity 0.35s ease;
  background: radial-gradient(
    var(--dxh-spot-size) circle at var(--mx, 50%) var(--my, 0%),
    var(--accent, #6366f1),
    transparent 70%
  );
}

.card:hover .spotlight,
.card:focus-visible .spotlight {
  opacity: var(--dxh-spot-alpha);
}

@media (prefers-reduced-motion: reduce) {
  .spotlight {
    transition: none;
  }
}
</style>
