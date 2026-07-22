import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createParseResult,
  createParseTask,
  getParseResults,
  getParseTasks,
  retryParseTask,
} from '../src/features/parse/store.ts'
import {
  createParseTaskFormData,
  createParseTaskRequest,
  ParseRepositoryError,
} from '../src/features/parse/repository.ts'
import { parseService } from '../src/features/parse/service.ts'
import type { CreateParseTaskInput, ParseResult, ParseTask } from '../src/features/parse/types.ts'
import { isApiError, isParseResult, isParseTask } from '../src/features/parse/validation.ts'

class MemoryStorage {
  #values = new Map<string, string>()

  getItem(key: string) {
    return this.#values.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.#values.set(key, value)
  }

  removeItem(key: string) {
    this.#values.delete(key)
  }

  clear() {
    this.#values.clear()
  }
}

const storage = new MemoryStorage()
Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: { localStorage: storage },
})

function validTask(): ParseTask {
  const timestamp = '2026-07-22T08:00:00.000Z'
  return {
    id: 'task-contract-1',
    source: { title: '无链接上传视频', originalFilename: 'dance.mp4' },
    status: 'completed',
    progress: 100,
    createdAt: timestamp,
    updatedAt: timestamp,
    completedAt: timestamp,
    resultAvailable: true,
  }
}

function validResult(): ParseResult {
  const timestamp = '2026-07-22T08:00:00.000Z'
  return {
    taskId: 'task-contract-1',
    status: 'completed',
    source: { title: '无风格结果', submittedAt: timestamp },
    summary: {
      durationSec: 8,
      bpm: 120,
      segmentCount: 1,
      beatCount: 1,
      confidenceAverage: 0.9,
      focusAreas: ['手部路径'],
    },
    beats: [{ id: 'beat-1', timeSec: 0, emphasis: 'downbeat', confidence: 0.95 }],
    segments: [{
      id: 'segment-1',
      title: '第 1 段',
      startSec: 0,
      endSec: 8,
      confidence: 0.9,
      energy: 'setup',
      focus: ['手部路径'],
      cue: '先定路径',
    }],
    viewAssets: [{ id: 'source', label: '原视频', kind: 'source', note: '保留原片' }],
    breakdowns: [{
      segmentId: 'segment-1',
      summary: '路径拆解',
      coachCue: '先慢练',
      riskNote: '不要抢拍',
      steps: [{ label: '定位', detail: '确认起始方向' }],
    }],
    pipeline: [{ id: 'breakdown', label: 'Breakdown Agent', status: 'completed', detail: '已完成' }],
    lowConfidenceNotes: [],
    generatedAt: timestamp,
  }
}

test.beforeEach(() => storage.clear())

test('接受共享契约中可选的 inputUrl 和 style', () => {
  assert.equal(isParseTask(validTask()), true)
  assert.equal(isParseResult(validResult()), true)
})

test('拒绝缺少 errorMessage 的失败任务和无效 segmentId', () => {
  const failedTask = { ...validTask(), status: 'failed', resultAvailable: false }
  const invalidResult = {
    ...validResult(),
    breakdowns: [{ ...validResult().breakdowns[0], segmentId: 'missing-segment' }],
  }

  assert.equal(isParseTask(failedTask), false)
  assert.equal(isParseResult(invalidResult), false)
})

test('拒绝 Date.parse 可识别但不符合 ISO 8601 时间戳的字符串', () => {
  const invalidTimestampTask = {
    ...validTask(),
    createdAt: 'Wed, 22 Jul 2026 08:00:00 GMT',
  }

  assert.equal(isParseTask(invalidTimestampTask), false)
})

test('拒绝 ISO 外形正确但不存在的日历日期', () => {
  assert.equal(isParseTask({ ...validTask(), createdAt: '2026-02-29T00:00:00Z' }), false)
  assert.equal(isParseTask({ ...validTask(), createdAt: '2026-04-31T00:00:00Z' }), false)
})

test('只接受共享契约登记的 API 错误码', () => {
  assert.equal(isApiError({ error: { code: 'TASK_NOT_FOUND', message: '任务不存在' } }), true)
  assert.equal(isApiError({ error: { code: 'UNDOCUMENTED_CODE', message: '未登记错误' } }), false)
})

test('损坏的本地存储会安全恢复为空数组', () => {
  storage.setItem('dance-parse-results-v1', '{broken-json')
  storage.setItem('dance-parse-tasks-v1', JSON.stringify([{ unexpected: true }]))

  assert.deepEqual(getParseResults(), [])
  assert.deepEqual(getParseTasks(), [])
})

test('重试创建新任务 ID，不复用原任务 ID', () => {
  const original = createParseTask({
    inputUrl: 'https://www.douyin.com/video/retry-contract-test',
    title: '重试契约测试',
  })
  const retried = retryParseTask(original.id)

  assert.ok(retried)
  assert.notEqual(retried.id, original.id)
  assert.equal(retried.source.inputUrl, original.source.inputUrl)
})

test('mock 文件任务使用 originalFilename，结果不伪造 inputUrl', () => {
  const file = new File(['mock-video'], 'practice-dance.mp4', { type: 'video/mp4' })
  const task = createParseTask({ file, title: '本地舞蹈' })
  const result = createParseResult({ file, title: '本地舞蹈' })

  assert.equal(task.source.originalFilename, 'practice-dance.mp4')
  assert.equal(task.source.inputUrl, undefined)
  assert.equal(result.source.inputUrl, undefined)
  assert.equal(isParseTask(task), true)
  assert.equal(isParseResult(result), true)
})

test('真实 API 创建请求使用 FormData 且不手动设置 Content-Type', () => {
  const file = new File(['mock-video'], 'upload.mp4', { type: 'video/mp4' })
  const fileForm = createParseTaskFormData({ file, title: '上传任务' })
  const urlRequest = createParseTaskRequest({
    inputUrl: 'https://www.douyin.com/video/form-data-test',
    title: '链接任务',
  })

  assert.equal((fileForm.get('file') as File).name, 'upload.mp4')
  assert.equal(fileForm.get('title'), '上传任务')
  assert.ok(urlRequest.body instanceof FormData)
  assert.equal((urlRequest.body as FormData).get('inputUrl'), 'https://www.douyin.com/video/form-data-test')
  assert.equal((urlRequest.body as FormData).get('title'), '链接任务')
  assert.equal(new Headers(urlRequest.headers).has('content-type'), false)
})

test('file 与 inputUrl 必须二选一', () => {
  const file = new File(['mock-video'], 'invalid.mp4', { type: 'video/mp4' })
  const invalidInput = { file, inputUrl: 'https://example.com/video' } as unknown as CreateParseTaskInput

  assert.throws(
    () => createParseTaskFormData(invalidInput),
    (error) => error instanceof ParseRepositoryError && error.code === 'INVALID_INPUT',
  )
})

test('文件任务返回清晰 INVALID_INPUT，链接任务仍可创建新 ID 重试', async () => {
  const fileTask = createParseTask({
    file: new File(['mock-video'], 'retry-file.mp4', { type: 'video/mp4' }),
  })
  assert.throws(
    () => parseService.retryTask(fileTask),
    (error) => error instanceof ParseRepositoryError && error.code === 'INVALID_INPUT',
  )

  const urlTask = createParseTask({ inputUrl: 'https://www.douyin.com/video/retry-url' })
  const retried = await parseService.retryTask(urlTask)
  assert.notEqual(retried.id, urlTask.id)
  assert.equal(retried.source.inputUrl, urlTask.source.inputUrl)
})
