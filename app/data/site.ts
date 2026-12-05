export interface SocialLink {
  title: string
  href: string
  icon: string
  accent: string
}

export interface CardItem {
  title: string
  desc: string
  href: string
  accent: string
  /** 图标类名，与 image 二选一 */
  icon?: string
  /** 本地图片地址，与 icon 二选一 */
  image?: string
  /** 卡片右上角的补充标签 */
  tag?: string
}

export const profile = {
  name: 'Dxh',
  greeting: 'Hi, 我是',
  role: 'A NodeJS Full Stack',
  roleCode: '<Developer/>',
} as const

export const socials: SocialLink[] = [
  {
    title: 'Github',
    href: 'https://github.com/dxhuii',
    icon: 'i-ri-github-fill',
    accent: '#57606a',
  },
  {
    title: 'Twitter',
    href: 'https://twitter.com/dxhuii',
    icon: 'i-ri-twitter-x-fill',
    accent: '#1d9bf0',
  },
  {
    title: '微博',
    href: 'https://weibo.com/dingxiaohui',
    icon: 'i-ri-weibo-fill',
    accent: '#e6162d',
  },
  {
    title: '哔哩哔哩',
    href: 'https://space.bilibili.com/5552452',
    icon: 'i-ri-bilibili-fill',
    accent: '#fb7299',
  },
]

export const projects: CardItem[] = [
  {
    title: '哒可哒可',
    desc: '哒可哒可是一个致力于动漫新番的网站',
    href: 'https://www.dakedake.com/',
    image: '/logos/dakedake.svg',
    accent: '#ff6ea9',
  },
  {
    title: '免费在线拼图',
    desc: '免费在线拼图，在线拼图，智趣无限',
    href: 'https://www.olpuzzle.com/',
    image: '/logos/olpuzzle.png',
    accent: '#4c8dff',
  },
  {
    title: '小部落',
    desc: '发现好游戏 · 热门游戏、游戏社区与玩家动态',
    href: 'https://www.xbl.cc/',
    image: '/logos/xbl.png',
    accent: '#22c55e',
  },
  {
    title: 'Path of Building',
    desc: '免安装在线规划流放之路 BD，支持云存档与短链分享',
    href: 'https://pob.xbl.cc/',
    image: '/logos/pob.png',
    accent: '#f0a92e',
  },
]

export const games: CardItem[] = [
  {
    title: '流放之路',
    desc: 'Path of Exile · 暗黑类刷宝 ARPG',
    href: 'https://www.pathofexile.com/',
    image: '/logos/games/poe.png',
    accent: '#d9452c',
    tag: 'ARPG',
  },
  {
    title: '流放之路 2',
    desc: 'Path of Exile 2 · 全新一代暗黑 ARPG',
    href: 'https://pathofexile2.com/',
    image: '/logos/games/poe2.png',
    accent: '#9b1f2a',
    tag: 'ARPG',
  },
  {
    title: '火炬之光：无限',
    desc: 'Torchlight: Infinite · 赛季制刷宝 ARPG',
    href: 'https://torchlight.xd.com/cn',
    image: '/logos/games/torchlight.png',
    accent: '#f0932b',
    tag: 'ARPG',
  },
  {
    title: '魔兽世界',
    desc: 'World of Warcraft · 经典 MMORPG',
    href: 'https://worldofwarcraft.blizzard.com/',
    image: '/logos/games/wow.png',
    accent: '#3f8ae0',
    tag: 'MMORPG',
  },
]

export interface ToolItem {
  title: string
  desc: string
  /** 站内路由 */
  to: string
  icon: string
  accent: string
  tag: string
  /** 卡片上展示的能力点 */
  points: string[]
}

export const tools: ToolItem[] = [
  {
    title: '简体繁体转换',
    desc: '简体与繁体双向互转，支持短语库增强、差异高亮与文件导入导出。',
    to: '/tools/s2t',
    icon: 'i-ri-translate-2',
    accent: '#6366f1',
    tag: '文本',
    points: ['双向互转', '短语库增强', '本地运行'],
  },
  {
    title: 'M3U8 / MP4 播放器',
    desc: '在线播放 m3u8 / mp4 视频，支持多集连播、记忆进度、倍速与画中画。',
    to: '/tools/player',
    icon: 'i-ri-play-circle-line',
    accent: '#e11d48',
    tag: '媒体',
    points: ['m3u8 / mp4', '多集连播', '记忆播放'],
  },
  {
    title: '颜色转换',
    desc: 'HEX、RGB、HSL、HSV 实时互转，附色阶梯度、对比度检测与取色复制。',
    to: '/tools/color',
    icon: 'i-ri-palette-line',
    accent: '#f59e0b',
    tag: '设计',
    points: ['多格式互转', '色阶梯度', '对比度'],
  },
  {
    title: '时间工具箱',
    desc: '在线闹钟、倒计时、秒表与世界时钟，全部在本地运行，支持提示音与通知。',
    to: '/tools/time',
    icon: 'i-ri-alarm-line',
    accent: '#0ea5e9',
    tag: '时间',
    points: ['闹钟', '计时器', '秒表', '世界时钟'],
  },
  {
    title: 'GitHub 排行榜',
    desc: '全球与中国开发者、组织、仓库与趋势榜单，支持搜索与多数据源切换。',
    to: '/tools/github-rank',
    icon: 'i-ri-github-fill',
    accent: '#6e40c9',
    tag: '数据',
    points: ['用户榜', '仓库榜', '趋势榜'],
  },
]

export const links = {
  repo: 'https://github.com/dxhuii/dxh.me',
} as const
