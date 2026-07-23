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
  assert.equal(isParseResult(demoPracticeResult), true)
})
