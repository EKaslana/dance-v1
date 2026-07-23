import assert from 'node:assert/strict'
import { access, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  DEMO_ENTRY_PATH,
  DEMO_TASK_ID,
  DEMO_VIDEO_FILENAME,
  demoParseTask,
  demoPracticeResult,
} from '../src/features/practice/demoResult.ts'
import { isSegmentIncludedByDefault } from '../src/features/practice/usePracticeController.ts'
import { isParseResult } from '../src/features/parse/validation.ts'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('首页完整演示打开共用真实视频的固定任务链路', async () => {
  const homePageSource = await readFile(path.join(projectRoot, 'src/pages/HomePage.tsx'), 'utf8')

  assert.equal(DEMO_ENTRY_PATH, '/tasks?task=task-practice-demo')
  assert.match(homePageSource, /navigate\(DEMO_ENTRY_PATH\)/)
  assert.doesNotMatch(homePageSource, /isMockRepository\s*\?\s*\(\s*<button[^>]*>[\s\S]*?一键开始完整演示/)
  assert.doesNotMatch(homePageSource, /beginner-hand-dance-demo/)
  assert.doesNotMatch(homePageSource, /小白手势舞·第一支/)
})

test('固定演示使用仓库内置真实视频和契约有效的演示数据', async () => {
  const videoPath = path.join(projectRoot, 'public/demo', DEMO_VIDEO_FILENAME)

  await access(videoPath)
  const videoStat = await stat(videoPath)

  assert.equal(DEMO_VIDEO_FILENAME, '抖音2026722-760441.mp4')
  assert.ok(videoStat.size > 1_000_000)
  assert.equal(DEMO_TASK_ID, 'task-practice-demo')
  assert.equal(demoParseTask.id, DEMO_TASK_ID)
  assert.equal(demoParseTask.resultAvailable, true)
  assert.equal(demoPracticeResult.taskId, DEMO_TASK_ID)
  assert.equal(demoPracticeResult.source.title, '抖音2026722-760441')
  assert.equal(demoPracticeResult.summary.bpm, 129)
  assert.equal(demoPracticeResult.summary.segmentCount, 6)
  assert.equal(demoPracticeResult.summary.beatCount, 51)
  assert.equal(demoPracticeResult.beats.length, 51)
  assert.equal(demoPracticeResult.segments.length, 6)
  assert.equal(demoPracticeResult.breakdowns.length, 6)

  const outro = demoPracticeResult.segments.at(-1)
  assert.ok(outro)
  assert.equal(demoPracticeResult.segments.at(-2)?.endSec, 22.62)
  assert.equal(outro.startSec, 22.62)
  assert.equal(outro.endSec, 25.63)
  assert.equal(outro.segmentType, 'outro')
  assert.equal(outro.includedByDefault, false)
  assert.equal(isSegmentIncludedByDefault(outro), false)
  assert.equal(outro.classificationConfidence, 0.94)
  assert.ok(outro.classificationReason)
  assert.equal(demoPracticeResult.breakdowns.at(-1)?.segmentId, outro.id)
  assert.equal(isParseResult(demoPracticeResult), true)
})
