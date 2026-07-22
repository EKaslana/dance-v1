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
}

export type ViewAsset = {
  id: string
  label: string
  kind: 'source' | 'front' | 'back'
  note: string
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

export type CreateParseTaskUrlInput = {
  inputUrl: string
  file?: never
  title?: string
}

export type CreateParseTaskFileInput = {
  file: File
  inputUrl?: never
  title?: string
}

export type CreateParseTaskInput = CreateParseTaskUrlInput | CreateParseTaskFileInput

export type ApiError = {
  error: {
    code: string
    message: string
    details?: Record<string, unknown>
  }
}
