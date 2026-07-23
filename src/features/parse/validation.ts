import type {
  ApiError,
  BeatMarker,
  BodyFacing,
  HandPoseAsset,
  HandPoseData,
  MotionBreakdown,
  MotionDirection,
  MotionEvidence,
  MotionPart,
  ParsePipelineStage,
  ParseResult,
  Skeleton3DAsset,
  Skeleton3DData,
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
const SEGMENT_TYPES: NonNullable<Segment['segmentType']>[] = ['dance', 'outro']
const VIEW_KINDS: ViewAsset['kind'][] = ['source', 'front', 'back']
const VIEW_STATUSES: NonNullable<ViewAsset['status']>[] = ['placeholder', 'ready', 'unavailable']
const VIEW_RENDER_MODES: NonNullable<ViewAsset['renderMode']>[] = ['source', 'perspective_skeleton_3d']
const PIPELINE_STATUSES: ParsePipelineStage['status'][] = ['pending', 'in_progress', 'completed']
const MOTION_PARTS: MotionPart[] = ['leftArm', 'rightArm', 'torso', 'leftLeg', 'rightLeg']
const MOTION_DIRECTIONS: MotionDirection[] = [
  'up',
  'down',
  'left',
  'right',
  'up_left',
  'up_right',
  'down_left',
  'down_right',
  'stationary',
  'unknown',
]
const BODY_FACINGS: BodyFacing[] = ['front', 'back', 'left_profile', 'right_profile', 'unknown']
const API_ERROR_CODES = [
  'TASK_NOT_FOUND',
  'TASK_NOT_COMPLETED',
  'TASK_FAILED',
  'INVALID_INPUT',
  'UNSUPPORTED_MEDIA',
  'INTERNAL_ERROR',
  'ASSET_NOT_AVAILABLE',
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
  if (
    !candidate ||
    !isString(candidate.id) ||
    !isString(candidate.title) ||
    !isFiniteNumber(candidate.startSec) ||
    !isFiniteNumber(candidate.endSec) ||
    candidate.startSec < 0 ||
    candidate.startSec >= candidate.endSec ||
    !isNumberInRange(candidate.confidence, 0, 1) ||
    !SEGMENT_ENERGIES.includes(candidate.energy as Segment['energy']) ||
    !isStringArray(candidate.focus) ||
    !isString(candidate.cue) ||
    (candidate.segmentType !== undefined &&
      !SEGMENT_TYPES.includes(candidate.segmentType as NonNullable<Segment['segmentType']>)) ||
    (candidate.includedByDefault !== undefined && typeof candidate.includedByDefault !== 'boolean') ||
    (candidate.classificationConfidence !== undefined &&
      !isNumberInRange(candidate.classificationConfidence, 0, 1)) ||
    (candidate.classificationReason !== undefined &&
      (!isString(candidate.classificationReason) || candidate.classificationReason.trim().length === 0))
  ) {
    return false
  }

  const classificationFields = [
    candidate.segmentType,
    candidate.includedByDefault,
    candidate.classificationConfidence,
    candidate.classificationReason,
  ]
  const classificationFieldCount = classificationFields.filter((field) => field !== undefined).length
  if (classificationFieldCount !== 0 && classificationFieldCount !== classificationFields.length) {
    return false
  }

  if (candidate.segmentType === 'outro') {
    return (
      candidate.includedByDefault === false &&
      isNumberInRange(candidate.classificationConfidence, 0, 1) &&
      isString(candidate.classificationReason) &&
      candidate.classificationReason.trim().length > 0
    )
  }

  return true
}

function isViewAsset(value: unknown): value is ViewAsset {
  const candidate = asRecord(value)
  if (
    !candidate ||
    !isString(candidate.id) ||
    !isString(candidate.label) ||
    !VIEW_KINDS.includes(candidate.kind as ViewAsset['kind']) ||
    !isString(candidate.note) ||
    (candidate.status !== undefined &&
      !VIEW_STATUSES.includes(candidate.status as NonNullable<ViewAsset['status']>)) ||
    !isOptionalString(candidate.mediaUrl) ||
    (candidate.mediaType !== undefined && candidate.mediaType !== 'video/mp4') ||
    (candidate.renderMode !== undefined &&
      !VIEW_RENDER_MODES.includes(candidate.renderMode as NonNullable<ViewAsset['renderMode']>))
  ) {
    return false
  }

  if (candidate.status === 'ready') {
    if (
      !isString(candidate.mediaUrl) ||
      candidate.mediaType !== 'video/mp4' ||
      !VIEW_RENDER_MODES.includes(candidate.renderMode as NonNullable<ViewAsset['renderMode']>)
    ) {
      return false
    }

    if (
      (candidate.kind === 'front' || candidate.kind === 'back') &&
      candidate.renderMode !== 'perspective_skeleton_3d'
    ) {
      return false
    }
  } else if (candidate.mediaUrl !== undefined) {
    return false
  }

  return true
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

function isMotionEvidence(value: unknown): value is MotionEvidence {
  const candidate = asRecord(value)
  const coordinateSystem = asRecord(candidate?.coordinateSystem)
  if (
    !candidate ||
    !coordinateSystem ||
    coordinateSystem.imageAxes !== 'x_right_y_down' ||
    coordinateSystem.bodyAxes !== 'lateral_right_vertical_up' ||
    coordinateSystem.origin !== 'mid_hip' ||
    !Array.isArray(candidate.trajectories) ||
    !Array.isArray(candidate.orientations) ||
    !Array.isArray(candidate.turns) ||
    !isStringArray(candidate.limitations)
  ) {
    return false
  }

  const trajectoriesValid = candidate.trajectories.every((item) => {
    const trajectory = asRecord(item)
    return Boolean(
      trajectory &&
        isString(trajectory.segmentId) &&
        MOTION_PARTS.includes(trajectory.part as MotionPart) &&
        isFiniteNumber(trajectory.startSec) &&
        isFiniteNumber(trajectory.endSec) &&
        trajectory.startSec >= 0 &&
        trajectory.startSec < trajectory.endSec &&
        MOTION_DIRECTIONS.includes(trajectory.direction as MotionDirection) &&
        isNumberInRange(trajectory.magnitude, 0, 1) &&
        isFiniteNumber(trajectory.peakTimeSec) &&
        trajectory.peakTimeSec >= trajectory.startSec &&
        trajectory.peakTimeSec <= trajectory.endSec &&
        isNumberInRange(trajectory.confidence, 0, 1),
    )
  })
  const orientationsValid = candidate.orientations.every((item) => {
    const orientation = asRecord(item)
    return Boolean(
      orientation &&
        isFiniteNumber(orientation.timeSec) &&
        orientation.timeSec >= 0 &&
        BODY_FACINGS.includes(orientation.facing as BodyFacing) &&
        isNumberInRange(orientation.confidence, 0, 1) &&
        isStringArray(orientation.evidence),
    )
  })
  const turnsValid = candidate.turns.every((item) => {
    const turn = asRecord(item)
    return Boolean(
      turn &&
        isString(turn.segmentId) &&
        isFiniteNumber(turn.startSec) &&
        isFiniteNumber(turn.endSec) &&
        turn.startSec >= 0 &&
        turn.startSec < turn.endSec &&
        ['left', 'right', 'unknown'].includes(String(turn.direction)) &&
        BODY_FACINGS.includes(turn.fromFacing as BodyFacing) &&
        BODY_FACINGS.includes(turn.toFacing as BodyFacing) &&
        ['quarter', 'half', 'full', 'unknown'].includes(String(turn.magnitude)) &&
        isNumberInRange(turn.confidence, 0, 1),
    )
  })

  return trajectoriesValid && orientationsValid && turnsValid
}

function isSkeleton3DAsset(value: unknown): value is Skeleton3DAsset {
  const candidate = asRecord(value)
  return Boolean(
    candidate &&
      isString(candidate.dataUrl) &&
      candidate.format === 'dance-skeleton-3d-v1' &&
      candidate.jointFormat === 'h36m_17' &&
      candidate.coordinateSystem === 'x_right_y_up_z_forward' &&
      isFiniteNumber(candidate.frameRate) &&
      candidate.frameRate > 0 &&
      isFiniteNumber(candidate.frameCount) &&
      Number.isInteger(candidate.frameCount) &&
      candidate.frameCount > 0 &&
      isFiniteNumber(candidate.durationSec) &&
      candidate.durationSec > 0 &&
      candidate.method === 'temporal_2d_to_3d_lifting' &&
      isNumberInRange(candidate.confidence, 0, 1) &&
      isStringArray(candidate.limitations),
  )
}

function isHandPoseAsset(value: unknown): value is HandPoseAsset {
  const candidate = asRecord(value)
  return Boolean(
    candidate &&
      isString(candidate.dataUrl) &&
      candidate.format === 'dance-hand-pose-v1' &&
      candidate.landmarkFormat === 'hand_21_v1' &&
      candidate.coordinateSystem === 'image_normalized_xy_wrist_relative_z' &&
      isFiniteNumber(candidate.frameRate) &&
      candidate.frameRate > 0 &&
      isFiniteNumber(candidate.frameCount) &&
      Number.isInteger(candidate.frameCount) &&
      candidate.frameCount > 0 &&
      isFiniteNumber(candidate.detectedFrameCount) &&
      Number.isInteger(candidate.detectedFrameCount) &&
      candidate.detectedFrameCount > 0 &&
      candidate.detectedFrameCount <= candidate.frameCount &&
      isFiniteNumber(candidate.durationSec) &&
      candidate.durationSec > 0 &&
      candidate.method === 'monocular_hand_landmark_detection' &&
      isNumberInRange(candidate.confidence, 0, 1) &&
      isStringArray(candidate.limitations),
  )
}

export function isHandPoseData(value: unknown): value is HandPoseData {
  const candidate = asRecord(value)
  if (
    !candidate ||
    candidate.schemaVersion !== 'dance-hand-pose-v1' ||
    !isString(candidate.taskId) ||
    candidate.landmarkFormat !== 'hand_21_v1' ||
    !isStringArray(candidate.landmarkNames) ||
    candidate.landmarkNames.length !== 21 ||
    candidate.coordinateSystem !== 'image_normalized_xy_wrist_relative_z' ||
    !isFiniteNumber(candidate.frameRate) ||
    candidate.frameRate <= 0 ||
    !isFiniteNumber(candidate.frameCount) ||
    !Number.isInteger(candidate.frameCount) ||
    candidate.frameCount <= 0 ||
    !isFiniteNumber(candidate.durationSec) ||
    candidate.durationSec <= 0 ||
    candidate.method !== 'monocular_hand_landmark_detection' ||
    !Array.isArray(candidate.frames) ||
    candidate.frames.length !== candidate.frameCount ||
    !isStringArray(candidate.limitations)
  ) {
    return false
  }

  const frames = candidate.frames
  const landmarkNames = candidate.landmarkNames
  let previousTime = -1
  return frames.every((item) => {
    const frame = asRecord(item)
    if (
      !frame ||
      !Number.isInteger(frame.frameIndex) ||
      !isFiniteNumber(frame.timeSec) ||
      frame.timeSec < previousTime ||
      !Array.isArray(frame.hands) ||
      frame.hands.length > 2
    ) {
      return false
    }
    previousTime = frame.timeSec

    return frame.hands.every((handValue) => {
      const hand = asRecord(handValue)
      return Boolean(
        hand &&
          (hand.side === 'left' || hand.side === 'right') &&
          isNumberInRange(hand.confidence, 0, 1) &&
          Array.isArray(hand.landmarks) &&
          hand.landmarks.length === 21 &&
          hand.landmarks.every((landmarkValue, index) => {
            const landmark = asRecord(landmarkValue)
            return Boolean(
              landmark &&
                landmark.name === landmarkNames[index] &&
                isFiniteNumber(landmark.x) &&
                isFiniteNumber(landmark.y) &&
                isFiniteNumber(landmark.z) &&
                isNumberInRange(landmark.confidence, 0, 1),
            )
          }),
      )
    })
  })
}

export function isSkeleton3DData(value: unknown): value is Skeleton3DData {
  const candidate = asRecord(value)
  if (
    !candidate ||
    candidate.schemaVersion !== 'dance-skeleton-3d-v1' ||
    !isString(candidate.taskId) ||
    candidate.jointFormat !== 'h36m_17' ||
    !isStringArray(candidate.jointNames) ||
    candidate.jointNames.length !== 17 ||
    candidate.coordinateSystem !== 'x_right_y_up_z_forward' ||
    candidate.units !== 'normalized_body_scale' ||
    !isFiniteNumber(candidate.frameRate) ||
    candidate.frameRate <= 0 ||
    !isFiniteNumber(candidate.frameCount) ||
    !Number.isInteger(candidate.frameCount) ||
    candidate.frameCount <= 0 ||
    !isFiniteNumber(candidate.durationSec) ||
    candidate.durationSec <= 0 ||
    candidate.method !== 'temporal_2d_to_3d_lifting' ||
    !Array.isArray(candidate.frames) ||
    candidate.frames.length !== candidate.frameCount ||
    !isStringArray(candidate.limitations)
  ) {
    return false
  }

  const frames = candidate.frames
  const jointNames = candidate.jointNames
  let previousTime = -1
  return frames.every((item) => {
    const frame = asRecord(item)
    if (
      !frame ||
      !Number.isInteger(frame.frameIndex) ||
      !isFiniteNumber(frame.timeSec) ||
      frame.timeSec < previousTime ||
      !isNumberInRange(frame.confidence, 0, 1) ||
      !Array.isArray(frame.joints) ||
      frame.joints.length !== 17
    ) {
      return false
    }
    previousTime = frame.timeSec
    return frame.joints.every((jointValue, index) => {
      const joint = asRecord(jointValue)
      return Boolean(
        joint &&
          joint.name === jointNames[index] &&
          isFiniteNumber(joint.x) &&
          isFiniteNumber(joint.y) &&
          isFiniteNumber(joint.z) &&
          isNumberInRange(joint.confidence, 0, 1),
      )
    })
  })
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
    (candidate.motionEvidence !== undefined && !isMotionEvidence(candidate.motionEvidence)) ||
    (candidate.skeleton3d !== undefined && !isSkeleton3DAsset(candidate.skeleton3d)) ||
    (candidate.handPose !== undefined && !isHandPoseAsset(candidate.handPose)) ||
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
  if (!candidate.breakdowns.every((breakdown) => segmentIds.has(breakdown.segmentId))) {
    return false
  }

  const outroSegments = candidate.segments.filter((segment) => segment.segmentType === 'outro')
  if (outroSegments.length > 1) {
    return false
  }

  if (outroSegments.length === 1) {
    const outro = outroSegments[0]
    const finalSegment = candidate.segments[candidate.segments.length - 1]
    if (outro.id !== finalSegment?.id || Math.abs(outro.endSec - summary.durationSec) > 0.11) {
      return false
    }
  }

  if (candidate.motionEvidence) {
    const trajectoryIdsValid = candidate.motionEvidence.trajectories.every((item) =>
      segmentIds.has(item.segmentId),
    )
    const turnIdsValid = candidate.motionEvidence.turns.every((item) => segmentIds.has(item.segmentId))
    if (!trajectoryIdsValid || !turnIdsValid) return false
  }

  return true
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
