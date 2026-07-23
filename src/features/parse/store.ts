import type {
  BeatMarker,
  CreateParseTaskInput,
  MotionBreakdown,
  ParsePipelineStage,
  ParseTask,
  ParseTaskStatus,
  ParseResult,
  Segment,
  ViewAsset,
} from './types'
import { asRecord, isParseResult, isParseTask } from './validation'

const RESULT_STORAGE_KEY = 'dance-parse-results-v1'
const TASK_STORAGE_KEY = 'dance-parse-tasks-v1'

const TASK_STAGE_BLUEPRINT = [
  { id: 'content-intake', label: 'Content Intake Agent' },
  { id: 'rhythm', label: 'Rhythm Agent' },
  { id: 'pose', label: 'Pose Agent' },
  { id: 'segmentation', label: 'Segmentation Agent' },
  { id: 'view', label: 'View Reconstruction Agent' },
  { id: 'breakdown', label: 'Breakdown Agent' },
] as const

const STAGE_WINDOW_SEC = 1.25
const PENDING_WINDOW_SEC = 0.55
const FAILURE_STAGE_INDEX = 4

const PROCESSING_STATUSES: Exclude<ParseTaskStatus, 'pending' | 'completed' | 'failed'>[] = [
  'preprocessing',
  'rhythm_analyzing',
  'pose_analyzing',
  'segmenting',
  'breakdown_generating',
]

type StoredParseTask = {
  task: ParseTask
  result: ParseResult
  shouldFail: boolean
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readStorageValue(key: string) {
  try {
    return getStorage()?.getItem(key) ?? null
  } catch {
    return null
  }
}

function writeStorageValue(key: string, value: string) {
  try {
    const storage = getStorage()
    if (!storage) return false
    storage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

function readAll(): ParseResult[] {
  const raw = readStorageValue(RESULT_STORAGE_KEY)

  if (!raw) {
    return []
  }

  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isParseResult) : []
  } catch {
    return []
  }
}

function writeAll(results: ParseResult[]) {
  const validResults = results.filter(isParseResult)
  return writeStorageValue(RESULT_STORAGE_KEY, JSON.stringify(validResults))
}

function normalizeStoredTask(value: unknown): StoredParseTask | null {
  const candidate = asRecord(value)

  if (!candidate) {
    return null
  }

  const wrappedTask = asRecord(candidate.task)

  if (
    wrappedTask &&
    isParseTask(wrappedTask) &&
    isParseResult(candidate.result) &&
    candidate.result.taskId === wrappedTask.id
  ) {
    return {
      task: wrappedTask,
      result: candidate.result,
      shouldFail: candidate.shouldFail === true,
    }
  }

  const legacyResult = candidate.result
  const legacySource = asRecord(candidate.source)

  if (typeof candidate.taskId !== 'string' || !legacySource || !isParseResult(legacyResult)) {
    return null
  }

  const legacyPipeline = Array.isArray(candidate.pipeline) ? candidate.pipeline : []
  const activeStage = legacyPipeline
    .map(asRecord)
    .find((stage) => stage?.status === 'in_progress')
  const completedStageCount = legacyPipeline.filter((stage) => asRecord(stage)?.status === 'completed').length
  const legacyStatus = candidate.status
  let status: ParseTaskStatus = 'pending'

  if (legacyStatus === 'completed' || legacyStatus === 'failed') {
    status = legacyStatus
  } else if (legacyStatus === 'in_progress') {
    const activeId = activeStage?.id
    status =
      activeId === 'rhythm'
        ? 'rhythm_analyzing'
        : activeId === 'pose'
          ? 'pose_analyzing'
          : activeId === 'segmentation'
            ? 'segmenting'
            : activeId === 'view' || activeId === 'breakdown'
              ? 'breakdown_generating'
              : 'preprocessing'
  }

  const createdAt = typeof candidate.createdAt === 'string' ? candidate.createdAt : legacyResult.source.submittedAt
  const updatedAt = typeof candidate.updatedAt === 'string' ? candidate.updatedAt : createdAt
  const completedAt = typeof candidate.completedAt === 'string' ? candidate.completedAt : undefined
  const errorMessage =
    typeof candidate.errorMessage === 'string'
      ? candidate.errorMessage
      : status === 'failed'
        ? '历史任务失败，未提供详细原因。'
        : undefined
  const legacyTask: ParseTask = {
    id: candidate.taskId,
    source: {
      title: typeof legacySource.title === 'string' ? legacySource.title : legacyResult.source.title,
      inputUrl: typeof legacySource.inputUrl === 'string' ? legacySource.inputUrl : legacyResult.source.inputUrl,
    },
    status,
    progress:
      status === 'completed'
        ? 100
        : status === 'failed'
          ? Math.min(Math.round((completedStageCount / TASK_STAGE_BLUEPRINT.length) * 100), 99)
          : Math.min(Math.round((completedStageCount / TASK_STAGE_BLUEPRINT.length) * 100), 95),
    createdAt,
    updatedAt,
    completedAt,
    errorMessage,
    resultAvailable: status === 'completed',
  }

  if (!isParseTask(legacyTask) || legacyResult.taskId !== legacyTask.id) {
    return null
  }

  return {
    task: legacyTask,
    result: legacyResult,
    shouldFail: candidate.shouldFail === true,
  }
}

function readTaskRecords(): StoredParseTask[] {
  const raw = readStorageValue(TASK_STORAGE_KEY)

  if (!raw) {
    return []
  }

  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.map(normalizeStoredTask).filter((task): task is StoredParseTask => Boolean(task))
      : []
  } catch {
    return []
  }
}

function writeTaskRecords(tasks: StoredParseTask[]) {
  const validTasks = tasks.filter(
    (record) =>
      isParseTask(record.task) &&
      isParseResult(record.result) &&
      record.result.taskId === record.task.id,
  )
  return writeStorageValue(TASK_STORAGE_KEY, JSON.stringify(validTasks))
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

type NormalizedCreateInput = {
  title: string
  seedSource: string
  inputUrl?: string
  originalFilename?: string
}

function normalizeCreateInput(input: CreateParseTaskInput): NormalizedCreateInput {
  const inputUrl = 'inputUrl' in input ? input.inputUrl?.trim() : undefined
  const file = 'file' in input ? input.file : undefined

  if (Boolean(inputUrl) === Boolean(file)) {
    throw new Error('创建解析任务时必须且只能提供 file 或 inputUrl。')
  }

  if (file) {
    const originalFilename = file.name || 'uploaded-video'
    const fallbackTitle = originalFilename.replace(/\.[a-z0-9]+$/i, '').trim() || '未命名上传视频'
    const title = input.title?.trim() || fallbackTitle
    return {
      title,
      originalFilename,
      seedSource: `file:${originalFilename}:${file.size}:${file.lastModified}:${file.type}`,
    }
  }

  const normalizedUrl = inputUrl as string
  const title = input.title?.trim() || deriveTitle(normalizedUrl)
  return {
    title,
    inputUrl: normalizedUrl,
    seedSource: `url:${normalizedUrl}`,
  }
}

function createTaskId(seed: number) {
  const randomPart = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10)

  return `task-${Date.now().toString(36)}-${seed.toString(36).slice(0, 4)}-${randomPart}`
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

function buildResultPipeline(seed: number, segmentCount: number): ParsePipelineStage[] {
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

function deriveTaskState(record: StoredParseTask, elapsedSec: number) {
  const processingElapsed = Math.max(elapsedSec - PENDING_WINDOW_SEC, 0)
  const totalDurationSec = PENDING_WINDOW_SEC + PROCESSING_STATUSES.length * STAGE_WINDOW_SEC
  const failureAtSec =
    PENDING_WINDOW_SEC + FAILURE_STAGE_INDEX * STAGE_WINDOW_SEC + STAGE_WINDOW_SEC * 0.72

  if (record.shouldFail && elapsedSec >= failureAtSec) {
    return {
      status: 'failed' as const,
      progress: Math.min(Math.max(Math.round((elapsedSec / totalDurationSec) * 100), 1), 99),
    }
  }

  if (elapsedSec >= totalDurationSec) {
    return { status: 'completed' as const, progress: 100 }
  }

  if (elapsedSec < PENDING_WINDOW_SEC) {
    return { status: 'pending' as const, progress: 0 }
  }

  const processingIndex = Math.min(
    Math.floor(processingElapsed / STAGE_WINDOW_SEC),
    PROCESSING_STATUSES.length - 1,
  )

  return {
    status: PROCESSING_STATUSES[processingIndex],
    progress: Math.min(Math.max(Math.round((elapsedSec / totalDurationSec) * 100), 1), 99),
  }
}

function syncTasks(): ParseTask[] {
  const existingRecords = readTaskRecords()
  if (existingRecords.length === 0) {
    return []
  }

  const now = Date.now()
  const results = readAll()
  let taskChanged = false
  let resultChanged = false

  const nextRecords = existingRecords
    .map((record) => {
      const elapsedSec = Math.max((now - Date.parse(record.task.createdAt)) / 1000, 0)
      const nextState = deriveTaskState(record, elapsedSec)
      const stateChanged =
        record.task.status !== nextState.status || record.task.progress !== nextState.progress
      const nextTask: ParseTask = {
        ...record.task,
        status: nextState.status,
        progress: nextState.progress,
        updatedAt: stateChanged ? new Date(now).toISOString() : record.task.updatedAt,
        completedAt:
          nextState.status === 'completed' || nextState.status === 'failed'
            ? record.task.completedAt ?? new Date(now).toISOString()
            : undefined,
        errorMessage:
          nextState.status === 'failed'
            ? record.task.errorMessage ?? '补视角阶段失败，建议重试任务或更换一条输入视频。'
            : undefined,
        resultAvailable: nextState.status === 'completed',
      }

      if (JSON.stringify(nextTask) !== JSON.stringify(record.task)) {
        taskChanged = true
      }

      if (
        nextTask.status === 'completed' &&
        !results.some((result) => result.taskId === nextTask.id)
      ) {
        results.unshift(record.result)
        resultChanged = true
      }

      return { ...record, task: nextTask }
    })
    .sort((a, b) => Date.parse(b.task.createdAt) - Date.parse(a.task.createdAt))

  if (taskChanged) {
    writeTaskRecords(nextRecords)
  }

  if (resultChanged) {
    writeAll(results.slice(0, 12))
  }

  return nextRecords.map((record) => record.task)
}

function buildParseResult({
  input,
  taskId,
  timestamp,
}: { input: NormalizedCreateInput; taskId: string; timestamp: string }): ParseResult {
  const seed = createSeed(`${input.seedSource}:${input.title}`)
  const durationSec = 24 + Math.floor(randomFromSeed(seed, 4) * 24)
  const bpm = 96 + Math.floor(randomFromSeed(seed, 5) * 44)
  const styleOptions = ['Urban Choreo', 'Jazz Funk', 'K-pop Cover', 'Girl Style']
  const style = styleOptions[Math.floor(randomFromSeed(seed, 6) * styleOptions.length)]
  const segments = buildSegments(seed, durationSec)
  const beats = buildBeats(seed, durationSec, bpm)
  const breakdowns = buildBreakdowns(segments)
  const viewAssets = buildViewAssets(input.title)
  const confidenceAverage =
    segments.reduce((sum, segment) => sum + segment.confidence, 0) / segments.length
  const focusAreas = Array.from(new Set(segments.flatMap((segment) => segment.focus))).slice(0, 4)

  return {
    taskId,
    status: 'completed',
    source: {
      ...(input.inputUrl ? { inputUrl: input.inputUrl } : {}),
      title: input.title,
      submittedAt: timestamp,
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
    pipeline: buildResultPipeline(seed, segments.length),
    lowConfidenceNotes: segments
      .filter((segment) => segment.confidence < 0.84)
      .slice(0, 2)
      .map(
        (segment) =>
          `${segment.title} 置信度较低，建议在结果页提供人工修正入口并优先复核 ${segment.focus[0]}。`,
      ),
    generatedAt: timestamp,
  }
}

export function createParseResult(input: CreateParseTaskInput): ParseResult {
  const timestamp = new Date().toISOString()
  const normalizedInput = normalizeCreateInput(input)
  const seed = createSeed(`${normalizedInput.seedSource}:${normalizedInput.title}`)
  const taskId = createTaskId(seed)

  return buildParseResult({
    input: normalizedInput,
    taskId,
    timestamp,
  })
}

function createMockParseTask(
  input: CreateParseTaskInput,
  shouldFail: boolean,
): ParseTask {
  const timestamp = new Date().toISOString()
  const normalizedInput = normalizeCreateInput(input)
  const seed = createSeed(`${normalizedInput.seedSource}:${normalizedInput.title}`)
  const taskId = createTaskId(seed)
  const result = buildParseResult({
    input: normalizedInput,
    taskId,
    timestamp,
  })
  const task: ParseTask = {
    id: taskId,
    source: {
      title: normalizedInput.title,
      ...(normalizedInput.inputUrl ? { inputUrl: normalizedInput.inputUrl } : {}),
      ...(normalizedInput.originalFilename
        ? { originalFilename: normalizedInput.originalFilename }
        : {}),
    },
    status: 'pending',
    progress: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
    resultAvailable: false,
  }
  const record: StoredParseTask = {
    task,
    result,
    shouldFail,
  }

  const existing = readTaskRecords().filter((item) => item.task.id !== task.id)
  writeTaskRecords([record, ...existing].slice(0, 12))
  return task
}

export function createParseTask(input: CreateParseTaskInput): ParseTask {
  const normalizedInput = normalizeCreateInput(input)
  return createMockParseTask(
    input,
    /fail|失败/i.test(`${normalizedInput.seedSource} ${normalizedInput.title}`),
  )
}

export function saveParseResult(result: ParseResult) {
  if (!isParseResult(result)) {
    return false
  }

  const existing = readAll().filter((item) => item.taskId !== result.taskId)
  return writeAll([result, ...existing].slice(0, 8))
}

export function isLocalParseResultRevision(localResult: ParseResult, remoteResult: ParseResult) {
  if (
    localResult.taskId !== remoteResult.taskId ||
    localResult.generatedAt !== remoteResult.generatedAt ||
    localResult.source.submittedAt !== remoteResult.source.submittedAt ||
    localResult.summary.durationSec !== remoteResult.summary.durationSec ||
    localResult.summary.bpm !== remoteResult.summary.bpm ||
    localResult.summary.beatCount !== remoteResult.summary.beatCount ||
    localResult.beats.length !== remoteResult.beats.length ||
    localResult.viewAssets.length !== remoteResult.viewAssets.length
  ) {
    return false
  }

  const hasSameBeats = localResult.beats.every((beat, index) => {
    const remoteBeat = remoteResult.beats[index]
    return Boolean(
      remoteBeat &&
        beat.id === remoteBeat.id &&
        beat.timeSec === remoteBeat.timeSec &&
        beat.emphasis === remoteBeat.emphasis,
    )
  })
  const hasSameViews = localResult.viewAssets.every((asset, index) => {
    const remoteAsset = remoteResult.viewAssets[index]
    return Boolean(
      remoteAsset &&
        asset.id === remoteAsset.id &&
        asset.kind === remoteAsset.kind &&
        asset.status === remoteAsset.status &&
        asset.mediaUrl === remoteAsset.mediaUrl,
    )
  })

  return hasSameBeats && hasSameViews
}

export function getParseResults() {
  syncTasks()
  return readAll()
}

export function getParseResult(taskId: string | null) {
  syncTasks()
  const results = readAll()

  if (!taskId) {
    return results[0] ?? null
  }

  return results.find((result) => result.taskId === taskId) ?? null
}

export function getParseTasks() {
  return syncTasks()
}

export function getParseTask(taskId: string | null) {
  const tasks = syncTasks()

  if (!taskId) {
    return tasks[0] ?? null
  }

  return tasks.find((task) => task.id === taskId) ?? null
}

export function retryParseTask(taskId: string) {
  const records = readTaskRecords()
  const current = records.find((record) => record.task.id === taskId)

  if (!current) {
    return null
  }

  const inputUrl = current.task.source.inputUrl ?? current.result.source.inputUrl
  if (!inputUrl) return null

  return createMockParseTask(
    {
      inputUrl,
      title: current.task.source.title,
    },
    false,
  )
}
