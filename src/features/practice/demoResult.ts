import type { ParseResult, ParseTask } from '../parse/types'

export const DEMO_VIDEO_FILENAME = '抖音2026722-760441.mp4'
export const DEMO_TASK_ID = 'task-practice-demo'
export const DEMO_ENTRY_PATH = `/tasks?task=${DEMO_TASK_ID}`

export const demoParseTask: ParseTask = {
  id: DEMO_TASK_ID,
  source: {
    title: '抖音2026722-760441',
    originalFilename: DEMO_VIDEO_FILENAME,
  },
  status: 'completed',
  progress: 100,
  createdAt: '2026-07-22T04:00:00.000Z',
  updatedAt: '2026-07-22T04:00:08.000Z',
  completedAt: '2026-07-22T04:00:08.000Z',
  resultAvailable: true,
}

export const demoPracticeResult: ParseResult = {
  taskId: DEMO_TASK_ID,
  status: 'completed',
  source: {
    title: '抖音2026722-760441',
    submittedAt: '2026-07-22T04:00:00.000Z',
  },
  summary: {
    durationSec: 25.63,
    bpm: 112,
    segmentCount: 4,
    beatCount: 4,
    confidenceAverage: 0.91,
    style: 'Gesture Dance',
    focusAreas: ['左右手路线', '肩线定位', '重拍停顿'],
  },
  beats: [
    { id: 'beat-1', timeSec: 0, emphasis: 'phrase', confidence: 0.97 },
    { id: 'beat-2', timeSec: 6.4, emphasis: 'downbeat', confidence: 0.94 },
    { id: 'beat-3', timeSec: 12.8, emphasis: 'downbeat', confidence: 0.92 },
    { id: 'beat-4', timeSec: 19.2, emphasis: 'downbeat', confidence: 0.93 },
  ],
  segments: [
    {
      id: 'seg-1',
      title: '第 1 段 起手定位',
      startSec: 0,
      endSec: 6.4,
      confidence: 0.96,
      energy: 'setup',
      focus: ['右手起位', '肩线稳定'],
      cue: '先定住肩线，右手在第一个重拍到达眉高。',
    },
    {
      id: 'seg-2',
      title: '第 2 段 左右交换',
      startSec: 6.4,
      endSec: 12.8,
      confidence: 0.93,
      energy: 'groove',
      focus: ['左右手交换', '手肘高度'],
      cue: '先走清左右路线，再加上手腕的弹性。',
    },
    {
      id: 'seg-3',
      title: '第 3 段 胸前绕环',
      startSec: 12.8,
      endSec: 19.2,
      confidence: 0.88,
      energy: 'accent',
      focus: ['手腕绕环', '重拍停顿'],
      cue: '绕环可以慢，但最后一拍一定要停住。',
    },
    {
      id: 'seg-4',
      title: '第 4 段 收势定格',
      startSec: 19.2,
      endSec: 25.63,
      confidence: 0.86,
      energy: 'finish',
      focus: ['手臂回收', '表情定格'],
      cue: '手臂收回不要抢拍，最后留一拍给定格。',
    },
  ],
  viewAssets: [
    {
      id: 'view-source',
      label: '原视频',
      kind: 'source',
      note: '保留原舞者的音乐、动作幅度和完整表现。',
    },
    {
      id: 'view-front',
      label: '正面示范',
      kind: 'front',
      note: '用正面视角核对手臂路线、手肘高度和肩线。',
    },
    {
      id: 'view-back',
      label: '背面跟练',
      kind: 'back',
      note: '与学习者保持同方向，用于降低左右手转换成本。',
    },
  ],
  breakdowns: [
    {
      segmentId: 'seg-1',
      summary: '用一个清晰起手建立方向，先把第一拍做对。',
      coachCue: '右手抬起时手肘不要先掉下去。',
      riskNote: '容易只动手腕，忽略上臂的路线。',
      steps: [
        { label: '预备', detail: '双脚站稳，肩线放松，眼睛看向正前方。' },
        { label: '起手', detail: '右手从胸前向右上方打开，到眉高后停一拍。' },
        { label: '定位', detail: '左手轻扶胸前，不要跟着右手一起飘走。' },
      ],
    },
    {
      segmentId: 'seg-2',
      summary: '两只手分工交换，第一遍只记路线。',
      coachCue: '先右后左，每次交换都经过胸前中点。',
      riskNote: '左右手容易同时移动，造成路线粘在一起。',
      steps: [
        { label: '右手回收', detail: '右手回到胸前中点，左手保持不动。' },
        { label: '左手打开', detail: '左手向外推开，手肘与肩部高度接近。' },
      ],
    },
    {
      segmentId: 'seg-3',
      summary: '手腕在胸前画小圆，强调最后一拍的停顿。',
      coachCue: '圆可以画小，但节拍要完整。',
      riskNote: '手臂带动身体晃动，会让定格看不清。',
      steps: [
        { label: '绕环', detail: '双手在胸前顺时针画圆，肩线保持稳定。' },
        { label: '重拍定格', detail: '圆绕完后手心朝外，在重拍上停住。' },
      ],
    },
    {
      segmentId: 'seg-4',
      summary: '收回手臂并完成最终定格，留出完成感。',
      coachCue: '收势慢半拍，定格保持一拍。',
      riskNote: '动作停了但眼神先离开，会影响完整度。',
      steps: [
        { label: '回收', detail: '双手沿原路线回到身体两侧。' },
        { label: '定格', detail: '重心落稳，眼神保持正前方一拍。' },
      ],
    },
  ],
  pipeline: [
    { id: 'content-intake', label: '视频输入', status: 'completed', detail: '演示视频已就绪。' },
    { id: 'preprocess', label: '预处理', status: 'completed', detail: '基础媒体信息已提取。' },
    { id: 'rhythm', label: '节拍分析', status: 'completed', detail: '节拍标记已完成。' },
    { id: 'pose', label: '姿态分析', status: 'completed', detail: '手势路线已提取。' },
    { id: 'segmentation', label: '片段切分', status: 'completed', detail: '练习片段已建立。' },
    { id: 'breakdown', label: '动作拆解', status: 'completed', detail: '动作提示已生成。' },
    { id: 'view', label: '视角资源', status: 'completed', detail: '多视角资源位已准备。' },
  ],
  lowConfidenceNotes: [],
  generatedAt: '2026-07-22T04:00:08.000Z',
}
