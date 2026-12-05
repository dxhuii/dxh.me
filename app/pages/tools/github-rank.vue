<script setup lang="ts">
definePageMeta({ layout: 'tool' })

useHead({
  title: 'GitHub 排行榜 · dxh',
  meta: [
    {
      name: 'description',
      content: 'GitHub 全球与中国开发者、组织、仓库与趋势榜单，支持搜索、榜单切换与数据源回退。',
    },
  ],
})

interface RankUser {
  login: string
  name?: string | null
  avatar_url: string
  html_url: string
  followers: number
  public_repos: number
  location?: string | null
  bio?: string | null
  rank?: number
}

interface RankRepo {
  full_name?: string
  name?: string
  html_url: string
  description?: string | null
  stargazers_count: number
  forks_count?: number
  language?: string | null
  owner?: { login?: string; avatar_url?: string }
  rank?: number
}

interface TrendingRepo {
  full_name: string
  language?: string | null
  color?: string
  description?: string | null
  forked?: string
  stargazers_count: number
  todayStar?: string
  html_url: string
  rank?: number
}

type TabKey = 'global' | 'china' | 'orgs' | 'repos' | 'trending'
type TrendPeriod = 'daily' | 'weekly' | 'monthly'

interface RowView {
  id: string
  rank: number
  title: string
  meta: string
  desc: string
  href: string
  avatar: string
  primary: string
  primaryLabel: string
  secondary: string
  badge: string
  color: string
}

const tabs: { key: TabKey; label: string; icon: string; file: string }[] = [
  { key: 'global', label: '全球用户', icon: 'i-ri-user-star-line', file: 'users.json' },
  { key: 'china', label: '中国用户', icon: 'i-ri-map-pin-line', file: 'users.china.json' },
  { key: 'orgs', label: '组织', icon: 'i-ri-building-2-line', file: 'users.org.json' },
  { key: 'repos', label: '仓库', icon: 'i-ri-git-repository-line', file: 'repos.json' },
  { key: 'trending', label: '趋势', icon: 'i-ri-fire-line', file: '' },
]

const trendPeriods: { key: TrendPeriod; label: string }[] = [
  { key: 'daily', label: '日榜' },
  { key: 'weekly', label: '周榜' },
  { key: 'monthly', label: '月榜' },
]

/** jsDelivr 失败时自动回退到 unpkg，两个源都带 CORS */
const CDN_BASES = [
  'https://cdn.jsdelivr.net/npm/@wcj/github-rank/dist/',
  'https://unpkg.com/@wcj/github-rank/dist/',
]

const activeTab = ref<TabKey>('global')
const trendPeriod = ref<TrendPeriod>('daily')
const keyword = ref('')
const visible = ref(30)
const loading = ref(false)
const error = ref('')
const updatedAt = ref('')

const users = ref<RankUser[]>([])
const repos = ref<RankRepo[]>([])
const trending = ref<TrendingRepo[]>([])
const fileCache = new Map<string, unknown>()

const currentFile = computed(() => {
  if (activeTab.value === 'trending') return `trending-${trendPeriod.value}.json`
  return tabs.find((tab) => tab.key === activeTab.value)?.file ?? 'users.json'
})

const activeLabel = computed(() => {
  const tab = tabs.find((item) => item.key === activeTab.value)
  if (activeTab.value === 'trending') {
    const period = trendPeriods.find((item) => item.key === trendPeriod.value)
    return `${tab?.label ?? ''} · ${period?.label ?? ''}`
  }
  return tab?.label ?? ''
})

const numberFormat = new Intl.NumberFormat('en', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

function formatNumber(value: number) {
  return numberFormat.format(Number.isFinite(value) ? value : 0)
}

/** 趋势数据的描述形如「1590 stars today」，只保留数字部分 */
function shortBadge(badge: string) {
  const match = badge.match(/^[\d,]+/)
  return match ? `${match[0]} ↑` : badge
}

function toUserRows(source: RankUser[]): RowView[] {
  return source.map((user, index) => ({
    id: `user-${user.login}`,
    rank: user.rank ?? index + 1,
    title: user.name || user.login,
    meta: `@${user.login}`,
    desc: user.location || user.bio || '',
    href: user.html_url,
    avatar: user.avatar_url,
    primary: formatNumber(user.followers),
    primaryLabel: 'followers',
    secondary: `${formatNumber(user.public_repos)} repos`,
    badge: '',
    color: '',
  }))
}

function toRepoRows(source: RankRepo[]): RowView[] {
  return source.map((repo, index) => ({
    id: `repo-${repo.full_name ?? repo.html_url}`,
    rank: repo.rank ?? index + 1,
    title: repo.full_name ?? repo.name ?? '未知仓库',
    meta: repo.language ?? '',
    desc: repo.description ?? '',
    href: repo.html_url,
    avatar: repo.owner?.avatar_url ?? '',
    primary: formatNumber(repo.stargazers_count),
    primaryLabel: 'stars',
    secondary: `${formatNumber(repo.forks_count ?? 0)} forks`,
    badge: '',
    color: '',
  }))
}

function toTrendingRows(source: TrendingRepo[]): RowView[] {
  return source.map((repo, index) => ({
    id: `trend-${repo.full_name}`,
    rank: repo.rank ?? index + 1,
    title: repo.full_name,
    meta: repo.language ?? '',
    desc: repo.description ?? '',
    href: repo.html_url,
    avatar: '',
    primary: formatNumber(repo.stargazers_count),
    primaryLabel: 'stars',
    secondary: `${repo.forked ?? '0'} forks`,
    badge: repo.todayStar ?? '',
    color: repo.color ?? '',
  }))
}

const allRows = computed(() => {
  if (activeTab.value === 'repos') return toRepoRows(repos.value)
  if (activeTab.value === 'trending') return toTrendingRows(trending.value)
  return toUserRows(users.value)
})

const filteredRows = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  if (!query) return allRows.value
  return allRows.value.filter((row) =>
    [row.title, row.meta, row.desc].some((field) => field.toLowerCase().includes(query)),
  )
})

const showPodium = computed(() => !keyword.value.trim() && filteredRows.value.length >= 3)
const podiumRows = computed(() => (showPodium.value ? filteredRows.value.slice(0, 3) : []))
const listRows = computed(() => {
  const offset = showPodium.value ? 3 : 0
  return filteredRows.value.slice(offset, offset + visible.value)
})
const hasMore = computed(
  () => filteredRows.value.length > (showPodium.value ? visible.value + 3 : visible.value),
)

async function fetchFrom(base: string, file: string, force: boolean): Promise<unknown> {
  const suffix = force ? `?t=${Date.now()}` : ''
  const response = await fetch(`${base}${file}${suffix}`)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

/** 依次尝试各个 CDN，直到拿到数据；避免在循环里 await */
async function fetchWithFallback(file: string, force: boolean, index = 0): Promise<unknown> {
  const base = CDN_BASES[index]
  if (!base) throw new Error('数据加载失败')

  try {
    return await fetchFrom(base, file, force)
  } catch (cause) {
    if (index + 1 >= CDN_BASES.length) throw cause
    return fetchWithFallback(file, force, index + 1)
  }
}

async function fetchFile(file: string, force: boolean): Promise<unknown> {
  if (!force) {
    const cached = fileCache.get(file)
    if (cached) return cached
  }

  const data = await fetchWithFallback(file, force)
  fileCache.set(file, data)
  return data
}

function applyData(file: string, data: unknown) {
  if (!Array.isArray(data)) throw new Error('数据格式异常')

  if (file === 'users.json' || file === 'users.china.json' || file === 'users.org.json') {
    users.value = data as RankUser[]
    repos.value = []
    trending.value = []
    return
  }

  if (file === 'repos.json') {
    repos.value = data as RankRepo[]
    users.value = []
    trending.value = []
    return
  }

  trending.value = data as TrendingRepo[]
  users.value = []
  repos.value = []
}

async function load(force = false) {
  const file = currentFile.value
  loading.value = true
  error.value = ''

  try {
    const data = await fetchFile(file, force)
    applyData(file, data)
    updatedAt.value = new Date().toLocaleTimeString('zh-CN', { hour12: false })
  } catch {
    error.value = '榜单加载失败，请检查网络后重试'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
})

watch([activeTab, trendPeriod], () => {
  keyword.value = ''
  visible.value = 30
  void load()
})

watch(keyword, () => {
  visible.value = 30
})
</script>

<template>
  <div class="flex flex-1 flex-col">
    <ToolHeader
      title="GitHub 排行榜"
      desc="全球与中国开发者、组织、仓库与趋势榜单"
      icon="i-ri-github-fill"
      accent="#6e40c9"
    >
      <template #actions>
        <a
          href="https://github.com/jaywcjlove/github-rank"
          target="_blank"
          rel="noopener noreferrer"
          class="pill"
        >
          <i class="i-ri-github-fill text-sm" />
          <span class="hidden sm:inline">数据来源</span>
        </a>
      </template>
    </ToolHeader>

    <!-- 工具栏 -->
    <div class="panel mb-3 flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center">
      <div
        class="inline-flex gap-1 overflow-x-auto rounded-full border border-black/5 bg-black/5 p-0.5 dark:border-white/10 dark:bg-white/5"
      >
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          class="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-all duration-200"
          :class="
            activeTab === tab.key
              ? 'bg-white text-violet-600 shadow-sm dark:bg-white/15 dark:text-violet-300'
              : 'text-black/50 hover:text-black/75 dark:text-white/50 dark:hover:text-white/80'
          "
          @click="activeTab = tab.key"
        >
          <i :class="tab.icon" class="text-sm" />
          {{ tab.label }}
        </button>
      </div>

      <div class="flex flex-1 items-center gap-2">
        <label class="relative flex-1">
          <i
            class="i-ri-search-line pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-black/30 dark:text-white/30"
          />
          <input
            v-model="keyword"
            type="search"
            placeholder="搜索名称、简介或语言…"
            class="w-full rounded-full border border-black/5 bg-white/70 py-1.5 pr-3 pl-8 text-xs outline-none transition-colors focus:border-violet-500/50 dark:border-white/10 dark:bg-white/5 dark:focus:border-violet-400/50"
          />
        </label>

        <button
          type="button"
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/5 bg-white/70 text-black/40 transition-colors hover:text-black/75 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white/40 dark:hover:text-white/80"
          title="重新拉取榜单"
          :disabled="loading"
          @click="load(true)"
        >
          <i
            class="text-sm"
            :class="loading ? 'i-ri-loader-4-line animate-spin' : 'i-ri-refresh-line'"
          />
        </button>
      </div>
    </div>

    <!-- 趋势周期 -->
    <div v-if="activeTab === 'trending'" class="mb-3 flex items-center gap-1.5">
      <span class="text-[11px] text-black/35 dark:text-white/30">周期</span>
      <button
        v-for="period in trendPeriods"
        :key="period.key"
        type="button"
        class="rounded-full border px-3 py-1 text-[11px] font-medium transition-colors"
        :class="
          trendPeriod === period.key
            ? 'border-violet-500/30 bg-violet-500/10 text-violet-600 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-300'
            : 'border-black/5 bg-white/50 text-black/50 hover:text-black/75 dark:border-white/10 dark:bg-white/5 dark:text-white/45 dark:hover:text-white/75'
        "
        @click="trendPeriod = period.key"
      >
        {{ period.label }}
      </button>
      <span class="ml-auto text-[11px] text-black/30 dark:text-white/25">
        {{ updatedAt ? `拉取于 ${updatedAt}` : '' }}
      </span>
    </div>

    <!-- 内容 -->
    <div class="panel flex-1 p-2 sm:p-3">
      <!-- 加载骨架 -->
      <div v-if="loading" class="space-y-1.5">
        <div
          v-for="index in 8"
          :key="index"
          class="flex animate-pulse items-center gap-3 rounded-xl px-2 py-2.5"
        >
          <span class="h-3 w-6 rounded bg-black/5 dark:bg-white/10" />
          <span class="h-8 w-8 rounded-lg bg-black/5 dark:bg-white/10" />
          <span class="flex-1 space-y-1.5">
            <span class="block h-3 w-1/3 rounded bg-black/5 dark:bg-white/10" />
            <span class="block h-2.5 w-1/2 rounded bg-black/5 dark:bg-white/[0.07]" />
          </span>
          <span class="h-3 w-12 rounded bg-black/5 dark:bg-white/10" />
        </div>
      </div>

      <!-- 错误 -->
      <div v-else-if="error" class="flex flex-col items-center justify-center py-16 text-center">
        <i class="i-ri-error-warning-line text-3xl text-amber-500/70" />
        <p class="mt-3 text-sm font-medium">{{ error }}</p>
        <p class="mt-1 text-[11px] text-black/35 dark:text-white/30">
          榜单数据来自公共 CDN，可能需要检查网络或稍后重试。
        </p>
        <button
          type="button"
          class="mt-4 rounded-full bg-violet-500 px-5 py-2 text-xs font-medium text-white shadow-lg shadow-violet-500/25 transition-colors hover:bg-violet-600"
          @click="load(true)"
        >
          重新加载
        </button>
      </div>

      <template v-else>
        <!-- 前三名 -->
        <div v-if="showPodium" class="mb-2 grid gap-2 sm:grid-cols-3">
          <a
            v-for="(row, index) in podiumRows"
            :key="row.id"
            :href="row.href"
            target="_blank"
            rel="noopener noreferrer"
            class="group relative overflow-hidden rounded-2xl border p-3 transition-colors"
            :class="
              index === 0
                ? 'border-amber-500/25 bg-amber-500/[0.07] dark:border-amber-400/25 dark:bg-amber-400/[0.07]'
                : 'border-black/5 bg-white/50 dark:border-white/10 dark:bg-white/[0.03]'
            "
          >
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-bold"
                :class="
                  index === 0
                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                    : index === 1
                      ? 'bg-slate-400/20 text-slate-500 dark:text-slate-300'
                      : 'bg-orange-500/15 text-orange-600 dark:text-orange-400'
                "
              >
                {{ row.rank }}
              </span>
              <img
                v-if="row.avatar"
                :src="row.avatar"
                :alt="row.title"
                loading="lazy"
                class="h-8 w-8 rounded-full object-cover ring-1 ring-black/5 dark:ring-white/10"
              />
              <span
                v-else
                class="flex h-8 w-8 items-center justify-center rounded-full bg-black/5 text-sm dark:bg-white/10"
              >
                <i class="i-ri-git-repository-line" />
              </span>
              <div class="min-w-0 flex-1">
                <div class="truncate text-xs font-semibold">{{ row.title }}</div>
                <div class="truncate text-[10px] text-black/40 dark:text-white/35">
                  {{ row.meta }}
                </div>
              </div>
              <div class="text-right">
                <div class="font-mono text-sm font-semibold">{{ row.primary }}</div>
                <div class="text-[9px] tracking-wide text-black/30 uppercase dark:text-white/25">
                  {{ row.primaryLabel }}
                </div>
              </div>
            </div>
            <p
              v-if="row.desc"
              class="mt-2 line-clamp-1 text-[10px] text-black/40 dark:text-white/35"
            >
              {{ row.desc }}
            </p>
          </a>
        </div>

        <!-- 列表 -->
        <div v-if="listRows.length" class="divide-y divide-black/5 dark:divide-white/5">
          <a
            v-for="row in listRows"
            :key="row.id"
            :href="row.href"
            target="_blank"
            rel="noopener noreferrer"
            class="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
          >
            <span
              class="w-7 shrink-0 text-center font-mono text-[11px] text-black/30 dark:text-white/25"
            >
              {{ row.rank }}
            </span>
            <img
              v-if="row.avatar"
              :src="row.avatar"
              :alt="row.title"
              loading="lazy"
              class="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-black/5 dark:ring-white/10"
            />
            <span
              v-else
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/5 text-sm dark:bg-white/10"
            >
              <i class="i-ri-git-repository-line" />
            </span>

            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="truncate text-[13px] font-medium">{{ row.title }}</span>
                <span
                  v-if="row.meta"
                  class="hidden shrink-0 items-center gap-1 text-[10px] text-black/35 sm:flex dark:text-white/30"
                >
                  <span
                    v-if="row.color"
                    class="h-1.5 w-1.5 rounded-full"
                    :style="{ background: row.color }"
                  />
                  {{ row.meta }}
                </span>
              </div>
              <p class="mt-0.5 truncate text-[11px] text-black/40 dark:text-white/35">
                {{ row.desc || row.meta }}
              </p>
            </div>

            <span
              v-if="row.badge"
              class="hidden shrink-0 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 sm:inline dark:text-emerald-400"
            >
              {{ shortBadge(row.badge) }}
            </span>

            <div class="shrink-0 text-right">
              <div class="flex items-center justify-end gap-1 font-mono text-[13px] font-semibold">
                <i
                  v-if="activeTab === 'repos' || activeTab === 'trending'"
                  class="i-ri-star-fill text-[10px] text-amber-500/70"
                />
                {{ row.primary }}
              </div>
              <div class="text-[10px] text-black/30 dark:text-white/25">{{ row.secondary }}</div>
            </div>

            <i
              class="i-ri-arrow-right-up-line hidden shrink-0 text-sm text-black/20 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-black/50 sm:block dark:text-white/20 dark:group-hover:text-white/50"
            />
          </a>
        </div>

        <!-- 空结果 -->
        <div v-else class="flex flex-col items-center justify-center py-16 text-center">
          <i class="i-ri-search-eye-line text-3xl text-black/15 dark:text-white/15" />
          <p class="mt-3 text-sm font-medium text-black/50 dark:text-white/45">没有匹配的结果</p>
          <p class="mt-1 text-[11px] text-black/30 dark:text-white/25">换个关键词试试</p>
        </div>

        <!-- 加载更多 -->
        <div v-if="hasMore" class="mt-3 flex justify-center pb-1">
          <button
            type="button"
            class="rounded-full border border-black/5 bg-white/60 px-5 py-2 text-xs font-medium text-black/55 transition-colors hover:border-violet-500/30 hover:text-violet-600 dark:border-white/10 dark:bg-white/5 dark:text-white/50 dark:hover:border-violet-400/30 dark:hover:text-violet-300"
            @click="visible += 30"
          >
            加载更多（剩余 {{ filteredRows.length - (showPodium ? visible + 3 : visible) }}）
          </button>
        </div>
      </template>
    </div>

    <p
      class="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[11px] text-black/30 dark:text-white/25"
    >
      <span>{{ activeLabel }} · 共 {{ filteredRows.length }} 条</span>
      <span class="hidden sm:inline">·</span>
      <span>
        数据来自
        <a
          href="https://www.npmjs.com/package/@wcj/github-rank"
          target="_blank"
          rel="noopener noreferrer"
          class="underline decoration-black/15 underline-offset-2 hover:text-black/60 dark:decoration-white/15 dark:hover:text-white/60"
        >
          @wcj/github-rank
        </a>
        （MIT），由 GitHub 公开数据定期生成，非实时接口。
      </span>
    </p>
  </div>
</template>
