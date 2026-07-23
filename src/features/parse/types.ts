export type PipelineStageStatus = 'completed' | 'in_progress' | 'pending'

export type ParseTaskStatus =
  | 'pending'
  | 'preprocessing'
  | 'rhythm_analyzing'
  | 'pose_analyzing'
  | 'segmenting'
  | 'breakdown_generating'
  | 'completed'
  | 'failed'

export type BeatMarker = {
  id: string
  timeSec: number
  emphasis: 'downbeat' | 'beat' | 'phrase'
  confidence: number
}

export type Segment = {
  id: string
  title: string
  startSec: number
  endSec: number
  confidence: number
  energy: 'setup' | 'groove' | 'accent' | 'finish'
  focus: string[]
  cue: string
  segmentType?: 'dance' | 'outro'
  includedByDefault?: boolean
  classificationConfidence?: number
  classificationReason?: string
}

export type ViewAsset = {
  id: string
  label: string
  kind: 'source' | 'front' | 'back'
  note: string
  status?: 'placeholder' | 'ready' | 'unavailable'
  mediaUrl?: string
  mediaType?: 'video/mp4'
  renderMode?: 'source' | 'perspective_skeleton_3d'
}

export type BreakdownStep = {
  label: string
  detail: string
}

export type MotionBreakdown = {
  segmentId: string
  summary: string
  coachCue: string
  riskNote: string
  steps: BreakdownStep[]
}

export type MotionPart = 'leftArm' | 'rightArm' | 'torso' | 'leftLeg' | 'rightLeg'

export type MotionDirection =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'up_left'
  | 'up_right'
  | 'down_left'
  | 'down_right'
  | 'stationary'
  | 'unknown'

export type BodyFacing = 'front' | 'back' | 'left_profile' | 'right_profile' | 'unknown'

export type MotionTrajectory = {
  segmentId: string
  part: MotionPart
  startSec: number
  endSec: number
  direction: MotionDirection
  magnitude: number
  peakTimeSec: number
  confidence: number
}

export type BodyOrientationSample = {
  timeSec: number
  facing: BodyFacing
  confidence: number
  evidence: string[]
}

export type TurnEvent = {
  segmentId: string
  startSec: number
  endSec: number
  direction: 'left' | 'right' | 'unknown'
  fromFacing: BodyFacing
  toFacing: BodyFacing
  magnitude: 'quarter' | 'half' | 'full' | 'unknown'
  confidence: number
}

export type MotionEvidence = {
  coordinateSystem: {
    imageAxes: 'x_right_y_down'
    bodyAxes: 'lateral_right_vertical_up'
    origin: 'mid_hip'
  }
  trajectories: MotionTrajectory[]
  orientations: BodyOrientationSample[]
  turns: TurnEvent[]
  limitations: string[]
}

export type Skeleton3DAsset = {
  dataUrl: string
  format: 'dance-skeleton-3d-v1'
  jointFormat: 'h36m_17'
  coordinateSystem: 'x_right_y_up_z_forward'
  frameRate: number
  frameCount: number
  durationSec: number
  method: 'temporal_2d_to_3d_lifting'
  confidence: number
  limitations: string[]
}

export type Skeleton3DData = {
  schemaVersion: 'dance-skeleton-3d-v1'
  taskId: string
  jointFormat: 'h36m_17'
  jointNames: string[]
  coordinateSystem: 'x_right_y_up_z_forward'
  units: 'normalized_body_scale'
  frameRate: number
  frameCount: number
  durationSec: number
  method: 'temporal_2d_to_3d_lifting'
  frames: {
    frameIndex: number
    timeSec: number
    confidence: number
    joints: {
      name: string
      x: number
      y: number
      z: number
      confidence: number
    }[]
  }[]
  limitations: string[]
}

export type HandPoseAsset = {
  dataUrl: string
  format: 'dance-hand-pose-v1'
  landmarkFormat: 'hand_21_v1'
  coordinateSystem: 'image_normalized_xy_wrist_relative_z'
  frameRate: number
  frameCount: number
  detectedFrameCount: number
  durationSec: number
  method: 'monocular_hand_landmark_detection'
  confidence: number
  limitations: string[]
}

export type HandLandmark = {
  name: string
  x: number
  y: number
  z: number
  confidence: number
}

export type HandPoseFrame = {
  frameIndex: number
  timeSec: number
  hands: {
    side: 'left' | 'right'
    confidence: number
    landmarks: HandLandmark[]
  }[]
}

export type HandPoseData = {
  schemaVersion: 'dance-hand-pose-v1'
  taskId: string
  landmarkFormat: 'hand_21_v1'
  landmarkNames: string[]
  coordinateSystem: 'image_normalized_xy_wrist_relative_z'
  frameRate: number
  frameCount: number
  durationSec: number
  method: 'monocular_hand_landmark_detection'
  frames: HandPoseFrame[]
  limitations: string[]
}

export type ParsePipelineStage = {
  id: string
  label: string
  status: PipelineStageStatus
  detail: string
}

export type ParseSource = {
  inputUrl?: string
  title: string
  submittedAt: string
}

export type ParseSummary = {
  durationSec: number
  bpm: number
  segmentCount: number
  beatCount: number
  confidenceAverage: number
  style?: string
  focusAreas: string[]
}

export type ParseResult = {
  taskId: string
  status: 'completed'
  source: ParseSource
  summary: ParseSummary
  beats: BeatMarker[]
  segments: Segment[]
  viewAssets: ViewAsset[]
  breakdowns: MotionBreakdown[]
  motionEvidence?: MotionEvidence
  skeleton3d?: Skeleton3DAsset
  handPose?: HandPoseAsset
  pipeline: ParsePipelineStage[]
  lowConfidenceNotes: string[]
  generatedAt: string
}

export type ParseTask = {
  id: string
  source: {
    title: string
    inputUrl?: string
    originalFilename?: string
  }
  status: ParseTaskStatus
  progress: number
  createdAt: string
  updatedAt: string
  completedAt?: string
  errorMessage?: string
  resultAvailable: boolean
}

export type VocalInterval = {
  startSec: number
  endSec: number
  confidence?: number
}

export type CreateParseTaskUrlInput = {
  inputUrl: string
  file?: never
  title?: string
  vocalIntervals?: VocalInterval[]
}

export type CreateParseTaskFileInput = {
  file: File
  inputUrl?: never
  title?: string
  vocalIntervals?: VocalInterval[]
}

export type CreateParseTaskInput = CreateParseTaskUrlInput | CreateParseTaskFileInput

export type ApiError = {
  error: {
    code: string
    message: string
    details?: Record<string, unknown>
  }
}
