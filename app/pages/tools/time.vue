<script setup lang="ts">
definePageMeta({ layout: 'tool' })

useHead({
  title: '在线免费闹钟 · dxh',
  meta: [
    {
      name: 'description',
      content:
        '在线免费闹钟、倒计时、秒表与世界时钟，支持提示音、浏览器通知与稍后提醒，全部在本地运行。',
    },
  ],
})

type TabKey = 'alarm' | 'timer' | 'stopwatch' | 'world' | 'date'

interface SoundOption {
  id: string
  label: string
  file: string
}

const TAB_KEY = 'dxh-time-tab'
const SOUND_KEY = 'dxh-time-sound'
const ALARM_KEY = 'dxh-time-alarm'
const HOUR12_KEY = 'dxh-time-hour12'

const tabs = [
  { key: 'alarm' as const, label: '闹钟', icon: 'i-ri-alarm-line' },
  { key: 'timer' as const, label: '计时器', icon: 'i-ri-timer-line' },
  { key: 'stopwatch' as const, label: '秒表', icon: 'i-ri-time-line' },
  { key: 'world' as const, label: '世界时钟', icon: 'i-ri-global-line' },
  { key: 'date' as const, label: '日期计算', icon: 'i-ri-calendar-line' },
]

/** 原 OnlineAlarmClock 的 21 个提示音，已迁移到 public/sounds/alarm */
const sounds: SoundOption[] = [
  { id: 'bells', label: '钟声', file: '/sounds/alarm/bells.mp3' },
  { id: 'birds', label: '鸟鸣', file: '/sounds/alarm/birds.mp3' },
  { id: 'childhood', label: '童年', file: '/sounds/alarm/childhood.mp3' },
  { id: 'classic', label: '经典', file: '/sounds/alarm/classic.mp3' },
  { id: 'cuckoo', label: '布谷鸟', file: '/sounds/alarm/cuckoo.mp3' },
  { id: 'flute', label: '长笛', file: '/sounds/alarm/flute.mp3' },
  { id: 'glow', label: '微光', file: '/sounds/alarm/glow.mp3' },
  { id: 'guitar', label: '吉他', file: '/sounds/alarm/guitar.mp3' },
  { id: 'happy', label: '欢快', file: '/sounds/alarm/happy.mp3' },
  { id: 'harp', label: '竖琴', file: '/sounds/alarm/harp.mp3' },
  { id: 'musicbox', label: '八音盒', file: '/sounds/alarm/musicbox.mp3' },
  { id: 'paradise', label: '天堂岛', file: '/sounds/alarm/paradise.mp3' },
  { id: 'piano', label: '钢琴', file: '/sounds/alarm/piano.mp3' },
  { id: 'pipe', label: '管乐', file: '/sounds/alarm/pipe.mp3' },
  { id: 'pizzicato', label: '拨弦', file: '/sounds/alarm/pizzicato.mp3' },
  { id: 'rooster', label: '公鸡', file: '/sounds/alarm/rooster.mp3' },
  { id: 'savannah', label: '草原', file: '/sounds/alarm/savannah.mp3' },
  { id: 'school', label: '校园', file: '/sounds/alarm/school.mp3' },
  { id: 'twinkle', label: '小星星', file: '/sounds/alarm/twinkle.mp3' },
  { id: 'windchimes', label: '风铃', file: '/sounds/alarm/windchimes.mp3' },
  { id: 'xylophone', label: '木琴', file: '/sounds/alarm/xylophone.mp3' },
]

/** 兼容旧版本存储的合成音 id */
const legacySoundMap: Record<string, string> = { bell: 'bells', beep: 'classic', chime: 'harp' }

const activeTab = ref<TabKey>('alarm')
const sound = ref('bells')
const soundUrl = computed(
  () => sounds.find((item) => item.id === sound.value)?.file ?? sounds[0]?.file ?? '',
)
const hour12 = ref(false)
const now = ref(Date.now())
const notice = ref('')

let clockTimer: ReturnType<typeof setInterval> | undefined
let noticeTimer: ReturnType<typeof setTimeout> | undefined

const pad = (value: number) => String(value).padStart(2, '0')
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function flash(message: string) {
  notice.value = message
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = ''), 2400)
}

function formatClock(date: Date) {
  const minutes = pad(date.getMinutes())
  const seconds = pad(date.getSeconds())
  if (hour12.value) {
    const hour = ((date.getHours() + 11) % 12) + 1
    return `${pad(hour)}:${minutes}:${seconds} ${date.getHours() < 12 ? 'AM' : 'PM'}`
  }
  return `${pad(date.getHours())}:${minutes}:${seconds}`
}

function formatDuration(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`
}

function formatStopwatch(ms: number) {
  const centis = Math.floor(ms / 10) % 100
  const seconds = Math.floor(ms / 1000) % 60
  const minutes = Math.floor(ms / 60_000) % 60
  const hours = Math.floor(ms / 3_600_000)
  const base = `${pad(minutes)}:${pad(seconds)}.${pad(centis)}`
  return hours > 0 ? `${pad(hours)}:${base}` : base
}

/* ---------------- 提示音 ---------------- */

let alarmAudio: HTMLAudioElement | null = null
let previewAudio: HTMLAudioElement | null = null
let previewTimer: ReturnType<typeof setTimeout> | undefined
const previewing = ref('')

function getAlarmAudio(): HTMLAudioElement | null {
  if (!import.meta.client) return null
  if (!alarmAudio) {
    alarmAudio = new Audio()
    alarmAudio.loop = true
    alarmAudio.volume = 0.9
    alarmAudio.preload = 'auto'
  }
  return alarmAudio
}

/** 在用户点击时静音播放一次，解锁后续自动播放 */
function unlockAudio() {
  const audio = getAlarmAudio()
  if (!audio || !soundUrl.value) return
  audio.src = soundUrl.value
  audio.muted = true
  void (async () => {
    try {
      await audio.play()
      audio.pause()
      audio.currentTime = 0
    } catch {
      // 被浏览器拦截时忽略，到点会再次尝试
    } finally {
      audio.muted = false
    }
  })()
}

function startRinging() {
  const audio = getAlarmAudio()
  if (!audio) return
  audio.src = soundUrl.value
  audio.currentTime = 0
  audio.loop = true
  audio.play().catch(() => flash('提示音被浏览器拦截，请点击页面后重试'))
}

function stopRinging() {
  if (!alarmAudio) return
  alarmAudio.pause()
  alarmAudio.currentTime = 0
}

function stopPreview() {
  clearTimeout(previewTimer)
  if (!previewAudio) {
    previewing.value = ''
    return
  }
  previewAudio.pause()
  previewAudio = null
  previewing.value = ''
}

async function previewSound() {
  stopPreview()
  const item = sounds.find((entry) => entry.id === sound.value)
  if (!item) return

  const audio = new Audio(item.file)
  previewAudio = audio
  audio.volume = 0.9
  previewing.value = item.id

  try {
    await audio.play()
    previewTimer = setTimeout(() => stopPreview(), 8000)
    flash(`试听：${item.label}`)
  } catch {
    previewing.value = ''
    flash('试听失败，请检查音频文件是否可访问')
  }
}

function togglePreview() {
  if (previewing.value === sound.value) {
    stopPreview()
    return
  }
  void previewSound()
}

/* ---------------- 通知 ---------------- */

async function requestNotifyPermission() {
  if (!import.meta.client || !('Notification' in window)) return
  if (Notification.permission !== 'default') return
  try {
    await Notification.requestPermission()
  } catch {
    // 用户拒绝或浏览器不支持时静默降级为页面内提醒
  }
}

function notify(title: string, body: string) {
  if (!import.meta.client || !document.hidden) return
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  try {
    const notification = new Notification(title, {
      body,
      icon: '/favicon.png',
      tag: 'dxh-time',
    })
    setTimeout(() => notification.close(), 10_000)
  } catch {
    // 部分浏览器在非安全上下文下会抛错，忽略即可
  }
}

/* ---------------- 到点弹窗 ---------------- */

const showRing = ref(false)
const ringTitle = ref('')
const ringBody = ref('')
const ringKind = ref<'alarm' | 'timer'>('alarm')

function openRing(kind: 'alarm' | 'timer', title: string, body: string) {
  ringKind.value = kind
  ringTitle.value = title
  ringBody.value = body
  showRing.value = true
  startRinging()
  notify(title, body)
  if (import.meta.client) document.title = `⏰ ${title} · dxh`
}

function closeRing() {
  showRing.value = false
  stopRinging()
  if (import.meta.client) document.title = '时间工具箱 · dxh'
}

/* ---------------- 闹钟 ---------------- */

const alarmTime = ref('07:00')
const alarmTarget = ref<number | null>(null)
const alarmTotal = ref(0)
const quickTimes = ['05:00', '05:30', '06:00', '06:30', '07:00', '07:30', '08:00', '08:30']

const alarmRemaining = computed(() =>
  alarmTarget.value ? Math.max(0, alarmTarget.value - now.value) : 0,
)
const alarmProgress = computed(() => {
  if (!alarmTarget.value || !alarmTotal.value) return 0
  return clamp((alarmTarget.value - now.value) / alarmTotal.value, 0, 1)
})
const alarmTargetLabel = computed(() =>
  alarmTarget.value ? formatClock(new Date(alarmTarget.value)) : '',
)

function persistAlarm() {
  if (!import.meta.client) return
  if (!alarmTarget.value) {
    localStorage.removeItem(ALARM_KEY)
    return
  }
  localStorage.setItem(
    ALARM_KEY,
    JSON.stringify({
      time: alarmTime.value,
      target: alarmTarget.value,
      total: alarmTotal.value,
      sound: sound.value,
    }),
  )
}

function armAlarm() {
  const [hours, minutes] = alarmTime.value.split(':').map(Number)
  if (hours === undefined || minutes === undefined) return
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return

  // 先用当前时间刷新 now，否则页面时钟最多落后 1 秒，倒计时会先多显示 1 秒
  const startedAt = Date.now()
  now.value = startedAt

  const target = new Date(startedAt)
  target.setHours(hours, minutes, 0, 0)
  if (target.getTime() <= startedAt) target.setDate(target.getDate() + 1)

  alarmTotal.value = target.getTime() - startedAt
  alarmTarget.value = target.getTime()
  persistAlarm()
  // 用户点击时先解锁音频，避免到点自动播放被浏览器拦截
  unlockAudio()
  void requestNotifyPermission()
  flash(`闹钟已设为 ${alarmTime.value}`)
}

function cancelAlarm() {
  alarmTarget.value = null
  alarmTotal.value = 0
  persistAlarm()
  flash('已取消闹钟')
}

function setQuickTime(value: string) {
  alarmTime.value = value
  armAlarm()
}

function setRelativeAlarm(minutes: number) {
  const startedAt = Date.now()
  now.value = startedAt
  const target = startedAt + minutes * 60_000
  const date = new Date(target)
  alarmTime.value = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  alarmTotal.value = minutes * 60_000
  alarmTarget.value = target
  persistAlarm()
  unlockAudio()
  void requestNotifyPermission()
  flash(`${minutes} 分钟后提醒`)
}

function snooze() {
  closeRing()
  if (ringKind.value === 'alarm') {
    const startedAt = Date.now()
    now.value = startedAt
    const target = startedAt + 5 * 60_000
    alarmTotal.value = 5 * 60_000
    alarmTarget.value = target
    persistAlarm()
    flash('5 分钟后再次提醒')
    return
  }
  flash('计时结束')
}

/* ---------------- 计时器 ---------------- */

const timerHours = ref(0)
const timerMinutes = ref(5)
const timerSeconds = ref(0)
const timerTarget = ref<number | null>(null)
const timerTotal = ref(0)
const timerRemaining = ref(0)

const timerFields = [
  {
    label: '时',
    max: 99,
    get: () => timerHours.value,
    set: (value: number) => (timerHours.value = value),
  },
  {
    label: '分',
    max: 59,
    get: () => timerMinutes.value,
    set: (value: number) => (timerMinutes.value = value),
  },
  {
    label: '秒',
    max: 59,
    get: () => timerSeconds.value,
    set: (value: number) => (timerSeconds.value = value),
  },
]

function setTimerField(field: { max: number; set: (value: number) => void }, event: Event) {
  const raw = Number((event.target as HTMLInputElement).value)
  if (Number.isNaN(raw)) return
  field.set(clamp(raw, 0, field.max))
}

const timerInputMs = computed(
  () => (timerHours.value * 3600 + timerMinutes.value * 60 + timerSeconds.value) * 1000,
)
const timerLeftMs = computed(() => {
  if (timerTarget.value) return Math.max(0, timerTarget.value - now.value)
  if (timerTotal.value) return timerRemaining.value
  return timerInputMs.value
})
const timerProgress = computed(() => {
  const total = timerTotal.value || timerInputMs.value
  if (!total) return 0
  return clamp(timerLeftMs.value / total, 0, 1)
})
const timerRunning = computed(() => timerTarget.value !== null)
const timerPresets = [1, 3, 5, 10, 15, 25, 30, 45, 60]

watch([timerHours, timerMinutes, timerSeconds], () => {
  if (timerTarget.value) return
  timerTotal.value = 0
  timerRemaining.value = 0
})

function startTimer() {
  const base = timerRemaining.value > 0 ? timerRemaining.value : timerInputMs.value
  if (base <= 0) {
    flash('请先设置计时时长')
    return
  }
  // now 每秒才刷新一次，启动时先同步，避免剩余时间被多算最多 1 秒
  const startedAt = Date.now()
  now.value = startedAt
  if (timerRemaining.value <= 0) timerTotal.value = base
  timerTarget.value = startedAt + base
  timerRemaining.value = 0
  unlockAudio()
  void requestNotifyPermission()
}

function pauseTimer() {
  if (!timerTarget.value) return
  const pausedAt = Date.now()
  now.value = pausedAt
  timerRemaining.value = Math.max(0, timerTarget.value - pausedAt)
  timerTarget.value = null
}

function resetTimer() {
  timerTarget.value = null
  timerRemaining.value = 0
  timerTotal.value = 0
}

function applyTimerPreset(minutes: number) {
  resetTimer()
  timerHours.value = Math.floor(minutes / 60)
  timerMinutes.value = minutes % 60
  timerSeconds.value = 0
}

/* ---------------- 秒表 ---------------- */

const swRunning = ref(false)
const swElapsed = ref(0)
const swBase = ref(0)
const laps = ref<{ index: number; split: number; total: number }[]>([])

let swStart = 0
let swRaf = 0
let lastLapTotal = 0

function swFrame() {
  if (!swRunning.value) return
  swElapsed.value = swBase.value + (performance.now() - swStart)
  swRaf = requestAnimationFrame(swFrame)
}

function toggleStopwatch() {
  if (swRunning.value) {
    swBase.value = swElapsed.value
    swRunning.value = false
    cancelAnimationFrame(swRaf)
    return
  }
  swStart = performance.now()
  swRunning.value = true
  swFrame()
}

function resetStopwatch() {
  swRunning.value = false
  cancelAnimationFrame(swRaf)
  swBase.value = 0
  swElapsed.value = 0
  lastLapTotal = 0
  laps.value = []
}

function addLap() {
  if (!swRunning.value) return
  const total = swElapsed.value
  laps.value = [{ index: laps.value.length + 1, split: total - lastLapTotal, total }, ...laps.value]
  lastLapTotal = total
}

const lapStats = computed(() => {
  const list = laps.value
  if (list.length < 2) return { best: -1, worst: -1 }
  let best = 0
  let worst = 0
  for (let index = 1; index < list.length; index++) {
    const current = list[index]
    const bestLap = list[best]
    const worstLap = list[worst]
    if (!current || !bestLap || !worstLap) continue
    if (current.split < bestLap.split) best = index
    if (current.split > worstLap.split) worst = index
  }
  return { best, worst }
})

/* ---------------- 世界时钟 ---------------- */

const cities = [
  { city: '北京', zone: 'Asia/Shanghai', country: '中国' },
  { city: '东京', zone: 'Asia/Tokyo', country: '日本' },
  { city: '首尔', zone: 'Asia/Seoul', country: '韩国' },
  { city: '新加坡', zone: 'Asia/Singapore', country: '新加坡' },
  { city: '迪拜', zone: 'Asia/Dubai', country: '阿联酋' },
  { city: '莫斯科', zone: 'Europe/Moscow', country: '俄罗斯' },
  { city: '伦敦', zone: 'Europe/London', country: '英国' },
  { city: '巴黎', zone: 'Europe/Paris', country: '法国' },
  { city: '纽约', zone: 'America/New_York', country: '美国' },
  { city: '洛杉矶', zone: 'America/Los_Angeles', country: '美国' },
  { city: '圣保罗', zone: 'America/Sao_Paulo', country: '巴西' },
  { city: '悉尼', zone: 'Australia/Sydney', country: '澳大利亚' },
]

const localZone = computed(() =>
  import.meta.client ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'Asia/Shanghai',
)

const clockTime = computed(() => formatClock(new Date(now.value)))
const clockDate = computed(() =>
  new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }).format(
    new Date(now.value),
  ),
)
const clockWeekday = computed(() =>
  new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(new Date(now.value)),
)

function zoneTime(zone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: hour12.value,
  }).format(new Date(now.value))
}

function zoneDate(zone: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: zone,
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).format(new Date(now.value))
}

function zoneOffset(zone: string) {
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: zone,
    timeZoneName: 'longOffset',
  }).formatToParts(new Date(now.value))
  return parts.find((part) => part.type === 'timeZoneName')?.value ?? ''
}

function zoneHour(zone: string) {
  const text = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hour: '2-digit',
    hour12: false,
  }).format(new Date(now.value))
  return Number(text) % 24
}

function dayOffset(zone: string) {
  const date = new Date(now.value)
  const localDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0)
  const cityDay = new Date(read('year'), read('month') - 1, read('day')).getTime()
  return Math.round((cityDay - localDay) / 86_400_000)
}

/* ---------------- 日期计算 ---------------- */

const dateA = ref('')
const dateB = ref('')
const shiftDays = ref(7)
const workStart = ref('09:00')
const workEnd = ref('18:00')
const breakMinutes = ref(60)

function toDateInput(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function parseDateInput(value: string): Date | null {
  if (!value) return null
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

function parseTimeInput(value: string): number | null {
  const [hours, minutes] = value.split(':').map(Number)
  if (hours === undefined || minutes === undefined) return null
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null
  return hours * 60 + minutes
}

function countWeekdays(from: Date, to: Date) {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate())
  const direction = end.getTime() >= start.getTime() ? 1 : -1
  const begin = direction > 0 ? start : end
  const finish = direction > 0 ? end : start

  let count = 0
  const cursor = new Date(begin)
  while (cursor.getTime() < finish.getTime()) {
    cursor.setDate(cursor.getDate() + 1)
    const weekday = cursor.getDay()
    if (weekday !== 0 && weekday !== 6) count++
  }
  return count * direction
}

const dateDiff = computed(() => {
  const from = parseDateInput(dateA.value)
  const to = parseDateInput(dateB.value)
  if (!from || !to) return null
  return {
    days: Math.round((to.getTime() - from.getTime()) / 86_400_000),
    workdays: countWeekdays(from, to),
  }
})

const shiftedDate = computed(() => {
  const base = parseDateInput(dateA.value)
  if (!base) return ''
  const result = new Date(base)
  result.setDate(result.getDate() + shiftDays.value)
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  }).format(result)
})

const workResult = computed(() => {
  const start = parseTimeInput(workStart.value)
  const end = parseTimeInput(workEnd.value)
  if (start === null || end === null) return null
  let minutes = end - start
  if (minutes < 0) minutes += 24 * 60
  minutes = Math.max(0, minutes - Math.max(0, breakMinutes.value))
  return { minutes, hours: Math.round((minutes / 60) * 100) / 100 }
})

function formatWorkMinutes(minutes: number) {
  return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分钟`
}

/* ---------------- 生命周期与持久化 ---------------- */

onMounted(() => {
  const savedTab = localStorage.getItem(TAB_KEY) as TabKey | null
  if (savedTab && tabs.some((tab) => tab.key === savedTab)) activeTab.value = savedTab

  const savedSound = localStorage.getItem(SOUND_KEY)
  if (savedSound) {
    const normalized = legacySoundMap[savedSound] ?? savedSound
    if (sounds.some((item) => item.id === normalized)) sound.value = normalized
  }

  hour12.value = localStorage.getItem(HOUR12_KEY) === '1'

  const today = new Date()
  dateA.value = toDateInput(today)
  const nextWeek = new Date(today)
  nextWeek.setDate(nextWeek.getDate() + 7)
  dateB.value = toDateInput(nextWeek)

  try {
    const raw = localStorage.getItem(ALARM_KEY)
    if (raw) {
      const data = JSON.parse(raw) as {
        time?: string
        target?: number
        total?: number
        sound?: string
      }
      if (typeof data.target === 'number' && data.target > Date.now()) {
        alarmTarget.value = data.target
        alarmTotal.value = typeof data.total === 'number' ? data.total : 0
        if (typeof data.time === 'string') alarmTime.value = data.time
        if (typeof data.sound === 'string') {
          const normalized = legacySoundMap[data.sound] ?? data.sound
          if (sounds.some((item) => item.id === normalized)) sound.value = normalized
        }
      } else {
        localStorage.removeItem(ALARM_KEY)
      }
    }
  } catch {
    localStorage.removeItem(ALARM_KEY)
  }

  clockTimer = setInterval(() => {
    now.value = Date.now()
  }, 1000)
})

onBeforeUnmount(() => {
  clearInterval(clockTimer)
  clearTimeout(noticeTimer)
  stopRinging()
  stopPreview()
  cancelAnimationFrame(swRaf)
})

watch(now, () => {
  if (alarmTarget.value && now.value >= alarmTarget.value) {
    const label = alarmTargetLabel.value
    alarmTarget.value = null
    alarmTotal.value = 0
    persistAlarm()
    openRing('alarm', '闹钟时间到', `${label || alarmTime.value} 的闹钟响了。`)
  }

  if (timerTarget.value && now.value >= timerTarget.value) {
    timerTarget.value = null
    timerRemaining.value = 0
    openRing('timer', '计时结束', '设定的计时已经完成。')
  }
})

watch(activeTab, (value) => localStorage.setItem(TAB_KEY, value))
watch(sound, (value) => {
  stopPreview()
  localStorage.setItem(SOUND_KEY, value)
  persistAlarm()
  unlockAudio()
})
watch(hour12, (value) => localStorage.setItem(HOUR12_KEY, value ? '1' : '0'))

const RING_RADIUS = 92
const RING_SIZE = 220
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS
</script>

<template>
  <div class="flex flex-1 flex-col">
    <ToolHeader
      title="时间工具箱"
      desc="闹钟、倒计时、秒表与世界时钟，全部在本地运行"
      icon="i-ri-alarm-line"
      accent="#0ea5e9"
    >
      <template #actions>
        <button type="button" class="pill" :aria-pressed="hour12" @click="hour12 = !hour12">
          <i class="text-sm" :class="hour12 ? 'i-ri-time-line' : 'i-ri-24-hours-line'" />
          {{ hour12 ? '12 小时制' : '24 小时制' }}
        </button>
      </template>
    </ToolHeader>

    <!-- 标签切换 -->
    <div class="panel mb-3 inline-flex gap-1 self-start overflow-x-auto p-1.5">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        class="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-all duration-200"
        :class="
          activeTab === tab.key
            ? 'bg-white text-sky-600 shadow-sm dark:bg-white/15 dark:text-sky-300'
            : 'text-black/50 hover:text-black/75 dark:text-white/50 dark:hover:text-white/80'
        "
        :aria-pressed="activeTab === tab.key"
        @click="activeTab = tab.key"
      >
        <i :class="tab.icon" class="text-sm" />
        {{ tab.label }}
      </button>
    </div>

    <div class="panel flex-1 p-4 sm:p-6">
      <!-- 闹钟 -->
      <div v-if="activeTab === 'alarm'" class="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
        <div class="flex flex-col">
          <!-- 实时时钟 -->
          <div
            class="rounded-2xl border border-black/5 bg-white/55 p-5 text-center dark:border-white/10 dark:bg-white/[0.03]"
          >
            <div class="font-mono text-4xl font-semibold tracking-wider tabular-nums sm:text-5xl">
              {{ clockTime }}
            </div>
            <div class="mt-2 text-xs text-black/45 dark:text-white/40">
              {{ clockDate }} · {{ clockWeekday }} · {{ localZone }}
            </div>
          </div>

          <!-- 设置闹钟 -->
          <div class="mt-4 flex flex-wrap items-end gap-2.5">
            <label class="min-w-[150px] flex-1">
              <span
                class="mb-1.5 block text-[11px] font-medium tracking-wide text-black/45 dark:text-white/40"
              >
                闹钟时间
              </span>
              <input
                v-model="alarmTime"
                type="time"
                class="w-full rounded-xl border border-black/10 bg-white/70 px-3.5 py-2.5 font-mono text-base outline-none transition-colors focus:border-sky-500/60 dark:border-white/10 dark:bg-white/5 dark:focus:border-sky-400/50"
              />
            </label>
            <button
              v-if="!alarmTarget"
              type="button"
              class="flex h-[42px] items-center gap-1.5 rounded-xl bg-sky-500 px-5 text-sm font-medium text-white shadow-lg shadow-sky-500/25 transition-all hover:bg-sky-600 active:scale-[0.98]"
              @click="armAlarm"
            >
              <i class="i-ri-alarm-line text-sm" />
              开启闹钟
            </button>
            <button
              v-else
              type="button"
              class="flex h-[42px] items-center gap-1.5 rounded-xl border border-rose-500/20 bg-rose-500/10 px-5 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-500/15 dark:text-rose-400"
              @click="cancelAlarm"
            >
              <i class="i-ri-close-line text-sm" />
              取消闹钟
            </button>
          </div>

          <!-- 快捷时间 -->
          <div class="mt-4">
            <div class="text-[11px] font-medium tracking-wide text-black/35 dark:text-white/30">
              起床时间（点击即开启）
            </div>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <button
                v-for="item in quickTimes"
                :key="item"
                type="button"
                class="rounded-full border border-black/5 bg-white/60 px-3 py-1.5 font-mono text-[11px] font-medium text-black/60 transition-colors hover:border-sky-500/40 hover:text-sky-600 dark:border-white/10 dark:bg-white/5 dark:text-white/55 dark:hover:border-sky-400/40 dark:hover:text-sky-300"
                @click="setQuickTime(item)"
              >
                {{ item }}
              </button>
            </div>
          </div>

          <div class="mt-3">
            <div class="text-[11px] font-medium tracking-wide text-black/35 dark:text-white/30">
              稍后提醒
            </div>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <button
                v-for="minutes in [5, 10, 15, 30, 60]"
                :key="minutes"
                type="button"
                class="rounded-full border border-black/5 bg-white/60 px-3 py-1.5 text-[11px] font-medium text-black/60 transition-colors hover:border-sky-500/40 hover:text-sky-600 dark:border-white/10 dark:bg-white/5 dark:text-white/55 dark:hover:border-sky-400/40 dark:hover:text-sky-300"
                @click="setRelativeAlarm(minutes)"
              >
                +{{ minutes }} 分钟
              </button>
            </div>
          </div>

          <!-- 提示音 -->
          <div class="mt-4">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-medium tracking-wide text-black/35 dark:text-white/30">
                提示音
              </span>
              <span class="text-[10px] text-black/25 dark:text-white/20">
                {{ sounds.length }} 种
              </span>
            </div>
            <div
              class="mt-2 max-h-[152px] overflow-y-auto rounded-xl border border-black/5 bg-white/40 p-1.5 dark:border-white/10 dark:bg-white/[0.02]"
            >
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="item in sounds"
                  :key="item.id"
                  type="button"
                  class="rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors"
                  :class="
                    sound === item.id
                      ? 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-300'
                      : 'border-black/5 bg-white/60 text-black/55 hover:border-black/10 dark:border-white/10 dark:bg-white/5 dark:text-white/50'
                  "
                  @click="sound = item.id"
                >
                  {{ item.label }}
                </button>
              </div>
            </div>
            <button
              type="button"
              class="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 transition-opacity hover:opacity-75 dark:text-sky-300"
              @click="togglePreview"
            >
              <i
                class="text-sm"
                :class="previewing ? 'i-ri-volume-mute-line' : 'i-ri-volume-up-line'"
              />
              {{ previewing ? '停止试听' : '试听当前提示音' }}
            </button>
          </div>
        </div>

        <!-- 倒计时环 -->
        <div class="flex flex-col items-center justify-center">
          <div class="relative flex h-[220px] w-[220px] items-center justify-center">
            <svg
              :viewBox="`0 0 ${RING_SIZE} ${RING_SIZE}`"
              class="h-full w-full -rotate-90"
              aria-hidden="true"
            >
              <circle
                :cx="RING_SIZE / 2"
                :cy="RING_SIZE / 2"
                :r="RING_RADIUS"
                fill="none"
                stroke="currentColor"
                stroke-width="10"
                class="text-black/5 dark:text-white/10"
              />
              <circle
                v-if="alarmTarget"
                :cx="RING_SIZE / 2"
                :cy="RING_SIZE / 2"
                :r="RING_RADIUS"
                fill="none"
                stroke="currentColor"
                stroke-width="10"
                stroke-linecap="round"
                class="text-sky-500 transition-[stroke-dashoffset] duration-1000 ease-linear"
                :stroke-dasharray="`${RING_CIRCUMFERENCE}px`"
                :stroke-dashoffset="`${RING_CIRCUMFERENCE * (1 - alarmProgress)}px`"
              />
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center">
              <template v-if="alarmTarget">
                <span class="text-[11px] text-black/40 dark:text-white/35">剩余</span>
                <span class="mt-1 font-mono text-3xl font-semibold tabular-nums">
                  {{ formatDuration(alarmRemaining) }}
                </span>
                <span class="mt-1 text-[11px] text-sky-600 dark:text-sky-300">
                  {{ alarmTargetLabel }}
                </span>
              </template>
              <template v-else>
                <i class="i-ri-alarm-line text-3xl text-black/15 dark:text-white/15" />
                <span class="mt-2 text-xs text-black/35 dark:text-white/30">未设置闹钟</span>
                <span class="mt-1 text-[10px] text-black/25 dark:text-white/20">
                  设置时间或点击快捷按钮
                </span>
              </template>
            </div>
          </div>

          <p
            class="mt-3 max-w-[260px] text-center text-[11px] leading-relaxed text-black/35 dark:text-white/30"
          >
            闹钟到点会播放提示音并弹出提醒；页面在后台时，可授权浏览器通知。
          </p>
        </div>
      </div>

      <!-- 计时器 -->
      <div v-else-if="activeTab === 'timer'" class="mx-auto flex max-w-xl flex-col items-center">
        <div class="relative flex h-[240px] w-[240px] items-center justify-center">
          <svg
            :viewBox="`0 0 ${RING_SIZE} ${RING_SIZE}`"
            class="h-full w-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              :cx="RING_SIZE / 2"
              :cy="RING_SIZE / 2"
              :r="RING_RADIUS"
              fill="none"
              stroke="currentColor"
              stroke-width="10"
              class="text-black/5 dark:text-white/10"
            />
            <circle
              :cx="RING_SIZE / 2"
              :cy="RING_SIZE / 2"
              :r="RING_RADIUS"
              fill="none"
              stroke="currentColor"
              stroke-width="10"
              stroke-linecap="round"
              class="text-sky-500"
              :class="
                timerRunning ? 'transition-[stroke-dashoffset] duration-1000 ease-linear' : ''
              "
              :stroke-dasharray="`${RING_CIRCUMFERENCE}px`"
              :stroke-dashoffset="`${RING_CIRCUMFERENCE * (1 - timerProgress)}px`"
            />
          </svg>
          <div class="absolute inset-0 flex flex-col items-center justify-center">
            <span class="font-mono text-5xl font-semibold tabular-nums">
              {{ formatDuration(timerLeftMs) }}
            </span>
            <span class="mt-1.5 text-[11px] text-black/35 dark:text-white/30">
              {{ timerRunning ? '正在计时' : timerRemaining > 0 ? '已暂停' : '待开始' }}
            </span>
          </div>
        </div>

        <div class="mt-5 flex items-end justify-center gap-2">
          <label v-for="field in timerFields" :key="field.label" class="text-center">
            <input
              :value="field.get()"
              type="number"
              min="0"
              :max="field.max"
              class="w-16 rounded-xl border border-black/10 bg-white/70 px-2 py-2 text-center font-mono text-lg tabular-nums outline-none focus:border-sky-500/60 dark:border-white/10 dark:bg-white/5"
              @input="setTimerField(field, $event)"
            />
            <span class="mt-1 block text-[10px] text-black/35 dark:text-white/30">{{
              field.label
            }}</span>
          </label>
        </div>

        <div class="mt-3 flex flex-wrap justify-center gap-1.5">
          <button
            v-for="minutes in timerPresets"
            :key="minutes"
            type="button"
            class="rounded-full border border-black/5 bg-white/60 px-3 py-1.5 text-[11px] font-medium text-black/55 transition-colors hover:border-sky-500/40 hover:text-sky-600 dark:border-white/10 dark:bg-white/5 dark:text-white/50 dark:hover:border-sky-400/40 dark:hover:text-sky-300"
            @click="applyTimerPreset(minutes)"
          >
            {{ minutes }} 分钟
          </button>
        </div>

        <div class="mt-5 flex items-center gap-2">
          <button
            v-if="!timerRunning"
            type="button"
            class="flex items-center gap-1.5 rounded-full bg-sky-500 px-6 py-2.5 text-sm font-medium text-white shadow-lg shadow-sky-500/25 transition-all hover:bg-sky-600 active:scale-[0.98]"
            @click="startTimer"
          >
            <i class="i-ri-play-fill text-sm" />
            {{ timerRemaining > 0 ? '继续' : '开始' }}
          </button>
          <button
            v-else
            type="button"
            class="flex items-center gap-1.5 rounded-full bg-amber-500 px-6 py-2.5 text-sm font-medium text-white shadow-lg shadow-amber-500/25 transition-all hover:bg-amber-600 active:scale-[0.98]"
            @click="pauseTimer"
          >
            <i class="i-ri-pause-fill text-sm" />
            暂停
          </button>
          <button
            type="button"
            class="flex items-center gap-1.5 rounded-full border border-black/5 bg-white/60 px-5 py-2.5 text-sm font-medium text-black/60 transition-colors hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white/55 dark:hover:bg-white/10"
            :disabled="!timerRunning && timerRemaining <= 0"
            @click="resetTimer"
          >
            <i class="i-ri-restart-line text-sm" />
            重置
          </button>
        </div>
      </div>

      <!-- 秒表 -->
      <div
        v-else-if="activeTab === 'stopwatch'"
        class="mx-auto flex max-w-2xl flex-col items-center"
      >
        <div
          class="mt-2 rounded-2xl border border-black/5 bg-white/55 px-6 py-8 text-center dark:border-white/10 dark:bg-white/[0.03]"
        >
          <div class="font-mono text-5xl font-semibold tracking-wider tabular-nums sm:text-6xl">
            {{ formatStopwatch(swElapsed) }}
          </div>
          <div class="mt-2 text-[11px] text-black/35 dark:text-white/30">
            {{ swRunning ? '计时中' : swElapsed > 0 ? '已暂停' : '准备就绪' }}
          </div>
        </div>

        <div class="mt-5 flex items-center gap-2">
          <button
            type="button"
            class="flex items-center gap-1.5 rounded-full bg-sky-500 px-6 py-2.5 text-sm font-medium text-white shadow-lg shadow-sky-500/25 transition-all hover:bg-sky-600 active:scale-[0.98]"
            @click="toggleStopwatch"
          >
            <i class="text-sm" :class="swRunning ? 'i-ri-pause-fill' : 'i-ri-play-fill'" />
            {{ swRunning ? '暂停' : '开始' }}
          </button>
          <button
            type="button"
            class="flex items-center gap-1.5 rounded-full border border-black/5 bg-white/60 px-5 py-2.5 text-sm font-medium text-black/60 transition-colors hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white/55 dark:hover:bg-white/10"
            :disabled="!swRunning"
            @click="addLap"
          >
            <i class="i-ri-flag-line text-sm" />
            计次
          </button>
          <button
            type="button"
            class="flex items-center gap-1.5 rounded-full border border-black/5 bg-white/60 px-5 py-2.5 text-sm font-medium text-black/60 transition-colors hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white/55 dark:hover:bg-white/10"
            :disabled="swElapsed <= 0"
            @click="resetStopwatch"
          >
            <i class="i-ri-restart-line text-sm" />
            重置
          </button>
        </div>

        <div v-if="laps.length" class="mt-6 w-full">
          <div class="mb-2 flex items-center justify-between px-1">
            <h2 class="text-xs font-semibold tracking-wide">计次记录</h2>
            <span class="text-[11px] text-black/35 dark:text-white/30"> {{ laps.length }} 次 </span>
          </div>
          <div class="max-h-[260px] overflow-y-auto">
            <div
              v-for="(lap, index) in laps"
              :key="lap.index"
              class="flex items-center gap-3 border-b border-black/5 px-2 py-2 text-xs last:border-0 dark:border-white/5"
            >
              <span class="w-8 shrink-0 font-mono text-black/35 dark:text-white/30">
                #{{ lap.index }}
              </span>
              <span class="w-24 shrink-0 font-mono font-medium tabular-nums sm:w-28">
                +{{ formatStopwatch(lap.split) }}
              </span>
              <span class="flex-1 font-mono text-black/45 tabular-nums dark:text-white/40">
                {{ formatStopwatch(lap.total) }}
              </span>
              <span
                v-if="index === lapStats.best"
                class="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400"
              >
                最快
              </span>
              <span
                v-else-if="index === lapStats.worst"
                class="rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-400"
              >
                最慢
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- 世界时钟 -->
      <div v-else-if="activeTab === 'world'" class="flex flex-col">
        <div
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-500/15 bg-sky-500/[0.06] p-4 dark:border-sky-400/15 dark:bg-sky-400/[0.06]"
        >
          <div>
            <div class="flex items-center gap-2 text-xs font-medium text-sky-700 dark:text-sky-300">
              <i class="i-ri-map-pin-line text-sm" />
              本地时间 · {{ localZone }}
            </div>
            <div class="mt-1.5 font-mono text-3xl font-semibold tabular-nums sm:text-4xl">
              {{ clockTime }}
            </div>
            <div class="mt-1 text-[11px] text-black/40 dark:text-white/35">
              {{ clockDate }} · {{ clockWeekday }}
            </div>
          </div>
          <i class="i-ri-global-line text-4xl text-sky-500/25" />
        </div>

        <div class="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <div
            v-for="item in cities"
            :key="item.zone"
            class="flex items-center gap-3 rounded-2xl border border-black/5 bg-white/50 px-3.5 py-3 transition-colors hover:border-sky-500/25 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-sky-400/25"
          >
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base"
              :class="
                zoneHour(item.zone) >= 6 && zoneHour(item.zone) < 18
                  ? 'bg-amber-500/15 text-amber-500'
                  : 'bg-indigo-500/15 text-indigo-400'
              "
            >
              <i
                :class="
                  zoneHour(item.zone) >= 6 && zoneHour(item.zone) < 18
                    ? 'i-ri-sun-line'
                    : 'i-ri-moon-line'
                "
              />
            </span>
            <div class="min-w-0 flex-1">
              <div class="flex items-baseline gap-1.5">
                <span class="text-sm font-semibold">{{ item.city }}</span>
                <span class="text-[10px] text-black/35 dark:text-white/30">{{ item.country }}</span>
              </div>
              <div class="mt-0.5 text-[10px] text-black/35 dark:text-white/30">
                {{ zoneDate(item.zone) }} · {{ zoneOffset(item.zone) }}
                <span
                  v-if="dayOffset(item.zone) !== 0"
                  class="ml-1 rounded bg-black/5 px-1 py-0.5 text-[9px] font-medium dark:bg-white/10"
                >
                  {{ dayOffset(item.zone) > 0 ? '+1 天' : '-1 天' }}
                </span>
              </div>
            </div>
            <div class="text-right">
              <div class="font-mono text-base font-semibold tabular-nums">
                {{ zoneTime(item.zone) }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 日期计算 -->
      <div v-else-if="activeTab === 'date'" class="grid gap-3 lg:grid-cols-3">
        <!-- 日期间隔 -->
        <div
          class="rounded-2xl border border-black/5 bg-white/50 p-4 dark:border-white/10 dark:bg-white/[0.03]"
        >
          <h3 class="flex items-center gap-2 text-xs font-semibold tracking-wide">
            <i class="i-ri-calendar-2-line text-sky-500" />
            日期间隔
          </h3>
          <div class="mt-3 space-y-2">
            <label class="block">
              <span class="mb-1 block text-[10px] text-black/40 dark:text-white/35">开始日期</span>
              <input
                v-model="dateA"
                type="date"
                class="w-full rounded-xl border border-black/10 bg-white/70 px-3 py-2 text-xs outline-none focus:border-sky-500/60 dark:border-white/10 dark:bg-white/5"
              />
            </label>
            <label class="block">
              <span class="mb-1 block text-[10px] text-black/40 dark:text-white/35">结束日期</span>
              <input
                v-model="dateB"
                type="date"
                class="w-full rounded-xl border border-black/10 bg-white/70 px-3 py-2 text-xs outline-none focus:border-sky-500/60 dark:border-white/10 dark:bg-white/5"
              />
            </label>
          </div>
          <div class="mt-3 rounded-xl bg-sky-500/[0.07] p-3">
            <template v-if="dateDiff">
              <div class="font-mono text-2xl font-semibold">
                {{ Math.abs(dateDiff.days) }}
                <span class="text-xs font-normal text-black/45 dark:text-white/40">天</span>
              </div>
              <div class="mt-1 text-[11px] text-black/45 dark:text-white/40">
                工作日 {{ Math.abs(dateDiff.workdays) }} 天
                <span v-if="dateDiff.days < 0" class="ml-1">（结束早于开始）</span>
              </div>
            </template>
            <span v-else class="text-xs text-black/35 dark:text-white/30">请选择两个日期</span>
          </div>
        </div>

        <!-- 日期加减 -->
        <div
          class="rounded-2xl border border-black/5 bg-white/50 p-4 dark:border-white/10 dark:bg-white/[0.03]"
        >
          <h3 class="flex items-center gap-2 text-xs font-semibold tracking-wide">
            <i class="i-ri-calendar-todo-line text-sky-500" />
            日期加减
          </h3>
          <label class="mt-3 block">
            <span class="mb-1 block text-[10px] text-black/40 dark:text-white/35">
              偏移天数（以开始日期为基准）
            </span>
            <input
              v-model.number="shiftDays"
              type="number"
              class="w-full rounded-xl border border-black/10 bg-white/70 px-3 py-2 font-mono text-xs tabular-nums outline-none focus:border-sky-500/60 dark:border-white/10 dark:bg-white/5"
            />
          </label>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <button
              v-for="days in [-30, -7, -1, 1, 7, 30, 100]"
              :key="days"
              type="button"
              class="rounded-full border border-black/5 bg-white/60 px-2.5 py-1 text-[10px] font-medium text-black/50 transition-colors hover:border-sky-500/40 hover:text-sky-600 dark:border-white/10 dark:bg-white/5 dark:text-white/45 dark:hover:border-sky-400/40 dark:hover:text-sky-300"
              @click="shiftDays = days"
            >
              {{ days > 0 ? `+${days}` : days }}
            </button>
          </div>
          <div class="mt-3 rounded-xl bg-sky-500/[0.07] p-3">
            <div v-if="shiftedDate" class="text-sm font-medium">{{ shiftedDate }}</div>
            <span v-else class="text-xs text-black/35 dark:text-white/30">请选择开始日期</span>
          </div>
        </div>

        <!-- 工时计算 -->
        <div
          class="rounded-2xl border border-black/5 bg-white/50 p-4 dark:border-white/10 dark:bg-white/[0.03]"
        >
          <h3 class="flex items-center gap-2 text-xs font-semibold tracking-wide">
            <i class="i-ri-time-line text-sky-500" />
            工时计算
          </h3>
          <div class="mt-3 grid grid-cols-2 gap-2">
            <label class="block">
              <span class="mb-1 block text-[10px] text-black/40 dark:text-white/35">开始</span>
              <input
                v-model="workStart"
                type="time"
                class="w-full rounded-xl border border-black/10 bg-white/70 px-2.5 py-2 font-mono text-xs outline-none focus:border-sky-500/60 dark:border-white/10 dark:bg-white/5"
              />
            </label>
            <label class="block">
              <span class="mb-1 block text-[10px] text-black/40 dark:text-white/35">结束</span>
              <input
                v-model="workEnd"
                type="time"
                class="w-full rounded-xl border border-black/10 bg-white/70 px-2.5 py-2 font-mono text-xs outline-none focus:border-sky-500/60 dark:border-white/10 dark:bg-white/5"
              />
            </label>
          </div>
          <label class="mt-2 block">
            <span class="mb-1 block text-[10px] text-black/40 dark:text-white/35"
              >扣除休息（分钟）</span
            >
            <input
              v-model.number="breakMinutes"
              type="number"
              min="0"
              class="w-full rounded-xl border border-black/10 bg-white/70 px-3 py-2 font-mono text-xs tabular-nums outline-none focus:border-sky-500/60 dark:border-white/10 dark:bg-white/5"
            />
          </label>
          <div class="mt-3 rounded-xl bg-sky-500/[0.07] p-3">
            <template v-if="workResult">
              <div class="text-sm font-semibold">{{ formatWorkMinutes(workResult.minutes) }}</div>
              <div class="mt-1 text-[11px] text-black/45 dark:text-white/40">
                约 {{ workResult.hours }} 小时
              </div>
            </template>
            <span v-else class="text-xs text-black/35 dark:text-white/30">请填写时间</span>
          </div>
        </div>
      </div>
    </div>

    <p class="mt-3 px-1 text-[11px] text-black/30 dark:text-white/25">
      所有计时都在浏览器本地完成，不会上传任何数据；关闭页面后闹钟将停止。
    </p>

    <!-- 到点提醒 -->
    <div
      v-if="showRing"
      class="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      @click.self="closeRing"
    >
      <div class="panel relative w-full max-w-sm p-6 text-center">
        <div class="relative mx-auto flex h-20 w-20 items-center justify-center">
          <span class="absolute inset-0 animate-ping rounded-full bg-sky-500/25" />
          <span
            class="relative flex h-16 w-16 items-center justify-center rounded-full bg-sky-500 text-2xl text-white shadow-lg shadow-sky-500/40"
          >
            <i :class="ringKind === 'alarm' ? 'i-ri-alarm-line' : 'i-ri-timer-line'" />
          </span>
        </div>
        <h2 class="mt-4 text-lg font-semibold tracking-wide">{{ ringTitle }}</h2>
        <p class="mt-1.5 text-xs leading-relaxed text-black/50 dark:text-white/45">
          {{ ringBody }}
        </p>
        <div class="mt-5 flex items-center justify-center gap-2">
          <button
            type="button"
            class="rounded-full border border-black/5 bg-white/70 px-5 py-2.5 text-sm font-medium text-black/60 transition-colors hover:bg-black/5 dark:border-white/10 dark:bg-white/5 dark:text-white/60 dark:hover:bg-white/10"
            @click="snooze"
          >
            {{ ringKind === 'alarm' ? '稍后 5 分钟' : '知道了' }}
          </button>
          <button
            type="button"
            class="rounded-full bg-sky-500 px-6 py-2.5 text-sm font-medium text-white shadow-lg shadow-sky-500/25 transition-all hover:bg-sky-600 active:scale-[0.98]"
            @click="closeRing"
          >
            停止
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="notice"
      class="fixed bottom-6 left-1/2 z-[110] -translate-x-1/2 rounded-full border border-black/5 bg-white/90 px-4 py-2 text-xs font-medium shadow-lg backdrop-blur-xl dark:border-white/10 dark:bg-black/80"
    >
      {{ notice }}
    </div>
  </div>
</template>
