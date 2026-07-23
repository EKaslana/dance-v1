import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createParseResult,
  createParseTask,
  getParseResults,
  getParseTasks,
  isLocalParseResultRevision,
  retryParseTask,
  saveParseResult,
} from '../src/features/parse/store.ts'
import {
  buildParseTaskVideoUrl,
  createParseTaskFormData,
  createParseTaskRequest,
  ParseRepositoryError,
  resolveParseMediaUrl,
} from '../src/features/parse/repository.ts'
import { parseService } from '../src/features/parse/service.ts'
import { getReadableVideoTitle } from '../src/features/parse/presentation.ts'
import { organizeActionBreakdown } from '../src/features/parse/action-description.ts'
import {
  createPracticeResultSignature,
  createViewOptions,
  getDefaultViewIds,
} from '../src/features/practice/usePracticeController.ts'
import type { CreateParseTaskInput, HandPoseData, ParseResult, ParseTask } from '../src/features/parse/types.ts'
import {
  isApiError,
  isHandPoseData,
  isParseResult,
  isParseTask,
} from '../src/features/parse/validation.ts'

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

test('内部上传占位名不会暴露在正式界面', () => {
  assert.equal(getReadableVideoTitle('frontend-p0-upload', 'K-pop Cover', 'result'), '本地上传舞蹈视频')
})

test('接受共享契约中可选的 inputUrl 和 style', () => {
  assert.equal(isParseTask(validTask()), true)
  assert.equal(isParseResult(validResult()), true)
})

test('接受最后一个疑似片尾并保持旧结果兼容', () => {
  const result = validResult()
  const danceSegment = {
    ...result.segments[0],
    id: 'segment-dance',
    endSec: 6,
  }
  const outroSegment = {
    ...result.segments[0],
    id: 'segment-outro',
    title: '疑似片尾',
    startSec: 6,
    segmentType: 'outro' as const,
    includedByDefault: false,
    classificationConfidence: 0.87,
    classificationReason: '动作停止并出现结束画面',
  }
  const outroResult = {
    ...result,
    summary: { ...result.summary, segmentCount: 2 },
    segments: [danceSegment, outroSegment],
    breakdowns: [
      { ...result.breakdowns[0], segmentId: danceSegment.id },
      { ...result.breakdowns[0], segmentId: outroSegment.id },
    ],
  }

  assert.equal(isParseResult(result), true)
  assert.equal(isParseResult(outroResult), true)
  assert.equal(
    isParseResult({
      ...outroResult,
      segments: [danceSegment, { ...outroSegment, includedByDefault: true }],
    }),
    false,
  )
  assert.equal(
    isParseResult({
      ...outroResult,
      segments: [danceSegment, { ...outroSegment, classificationReason: '' }],
    }),
    false,
  )
  assert.equal(
    isParseResult({
      ...outroResult,
      segments: [danceSegment, { ...outroSegment, classificationReason: undefined }],
    }),
    false,
  )
  assert.equal(
    isParseResult({
      ...outroResult,
      segments: [outroSegment, danceSegment],
    }),
    false,
  )
})

test('接受 v1.3 ready 视角资源并拒绝伪造占位视频', () => {
  const readyResult = {
    ...validResult(),
    viewAssets: [{
      id: 'front-ready',
      label: '正面生成视角',
      kind: 'front',
      note: '已生成',
      status: 'ready',
      mediaUrl: '/parse-tasks/task-contract-1/views/front',
      mediaType: 'video/mp4',
      renderMode: 'perspective_skeleton_3d',
    }],
  }
  const fakePlaceholder = {
    ...validResult(),
    viewAssets: [{
      id: 'front-placeholder',
      label: '正面占位',
      kind: 'front',
      note: '尚未生成',
      status: 'placeholder',
      mediaUrl: '/fake.mp4',
    }],
  }

  assert.equal(isParseResult(readyResult), true)
  assert.equal(isParseResult(fakePlaceholder), false)
})

test('接受动作证据、三维骨架和手部资产扩展字段', () => {
  const extendedResult = {
    ...validResult(),
    motionEvidence: {
      coordinateSystem: {
        imageAxes: 'x_right_y_down',
        bodyAxes: 'lateral_right_vertical_up',
        origin: 'mid_hip',
      },
      trajectories: [{
        segmentId: 'segment-1',
        part: 'leftArm',
        startSec: 0,
        endSec: 1,
        direction: 'up',
        magnitude: 0.6,
        peakTimeSec: 0.5,
        confidence: 0.9,
      }],
      orientations: [{ timeSec: 0, facing: 'front', confidence: 0.8, evidence: ['face'] }],
      turns: [],
      limitations: [],
    },
    skeleton3d: {
      dataUrl: '/parse-tasks/task-contract-1/skeleton3d',
      format: 'dance-skeleton-3d-v1',
      jointFormat: 'h36m_17',
      coordinateSystem: 'x_right_y_up_z_forward',
      frameRate: 30,
      frameCount: 240,
      durationSec: 8,
      method: 'temporal_2d_to_3d_lifting',
      confidence: 0.7,
      limitations: [],
    },
    handPose: {
      dataUrl: '/parse-tasks/task-contract-1/hand-pose',
      format: 'dance-hand-pose-v1',
      landmarkFormat: 'hand_21_v1',
      coordinateSystem: 'image_normalized_xy_wrist_relative_z',
      frameRate: 30,
      frameCount: 240,
      detectedFrameCount: 200,
      durationSec: 8,
      method: 'monocular_hand_landmark_detection',
      confidence: 0.82,
      limitations: [],
    },
  }

  assert.equal(isParseResult(extendedResult), true)
  assert.equal(
    isParseResult({
      ...extendedResult,
      handPose: { ...extendedResult.handPose, detectedFrameCount: 241 },
    }),
    false,
  )
})

test('手部数据要求逐帧 21 点且时间单调', () => {
  const landmarkNames = Array.from({ length: 21 }, (_, index) => `point-${index}`)
  const landmarks = landmarkNames.map((name, index) => ({
    name,
    x: index / 21,
    y: index / 21,
    z: 0,
    confidence: 0.9,
  }))
  const handData = {
    schemaVersion: 'dance-hand-pose-v1',
    taskId: 'task-contract-1',
    landmarkFormat: 'hand_21_v1',
    landmarkNames,
    coordinateSystem: 'image_normalized_xy_wrist_relative_z',
    frameRate: 30,
    frameCount: 1,
    durationSec: 1,
    method: 'monocular_hand_landmark_detection',
    frames: [{
      frameIndex: 0,
      timeSec: 0,
      hands: [{ side: 'left', confidence: 0.9, landmarks }],
    }],
    limitations: [],
  }

  assert.equal(isHandPoseData(handData), true)
  assert.equal(
    isHandPoseData({
      ...handData,
      frames: [{ ...handData.frames[0], hands: [{ ...handData.frames[0].hands[0], landmarks: landmarks.slice(1) }] }],
    }),
    false,
  )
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

test('保存修正结果会明确返回是否写入成功', () => {
  const result = validResult()

  assert.equal(saveParseResult(result), true)
  assert.equal(getParseResults()[0]?.taskId, result.taskId)
  assert.equal(saveParseResult({ ...result, status: 'failed' } as unknown as ParseResult), false)
})

test('只把同一后端结果的片段修正版视为有效本地修正', () => {
  const remoteResult = validResult()
  const correctedResult = {
    ...remoteResult,
    summary: { ...remoteResult.summary, segmentCount: 2 },
    segments: [
      { ...remoteResult.segments[0], id: 'segment-1a', endSec: 4 },
      { ...remoteResult.segments[0], id: 'segment-1b', startSec: 4 },
    ],
    breakdowns: [
      { ...remoteResult.breakdowns[0], segmentId: 'segment-1a' },
      { ...remoteResult.breakdowns[0], segmentId: 'segment-1b' },
    ],
  }
  const staleMockResult = {
    ...remoteResult,
    summary: { ...remoteResult.summary, durationSec: 44, segmentCount: 1 },
  }

  assert.equal(isLocalParseResultRevision(correctedResult, remoteResult), true)
  assert.equal(isLocalParseResultRevision(staleMockResult, remoteResult), false)
})

test('同一任务的片段集变化会刷新练习工作室状态签名', () => {
  const originalResult = validResult()
  const revisedResult = {
    ...originalResult,
    summary: { ...originalResult.summary, segmentCount: 2 },
    segments: [
      { ...originalResult.segments[0], id: 'segment-1a', endSec: 4 },
      { ...originalResult.segments[0], id: 'segment-1b', startSec: 4 },
    ],
  }

  assert.notEqual(
    createPracticeResultSignature(originalResult),
    createPracticeResultSignature(revisedResult),
  )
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

test('真实 API 会序列化合法人声区间并拒绝非法时间', () => {
  const file = new File(['mock-video'], 'vocal.mp4', { type: 'video/mp4' })
  const formData = createParseTaskFormData({
    file,
    vocalIntervals: [{ startSec: 1.2, endSec: 2.8, confidence: 0.86 }],
  })

  assert.equal(
    formData.get('vocalIntervals'),
    JSON.stringify([{ startSec: 1.2, endSec: 2.8, confidence: 0.86 }]),
  )
  assert.throws(
    () => createParseTaskFormData({ file, vocalIntervals: [{ startSec: 3, endSec: 2 }] }),
    (error) => error instanceof ParseRepositoryError && error.code === 'INVALID_INPUT',
  )
})

test('真实背面资产不镜像，占位背面不会伪装成可播放视角', () => {
  const source = { id: 'source', label: '原视频', kind: 'source', note: '原片', status: 'ready' } as const
  const readyBack = {
    id: 'back',
    label: '背面透视',
    kind: 'back',
    note: '真实生成',
    status: 'ready',
    mediaUrl: '/views/back',
    mediaType: 'video/mp4',
    renderMode: 'perspective_skeleton_3d',
  } as const
  const options = createViewOptions([source, readyBack])
  const placeholderOptions = createViewOptions([
    source,
    { id: 'back-pending', label: '背面', kind: 'back', note: '未生成', status: 'placeholder' },
  ])

  assert.equal(options.find((option) => option.id === 'back')?.mirrored, false)
  assert.equal(options.some((option) => option.mirrored && option.kind === 'source'), true)
  assert.equal(getDefaultViewIds(options).slotB, 'source:mirror')
  assert.equal(placeholderOptions.some((option) => option.id === 'back-pending'), false)
})

test('动作文字按时间、部位和方向组织真实轨迹证据', () => {
  const result = validResult()
  const segment = result.segments[0]
  const breakdown = organizeActionBreakdown({
    segment,
    baseBreakdown: result.breakdowns[0],
    motionEvidence: {
      coordinateSystem: {
        imageAxes: 'x_right_y_down',
        bodyAxes: 'lateral_right_vertical_up',
        origin: 'mid_hip',
      },
      trajectories: [
        {
          segmentId: segment.id,
          part: 'leftArm',
          startSec: 0.4,
          endSec: 0.9,
          direction: 'up_left',
          magnitude: 0.42,
          peakTimeSec: 0.8,
          confidence: 0.91,
        },
      ],
      orientations: [{ timeSec: 0.6, facing: 'front', confidence: 0.9, evidence: [] }],
      turns: [],
      limitations: [],
    },
  })

  assert.match(breakdown.summary, /0\.4–0\.9 秒/)
  assert.match(breakdown.summary, /舞者左臂向左上方抬开/)
  assert.match(breakdown.summary, /身体主要保持正面/)
  assert.match(breakdown.steps[0].detail, /0\.8 秒附近幅度最大/)
})

test('原始片段优先展示后端返回的完整动作说明', () => {
  const result = validResult()
  const segment = result.segments[0]
  const backendBreakdown = {
    ...result.breakdowns[0],
    summary: '右手先抬到肩膀旁边，再向外打开。',
    coachCue: '先抬手，再打开。',
    steps: [
      { label: '抬右手', detail: '右手抬到肩膀旁边。' },
      { label: '向外打开', detail: '右手从肩膀旁边向右打开。' },
    ],
  }

  const breakdown = organizeActionBreakdown({
    segment,
    baseBreakdown: backendBreakdown,
    motionEvidence: result.motionEvidence,
    preferBaseBreakdown: true,
  })

  assert.equal(breakdown.summary, backendBreakdown.summary)
  assert.equal(breakdown.coachCue, backendBreakdown.coachCue)
  assert.deepEqual(breakdown.steps, backendBreakdown.steps)
})

test('后端动作说明缺失时仍使用本地动作规则兜底', () => {
  const result = validResult()
  const segment = result.segments[0]
  const breakdown = organizeActionBreakdown({
    segment,
    baseBreakdown: { ...result.breakdowns[0], summary: '', steps: [] },
    motionEvidence: result.motionEvidence,
    preferBaseBreakdown: true,
  })

  assert.notEqual(breakdown.summary, '')
  assert.ok(breakdown.steps.length > 0)
})

test('动作文字优先描述手部 21 点推导的手型和手腕路线', () => {
  const result = validResult()
  const segment = result.segments[0]
  const names = [
    'wrist', 'thumb_cmc', 'thumb_mcp', 'thumb_ip', 'thumb_tip',
    'index_mcp', 'index_pip', 'index_dip', 'index_tip',
    'middle_mcp', 'middle_pip', 'middle_dip', 'middle_tip',
    'ring_mcp', 'ring_pip', 'ring_dip', 'ring_tip',
    'pinky_mcp', 'pinky_pip', 'pinky_dip', 'pinky_tip',
  ]
  const openHand = (offsetX: number) => {
    const positions: Record<string, [number, number]> = {
      wrist: [0.5, 0.8],
      thumb_tip: [0.2, 0.55],
      index_mcp: [0.4, 0.62], index_pip: [0.4, 0.42], index_tip: [0.4, 0.2],
      middle_mcp: [0.5, 0.6], middle_pip: [0.5, 0.38], middle_tip: [0.5, 0.15],
      ring_mcp: [0.6, 0.62], ring_pip: [0.6, 0.42], ring_tip: [0.6, 0.2],
      pinky_mcp: [0.7, 0.65], pinky_pip: [0.7, 0.47], pinky_tip: [0.7, 0.27],
    }
    return names.map((name) => {
      const [x, y] = positions[name] ?? [0.5, 0.55]
      return { name, x: x + offsetX, y, z: 0, confidence: 0.95 }
    })
  }
  const handPoseData: HandPoseData = {
    schemaVersion: 'dance-hand-pose-v1',
    taskId: result.taskId,
    landmarkFormat: 'hand_21_v1',
    landmarkNames: names,
    coordinateSystem: 'image_normalized_xy_wrist_relative_z',
    frameRate: 2,
    frameCount: 2,
    durationSec: 1,
    method: 'monocular_hand_landmark_detection',
    limitations: [],
    frames: [0, 1].map((timeSec) => ({
      frameIndex: timeSec,
      timeSec,
      hands: [{ side: 'left', confidence: 0.95, landmarks: openHand(timeSec * 0.2) }],
    })),
  }

  const breakdown = organizeActionBreakdown({
    segment,
    baseBreakdown: result.breakdowns[0],
    motionEvidence: result.motionEvidence,
    handPoseData,
  })

  assert.match(breakdown.summary, /手部重点/)
  assert.match(breakdown.summary, /舞者左手手腕在画面中向右方移动/)
  assert.match(breakdown.summary, /张开手掌/)
  assert.match(breakdown.steps[0].label, /舞者左手动作/)
})

test('视频端点使用配置的 API base 和编码后的 task ID', () => {
  assert.equal(
    buildParseTaskVideoUrl('http://127.0.0.1:8787/', 'task/video id'),
    'http://127.0.0.1:8787/parse-tasks/task%2Fvideo%20id/video',
  )
})

test('视角媒体地址使用 API base，同时保留完整 URL', () => {
  assert.equal(
    resolveParseMediaUrl('http://127.0.0.1:8787/', '/parse-tasks/task-1/views/front'),
    'http://127.0.0.1:8787/parse-tasks/task-1/views/front',
  )
  assert.equal(
    resolveParseMediaUrl('http://127.0.0.1:8787', 'https://cdn.example.com/front.mp4'),
    'https://cdn.example.com/front.mp4',
  )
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
