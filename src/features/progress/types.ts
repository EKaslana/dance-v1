export type PracticePlayMode = 'compare' | 'segment' | 'continuous'

export type PracticeNextSegment = {
  id: string
  title: string
  cue: string
}

export type PracticeRecord = {
  id: string
  taskId: string
  sourceTitle: string
  segmentId: string
  segmentTitle: string
  firstCompletedAt: string
  completedAt: string
  completionCount: number
  lastPlaybackRate: number
  lastPlayMode: PracticePlayMode
  totalSegmentCount: number
  nextSegment?: PracticeNextSegment
}

export type SavePracticeCompletionInput = Omit<
  PracticeRecord,
  'id' | 'firstCompletedAt' | 'completedAt' | 'completionCount'
> & {
  completedAt?: string
}
