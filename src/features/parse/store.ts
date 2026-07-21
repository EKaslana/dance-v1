import type {
  BeatMarker,
  MotionBreakdown,
  ParsePipelineStage,
  ParseResult,
  Segment,
  ViewAsset,
} from './types'

const STORAGE_KEY = 'dance-parse-results-v1'

type CreateParseInput = {
  inputUrl: string
  title?: string
}

function getStorage() {
  if (typeof window === 'undefined') {
    return null
  }

  return window.localStorage
}

function readAll(): ParseResult[] {
  const storage = getStorage()
  const raw = storage?.getItem(STORAGE_KEY)

  if (!raw) {
    return []
  }

  try {
    return JSON.parse(raw) as ParseResult[]
  } catch {
    return []
  }
}

function writeAll(results: ParseResult[]) {
  const storage = getStorage()
  storage?.setItem(STORAGE_KEY, JSON.stringify(results))
}

function createSeed(input: string) {
  let seed = 0

  for (let index = 0; index < input.length; index += 1) {
    seed = (seed * 31 + input.charCodeAt(index)) % 1_000_003
  }

  return seed
}

function randomFromSeed(seed: number, offset: number) {
  const value = Math.sin(seed * 0.017 + offset * 19.31) * 10_000
  return value - Math.floor(value)
}

function deriveTitle(inputUrl: string) {
  try {
    const url = new URL(inputUrl)
    const lastPart = url.pathname.split('/').filter(Boolean).at(-1)

    if (!lastPart) {
      return '未命名舞蹈片段'
    }

    return decodeURIComponent(lastPart).replace(/\.[a-z0-9]+$/i, '').replace(/[-_]/g, ' ')
  } catch {
    return inputUrl.slice(0, 24) || '未命名舞蹈片段'
  }
}

function buildSegments(seed: number, durationSec: number): Segment[] {
  const count = 4 + Math.floor(randomFromSeed(seed, 1) * 2)
  const baseLength = durationSec / count
  const focusPool = [
    '肩线展开',
    '髋部重心',
    '手部路径',
    '重拍发力',
    '转向控制',
    '收尾停顿',
    '脚下切换',
    '胸腔律动',
  ]

  return Array.from({ length: count }, (_, index) => {
    const startSec = Number((index * baseLength).toFixed(1))
    const endSec =
      index === count - 1
        ? Number(durationSec.toFixed(1))
        : Number(((index + 1) * baseLength).toFixed(1))
    const focusA = focusPool[(index + seed) % focusPool.length]
    const focusB = focusPool[(index + seed + 3) % focusPool.length]
    const energyLevels: Segment['energy'][] = ['setup', 'groove', 'accent', 'finish']

    return {
      id: `seg-${index + 1}`,
      title: `第 ${index + 1} 段 ${['起势', '律动', '爆点', '回收', '过门', '结束'][index] ?? '片段'}`,
      startSec,
      endSec,
      confidence: Number((0.76 + randomFromSeed(seed, index + 2) * 0.2).toFixed(2)),
      energy: energyLevels[Math.min(index, energyLevels.length - 1)],
      focus: [focusA, focusB],
      cue: `${focusA}优先跟上音乐重拍，${focusB}保持线路完整。`,
    }
  })
}

function buildBeats(seed: number, durationSec: number, bpm: number): BeatMarker[] {
  const beatInterval = 60 / bpm
  const beats: BeatMarker[] = []
  let current = 0
  let index = 0

  while (current <= durationSec) {
    const emphasis =
      index % 16 === 0 ? 'phrase' : index % 4 === 0 ? 'downbeat' : 'beat'

    beats.push({
      id: `beat-${index + 1}`,
      timeSec: Number(current.toFixed(1)),
      emphasis,
      confidence: Number((0.8 + randomFromSeed(seed, index + 11) * 0.18).toFixed(2)),
    })

    current += beatInterval
    index += 1
  }

  return beats
}

function buildViewAssets(title: string): ViewAsset[] {
  return [
    {
      id: 'view-source',
      label: '原视频',
      kind: 'source',
      note: `${title} 的原始输入，用于保留风格和镜头节奏。`,
    },
    {
      id: 'view-front',
      label: '正面参考',
      kind: 'front',
      note: '对齐主干动作路线，方便用户确认上肢与面向。',
    },
    {
      id: 'view-back',
      label: '背面跟练',
      kind: 'back',
      note: '用于后续工作台的镜像跟练与脚下路线核对。',
    },
  ]
}

function buildBreakdowns(segments: Segment[]): MotionBreakdown[] {
  return segments.map((segment, index) => ({
    segmentId: segment.id,
    summary: `${segment.title} 主要处理 ${segment.focus.join(' / ')}，把短视频片段转换成可练的动作单元。`,
    coachCue: index % 2 === 0 ? '先慢速定框，再补重拍发力。' : '先走路径，再追求力度和停顿感。',
    riskNote:
      index % 2 === 0
        ? '这一段容易抢拍，建议先锁住下半身节奏。'
        : '这一段方向变化快，切换时注意肩胯不要同时丢线。',
    steps: [
      {
        label: '起始定位',
        detail: `在 ${segment.startSec.toFixed(1)}s 前后完成身体朝向和重心预备。`,
      },
      {
        label: '核心发力',
        detail: `重点盯住 ${segment.focus[0]}，让动作峰值落在当前段的强拍上。`,
      },
      {
        label: '收束与过门',
        detail: `在 ${segment.endSec.toFixed(1)}s 前完成 ${segment.focus[1]} 的回收，为下一段过渡留出空间。`,
      },
    ],
  }))
}

function buildPipeline(seed: number, segmentCount: number): ParsePipelineStage[] {
  const confidenceTag = seed % 2 === 0 ? '稳定' : '可用'

  return [
    {
      id: 'content-intake',
      label: 'Content Intake Agent',
      status: 'completed',
      detail: `视频输入已校验，时长与基础元数据已提取，内容质量判断为 ${confidenceTag}。`,
    },
    {
      id: 'rhythm',
      label: 'Rhythm Agent',
      status: 'completed',
      detail: '完成拍点提取、重拍识别和乐句候选生成。',
    },
    {
      id: 'pose',
      label: 'Pose Agent',
      status: 'completed',
      detail: '抽取关键姿态变化，识别手部路径、方向变化和能量峰值。',
    },
    {
      id: 'segmentation',
      label: 'Segmentation Agent',
      status: 'completed',
      detail: `已将整支视频切分为 ${segmentCount} 个学习片段。`,
    },
    {
      id: 'view',
      label: 'View Reconstruction Agent',
      status: 'completed',
      detail: '已准备原视频、正面参考和背面跟练三类资源位。',
    },
    {
      id: 'breakdown',
      label: 'Breakdown Agent',
      status: 'completed',
      detail: '已为每个片段生成动作提示、风险提醒与练习 cue。',
    },
  ]
}

export function createParseResult({ inputUrl, title }: CreateParseInput): ParseResult {
  const normalizedTitle = title?.trim() || deriveTitle(inputUrl)
  const seed = createSeed(`${inputUrl}:${normalizedTitle}`)
  const durationSec = 24 + Math.floor(randomFromSeed(seed, 4) * 24)
  const bpm = 96 + Math.floor(randomFromSeed(seed, 5) * 44)
  const styleOptions = ['Urban Choreo', 'Jazz Funk', 'K-pop Cover', 'Girl Style']
  const style = styleOptions[Math.floor(randomFromSeed(seed, 6) * styleOptions.length)]
  const segments = buildSegments(seed, durationSec)
  const beats = buildBeats(seed, durationSec, bpm)
  const breakdowns = buildBreakdowns(segments)
  const viewAssets = buildViewAssets(normalizedTitle)
  const taskId = `task-${Date.now().toString(36)}-${seed.toString(36).slice(0, 4)}`
  const confidenceAverage =
    segments.reduce((sum, segment) => sum + segment.confidence, 0) / segments.length
  const focusAreas = Array.from(new Set(segments.flatMap((segment) => segment.focus))).slice(0, 4)
  const generatedAt = new Date().toISOString()

  return {
    taskId,
    status: 'completed',
    source: {
      inputUrl,
      title: normalizedTitle,
      submittedAt: generatedAt,
    },
    summary: {
      durationSec,
      bpm,
      segmentCount: segments.length,
      beatCount: beats.length,
      confidenceAverage: Number(confidenceAverage.toFixed(2)),
      style,
      focusAreas,
    },
    beats,
    segments,
    viewAssets,
    breakdowns,
    pipeline: buildPipeline(seed, segments.length),
    lowConfidenceNotes: segments
      .filter((segment) => segment.confidence < 0.84)
      .slice(0, 2)
      .map(
        (segment) =>
          `${segment.title} 置信度较低，建议在结果页提供人工修正入口并优先复核 ${segment.focus[0]}。`,
      ),
    generatedAt,
  }
}

export function saveParseResult(result: ParseResult) {
  const existing = readAll().filter((item) => item.taskId !== result.taskId)
  writeAll([result, ...existing].slice(0, 8))
}

export function getParseResults() {
  return readAll()
}

export function getParseResult(taskId: string | null) {
  const results = readAll()

  if (!taskId) {
    return results[0] ?? null
  }

  return results.find((result) => result.taskId === taskId) ?? null
}

