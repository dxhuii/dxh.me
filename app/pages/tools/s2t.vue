<script setup lang="ts">
import { toSimplified, toTraditional } from 'chinese-simple2traditional'

type Direction = 's2t' | 't2s'

definePageMeta({ layout: 'tool' })

useHead({
  title: '简体繁体转换 · dxh',
  meta: [
    {
      name: 'description',
      content:
        '在线简体繁体双向互转，支持短语库增强、差异高亮、文件导入导出，全部在浏览器本地完成，不上传任何内容。',
    },
  ],
})

const KEY = {
  input: 'dxh-s2t-input',
  direction: 'dxh-s2t-direction',
  enhanced: 'dxh-s2t-enhanced',
  highlight: 'dxh-s2t-highlight',
}

const direction = ref<Direction>('s2t')
const input = ref('')
const output = ref('')
const elapsed = ref(0)
const enhanced = ref(false)
const highlight = ref(true)
const loading = ref(false)
const copied = ref(false)
const notice = ref('')

const fileInput = ref<HTMLInputElement | null>(null)
/** 短语库（约 900KB）只有用户主动开启增强时才动态加载 */
let enhanceLoaded = false
/** 并发点击时复用同一个加载 Promise，避免出现「加载成功但开关被判为失败」 */
let enhancePromise: Promise<boolean> | null = null
let copiedTimer: ReturnType<typeof setTimeout> | undefined
let noticeTimer: ReturnType<typeof setTimeout> | undefined
let saveTimer: ReturnType<typeof setTimeout> | undefined

const sourceLabel = computed(() => (direction.value === 's2t' ? '简体' : '繁体'))
const targetLabel = computed(() => (direction.value === 's2t' ? '繁体' : '简体'))
const sourceChars = computed(() => input.value.length)
const targetChars = computed(() => output.value.length)
const lineCount = computed(() => (input.value ? input.value.split(/\r\n|\r|\n/).length : 0))

/** 只有两侧等长（绝大多数单字映射）时才逐字比对，否则无法可靠对齐 */
const changedCount = computed(() => {
  const a = input.value
  const b = output.value
  if (!a || !b || a.length !== b.length) return null
  let count = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) count++
  }
  return count
})

/** 译文分段：把被转换的字标出来，便于核对 */
const segments = computed<{ text: string; changed: boolean }[]>(() => {
  const a = input.value
  const b = output.value
  if (!b) return []
  // 超长文本不做高亮，避免生成上万个 span
  if (!highlight.value || a.length !== b.length || b.length > 30000) {
    return [{ text: b, changed: false }]
  }

  const result: { text: string; changed: boolean }[] = []
  for (let i = 0; i < b.length; i++) {
    const char = b.charAt(i)
    const changed = a.charAt(i) !== char
    const last = result[result.length - 1]
    if (last && last.changed === changed) last.text += char
    else result.push({ text: char, changed })
  }
  return result
})

const samples = [
  { name: '多音字', text: '王妃后来成为了王后，主人何为言少钱，径须酤取对君酌。' },
  { name: '古诗', text: '两个黄鹂鸣翠柳，一行白鹭上青天。\n窗含西岭千秋雪，门泊东吴万里船。' },
  { name: '公文', text: '请各部门于本周五前提交年度工作总结，逾期将影响考核结果。' },
  { name: '口语', text: '这个软件真香，下载后直接起飞，界面也很舒服。' },
]

onMounted(async () => {
  const savedDirection = localStorage.getItem(KEY.direction)
  if (savedDirection === 's2t' || savedDirection === 't2s') direction.value = savedDirection

  const savedHighlight = localStorage.getItem(KEY.highlight)
  if (savedHighlight !== null) highlight.value = savedHighlight === '1'

  const savedInput = localStorage.getItem(KEY.input)
  if (savedInput) input.value = savedInput

  // 上次开着增强的话，重新加载短语库再恢复开关
  if (localStorage.getItem(KEY.enhanced) === '1') {
    enhanced.value = await loadEnhance()
    convert()
  }
})

onBeforeUnmount(() => {
  clearTimeout(copiedTimer)
  clearTimeout(noticeTimer)
  clearTimeout(saveTimer)
})

/** 必须用 watch：textarea 上的 @input 会早于 v-model 更新，拿到的是旧值 */
watch(input, () => {
  convert()
  scheduleSave()
})

watch([direction, highlight], () => {
  convert()
  localStorage.setItem(KEY.direction, direction.value)
  localStorage.setItem(KEY.highlight, highlight.value ? '1' : '0')
})

function scheduleSave() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    // 超长内容不落盘，避免撑爆 localStorage
    if (input.value.length > 200_000) return
    localStorage.setItem(KEY.input, input.value)
  }, 500)
}

function flash(message: string) {
  notice.value = message
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = ''), 2800)
}

function convert() {
  if (!input.value) {
    output.value = ''
    elapsed.value = 0
    return
  }

  const begin = performance.now()
  try {
    output.value =
      direction.value === 's2t'
        ? toTraditional(input.value, enhanced.value)
        : toSimplified(input.value, enhanced.value)
    elapsed.value = Math.round((performance.now() - begin) * 100) / 100
  } catch {
    output.value = ''
    flash('转换出错，请检查输入内容')
  }
}

async function loadEnhance(): Promise<boolean> {
  if (enhanceLoaded) return true

  if (!enhancePromise) {
    loading.value = true
    enhancePromise = import('chinese-simple2traditional/enhance')
      .then(({ setupEnhance }) => {
        setupEnhance()
        enhanceLoaded = true
        return true
      })
      .catch(() => {
        flash('短语库加载失败，已退回基础字库')
        return false
      })
      .finally(() => {
        loading.value = false
        enhancePromise = null
      })
  }

  return enhancePromise
}

async function toggleEnhance() {
  if (enhanced.value) {
    enhanced.value = false
    localStorage.setItem(KEY.enhanced, '0')
    convert()
    return
  }

  const ok = await loadEnhance()
  enhanced.value = ok
  localStorage.setItem(KEY.enhanced, ok ? '1' : '0')
  convert()
}

function setDirection(next: Direction) {
  if (next === direction.value) return
  direction.value = next
}

/** 反向：交换两栏内容并反转方向，等于「把译文当原文再转回去」 */
function reverse() {
  if (!output.value) return
  // 两个值在同一帧内修改，watch 会合并成一次转换
  input.value = output.value
  direction.value = direction.value === 's2t' ? 't2s' : 's2t'
}

async function copy() {
  if (!output.value) return

  try {
    await navigator.clipboard.writeText(output.value)
  } catch {
    const area = document.createElement('textarea')
    area.value = output.value
    area.setAttribute('readonly', '')
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    if (!ok) {
      flash('复制失败，请手动选中译文')
      return
    }
  }

  copied.value = true
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => (copied.value = false), 1600)
}

async function paste() {
  try {
    input.value = await navigator.clipboard.readText()
  } catch {
    flash('浏览器未授权读取剪贴板，请用 Ctrl/⌘ + V 粘贴')
  }
}

function clearAll() {
  input.value = ''
  output.value = ''
  elapsed.value = 0
  localStorage.removeItem(KEY.input)
}

function useSample(text: string) {
  input.value = text
}

function pickFile() {
  fileInput.value?.click()
}

async function onFileChange(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return

  if (file.size > 2 * 1024 * 1024) {
    flash('文件超过 2MB，请拆分后再导入')
    return
  }

  try {
    input.value = await file.text()
    flash(`已导入 ${file.name}`)
  } catch {
    flash('文件读取失败')
  }
}

function exportFile() {
  if (!output.value) return

  const blob = new Blob([output.value], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${targetLabel.value}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '')}.txt`
  anchor.click()
  URL.revokeObjectURL(url)
  flash('已导出译文')
}

/** Ctrl/⌘ + Enter 复制译文 */
function onKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
    event.preventDefault()
    copy()
  }
}
</script>

<template>
  <div class="flex flex-1 flex-col" @keydown="onKeydown">
    <ToolHeader
      title="简体繁体转换"
      desc="简体与繁体双向互转，支持短语库增强与差异高亮"
      icon="i-ri-translate-2"
      accent="#6366f1"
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

    <!-- 主面板：flex-1 让编辑区吃掉剩余高度，撑满视口 -->
    <div
      class="flex flex-1 flex-col rounded-3xl border border-black/5 bg-gradient-to-b from-white/85 to-white/55 p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_28px_-12px_rgba(0,0,0,0.18)] backdrop-blur-xl sm:p-4 dark:border-white/10 dark:from-white/10 dark:to-white/[0.04] dark:shadow-[0_1px_2px_rgba(0,0,0,0.4),0_16px_34px_-14px_rgba(0,0,0,0.6)]"
    >
      <!-- 工具条 -->
      <div class="flex flex-wrap items-center gap-2">
        <!-- 方向分段控件 -->
        <div
          class="inline-flex rounded-full border border-black/5 bg-black/5 p-0.5 dark:border-white/10 dark:bg-white/5"
          role="group"
          aria-label="转换方向"
        >
          <button
            v-for="item in [
              { value: 's2t' as const, label: '简 → 繁' },
              { value: 't2s' as const, label: '繁 → 简' },
            ]"
            :key="item.value"
            type="button"
            class="rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200"
            :class="
              direction === item.value
                ? 'bg-white text-indigo-600 shadow-sm dark:bg-white/15 dark:text-indigo-300'
                : 'text-black/50 hover:text-black/75 dark:text-white/50 dark:hover:text-white/80'
            "
            :aria-pressed="direction === item.value"
            @click="setDirection(item.value)"
          >
            {{ item.label }}
          </button>
        </div>

        <button
          type="button"
          role="switch"
          :aria-checked="enhanced"
          class="pill"
          :class="
            enhanced
              ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:border-indigo-400/30 dark:bg-indigo-400/10 dark:text-indigo-300'
              : 'hover:border-black/10 hover:text-black/80 dark:hover:border-white/20 dark:hover:text-white/85'
          "
          @click="toggleEnhance"
        >
          <i
            class="text-sm"
            :class="loading ? 'i-ri-loader-4-line animate-spin' : 'i-ri-sparkling-2-line'"
          />
          短语库增强
        </button>

        <button
          type="button"
          role="switch"
          :aria-checked="highlight"
          class="pill"
          :class="
            highlight
              ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:border-indigo-400/30 dark:bg-indigo-400/10 dark:text-indigo-300'
              : 'hover:border-black/10 hover:text-black/80 dark:hover:border-white/20 dark:hover:text-white/85'
          "
          @click="highlight = !highlight"
        >
          <i class="i-ri-mark-pen-line text-sm" />
          差异高亮
        </button>

        <div class="grid w-full grid-cols-3 gap-2 sm:ml-auto sm:flex sm:w-auto sm:items-center">
          <button
            type="button"
            class="pill justify-center whitespace-nowrap hover:border-black/10 hover:text-black/80 sm:flex-none dark:hover:border-white/20 dark:hover:text-white/85"
            @click="pickFile"
          >
            <i class="i-ri-upload-2-line text-sm" />
            导入
          </button>
          <button
            type="button"
            class="pill justify-center whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 hover:border-black/10 hover:text-black/80 sm:flex-none dark:hover:border-white/20 dark:hover:text-white/85"
            :disabled="!output"
            @click="exportFile"
          >
            <i class="i-ri-download-2-line text-sm" />
            导出
          </button>
          <button
            type="button"
            class="pill justify-center whitespace-nowrap hover:border-black/10 hover:text-black/80 sm:flex-none dark:hover:border-white/20 dark:hover:text-white/85"
            @click="paste"
          >
            <i class="i-ri-clipboard-line text-sm" />
            粘贴
          </button>
          <button
            type="button"
            class="pill justify-center whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 hover:border-black/10 hover:text-black/80 sm:flex-none dark:hover:border-white/20 dark:hover:text-white/85"
            :disabled="!output"
            @click="copy"
          >
            <i
              class="text-sm"
              :class="copied ? 'i-ri-check-line text-emerald-500' : 'i-ri-file-copy-line'"
            />
            {{ copied ? '已复制' : '复制' }}
          </button>
          <button
            type="button"
            class="pill justify-center whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 hover:border-black/10 hover:text-black/80 sm:flex-none dark:hover:border-white/20 dark:hover:text-white/85"
            :disabled="!output"
            title="交换两栏内容并反转方向"
            @click="reverse"
          >
            <i class="i-ri-arrow-left-right-line text-sm" />
            反向
          </button>
          <button
            type="button"
            class="pill justify-center whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 hover:border-black/10 hover:text-black/80 sm:flex-none dark:hover:border-white/20 dark:hover:text-white/85"
            :disabled="!input && !output"
            @click="clearAll"
          >
            <i class="i-ri-delete-bin-line text-sm" />
            清空
          </button>
        </div>
      </div>

      <!-- 双栏编辑区 -->
      <div class="mt-3 grid flex-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
        <div
          class="flex min-h-[32vh] flex-col rounded-2xl border border-black/5 bg-white/60 transition-colors focus-within:border-indigo-500/30 sm:min-h-0 dark:border-white/10 dark:bg-white/[0.03] dark:focus-within:border-indigo-400/30"
        >
          <div
            class="flex items-center justify-between px-3.5 pt-2.5 pb-0.5 text-[11px] font-medium tracking-wide text-black/40 dark:text-white/40"
          >
            <span>{{ sourceLabel }}原文</span>
            <span>{{ sourceChars }} 字 · {{ lineCount }} 行</span>
          </div>
          <textarea
            v-model="input"
            :aria-label="`${sourceLabel}原文`"
            spellcheck="false"
            placeholder="在这里输入或粘贴需要转换的内容…"
            class="flex-1 resize-none border-0 bg-transparent px-3.5 pb-3 text-[15px] leading-7 outline-none placeholder:text-black/25 dark:placeholder:text-white/25"
          />
        </div>

        <div
          class="flex min-h-[32vh] flex-col rounded-2xl border border-black/5 bg-black/[0.02] sm:min-h-0 dark:border-white/10 dark:bg-black/20"
        >
          <div
            class="flex items-center justify-between px-3.5 pt-2.5 pb-0.5 text-[11px] font-medium tracking-wide text-black/40 dark:text-white/40"
          >
            <span>{{ targetLabel }}译文</span>
            <span v-if="enhanced" class="text-indigo-500/80 dark:text-indigo-300/80">短语库</span>
            <span v-else>{{ targetChars }} 字</span>
          </div>
          <pre
            v-if="output"
            class="flex-1 overflow-y-auto px-3.5 pb-3 text-[15px] leading-7 break-words whitespace-pre-wrap"
          ><span
            v-for="(segment, index) in segments"
            :key="index"
            :class="segment.changed ? 'rounded-[3px] bg-indigo-500/15 text-indigo-600 dark:bg-indigo-400/20 dark:text-indigo-300' : ''"
          >{{ segment.text }}</span></pre>
          <p
            v-else
            class="flex-1 px-3.5 pb-3 text-[15px] leading-7 text-black/25 dark:text-white/25"
          >
            转换结果会显示在这里
          </p>
        </div>
      </div>

      <!-- 状态行 -->
      <div
        class="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px] text-black/40 dark:text-white/40"
      >
        <span>耗时 {{ elapsed }}ms</span>
        <span v-if="changedCount !== null">改动 {{ changedCount }} 字</span>
        <span v-if="enhanced" class="text-indigo-500/80 dark:text-indigo-300/80">
          已启用短语库，多音字与词组更准确
        </span>
        <span v-if="notice" class="ml-auto text-amber-600 dark:text-amber-400">{{ notice }}</span>
        <span v-else class="ml-auto hidden sm:inline">
          Ctrl/⌘ + Enter 复制译文 · 内容只在本机处理
        </span>
      </div>
    </div>

    <!-- 示例 -->
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <span class="text-[11px] font-medium tracking-wide text-black/35 dark:text-white/30">
        试试示例
      </span>
      <button
        v-for="sample in samples"
        :key="sample.name"
        type="button"
        class="rounded-full border border-black/5 bg-white/60 px-3 py-1 text-[11px] font-medium text-black/55 transition-colors hover:border-indigo-500/30 hover:text-indigo-600 dark:border-white/10 dark:bg-white/5 dark:text-white/50 dark:hover:border-indigo-400/30 dark:hover:text-indigo-300"
        @click="useSample(sample.text)"
      >
        {{ sample.name }}
      </button>
    </div>

    <input
      ref="fileInput"
      type="file"
      accept=".txt,.md,text/plain,text/markdown"
      class="hidden"
      @change="onFileChange"
    />
  </div>
</template>
