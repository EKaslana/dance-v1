import type {
  PracticeNextSegment,
  PracticePlayMode,
  PracticeRecord,
  SavePracticeCompletionInput,
} from './types'

export const PRACTICE_RECORDS_STORAGE_KEY = 'dance-practice-records-v1'

const PLAY_MODES: PracticePlayMode[] = ['compare', 'segment', 'continuous']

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

function isNextSegment(value: unknown): value is PracticeNextSegment {
  if (!value || typeof value !== 'object') {
    return false
  }

  const candidate = value as Record<string, unknown>

  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.cue === 'string'
  )
}

function isPracticeRecord(value: unknown): value is PracticeRecord {
  if (!value || typeof value !== 'object') {
    return false
  }

  const candidate = value as Record<string, unknown>
  const nextSegment = candidate.nextSegment

  return (
    typeof candidate.id === 'string' &&
    typeof candidate.taskId === 'string' &&
    typeof candidate.sourceTitle === 'string' &&
    typeof candidate.segmentId === 'string' &&
    typeof candidate.segmentTitle === 'string' &&
    typeof candidate.firstCompletedAt === 'string' &&
    typeof candidate.completedAt === 'string' &&
    typeof candidate.completionCount === 'number' &&
    Number.isFinite(candidate.completionCount) &&
    typeof candidate.lastPlaybackRate === 'number' &&
    Number.isFinite(candidate.lastPlaybackRate) &&
    typeof candidate.lastPlayMode === 'string' &&
    PLAY_MODES.includes(candidate.lastPlayMode as PracticePlayMode) &&
    typeof candidate.totalSegmentCount === 'number' &&
    Number.isFinite(candidate.totalSegmentCount) &&
    (nextSegment === undefined || isNextSegment(nextSegment))
  )
}

function readRecords(): PracticeRecord[] {
  const storage = getStorage()

  if (!storage) {
    return []
  }

  try {
    const raw = storage.getItem(PRACTICE_RECORDS_STORAGE_KEY)

    if (!raw) {
      return []
    }

    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed.filter(isPracticeRecord)
  } catch {
    return []
  }
}

function writeRecords(records: PracticeRecord[]) {
  const storage = getStorage()

  if (!storage) {
    return
  }

  try {
    storage.setItem(PRACTICE_RECORDS_STORAGE_KEY, JSON.stringify(records))
  } catch {
    // Storage may be blocked or full. The caller still receives the completed record.
  }
}

function createRecordId(taskId: string, segmentId: string) {
  return `practice:${encodeURIComponent(taskId)}:${encodeURIComponent(segmentId)}`
}

export function getPracticeRecords(): PracticeRecord[] {
  return readRecords()
}

export function savePracticeCompletion(input: SavePracticeCompletionInput): PracticeRecord {
  const records = readRecords()
  const existingIndex = records.findIndex(
    (record) => record.taskId === input.taskId && record.segmentId === input.segmentId,
  )
  const completedAt = input.completedAt ?? new Date().toISOString()
  const existing = existingIndex >= 0 ? records[existingIndex] : undefined
  const savedRecord: PracticeRecord = {
    ...input,
    id: existing?.id ?? createRecordId(input.taskId, input.segmentId),
    firstCompletedAt: existing?.firstCompletedAt ?? completedAt,
    completedAt,
    completionCount: (existing?.completionCount ?? 0) + 1,
  }
  const nextRecords = existing
    ? [savedRecord, ...records.filter((_, index) => index !== existingIndex)]
    : [savedRecord, ...records]

  writeRecords(nextRecords)

  return savedRecord
}

export function clearPracticeRecords(): void {
  const storage = getStorage()

  if (!storage) {
    return
  }

  try {
    storage.removeItem(PRACTICE_RECORDS_STORAGE_KEY)
  } catch {
    // Clearing demo data is best-effort when storage access is restricted.
  }
}
