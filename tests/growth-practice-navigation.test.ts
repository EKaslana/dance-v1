import assert from 'node:assert/strict'
import test from 'node:test'

import { canRecordPracticeCompletion } from '../src/features/practice/usePracticeController.ts'
import { getWorkspacePath } from '../src/features/progress/navigation.ts'
import type { PracticeRecord } from '../src/features/progress/types.ts'

function practiceRecord(overrides: Partial<PracticeRecord> = {}): PracticeRecord {
  return {
    id: 'practice:task-1:seg-1',
    taskId: 'task-1',
    sourceTitle: '演示舞蹈',
    segmentId: 'seg-1',
    segmentTitle: '第一段',
    firstCompletedAt: '2026-07-23T00:00:00.000Z',
    completedAt: '2026-07-23T00:00:00.000Z',
    completionCount: 1,
    lastPlaybackRate: 0.75,
    lastPlayMode: 'segment',
    totalSegmentCount: 4,
    ...overrides,
  }
}

test('growth empty state links directly to the first bundled demo segment', () => {
  assert.equal(getWorkspacePath(undefined, 'seg-1'), '/workspace?segment=seg-1')
})

test('growth continuation preserves task and selects the suggested next segment', () => {
  const record = practiceRecord({
    nextSegment: { id: 'seg-2', title: '第二段', cue: '继续练习' },
  })

  assert.equal(getWorkspacePath(record), '/workspace?task=task-1&segment=seg-2')
})

test('bundled demo continuation does not add a fake task id', () => {
  const record = practiceRecord({
    taskId: 'task-practice-demo',
    nextSegment: { id: 'seg-2', title: '第二段', cue: '继续练习' },
  })

  assert.equal(getWorkspacePath(record), '/workspace?segment=seg-2')
})

test('practice completion is user-controlled instead of progress-gated', () => {
  assert.equal(canRecordPracticeCompletion(false), true)
  assert.equal(canRecordPracticeCompletion(true), false)
})
