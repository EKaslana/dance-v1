import type {
  ApiError,
  BeatMarker,
  MotionBreakdown,
  ParsePipelineStage,
  ParseResult,
  ParseTask,
  ParseTaskStatus,
  Segment,
  ViewAsset,
} from './types'

const TASK_STATUSES: ParseTaskStatus[] = [
  'pending',
  'preprocessing',
  'rhythm_analyzing',
  'pose_analyzing',
  'segmenting',
  'breakdown_generating',
  'completed',
  'failed',
]

const BEAT_EMPHASIS: BeatMarker['emphasis'][] = ['beat', 'downbeat', 'phrase']
const SEGMENT_ENERGIES: Segment['energy'][] = ['setup', 'groove', 'accent', 'finish']
const VIEW_KINDS: ViewAsset['kind'][] = ['source', 'front', 'back']
const PIPELINE_STATUSES: ParsePipelineStage['status'][] = ['pending', 'in_progress', 'completed']
const API_ERROR_CODES = [
  'TASK_NOT_FOUND',
  'TASK_NOT_COMPLETED',
  'TASK_FAILED',
  'INVALID_INPUT',
  'UNSUPPORTED_MEDIA',
  'INTERNAL_ERROR',
] as const
const ISO_TIMESTAMP_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/

export function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || isString(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isNumberInRange(value: unknown, minimum: number, maximum: number): value is number {
  return isFiniteNumber(value) && value >= minimum && value <= maximum
}

function isIsoDate(value: unknown): value is string {
  if (!isString(value)) return false

  const match = ISO_TIMESTAMP_PATTERN.exec(value)
  if (!match || !Number.isFinite(Date.parse(value))) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const second = Number(match[6])
  const normalized = new Date(0)

  normalized.setUTCFullYear(year, month - 1, day)
  normalized.setUTCHours(hour, minute, second, 0)

  return (
    normalized.getUTCFullYear() === year &&
    normalized.getUTCMonth() === month - 1 &&
    normalized.getUTCDate() === day &&
    normalized.getUTCHours() === hour &&
    normalized.getUTCMinutes() === minute &&
    normalized.getUTCSeconds() === second
  )
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString)
}

function isBeatMarker(value: unknown): value is BeatMarker {
  const candidate = asRecord(value)
  return Boolean(
    candidate &&
      isString(candidate.id) &&
      isFiniteNumber(candidate.timeSec) &&
      candidate.timeSec >= 0 &&
      BEAT_EMPHASIS.includes(candidate.emphasis as BeatMarker['emphasis']) &&
      isNumberInRange(candidate.confidence, 0, 1),
  )
}

function isSegment(value: unknown): value is Segment {
  const candidate = asRecord(value)
  return Boolean(
    candidate &&
      isString(candidate.id) &&
      isString(candidate.title) &&
      isFiniteNumber(candidate.startSec) &&
      isFiniteNumber(candidate.endSec) &&
      candidate.startSec >= 0 &&
      candidate.startSec < candidate.endSec &&
      isNumberInRange(candidate.confidence, 0, 1) &&
      SEGMENT_ENERGIES.includes(candidate.energy as Segment['energy']) &&
      isStringArray(candidate.focus) &&
      isString(candidate.cue),
  )
}

function isViewAsset(value: unknown): value is ViewAsset {
  const candidate = asRecord(value)
  return Boolean(
    candidate &&
      isString(candidate.id) &&
      isString(candidate.label) &&
      VIEW_KINDS.includes(candidate.kind as ViewAsset['kind']) &&
      isString(candidate.note),
  )
}

function isMotionBreakdown(value: unknown): value is MotionBreakdown {
  const candidate = asRecord(value)
  return Boolean(
    candidate &&
      isString(candidate.segmentId) &&
      isString(candidate.summary) &&
      isString(candidate.coachCue) &&
      isString(candidate.riskNote) &&
      Array.isArray(candidate.steps) &&
      candidate.steps.every((step) => {
        const item = asRecord(step)
        return Boolean(item && isString(item.label) && isString(item.detail))
      }),
  )
}

function isPipelineStage(value: unknown): value is ParsePipelineStage {
  const candidate = asRecord(value)
  return Boolean(
    candidate &&
      isString(candidate.id) &&
      isString(candidate.label) &&
      PIPELINE_STATUSES.includes(candidate.status as ParsePipelineStage['status']) &&
      isString(candidate.detail),
  )
}

export function isParseTask(value: unknown): value is ParseTask {
  const candidate = asRecord(value)
  const source = asRecord(candidate?.source)

  if (
    !candidate ||
    !source ||
    !isString(candidate.id) ||
    !isString(source.title) ||
    !isOptionalString(source.inputUrl) ||
    !isOptionalString(source.originalFilename) ||
    !TASK_STATUSES.includes(candidate.status as ParseTaskStatus) ||
    !isNumberInRange(candidate.progress, 0, 100) ||
    !isIsoDate(candidate.createdAt) ||
    !isIsoDate(candidate.updatedAt) ||
    !isOptionalString(candidate.errorMessage) ||
    typeof candidate.resultAvailable !== 'boolean'
  ) {
    return false
  }

  const isTerminal = candidate.status === 'completed' || candidate.status === 'failed'
  if (candidate.completedAt !== undefined && (!isTerminal || !isIsoDate(candidate.completedAt))) {
    return false
  }

  if (candidate.status === 'failed' && !isString(candidate.errorMessage)) {
    return false
  }

  return candidate.resultAvailable === (candidate.status === 'completed')
}

export function isParseResult(value: unknown): value is ParseResult {
  const candidate = asRecord(value)
  const source = asRecord(candidate?.source)
  const summary = asRecord(candidate?.summary)

  if (
    !candidate ||
    !source ||
    !summary ||
    !isString(candidate.taskId) ||
    candidate.status !== 'completed' ||
    !isOptionalString(source.inputUrl) ||
    !isString(source.title) ||
    !isIsoDate(source.submittedAt) ||
    !isFiniteNumber(summary.durationSec) ||
    summary.durationSec < 0 ||
    !isFiniteNumber(summary.bpm) ||
    summary.bpm < 0 ||
    !Number.isInteger(summary.segmentCount) ||
    !Number.isInteger(summary.beatCount) ||
    !isNumberInRange(summary.confidenceAverage, 0, 1) ||
    !isOptionalString(summary.style) ||
    !isStringArray(summary.focusAreas) ||
    !Array.isArray(candidate.beats) ||
    !candidate.beats.every(isBeatMarker) ||
    !Array.isArray(candidate.segments) ||
    !candidate.segments.every(isSegment) ||
    !Array.isArray(candidate.viewAssets) ||
    !candidate.viewAssets.every(isViewAsset) ||
    !Array.isArray(candidate.breakdowns) ||
    !candidate.breakdowns.every(isMotionBreakdown) ||
    !Array.isArray(candidate.pipeline) ||
    !candidate.pipeline.every(isPipelineStage) ||
    !isStringArray(candidate.lowConfidenceNotes) ||
    !isIsoDate(candidate.generatedAt)
  ) {
    return false
  }

  if (
    summary.segmentCount !== candidate.segments.length ||
    summary.beatCount !== candidate.beats.length
  ) {
    return false
  }

  const segmentIds = new Set(candidate.segments.map((segment) => segment.id))
  return candidate.breakdowns.every((breakdown) => segmentIds.has(breakdown.segmentId))
}

export function isApiError(value: unknown): value is ApiError {
  const candidate = asRecord(value)
  const error = asRecord(candidate?.error)
  return Boolean(
    error &&
      API_ERROR_CODES.includes(error.code as (typeof API_ERROR_CODES)[number]) &&
      isString(error.message) &&
      (error.details === undefined || asRecord(error.details)),
  )
}
