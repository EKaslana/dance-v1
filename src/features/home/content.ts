export type HomeTaskSnapshot = {
  id: string
  label: string
  status: 'queued' | 'running' | 'completed'
  title: string
  devDetail: string
  userDetail: string
}

export type PracticeHighlight = {
  id: string
  title: string
  progress: string
  cue: string
  benefit: string
}

export type ValueHighlight = {
  id: string
  title: string
  devDetail: string
  userDetail: string
}

export const seededTasks: HomeTaskSnapshot[] = [
  {
    id: 'task-seed-1',
    label: '正在对齐拍点',
    status: 'running',
    title: 'Night Groove Chorus',
    devDetail: 'Rhythm Agent 正在识别强拍和乐句边界，准备生成片段时间轴。',
    userDetail: '系统正在分析音乐节奏和动作段落，准备生成可直接跟练的片段结构。',
  },
  {
    id: 'task-seed-2',
    label: '等待补视角',
    status: 'queued',
    title: 'Downtown Jazz Combo',
    devDetail: '原视频已入队，接下来会补充正面参考与背面跟练资源位。',
    userDetail: '视频已经进入队列，接下来会补充不同视角，方便后面跟练和对照。',
  },
]

export const practiceHighlights: PracticeHighlight[] = [
  {
    id: 'practice-1',
    title: '反拍律动补练',
    progress: '上次练到第 3 段 / 72%',
    cue: '先锁脚下，再把肩线提到重拍上。',
    benefit: '继续练可以直接接上工作台的 A/B 视角对照。',
  },
  {
    id: 'practice-2',
    title: '转向控制回看',
    progress: '最近突破：爆点转身',
    cue: '先走路径，再补力度，不要让肩胯同时散掉。',
    benefit: '适合用动作拆解卡复盘，确认转向和停顿位置。',
  },
]

export const valueHighlights: ValueHighlight[] = [
  {
    id: 'value-1',
    title: '不是普通播放器',
    devDetail: 'AI 会把抖音舞蹈视频拆成节拍、片段、视角资源和动作提示，直接变成学习对象。',
    userDetail: '系统会把视频拆成节拍、片段和动作提示，让你更容易按步骤跟练。',
  },
  {
    id: 'value-2',
    title: '不是一次性解析',
    devDetail: '首页先展示任务与最近练习，后续可以自然接成长页和持续复练路径。',
    userDetail: '你不仅能看一次结果，还能继续回到练习记录里反复跟练和复盘。',
  },
  {
    id: 'value-3',
    title: '不是黑盒一把梭',
    devDetail: '每个阶段都有可解释结构，方便后面接真实 workflow 而不是反复推翻前端页面。',
    userDetail: '你能看清楚视频是怎么被拆开的，也更容易理解每一段应该怎么练。',
  },
]
