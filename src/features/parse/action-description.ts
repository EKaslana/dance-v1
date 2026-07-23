import type {
  BodyFacing,
  HandPoseData,
  HandPoseFrame,
  MotionBreakdown,
  MotionDirection,
  MotionEvidence,
  MotionPart,
  MotionTrajectory,
  Segment,
} from './types'

const PART_LABELS: Record<MotionPart, string> = {
  leftArm: '舞者左臂',
  rightArm: '舞者右臂',
  torso: '上半身',
  leftLeg: '舞者左腿',
  rightLeg: '舞者右腿',
}

const DIRECTION_LABELS: Record<MotionDirection, string> = {
  left: '向舞者左侧移动',
  right: '向舞者右侧移动',
  up: '向上抬',
  down: '向下落',
  up_left: '向左上方抬开',
  up_right: '向右上方抬开',
  down_left: '向左下方收',
  down_right: '向右下方收',
  stationary: '保持不动',
  unknown: '方向待确认',
}

const FACING_LABELS: Record<BodyFacing, string> = {
  front: '正面',
  back: '背面',
  left_profile: '左侧身',
  right_profile: '右侧身',
  unknown: '朝向待确认',
}

type OrganizeActionBreakdownOptions = {
  segment: Segment
  sourceSegmentIds?: string[]
  baseBreakdown: MotionBreakdown | null
  motionEvidence?: MotionEvidence
  handPoseData?: HandPoseData | null
  preferBaseBreakdown?: boolean
}

type HandGesture = 'open' | 'fist' | 'point' | 'victory' | 'pinch' | 'partial'

const HAND_GESTURE_LABELS: Record<HandGesture, string> = {
  open: '张开手掌',
  fist: '握拳',
  point: '伸出食指',
  victory: '张开食指和中指',
  pinch: '拇指与食指靠拢',
  partial: '手指局部屈伸',
}

function landmarkDistance(
  left: HandPoseFrame['hands'][number]['landmarks'][number],
  right: HandPoseFrame['hands'][number]['landmarks'][number],
) {
  return Math.hypot(left.x - right.x, left.y - right.y)
}

export function classifyHandGesture(hand: HandPoseFrame['hands'][number]): HandGesture {
  const points = new Map(hand.landmarks.map((landmark) => [landmark.name, landmark]))
  const wrist = points.get('wrist')
  const middleMcp = points.get('middle_mcp')
  if (!wrist || !middleMcp) return 'partial'

  const palmScale = Math.max(landmarkDistance(wrist, middleMcp), 0.01)
  const isExtended = (tipName: string, pipName: string, mcpName: string) => {
    const tip = points.get(tipName)
    const pip = points.get(pipName)
    const mcp = points.get(mcpName)
    if (!tip || !pip || !mcp) return false
    return landmarkDistance(wrist, tip) > landmarkDistance(wrist, pip) * 1.12 &&
      landmarkDistance(wrist, tip) > landmarkDistance(wrist, mcp) * 1.25
  }
  const extended = [
    isExtended('index_tip', 'index_pip', 'index_mcp'),
    isExtended('middle_tip', 'middle_pip', 'middle_mcp'),
    isExtended('ring_tip', 'ring_pip', 'ring_mcp'),
    isExtended('pinky_tip', 'pinky_pip', 'pinky_mcp'),
  ]
  const thumbTip = points.get('thumb_tip')
  const indexTip = points.get('index_tip')

  if (thumbTip && indexTip && landmarkDistance(thumbTip, indexTip) / palmScale < 0.42) return 'pinch'
  if (extended[0] && !extended[1] && !extended[2] && !extended[3]) return 'point'
  if (extended[0] && extended[1] && !extended[2] && !extended[3]) return 'victory'

  const extendedCount = extended.filter(Boolean).length
  if (extendedCount >= 3) return 'open'
  if (extendedCount === 0) return 'fist'
  return 'partial'
}

function describeWristDirection(dx: number, dy: number) {
  const threshold = 0.035
  const horizontal = Math.abs(dx) >= threshold ? (dx > 0 ? '右' : '左') : ''
  const vertical = Math.abs(dy) >= threshold ? (dy > 0 ? '下' : '上') : ''
  if (!horizontal && !vertical) return '位置变化较小'
  return `在画面中向${horizontal}${vertical}方移动`
}

function buildHandActions(handPoseData: HandPoseData | null | undefined, segment: Segment) {
  const frames = (handPoseData?.frames ?? []).filter(
    (frame) => frame.timeSec >= segment.startSec && frame.timeSec <= segment.endSec,
  )

  return (['left', 'right'] as const).flatMap((side) => {
    const samples = frames.flatMap((frame) =>
      frame.hands
        .filter((hand) => hand.side === side && hand.confidence >= 0.6)
        .map((hand) => ({ frame, hand })),
    )
    if (samples.length < 2) return []

    const gestureCounts = new Map<HandGesture, number>()
    for (const sample of samples) {
      const gesture = classifyHandGesture(sample.hand)
      if (gesture === 'partial') continue
      gestureCounts.set(gesture, (gestureCounts.get(gesture) ?? 0) + 1)
    }
    const dominant = [...gestureCounts.entries()].sort((left, right) => right[1] - left[1])[0]
    const gesture = dominant && dominant[1] / samples.length >= 0.34 ? dominant[0] : null
    const first = samples[0]
    const last = samples[samples.length - 1]
    const firstWrist = first.hand.landmarks.find((landmark) => landmark.name === 'wrist')
    const lastWrist = last.hand.landmarks.find((landmark) => landmark.name === 'wrist')
    if (!firstWrist || !lastWrist) return []

    const sideLabel = side === 'left' ? '舞者左手' : '舞者右手'
    const movement = describeWristDirection(lastWrist.x - firstWrist.x, lastWrist.y - firstWrist.y)
    const gestureText = gesture ? `，手型以“${HAND_GESTURE_LABELS[gesture]}”为主` : ''
    return [{
      side,
      label: sideLabel,
      startSec: first.frame.timeSec,
      endSec: last.frame.timeSec,
      detail: `${sideLabel}手腕${movement}${gestureText}`,
    }]
  })
}

function formatTime(value: number) {
  return value.toFixed(1)
}

function describeTrajectory(trajectory: MotionTrajectory) {
  return `${PART_LABELS[trajectory.part]}${DIRECTION_LABELS[trajectory.direction]}`
}

function reliableTrajectories(
  motionEvidence: MotionEvidence | undefined,
  segmentIds: string[],
) {
  return (motionEvidence?.trajectories ?? [])
    .filter(
      (trajectory) =>
        segmentIds.includes(trajectory.segmentId) &&
        trajectory.confidence >= 0.6 &&
        trajectory.magnitude >= 0.08 &&
        trajectory.direction !== 'stationary' &&
        trajectory.direction !== 'unknown',
    )
    .sort((left, right) => left.startSec - right.startSec || right.magnitude - left.magnitude)
    .slice(0, 5)
}

function dominantFacing(motionEvidence: MotionEvidence | undefined, segment: Segment) {
  const counts = new Map<BodyFacing, number>()
  for (const sample of motionEvidence?.orientations ?? []) {
    if (
      sample.timeSec < segment.startSec ||
      sample.timeSec > segment.endSec ||
      sample.confidence < 0.6 ||
      sample.facing === 'unknown'
    ) {
      continue
    }
    counts.set(sample.facing, (counts.get(sample.facing) ?? 0) + 1)
  }

  return [...counts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? null
}

export function organizeActionBreakdown({
  segment,
  sourceSegmentIds = [segment.id],
  baseBreakdown,
  motionEvidence,
  handPoseData,
  preferBaseBreakdown = false,
}: OrganizeActionBreakdownOptions): MotionBreakdown {
  const hasCompleteBaseBreakdown = Boolean(
    baseBreakdown?.summary.trim() &&
    baseBreakdown.coachCue.trim() &&
    baseBreakdown.steps.length > 0 &&
    baseBreakdown.steps.every((step) => step.label.trim() && step.detail.trim()),
  )

  if (preferBaseBreakdown && baseBreakdown && hasCompleteBaseBreakdown) {
    return {
      ...baseBreakdown,
      segmentId: segment.id,
    }
  }

  const trajectories = reliableTrajectories(motionEvidence, sourceSegmentIds)
  const handActions = buildHandActions(handPoseData, segment)
  const facing = dominantFacing(motionEvidence, segment)
  const turn = (motionEvidence?.turns ?? []).find(
    (event) => sourceSegmentIds.includes(event.segmentId) && event.confidence >= 0.6,
  )

  if (trajectories.length === 0 && handActions.length === 0) {
    return {
      segmentId: segment.id,
      summary: `这一段暂时没有达到可靠阈值的方向轨迹，请在 ${formatTime(segment.startSec)}–${formatTime(segment.endSec)} 秒用原视频镜像慢放确认手脚路线。`,
      coachCue: '先看起始定格和结束定格，再以 0.5× 速度补齐中间动作，不根据低置信度数据猜测方向。',
      riskNote: baseBreakdown?.riskNote ?? '当前二维关键点覆盖不足，动作方向需以原视频为准。',
      steps: [
        {
          label: '看起始手脚位置',
          detail: `定格 ${formatTime(segment.startSec)} 秒，先记住双手和重心的起始位置。`,
        },
        {
          label: '镜像慢放跟一遍',
          detail: `在 ${formatTime(segment.startSec)}–${formatTime(segment.endSec)} 秒只跟路线，暂时不追求速度和力度。`,
        },
      ],
    }
  }

  const handSteps = handActions.map((action) => ({
    label: `${action.label}动作`,
    detail: `${formatTime(action.startSec)}–${formatTime(action.endSec)} 秒，${action.detail}。`,
  }))
  const trajectorySteps = trajectories.slice(0, handActions.length > 0 ? 2 : 4).map((trajectory) => ({
    label: describeTrajectory(trajectory),
    detail: `${formatTime(trajectory.startSec)}–${formatTime(trajectory.endSec)} 秒，${describeTrajectory(trajectory)}；${formatTime(trajectory.peakTimeSec)} 秒附近幅度最大。`,
  }))
  const steps = [...handSteps, ...trajectorySteps]

  if (turn) {
    steps.push({
      label: `身体向${turn.direction === 'left' ? '左' : turn.direction === 'right' ? '右' : '侧面'}转`,
      detail: `${formatTime(turn.startSec)}–${formatTime(turn.endSec)} 秒，身体从${FACING_LABELS[turn.fromFacing]}转向${FACING_LABELS[turn.toFacing]}。`,
    })
  }

  const route = trajectories
    .slice(0, 3)
    .map(
      (trajectory) =>
        `${formatTime(trajectory.startSec)}–${formatTime(trajectory.endSec)} 秒${describeTrajectory(trajectory)}`,
    )
    .join('；')
  const facingText = facing ? `身体主要保持${FACING_LABELS[facing]}。` : ''
  const first = trajectories[0]
  const second = trajectories[1]

  if (handActions.length > 0) {
    const handSummary = handActions.map((action) => action.detail).join('；')
    const supportRoute = trajectories.slice(0, 2).map(describeTrajectory).join('，')
    return {
      segmentId: segment.id,
      summary: `手部重点：${handSummary}。${supportRoute ? `同时配合${supportRoute}。` : ''}${facingText}`,
      coachCue: `先只看${handActions.map((action) => action.label).join('和')}的手腕路线与手型，用镜像视频慢放跟一遍；再加入手臂和躯干动作。`,
      riskNote: `手型来自 21 点几何关系估计，快速模糊或遮挡时以原视频为准。${baseBreakdown?.riskNote ?? ''}`,
      steps,
    }
  }

  return {
    segmentId: segment.id,
    summary: `动作路线：${route}。${facingText}`,
    coachCue: `先单练“${describeTrajectory(first)}”，把 ${formatTime(first.peakTimeSec)} 秒附近的最大幅度对准节拍${second ? `，再接“${describeTrajectory(second)}”` : ''}。左右方向均按舞者本人方向描述。`,
    riskNote: baseBreakdown?.riskNote ?? '方向来自单目二维关键点，遮挡或快速动作时请以原视频为准。',
    steps,
  }
}
