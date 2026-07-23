import type { PracticeRecord } from './types'

const DEMO_PRACTICE_TASK_ID = 'task-practice-demo'

export function getWorkspacePath(record: PracticeRecord | undefined, preferredSegmentId?: string) {
  const params = new URLSearchParams()

  if (record && record.taskId !== DEMO_PRACTICE_TASK_ID) {
    params.set('task', record.taskId)
  }

  const segmentId = preferredSegmentId ?? record?.nextSegment?.id
  if (segmentId) {
    params.set('segment', segmentId)
  }

  const query = params.toString()
  return query ? `/workspace?${query}` : '/workspace'
}
