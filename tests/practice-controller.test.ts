import assert from 'node:assert/strict'
import test from 'node:test'

import {
  getInitialPracticeSegmentIds,
  getNextQueuedSegmentId,
} from '../src/features/practice/usePracticeController.ts'
import type { Segment } from '../src/features/parse/types.ts'

const orderedSegmentIds = ['seg-1', 'seg-2', 'seg-3', 'seg-4']

test('continuous playback advances to the next queued segment', () => {
  assert.equal(
    getNextQueuedSegmentId('seg-2', ['seg-2', 'seg-4'], orderedSegmentIds),
    'seg-4',
  )
})

test('continuous playback loops from the last queued segment to the first', () => {
  assert.equal(
    getNextQueuedSegmentId('seg-4', ['seg-2', 'seg-4'], orderedSegmentIds),
    'seg-2',
  )
})

test('continuous playback loops a single queued segment to itself', () => {
  assert.equal(
    getNextQueuedSegmentId('seg-3', ['seg-3'], orderedSegmentIds),
    'seg-3',
  )
})

test('continuous playback ignores unqueued and unknown segment ids', () => {
  assert.equal(
    getNextQueuedSegmentId('seg-1', ['seg-2', 'missing', 'seg-4'], orderedSegmentIds),
    'seg-2',
  )
  assert.equal(getNextQueuedSegmentId('seg-1', [], orderedSegmentIds), null)
})

function segment(id: string, includedByDefault?: boolean): Segment {
  return {
    id,
    title: id,
    startSec: 0,
    endSec: 1,
    confidence: 0.9,
    energy: 'groove',
    focus: [],
    cue: '',
    includedByDefault,
  }
}

test('legacy segments remain included by default', () => {
  assert.deepEqual(getInitialPracticeSegmentIds([segment('seg-1'), segment('seg-2')]), ['seg-1'])
})

test('outro is skipped from the initial practice queue', () => {
  assert.deepEqual(
    getInitialPracticeSegmentIds([
      segment('outro', false),
      segment('dance-1', true),
      segment('dance-2'),
    ]),
    ['dance-1'],
  )
  assert.deepEqual(getInitialPracticeSegmentIds([segment('outro', false)]), [])
})
