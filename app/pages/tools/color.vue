<script setup lang="ts">
type Rgb = { r: number; g: number; b: number }
type Hsl = { h: number; s: number; l: number }

definePageMeta({ layout: 'tool' })

useHead({
  title: '颜色转换 · dxh',
  meta: [
    {
      name: 'description',
      content:
        'HEX、RGB、HSL、HSV 实时互转，支持取色器、色阶梯度、对比度检测与一键复制，全部在浏览器本地完成。',
    },
  ],
})

const RECENT_KEY = 'dxh-color-recent'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const round = (value: number) => Math.round(value)

function rgbToHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b]
    .map((value) => clamp(round(value), 0, 255).toString(16).padStart(2, '0'))
    .join('')}`
}

function hexToRgb(value: string): Rgb | null {
  let hex = value.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    hex = hex
      .split('')
      .map((char) => char + char)
      .join('')
  }
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
  }
}

function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  let h = 0
  let s = 0

  if (max !== min) {
    const delta = max - min
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min)
    if (max === rn) h = (gn - bn) / delta + (gn < bn ? 6 : 0)
    else if (max === gn) h = (bn - rn) / delta + 2
    else h = (rn - gn) / delta + 4
    h *= 60
  }

  return { h: round(h), s: round(s * 100), l: round(l * 100) }
}

function hueToRgb(p: number, q: number, t: number): number {
  let value = t
  if (value < 0) value += 1
  if (value > 1) value -= 1
  if (value < 1 / 6) return p + (q - p) * 6 * value
  if (value < 1 / 2) return q
  if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6
  return p
}

function hslToRgb({ h, s, l }: Hsl): Rgb {
  const hn = ((((h % 360) + 360) % 360) / 360) as number
  const sn = clamp(s, 0, 100) / 100
  const ln = clamp(l, 0, 100) / 100

  if (sn === 0) {
    const value = round(ln * 255)
    return { r: value, g: value, b: value }
  }

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn
  const p = 2 * ln - q

  return {
    r: round(hueToRgb(p, q, hn + 1 / 3) * 255),
    g: round(hueToRgb(p, q, hn) * 255),
    b: round(hueToRgb(p, q, hn - 1 / 3) * 255),
  }
}

function rgbToHsv({ r, g, b }: Rgb): { h: number; s: number; v: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const delta = max - min
  let h = 0

  if (delta !== 0) {
    if (max === rn) h = (gn - bn) / delta + (gn < bn ? 6 : 0)
    else if (max === gn) h = (bn - rn) / delta + 2
    else h = (rn - gn) / delta + 4
    h *= 60
  }

  return { h: round(h), s: round(max === 0 ? 0 : (delta / max) * 100), v: round(max * 100) }
}

function channelToLinear(value: number): number {
  const channel = value / 255
  return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b)
}

function contrastRatio(first: number, second: number): number {
  const lighter = Math.max(first, second)
  const darker = Math.min(first, second)
  return (lighter + 0.05) / (darker + 0.05)
}

function mixColor(from: Rgb, to: Rgb, weight: number): string {
  return rgbToHex({
    r: from.r + (to.r - from.r) * weight,
    g: from.g + (to.g - from.g) * weight,
    b: from.b + (to.b - from.b) * weight,
  })
}

const rgb = ref<Rgb>({ r: 255, g: 180, b: 0 })
const hsl = ref<Hsl>(rgbToHsl(rgb.value))
const hexInput = ref(rgbToHex(rgb.value))
const hexEl = ref<HTMLInputElement | null>(null)
const recent = ref<string[]>([])
const copiedKey = ref('')
const notice = ref('')

let copiedTimer: ReturnType<typeof setTimeout> | undefined
let noticeTimer: ReturnType<typeof setTimeout> | undefined
/** 单向同步锁：rgb 与 hsl 互相驱动时避免来回触发 */
let syncing = false

const hex = computed(() => rgbToHex(rgb.value))
const hsv = computed(() => rgbToHsv(rgb.value))
const rgbCss = computed(() => `rgb(${rgb.value.r}, ${rgb.value.g}, ${rgb.value.b})`)
const hslCss = computed(() => `hsl(${hsl.value.h}, ${hsl.value.s}%, ${hsl.value.l}%)`)
const hsvCss = computed(() => `hsv(${hsv.value.h}, ${hsv.value.s}%, ${hsv.value.v}%)`)
const cssSnippet = computed(() => `--color: ${hex.value};`)

const whiteContrast = computed(() => contrastRatio(luminance(rgb.value), 1))
const blackContrast = computed(() => contrastRatio(luminance(rgb.value), 0))
const onColor = computed(() => (whiteContrast.value >= blackContrast.value ? '#ffffff' : '#111111'))
const onColorMuted = computed(() =>
  whiteContrast.value >= blackContrast.value ? 'rgba(255,255,255,0.72)' : 'rgba(17,17,17,0.62)',
)

const formats = computed(() => [
  { key: 'hex', label: 'HEX', value: hex.value },
  { key: 'rgb', label: 'RGB', value: rgbCss.value },
  { key: 'hsl', label: 'HSL', value: hslCss.value },
  { key: 'hsv', label: 'HSV', value: hsvCss.value },
  { key: 'css', label: 'CSS 变量', value: cssSnippet.value },
])

/** 向白色 / 黑色混合，得到 10 级色阶 */
const palette = computed(() => {
  const tints: { label: string; color: string }[] = []
  const shades: { label: string; color: string }[] = []
  for (let step = 1; step <= 10; step++) {
    const weight = step / 10
    tints.push({
      label: `${Math.round(weight * 100)}%`,
      color: mixColor(rgb.value, { r: 255, g: 255, b: 255 }, weight),
    })
    shades.push({
      label: `${Math.round(weight * 100)}%`,
      color: mixColor(rgb.value, { r: 0, g: 0, b: 0 }, weight),
    })
  }
  return { tints, shades }
})

watch(
  rgb,
  (value) => {
    if (document.activeElement !== hexEl.value) hexInput.value = rgbToHex(value)
    if (syncing) return
    syncing = true
    hsl.value = rgbToHsl(value)
    syncing = false
  },
  { deep: true, flush: 'sync' },
)

watch(
  hsl,
  (value) => {
    if (syncing) return
    syncing = true
    rgb.value = hslToRgb(value)
    syncing = false
  },
  { deep: true, flush: 'sync' },
)

onMounted(() => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    if (Array.isArray(parsed)) {
      recent.value = parsed
        .filter((item): item is string => typeof item === 'string' && /^#[0-9a-f]{6}$/i.test(item))
        .slice(0, 12)
    }
  } catch {
    recent.value = []
  }
})

onBeforeUnmount(() => {
  clearTimeout(copiedTimer)
  clearTimeout(noticeTimer)
})

function flash(message: string) {
  notice.value = message
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = ''), 2200)
}

function applyRgb(next: Rgb) {
  rgb.value = {
    r: clamp(round(next.r), 0, 255),
    g: clamp(round(next.g), 0, 255),
    b: clamp(round(next.b), 0, 255),
  }
}

function applyHex(value: string) {
  const parsed = hexToRgb(value)
  if (!parsed) return false
  applyRgb(parsed)
  hexInput.value = rgbToHex(parsed)
  return true
}

function onHexInput(event: Event) {
  const value = (event.target as HTMLInputElement).value
  hexInput.value = value
  const parsed = hexToRgb(value)
  if (parsed) applyRgb(parsed)
}

function onHexBlur() {
  if (!applyHex(hexInput.value)) hexInput.value = hex.value
}

function onPickerInput(event: Event) {
  const value = (event.target as HTMLInputElement).value
  applyHex(value)
  remember(hex.value)
}

function randomize() {
  applyRgb({ r: Math.random() * 255, g: Math.random() * 255, b: Math.random() * 255 })
  remember(hex.value)
}

function setChannel(channel: 'r' | 'g' | 'b', event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isNaN(value)) return
  applyRgb({ ...rgb.value, [channel]: value })
}

function setHslChannel(channel: 'h' | 's' | 'l', event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isNaN(value)) return
  hsl.value = { ...hsl.value, [channel]: value }
}

function remember(value: string) {
  const color = value.toLowerCase()
  recent.value = [color, ...recent.value.filter((item) => item !== color)].slice(0, 12)
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent.value))
}

function clearRecent() {
  recent.value = []
  localStorage.removeItem(RECENT_KEY)
}

function useColor(value: string) {
  applyHex(value)
  remember(value)
}

async function copyValue(key: string, value: string) {
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    const area = document.createElement('textarea')
    area.value = value
    area.setAttribute('readonly', '')
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    if (!ok) {
      flash('复制失败，请手动选择')
      return
    }
  }

  copiedKey.value = key
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => (copiedKey.value = ''), 1500)
  remember(hex.value)
  flash(`已复制 ${value}`)
}

function contrastLevel(ratio: number) {
  if (ratio >= 7) return 'AAA'
  if (ratio >= 4.5) return 'AA'
  if (ratio >= 3) return 'AA 大字'
  return '不达标'
}
</script>

<template>
  <div class="flex flex-1 flex-col">
    <ToolHeader
      title="颜色转换"
      desc="HEX / RGB / HSL / HSV 实时互转，附色阶梯度与对比度检测"
      icon="i-ri-palette-line"
      accent="#f59e0b"
    >
      <template #actions>
        <span
          class="hidden items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-medium text-emerald-600 sm:flex dark:text-emerald-400"
        >
          <i class="i-ri-lock-2-line text-xs" />
          本地运行
        </span>
      </template>
    </ToolHeader>

    <div class="grid flex-1 gap-3 lg:grid-cols-2">
      <!-- 颜色预览 -->
      <section class="panel flex flex-col overflow-hidden">
        <div class="relative min-h-[240px] flex-1" :style="{ background: hex }">
          <input
            type="color"
            :value="hex"
            aria-label="打开取色器"
            class="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            @input="onPickerInput"
          />

          <span
            class="pointer-events-none absolute top-4 left-4 rounded-full border px-2.5 py-1 text-[10px] font-medium tracking-widest uppercase"
            :style="{ color: onColorMuted, borderColor: onColorMuted }"
          >
            点击取色
          </span>

          <div class="pointer-events-none absolute inset-x-0 bottom-0 p-5">
            <div
              class="text-3xl font-semibold tracking-[0.08em] sm:text-4xl"
              :style="{ color: onColor }"
            >
              {{ hex }}
            </div>
            <div class="mt-1.5 text-xs sm:text-sm" :style="{ color: onColorMuted }">
              {{ rgbCss }} · {{ hslCss }}
            </div>
          </div>
        </div>

        <!-- 对比度 -->
        <div class="grid grid-cols-2 divide-x divide-black/5 dark:divide-white/10">
          <div class="p-3.5 sm:p-4">
            <div class="flex items-center gap-2 text-[11px] text-black/45 dark:text-white/40">
              <i class="i-ri-font-size text-sm" />
              白字对比度
            </div>
            <div class="mt-1.5 flex items-baseline gap-2">
              <span class="text-lg font-semibold tabular-nums">{{ whiteContrast.toFixed(2) }}</span>
              <span
                class="rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                :class="
                  whiteContrast >= 4.5
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                "
              >
                {{ contrastLevel(whiteContrast) }}
              </span>
            </div>
          </div>
          <div class="p-3.5 sm:p-4">
            <div class="flex items-center gap-2 text-[11px] text-black/45 dark:text-white/40">
              <i class="i-ri-font-size text-sm" />
              黑字对比度
            </div>
            <div class="mt-1.5 flex items-baseline gap-2">
              <span class="text-lg font-semibold tabular-nums">{{ blackContrast.toFixed(2) }}</span>
              <span
                class="rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                :class="
                  blackContrast >= 4.5
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                "
              >
                {{ contrastLevel(blackContrast) }}
              </span>
            </div>
          </div>
        </div>
      </section>

      <!-- 调色控制 -->
      <section class="panel flex flex-col gap-4 p-4 sm:p-5">
        <div class="flex items-end gap-2">
          <label class="flex-1">
            <span
              class="mb-1.5 block text-[11px] font-medium tracking-wide text-black/45 dark:text-white/40"
            >
              HEX
            </span>
            <input
              ref="hexEl"
              :value="hexInput"
              type="text"
              spellcheck="false"
              maxlength="7"
              placeholder="#ffb400"
              class="w-full rounded-xl border border-black/10 bg-white/70 px-3.5 py-2.5 font-mono text-sm tracking-wider outline-none transition-colors focus:border-amber-500/60 dark:border-white/10 dark:bg-white/5 dark:focus:border-amber-400/50"
              @input="onHexInput"
              @blur="onHexBlur"
              @keydown.enter="onHexBlur"
            />
          </label>
          <button
            type="button"
            class="flex h-[42px] items-center gap-1.5 rounded-xl border border-black/5 bg-black/5 px-3.5 text-xs font-medium transition-colors hover:bg-black/10 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
            title="随机颜色"
            @click="randomize"
          >
            <i class="i-ri-shuffle-line text-sm" />
            随机
          </button>
        </div>

        <div class="space-y-3">
          <div
            v-for="channel in [
              { key: 'r' as const, label: 'R', max: 255, color: '#ef4444' },
              { key: 'g' as const, label: 'G', max: 255, color: '#22c55e' },
              { key: 'b' as const, label: 'B', max: 255, color: '#3b82f6' },
            ]"
            :key="channel.key"
            class="flex items-center gap-3"
          >
            <span class="w-4 text-xs font-semibold" :style="{ color: channel.color }">
              {{ channel.label }}
            </span>
            <input
              type="range"
              min="0"
              :max="channel.max"
              :value="rgb[channel.key]"
              class="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-black/10 dark:bg-white/15"
              :style="{ accentColor: channel.color }"
              @input="setChannel(channel.key, $event)"
            />
            <input
              type="number"
              min="0"
              :max="channel.max"
              :value="rgb[channel.key]"
              class="w-16 rounded-lg border border-black/10 bg-white/70 px-2 py-1 text-center text-xs tabular-nums outline-none focus:border-amber-500/60 dark:border-white/10 dark:bg-white/5"
              @input="setChannel(channel.key, $event)"
            />
          </div>
        </div>

        <div class="h-px bg-black/5 dark:bg-white/10" />

        <div class="space-y-3">
          <div class="flex items-center gap-3">
            <span class="w-4 text-xs font-semibold text-black/50 dark:text-white/40">H</span>
            <input
              type="range"
              min="0"
              max="360"
              :value="hsl.h"
              class="h-1.5 flex-1 cursor-pointer appearance-none rounded-full"
              style="
                background: linear-gradient(
                  90deg,
                  #ff0000,
                  #ffff00,
                  #00ff00,
                  #00ffff,
                  #0000ff,
                  #ff00ff,
                  #ff0000
                );
              "
              @input="setHslChannel('h', $event)"
            />
            <input
              type="number"
              min="0"
              max="360"
              :value="hsl.h"
              class="w-16 rounded-lg border border-black/10 bg-white/70 px-2 py-1 text-center text-xs tabular-nums outline-none focus:border-amber-500/60 dark:border-white/10 dark:bg-white/5"
              @input="setHslChannel('h', $event)"
            />
          </div>
          <div
            v-for="channel in [
              { key: 's' as const, label: 'S' },
              { key: 'l' as const, label: 'L' },
            ]"
            :key="channel.key"
            class="flex items-center gap-3"
          >
            <span class="w-4 text-xs font-semibold text-black/50 dark:text-white/40">
              {{ channel.label }}
            </span>
            <input
              type="range"
              min="0"
              max="100"
              :value="hsl[channel.key]"
              class="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-black/10 accent-amber-500 dark:bg-white/15"
              @input="setHslChannel(channel.key, $event)"
            />
            <input
              type="number"
              min="0"
              max="100"
              :value="hsl[channel.key]"
              class="w-16 rounded-lg border border-black/10 bg-white/70 px-2 py-1 text-center text-xs tabular-nums outline-none focus:border-amber-500/60 dark:border-white/10 dark:bg-white/5"
              @input="setHslChannel(channel.key, $event)"
            />
          </div>
        </div>

        <p class="mt-auto text-[11px] leading-relaxed text-black/35 dark:text-white/30">
          调整任意通道，其余格式会实时换算；输入 HEX 支持 #rgb 与 #rrggbb 两种写法。
        </p>
      </section>
    </div>

    <div class="mt-3 grid gap-3 lg:grid-cols-2">
      <!-- 格式输出 -->
      <section class="panel p-4 sm:p-5">
        <h2 class="flex items-center gap-2 text-sm font-semibold tracking-wide">
          <i class="i-ri-code-s-slash-line text-amber-500" />
          格式
        </h2>
        <div class="mt-3 space-y-1.5">
          <div
            v-for="format in formats"
            :key="format.key"
            class="group flex items-center gap-3 rounded-xl border border-black/5 bg-white/50 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]"
          >
            <span
              class="w-16 shrink-0 text-[11px] font-medium tracking-wide text-black/40 dark:text-white/35"
            >
              {{ format.label }}
            </span>
            <code
              class="min-w-0 flex-1 truncate font-mono text-xs text-black/75 dark:text-white/70"
            >
              {{ format.value }}
            </code>
            <button
              type="button"
              class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-black/35 transition-colors hover:bg-black/5 hover:text-black/70 dark:text-white/35 dark:hover:bg-white/10 dark:hover:text-white/80"
              :title="`复制 ${format.label}`"
              @click="copyValue(format.key, format.value)"
            >
              <i
                class="text-sm"
                :class="
                  copiedKey === format.key
                    ? 'i-ri-check-line text-emerald-500'
                    : 'i-ri-file-copy-line'
                "
              />
            </button>
          </div>
        </div>
      </section>

      <!-- 色阶与历史 -->
      <section class="panel p-4 sm:p-5">
        <h2 class="flex items-center gap-2 text-sm font-semibold tracking-wide">
          <i class="i-ri-contrast-drop-2-line text-amber-500" />
          色阶梯度
        </h2>
        <div class="mt-3 grid grid-cols-10 gap-1">
          <button
            v-for="item in palette.tints"
            :key="`tint-${item.label}`"
            type="button"
            class="h-9 rounded-md ring-1 ring-black/5 transition-transform hover:scale-105 dark:ring-white/10"
            :style="{ background: item.color }"
            :title="`向白色混合 ${item.label} · ${item.color}`"
            @click="useColor(item.color)"
          />
        </div>
        <div class="mt-1 grid grid-cols-10 gap-1">
          <button
            v-for="item in palette.shades"
            :key="`shade-${item.label}`"
            type="button"
            class="h-9 rounded-md ring-1 ring-black/5 transition-transform hover:scale-105 dark:ring-white/10"
            :style="{ background: item.color }"
            :title="`向黑色混合 ${item.label} · ${item.color}`"
            @click="useColor(item.color)"
          />
        </div>

        <div class="mt-4 flex items-center justify-between">
          <h2 class="flex items-center gap-2 text-sm font-semibold tracking-wide">
            <i class="i-ri-history-line text-amber-500" />
            最近使用
          </h2>
          <button
            v-if="recent.length"
            type="button"
            class="text-[11px] text-black/35 transition-colors hover:text-black/70 dark:text-white/30 dark:hover:text-white/70"
            @click="clearRecent"
          >
            清空
          </button>
        </div>
        <div v-if="recent.length" class="mt-2.5 flex flex-wrap gap-1.5">
          <button
            v-for="item in recent"
            :key="item"
            type="button"
            class="flex items-center gap-1.5 rounded-full border border-black/5 py-1 pr-2.5 pl-1 text-[11px] font-medium transition-colors hover:border-amber-500/40 dark:border-white/10 dark:hover:border-amber-400/40"
            @click="useColor(item)"
          >
            <span
              class="h-4 w-4 rounded-full ring-1 ring-black/10 dark:ring-white/15"
              :style="{ background: item }"
            />
            {{ item }}
          </button>
        </div>
        <p v-else class="mt-2 text-[11px] text-black/30 dark:text-white/25">
          复制颜色或点击色阶后，会自动记录在这里。
        </p>
      </section>
    </div>

    <p class="mt-3 px-1 text-[11px] text-black/30 dark:text-white/25">
      对比度按 WCAG 2.1 计算：AA 正文需 ≥ 4.5，AAA 需 ≥ 7，大字场景 ≥ 3。
    </p>

    <div
      v-if="notice"
      class="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-black/5 bg-white/90 px-4 py-2 text-xs font-medium shadow-lg backdrop-blur-xl dark:border-white/10 dark:bg-black/80"
    >
      {{ notice }}
    </div>
  </div>
</template>
