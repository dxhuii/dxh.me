<script setup lang="ts">
import type Artplayer from 'artplayer'
import type Hls from 'hls.js'

definePageMeta({ layout: 'tool' })

useHead({
  title: 'M3U8 / MP4 在线免费播放器 · dxh',
  meta: [
    {
      name: 'description',
      content:
        '在线免费播放 m3u8 / mp4 视频链接，支持多集连播、上一集下一集、记忆播放进度、倍速、画中画与网页全屏。',
    },
  ],
})

interface Episode {
  title: string
  url: string
}

const STORAGE_TEXT = 'dxh-player-playlist'
const STORAGE_AUTO_NEXT = 'dxh-player-autonext'

const playerEl = ref<HTMLDivElement | null>(null)
const playlistText = ref('')
const episodes = ref<Episode[]>([])
const currentIndex = ref(0)
const autoNext = ref(true)
const errorMessage = ref('')
const started = ref(false)

let player: Artplayer | null = null
let hls: Hls | null = null
let pendingRestore = { fullscreen: false, web: false }
/** 每次挂载自增，异步加载的 hls 回调据此判断自己是否已过期 */
let generation = 0
let saveTimer: ReturnType<typeof setTimeout> | undefined
let linkTimer: ReturnType<typeof setTimeout> | undefined
let appliedLink = ''
let mounted = false

const route = useRoute()

const currentEpisode = computed(() => episodes.value[currentIndex.value])
const hasPrev = computed(() => currentIndex.value > 0)
const hasNext = computed(() => currentIndex.value < episodes.value.length - 1)

onMounted(() => {
  mounted = true

  const savedText = localStorage.getItem(STORAGE_TEXT)
  if (savedText) {
    playlistText.value = savedText
    normalizePlaylist()
  }

  const savedAutoNext = localStorage.getItem(STORAGE_AUTO_NEXT)
  if (savedAutoNext !== null) autoNext.value = savedAutoNext === '1'

  // 支持 ?link= 直接播放（便于从外部跳转过来）
  scheduleLink()
})

/**
 * 预渲染页面 hydration 时，路由会连续 replaceState，其中一次会把 query 抹掉，
 * 因此在 onMounted 里直接读 location.search 可能拿到空值。改为监听路由 query，
 * 并用一个短延迟合并这几次变动，取最终值。
 */
function scheduleLink() {
  clearTimeout(linkTimer)
  linkTimer = setTimeout(() => {
    const raw = route.query.link ?? new URLSearchParams(window.location.search).get('link')
    const link = typeof raw === 'string' ? raw : ''
    if (!link || link === appliedLink) return
    appliedLink = link
    playlistText.value = link.trim()
    load()
  }, 100)
}

watch(
  () => route.query.link,
  () => {
    if (mounted) scheduleLink()
  },
)

onBeforeUnmount(() => {
  clearTimeout(saveTimer)
  clearTimeout(linkTimer)
  destroyPlayer()
})

watch(playlistText, () => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => localStorage.setItem(STORAGE_TEXT, playlistText.value), 400)
})

watch(autoNext, (value) => localStorage.setItem(STORAGE_AUTO_NEXT, value ? '1' : '0'))

/** 是否为可直接播放的地址 */
function isPlayableUrl(value: string) {
  return /^(https?:)?\/\//i.test(value)
}

/**
 * 解析一行：支持「标题@@地址」「标题$地址」或直接写地址。
 * 分隔符也可能出现在标题里，因此逐个候选位置验证后半段是否为 URL。
 */
function splitEntry(line: string): { title: string; url: string } | null {
  for (const separator of ['@@', '$']) {
    let index = line.indexOf(separator)
    while (index !== -1) {
      const url = line.slice(index + separator.length).trim()
      if (isPlayableUrl(url)) {
        return { title: line.slice(0, index).trim(), url }
      }
      index = line.indexOf(separator, index + separator.length)
    }
  }

  return isPlayableUrl(line) ? { title: '', url: line } : null
}

/**
 * 解析播放列表：每行一个地址，支持「标题@@地址」「标题$地址」。
 * 先按行拆再逐行 trim，避免 Windows 换行留下的 \r 混进 URL。
 */
function parsePlaylist(text: string): Episode[] {
  const list: Episode[] = []

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue

    const entry = splitEntry(line)
    if (!entry) continue

    const title = entry.title && !isPlayableUrl(entry.title) ? entry.title : ''
    list.push({ title: title || `第 ${list.length + 1} 集`, url: entry.url })
  }

  return list
}

function isM3u8(url: string) {
  try {
    return new URL(url, window.location.href).pathname.toLowerCase().endsWith('.m3u8')
  } catch {
    return /\.m3u8(\?|#|$)/i.test(url)
  }
}

/** 逐行去掉首尾空格，并去掉开头/结尾的空行，避免粘贴时带入缩进 */
function normalizePlaylist() {
  const lines = playlistText.value.split(/\r?\n/).map((line) => line.trim())
  while (lines.length && lines[0] === '') lines.shift()
  while (lines.length && lines[lines.length - 1] === '') lines.pop()
  const normalized = lines.join('\n')
  if (normalized !== playlistText.value) playlistText.value = normalized
}

/** 粘贴后再规范化：等 v-model 写入完成，避免拿到旧值 */
function onPlaylistPaste() {
  setTimeout(normalizePlaylist, 0)
}

async function load() {
  normalizePlaylist()
  const parsed = parsePlaylist(playlistText.value)
  if (!parsed.length) {
    errorMessage.value = '没有识别到可播放的地址，请每行填写一个 http(s) 链接'
    return
  }

  errorMessage.value = ''
  episodes.value = parsed
  currentIndex.value = 0
  started.value = true
  await nextTick()
  await mountPlayer()
}

function destroyPlayer() {
  generation++
  if (hls) {
    hls.destroy()
    hls = null
  }
  if (player) {
    player.destroy()
    player = null
  }
}

async function mountPlayer() {
  const episode = episodes.value[currentIndex.value]
  const container = playerEl.value
  if (!episode || !container) return

  // 切集前记录全屏状态，重建后恢复
  pendingRestore = {
    fullscreen: Boolean(player?.fullscreen),
    web: Boolean(player?.fullscreenWeb),
  }
  destroyPlayer()
  const token = generation

  const { default: ArtplayerClass } = await import('artplayer')
  if (token !== generation || playerEl.value !== container) return

  // 窄屏放不下全部控件：去掉画中画/网页全屏/比例/翻转，避免控制栏溢出被裁切
  const narrow = window.innerWidth < 640
  const controlLabel =
    narrow && episode.title.length > 8 ? `${episode.title.slice(0, 8)}…` : episode.title

  player = new ArtplayerClass({
    container,
    url: episode.url,
    type: isM3u8(episode.url) ? 'm3u8' : 'mp4',
    customType: { m3u8: playM3u8 },
    theme: '#6366f1',
    lang: 'zh-cn',
    autoplay: true,
    // 记住每个地址的播放进度
    autoPlayback: true,
    autoSize: false,
    autoMini: true,
    setting: true,
    playbackRate: true,
    aspectRatio: !narrow,
    fullscreen: true,
    fullscreenWeb: !narrow,
    pip: !narrow,
    lock: true,
    miniProgressBar: true,
    backdrop: true,
    hotkey: true,
    flip: !narrow,
    playsInline: true,
    autoOrientation: true,
    loop: false,
    muted: false,
    controls: [
      {
        name: 'episode',
        position: 'right',
        html: controlLabel,
        selector: episodes.value.map((item, index) => ({
          html: item.title,
          index,
          default: index === currentIndex.value,
        })),
        onSelect(item) {
          const index = (item as { index?: number }).index
          // 延后一帧再重建，避免在 artplayer 收起下拉的同一帧销毁自身 DOM
          if (typeof index === 'number' && index !== currentIndex.value) {
            setTimeout(() => changeEpisode(index), 0)
          }
          return item.html
        },
      },
    ],
  })

  player.on('ready', () => {
    if (!player) return
    if (pendingRestore.fullscreen) player.fullscreen = true
    if (pendingRestore.web) player.fullscreenWeb = true
    pendingRestore = { fullscreen: false, web: false }
  })

  player.on('error', () => {
    errorMessage.value = '播放失败：地址可能已失效，或该视频源不允许跨域访问'
  })

  player.on('video:ended', () => {
    if (autoNext.value && hasNext.value) next()
  })
}

async function playM3u8(video: HTMLVideoElement, url: string, art: Artplayer) {
  const token = generation

  let Hls: typeof import('hls.js').default
  try {
    Hls = (await import('hls.js')).default
  } catch {
    errorMessage.value = '播放内核加载失败，请刷新页面重试'
    art.notice.show = errorMessage.value
    return
  }

  // 期间用户已经切集，丢弃这次迟到的实例，避免泄漏与串流
  if (token !== generation) return

  if (Hls.isSupported()) {
    const instance = new Hls({ enableWorker: true })
    hls = instance
    instance.loadSource(url)
    instance.attachMedia(video)
    instance.on(Hls.Events.ERROR, (_event, data) => {
      if (!data.fatal) return
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
        instance.recoverMediaError()
        return
      }
      errorMessage.value =
        data.type === Hls.ErrorTypes.NETWORK_ERROR
          ? '网络错误：视频源可能已失效，或存在跨域限制'
          : '解码失败：该视频格式可能不受支持'
      art.notice.show = errorMessage.value
    })
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = url
  } else {
    errorMessage.value = '当前浏览器不支持 m3u8 播放'
    art.notice.show = errorMessage.value
  }
}

function changeEpisode(index: number) {
  if (index < 0 || index >= episodes.value.length || index === currentIndex.value) return
  currentIndex.value = index
  errorMessage.value = ''
  mountPlayer()
}

function prev() {
  changeEpisode(currentIndex.value - 1)
}

function next() {
  changeEpisode(currentIndex.value + 1)
}

function clearAll() {
  destroyPlayer()
  episodes.value = []
  currentIndex.value = 0
  started.value = false
  errorMessage.value = ''
  playlistText.value = ''
  localStorage.removeItem(STORAGE_TEXT)
}
</script>

<template>
  <div class="flex flex-1 flex-col">
    <ToolHeader
      title="M3U8 / MP4 播放器"
      desc="在线播放 m3u8 / mp4 视频，支持多集连播与记忆进度"
      icon="i-ri-play-circle-line"
      accent="#e11d48"
    >
      <template #actions>
        <span
          class="hidden items-center gap-1.5 rounded-full border border-black/5 bg-black/5 px-3 py-1.5 text-[11px] font-medium text-black/50 sm:flex dark:border-white/10 dark:bg-white/5 dark:text-white/45"
        >
          <i class="i-ri-link-m text-xs" />
          直链即播
        </span>
      </template>
    </ToolHeader>

    <div class="flex flex-1 flex-col gap-3">
      <!-- 播放区：独占整行，让播放器尽量大 -->
      <section class="flex min-w-0 flex-col">
        <div
          class="relative aspect-video w-full overflow-hidden rounded-3xl border border-black/5 bg-black shadow-[0_12px_40px_-16px_rgba(0,0,0,0.5)] dark:border-white/10"
        >
          <div ref="playerEl" class="h-full w-full" />

          <!-- 未开始时的占位 -->
          <div
            v-if="!started"
            class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/40"
          >
            <i class="i-ri-play-circle-line text-4xl" />
            <p class="text-xs">在播放列表里填入地址后点击播放</p>
          </div>
        </div>

        <!-- 错误提示 -->
        <p
          v-if="errorMessage"
          class="mt-2.5 flex items-start gap-1.5 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-700 dark:text-amber-400"
        >
          <i class="i-ri-error-warning-line mt-0.5 shrink-0 text-sm" />
          {{ errorMessage }}
        </p>

        <!-- 播放控制 -->
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="pill justify-center disabled:cursor-not-allowed disabled:opacity-40 hover:border-black/10 hover:text-black/80 dark:hover:border-white/20 dark:hover:text-white/85"
            :disabled="!hasPrev"
            @click="prev"
          >
            <i class="i-ri-skip-back-line text-sm" />
            上一集
          </button>
          <button
            type="button"
            class="pill justify-center disabled:cursor-not-allowed disabled:opacity-40 hover:border-black/10 hover:text-black/80 dark:hover:border-white/20 dark:hover:text-white/85"
            :disabled="!hasNext"
            @click="next"
          >
            下一集
            <i class="i-ri-skip-forward-line text-sm" />
          </button>

          <button
            type="button"
            role="switch"
            :aria-checked="autoNext"
            class="pill"
            :class="
              autoNext
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-300'
                : 'hover:border-black/10 hover:text-black/80 dark:hover:border-white/20 dark:hover:text-white/85'
            "
            @click="autoNext = !autoNext"
          >
            <i class="i-ri-repeat-2-line text-sm" />
            自动连播
          </button>

          <span
            v-if="currentEpisode"
            class="ml-auto max-w-full truncate text-[11px] text-black/40 dark:text-white/35"
          >
            {{ currentIndex + 1 }} / {{ episodes.length }} · {{ currentEpisode.title }}
          </span>
        </div>

        <!-- 分集列表 -->
        <div v-if="episodes.length > 1" class="mt-3 flex flex-wrap gap-1.5">
          <button
            v-for="(item, index) in episodes"
            :key="`${index}-${item.url}`"
            type="button"
            class="max-w-[180px] truncate rounded-full border px-3 py-1 text-[11px] font-medium transition-colors"
            :class="
              index === currentIndex
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-300'
                : 'border-black/5 bg-black/[0.03] text-black/50 hover:border-black/10 hover:text-black/75 dark:border-white/10 dark:bg-white/5 dark:text-white/45 dark:hover:text-white/80'
            "
            :title="item.title"
            @click="changeEpisode(index)"
          >
            {{ item.title }}
          </button>
        </div>
      </section>

      <!-- 播放列表：放在播放器下方 -->
      <aside class="panel flex flex-col p-3.5">
        <div class="flex items-center justify-between">
          <span class="flex items-center gap-1.5 text-xs font-semibold tracking-wide">
            <i class="i-ri-list-unordered text-sm text-rose-500 dark:text-rose-400" />
            播放列表
          </span>
          <span class="text-[11px] text-black/35 dark:text-white/30">
            {{ episodes.length ? `${episodes.length} 集` : '每行一个地址' }}
          </span>
        </div>

        <div class="mt-2 flex flex-col gap-2.5 lg:flex-row lg:items-start">
          <textarea
            v-model="playlistText"
            spellcheck="false"
            aria-label="播放列表"
            placeholder="https://example.com/video.m3u8&#10;第 2 集$https://example.com/ep2.mp4&#10;第 3 集@@https://example.com/ep3.mp4"
            class="h-28 w-full flex-1 resize-y rounded-2xl border border-black/5 bg-white/60 px-3 py-2.5 font-mono text-xs leading-6 outline-none transition-colors placeholder:text-black/25 focus:border-rose-500/30 dark:border-white/10 dark:bg-white/[0.03] dark:placeholder:text-white/25 dark:focus:border-rose-400/30"
            @blur="normalizePlaylist"
            @paste="onPlaylistPaste"
          />

          <div class="flex w-full shrink-0 flex-col gap-2 lg:w-52">
            <div class="flex items-center gap-2 lg:flex-col lg:items-stretch">
              <button
                type="button"
                class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-rose-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-rose-500/25 transition-all duration-200 hover:bg-rose-600 active:scale-[0.98]"
                @click="load"
              >
                <i class="i-ri-play-fill text-sm" />
                播放
              </button>
              <button
                type="button"
                class="pill justify-center disabled:cursor-not-allowed disabled:opacity-40 hover:border-black/10 hover:text-black/80 dark:hover:border-white/20 dark:hover:text-white/85"
                :disabled="!playlistText && !started"
                @click="clearAll"
              >
                <i class="i-ri-delete-bin-line text-sm" />
                清空
              </button>
            </div>

            <p class="text-[11px] leading-relaxed text-black/35 dark:text-white/30">
              支持 m3u8 与 mp4。给某一集起名字，写成
              <code class="rounded bg-black/5 px-1 py-0.5 dark:bg-white/10">标题$地址</code>
              或
              <code class="rounded bg-black/5 px-1 py-0.5 dark:bg-white/10">标题@@地址</code>
              即可。
            </p>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>
