import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { DemoFlow } from '../features/demo-flow/DemoFlow'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { organizeActionBreakdown } from '../features/parse/action-description'
import { useHandPoseData } from '../features/parse/useHandPoseData'
import { getReadableVideoTitle } from '../features/parse/presentation'
import { parseRepositoryKind } from '../features/parse/repository'
import { getParseErrorMessage, parseService } from '../features/parse/service'
import { getParseResult, isLocalParseResultRevision, saveParseResult } from '../features/parse/store'
import type { BeatMarker, HandPoseData, MotionBreakdown, ParseResult, Segment } from '../features/parse/types'
import {
  DEMO_TASK_ID,
  DEMO_VIDEO_FILENAME,
  demoPracticeResult,
} from '../features/practice/demoResult'
import { getPracticeRecords } from '../features/progress/store'
import styles from './ResultsPage.module.css'

type CountMode = 'beats' | 'eight-count' | 'phrases'
type BoundarySide = 'start' | 'end'

type EditableSegment = Segment & {
  sourceSegmentIds: string[]
}

function formatSeconds(value: number) {
  const minutes = Math.floor(value / 60)
  const seconds = Math.floor(value % 60)

  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function formatPreciseSeconds(value: number) {
  return `${formatSeconds(value)}.${Math.round((value % 1) * 10)}`
}

function titleSuffix(energy: Segment['energy']) {
  if (energy === 'setup') return '起势'
  if (energy === 'groove') return '律动'
  if (energy === 'accent') return '爆点'
  return '回收'
}

function isOutroSegment(segment: Segment) {
  return segment.segmentType === 'outro'
}

function seedEditableSegments(segments: Segment[]): EditableSegment[] {
  return segments.map((segment, index) => ({
    ...segment,
    title: isOutroSegment(segment) ? '疑似片尾' : `第 ${index + 1} 段 ${titleSuffix(segment.energy)}`,
    sourceSegmentIds: [segment.id],
  }))
}

function normalizeSegments(segments: EditableSegment[]) {
  return [...segments]
    .sort((left, right) => left.startSec - right.startSec)
    .map((segment, index) => ({
      ...segment,
      title: isOutroSegment(segment) ? '疑似片尾' : `第 ${index + 1} 段 ${titleSuffix(segment.energy)}`,
      startSec: Number(segment.startSec.toFixed(1)),
      endSec: Number(segment.endSec.toFixed(1)),
    }))
}

function breakdownsBySegment(breakdowns: MotionBreakdown[], sourceSegmentIds: string[]) {
  return sourceSegmentIds
    .map((segmentId) => breakdowns.find((breakdown) => breakdown.segmentId === segmentId))
    .filter((breakdown): breakdown is MotionBreakdown => Boolean(breakdown))
}

function combineBreakdowns(breakdowns: MotionBreakdown[], segment: EditableSegment) {
  const matched = breakdownsBySegment(breakdowns, segment.sourceSegmentIds)

  if (matched.length === 0) {
    return null
  }

  if (matched.length === 1) {
    return matched[0]
  }

  return {
    segmentId: segment.id,
    summary: `当前片段由 ${matched.length} 个原始片段合并而成，建议先按边界复核，再进入练习工作台。`,
    coachCue: '先确认边界，再决定是否保留合并结果。',
    riskNote: '合并后的片段跨度更长，容易同时丢失重拍和方向变化。',
    steps: [
      {
        label: '边界确认',
        detail: `先检查 ${formatSeconds(segment.startSec)} 到 ${formatSeconds(segment.endSec)} 是否仍属于同一动作意图。`,
      },
      {
        label: '计数复核',
        detail: '观察当前计数方式是否仍然顺手，必要时切换为 8 拍或乐句视图再看一遍。',
      },
      {
        label: '再进入练习',
        detail: '边界稳定后再进入工作台，避免把两个节奏感不同的片段绑在一起训练。',
      },
    ],
  }
}

function readableBreakdown(
  result: ParseResult,
  segment: EditableSegment,
  handPoseData?: HandPoseData | null,
  originalResult: ParseResult = result,
) {
  const originalSegment = segment.sourceSegmentIds.length === 1
    ? originalResult.segments.find((candidate) => candidate.id === segment.sourceSegmentIds[0])
    : null
  const isUnchangedOriginal = Boolean(
    originalSegment &&
    segment.id === originalSegment.id &&
    Math.abs(segment.startSec - originalSegment.startSec) < 0.001 &&
    Math.abs(segment.endSec - originalSegment.endSec) < 0.001,
  )
  const baseBreakdown = isUnchangedOriginal
    ? originalResult.breakdowns.find((breakdown) => breakdown.segmentId === originalSegment?.id) ?? null
    : combineBreakdowns(result.breakdowns, segment)

  return organizeActionBreakdown({
    segment,
    sourceSegmentIds: segment.sourceSegmentIds,
    baseBreakdown,
    motionEvidence: result.motionEvidence,
    handPoseData,
    preferBaseBreakdown: isUnchangedOriginal,
  })
}

function createCorrectedResult(
  result: ParseResult,
  segments: EditableSegment[],
  handPoseData?: HandPoseData | null,
  originalResult: ParseResult = result,
): ParseResult {
  const correctedSegments: Segment[] = segments.map((segment) => ({
    id: segment.id,
    title: segment.title,
    startSec: segment.startSec,
    endSec: segment.endSec,
    confidence: segment.confidence,
    energy: segment.energy,
    focus: segment.focus,
    cue: segment.cue,
    segmentType: segment.segmentType,
    includedByDefault: segment.includedByDefault,
    classificationConfidence: segment.classificationConfidence,
    classificationReason: segment.classificationReason,
  }))
  const correctedBreakdowns: MotionBreakdown[] = segments.map((segment) => {
    const breakdown = readableBreakdown(result, segment, handPoseData, originalResult)

    if (breakdown) {
      return { ...breakdown, segmentId: segment.id }
    }

    return {
      segmentId: segment.id,
      summary: `${segment.title} 已完成边界修正，等待补充动作拆解。`,
      coachCue: segment.cue,
      riskNote: '当前片段由人工修正产生，请在正式练习前复核动作方向与节拍。',
      steps: [
        {
          label: '人工复核',
          detail: '检查修正后的起止边界、动作方向和落拍，再进入连续练习。',
        },
      ],
    }
  })

  return {
    ...result,
    summary: {
      ...result.summary,
      segmentCount: correctedSegments.length,
    },
    segments: correctedSegments,
    breakdowns: correctedBreakdowns,
  }
}

function countModeLabel(countMode: CountMode) {
  if (countMode === 'eight-count') return '8拍'
  if (countMode === 'phrases') return '乐句'
  return '拍点'
}

function countLabelForSegment(segment: EditableSegment, beats: BeatMarker[], countMode: CountMode) {
  const segmentBeats = beats.filter((beat) => beat.timeSec >= segment.startSec && beat.timeSec <= segment.endSec)

  if (countMode === 'eight-count') {
    return `${Math.max(Math.ceil(segmentBeats.length / 8), 1)} x 8拍`
  }

  if (countMode === 'phrases') {
    const phraseCount = segmentBeats.filter((beat) => beat.emphasis === 'phrase').length
    return phraseCount > 0 ? `${phraseCount} 个乐句起点` : '延续上一个乐句'
  }

  return `${Math.max(segmentBeats.length, 1)} 拍`
}

function segmentRange(segment: Segment, durationSec: number) {
  const width = Math.max((segment.endSec - segment.startSec) / durationSec, 0.06) * 100

  return {
    left: `${(segment.startSec / durationSec) * 100}%`,
    width: `${width}%`,
  }
}

function findSegmentForTime<T extends Segment>(segments: T[], timeSec: number): T | null {
  return segments.find((segment) => timeSec >= segment.startSec && timeSec <= segment.endSec) ?? null
}

function findClosestBeat(beats: BeatMarker[], timeSec: number) {
  return beats.reduce<BeatMarker | null>((closest, beat) => {
    if (!closest) {
      return beat
    }

    return Math.abs(beat.timeSec - timeSec) < Math.abs(closest.timeSec - timeSec) ? beat : closest
  }, null)
}

function buildSplitSegments(segment: EditableSegment, splitTime: number, uniqueKey: string) {
  const left: EditableSegment = {
    ...segment,
    id: `${segment.id}-a-${uniqueKey}`,
    endSec: splitTime,
    confidence: Number(Math.max(segment.confidence - 0.02, 0.62).toFixed(2)),
    cue: `${segment.cue} 前半段优先确认起手与落拍。`,
    segmentType: isOutroSegment(segment) ? undefined : segment.segmentType,
    includedByDefault: isOutroSegment(segment) ? undefined : segment.includedByDefault,
    classificationConfidence: isOutroSegment(segment) ? undefined : segment.classificationConfidence,
    classificationReason: isOutroSegment(segment) ? undefined : segment.classificationReason,
  }
  const right: EditableSegment = {
    ...segment,
    id: `${segment.id}-b-${uniqueKey}`,
    startSec: splitTime,
    confidence: Number(Math.max(segment.confidence - 0.01, 0.62).toFixed(2)),
    cue: `${segment.cue} 后半段优先确认收束与过门。`,
  }

  return [left, right]
}

function findFirstSegmentIdAtTime(segments: EditableSegment[], timeSec: number) {
  return findSegmentForTime(segments, timeSec)?.id ?? null
}

export function ResultsPage() {
  const { isDevMode } = useDevMode()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const taskId = searchParams.get('task')
  const isDemoTask = taskId === DEMO_TASK_ID
  const cachedResult = useMemo(
    () => (isDemoTask ? demoPracticeResult : getParseResult(taskId)),
    [isDemoTask, taskId],
  )
  const shouldRefreshFromApi = parseRepositoryKind === 'api' && Boolean(taskId) && !isDemoTask
  const [result, setResult] = useState<ParseResult | null>(shouldRefreshFromApi ? null : cachedResult)
  const handPoseData = useHandPoseData(result)
  const [baseResult, setBaseResult] = useState<ParseResult | null>(shouldRefreshFromApi ? null : cachedResult)
  const [isResultLoading, setIsResultLoading] = useState(Boolean(taskId && (!cachedResult || shouldRefreshFromApi)))
  const [resultError, setResultError] = useState('')
  const [segments, setSegments] = useState<EditableSegment[]>([])
  const [countMode, setCountMode] = useState<CountMode>('beats')
  const [highlightedSegmentId, setHighlightedSegmentId] = useState<string | null>(null)
  const [selectedSegmentIds, setSelectedSegmentIds] = useState<string[]>([])
  const [playheadTime, setPlayheadTime] = useState(0)
  const [sourceVideoError, setSourceVideoError] = useState(false)
  const [sourceVideoVolume, setSourceVideoVolume] = useState(0.7)
  const [isSourceVideoMuted, setIsSourceVideoMuted] = useState(true)
  const [toolMessage, setToolMessage] = useState('已就绪：在左侧播放视频，再用右侧工具修正当前片段。')
  const sourceVideoRef = useRef<HTMLVideoElement>(null)
  const sourceVideoUrl = result
    ? isDemoTask
      ? `${import.meta.env.BASE_URL}demo/${encodeURIComponent(DEMO_VIDEO_FILENAME)}`
      : parseService.getVideoUrl(result.taskId)
    : null

  useEffect(() => {
    setSourceVideoError(false)
  }, [sourceVideoUrl])

  const primarySelectedSegment = useMemo(
    () => segments.find((segment) => segment.id === selectedSegmentIds[0]) ?? segments[0] ?? null,
    [segments, selectedSegmentIds],
  )

  const playbackWindow = useMemo(() => {
    if (!result) {
      return null
    }

    if (!primarySelectedSegment) {
      return {
        start: 0,
        end: Math.max(result.summary.durationSec, 1),
      }
    }

    return {
      start: primarySelectedSegment.startSec,
      end: primarySelectedSegment.endSec,
    }
  }, [primarySelectedSegment, result])
  const playbackStart = playbackWindow?.start ?? 0
  const playbackEnd = playbackWindow?.end ?? 0

  useEffect(() => {
    let isActive = true
    const localResult = isDemoTask ? demoPracticeResult : getParseResult(taskId)

    setResult(shouldRefreshFromApi ? null : localResult)
    setBaseResult(shouldRefreshFromApi ? null : localResult)
    setResultError('')

    if (!taskId || isDemoTask || (localResult && !shouldRefreshFromApi)) {
      setIsResultLoading(false)
      return () => {
        isActive = false
      }
    }

    setIsResultLoading(true)
    void parseService
      .getResult(taskId)
      .then((nextResult) => {
        if (!isActive) return
        setBaseResult(nextResult)
        const displayResult =
          localResult && isLocalParseResultRevision(localResult, nextResult)
            ? localResult
            : nextResult
        saveParseResult(displayResult)
        setResult(displayResult)
      })
      .catch((error) => {
        if (isActive) {
          setResult(null)
          setResultError(getParseErrorMessage(error))
        }
      })
      .finally(() => {
        if (isActive) setIsResultLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [isDemoTask, shouldRefreshFromApi, taskId])

  useEffect(() => {
    if (!result) {
      setSegments([])
      return
    }

    setSegments(seedEditableSegments(result.segments))
    setCountMode('beats')
    setSelectedSegmentIds(result.segments[0]?.id ? [result.segments[0].id] : [])
    setToolMessage('已默认选中第一段，可以直接播放并修正边界。')
  }, [result])

  useEffect(() => {
    setHighlightedSegmentId(null)
    setSourceVideoError(false)
    setSourceVideoVolume(0.7)
    setIsSourceVideoMuted(true)
  }, [taskId])

  useEffect(() => {
    if (!result) {
      return
    }

    setPlayheadTime(playbackStart)
    if (sourceVideoUrl && !sourceVideoError) {
      const video = sourceVideoRef.current
      if (video && Number.isFinite(video.duration)) {
        video.currentTime = playbackStart
      }
      return
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }

    const durationSec = Math.max(playbackEnd - playbackStart, 0.2)
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      const elapsedSec = ((Date.now() - startedAt) / 1000) % durationSec
      setPlayheadTime(playbackStart + elapsedSec)
    }, 80)

    return () => window.clearInterval(timer)
  }, [playbackEnd, playbackStart, result, sourceVideoError, sourceVideoUrl])

  if (!result) {
    return (
      <PageFrame
        hero={
          <PageHero
            eyebrow="Parse Results"
            title={isResultLoading ? '正在读取解析结果' : '还没有可展示的解析结果'}
            description={isResultLoading ? '正在按任务 ID 恢复结果，请稍候。' : '先回到首页输入一个视频链接，生成 ParseResult 后再进入这里查看节拍、片段和动作拆解。'}
            tag={isDevMode ? 'No Result' : undefined}
            asideTitle="先生成，再查看"
            asideText={
              isDevMode
                ? '当前结果页已经绑定真实结构化数据，但需要先有一条本地解析结果作为输入。'
                : '先从首页发起一次解析，系统会在这里展示节拍、片段和动作提示。'
            }
          />
        }
      >
        <div className={styles.layout}>
          <DemoFlow current="result" taskId={taskId} hasResult={false} hasPractice={false} />
          <section className={styles.emptyCard}>
            <h3>{isResultLoading ? '正在恢复任务结果' : isDevMode ? '结果页已准备好接结构化数据' : '结果页会在这里展示你的解析结果'}</h3>
            <p>
              {isResultLoading
                ? '页面正在通过共享契约的结果接口读取数据。'
                : resultError
                  ? resultError
                  : isDevMode
                ? '下一步请从首页发起一次视频解析，我们会把输出写入本地持久化并跳回这里。'
                : '先从首页输入一条视频链接，系统会在这里展示节拍、片段和动作提示。'}
            </p>
            {!isResultLoading ? <Link className={styles.emptyAction} to="/">回首页发起解析</Link> : null}
          </section>
        </div>
      </PageFrame>
    )
  }

  const stableResult = result
  const recommendedSegment = segments[0] ?? null
  const displayTitle = getReadableVideoTitle(
    stableResult.source.title,
    stableResult.summary.style ?? '手势舞',
    'result',
  )
  const timelineRailWidth = Math.max(680, segments.length * 148)
  const beatStep = 60 / stableResult.summary.bpm
  const highlightedSegment = highlightedSegmentId
    ? segments.find((segment) => segment.id === highlightedSegmentId) ?? null
    : null
  const selectedSegment = primarySelectedSegment
  const selectedSegmentIndex = selectedSegment
    ? segments.findIndex((segment) => segment.id === selectedSegment.id)
    : -1
  const playheadSegment = findSegmentForTime(segments, playheadTime)
  const displaySegment = highlightedSegment ?? selectedSegment ?? playheadSegment
  const focusSegment = selectedSegment ?? highlightedSegment ?? playheadSegment
  const previewScopeLabel =
    selectedSegment ? '当前循环范围：主修片段' : '当前循环范围：整支视频'
  const previewScopeDetail =
    !selectedSegment
      ? '这块大预览代表整支视频；底部信息条只是在告诉你当前游标落在哪个片段。'
      : '大预览仍然代表整支视频，但当前游标只会跟随你当前点击选中的主片段。'

  function setHoveredSegment(segmentId: string | null) {
    setHighlightedSegmentId(segmentId)
  }

  function handleApplyCorrections() {
    const correctedResult = createCorrectedResult(stableResult, segments, handPoseData, baseResult ?? stableResult)
    const didSave = saveParseResult(correctedResult)

    if (!didSave) {
      setToolMessage('修正结果未能保存，请检查浏览器存储权限后重试。')
      return
    }

    navigate(`/workspace?task=${encodeURIComponent(correctedResult.taskId)}`)
  }

  function selectSegment(segmentId: string) {
    const target = segments.find((segment) => segment.id === segmentId) ?? null

    setHighlightedSegmentId(segmentId)
    setSelectedSegmentIds([segmentId])

    if (target) {
      setPlayheadTime(target.startSec)
      if (sourceVideoRef.current) {
        sourceVideoRef.current.currentTime = target.startSec
      }
      setToolMessage(`已定位到 ${target.title} 开头，右侧工具已切换到这一段。`)
    }
  }

  function handleSourceVideoLoaded() {
    const video = sourceVideoRef.current
    if (!video) return
    video.volume = sourceVideoVolume
    video.muted = isSourceVideoMuted
    video.currentTime = playbackStart
    void video.play().catch(() => undefined)
  }

  function handleSourceVideoTimeUpdate() {
    const video = sourceVideoRef.current
    if (!video) return

    if (video.currentTime >= playbackEnd) {
      video.currentTime = playbackStart
      if (!video.paused) void video.play().catch(() => undefined)
    }

    setPlayheadTime(video.currentTime)
  }

  function handleSourceVideoVolumeChange(nextVolume: number) {
    const normalizedVolume = Math.min(Math.max(nextVolume, 0), 1)
    const shouldMute = normalizedVolume === 0
    const video = sourceVideoRef.current

    setSourceVideoVolume(normalizedVolume)
    setIsSourceVideoMuted(shouldMute)

    if (video) {
      video.volume = normalizedVolume
      video.muted = shouldMute
    }
  }

  function handleSourceVideoMuteToggle() {
    const nextMuted = !isSourceVideoMuted
    const video = sourceVideoRef.current

    setIsSourceVideoMuted(nextMuted)
    if (video) video.muted = nextMuted
  }

  function syncSourceVideoVolume() {
    const video = sourceVideoRef.current
    if (!video) return

    setIsSourceVideoMuted(video.muted || video.volume === 0)
    if (!video.muted || video.volume === 0) setSourceVideoVolume(video.volume)
  }

  function handleSegmentKeyDown(event: ReactKeyboardEvent<HTMLElement>, segmentId: string) {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return
    }

    event.preventDefault()
    selectSegment(segmentId)
  }

  function updateSegmentBoundary(segmentId: string, side: BoundarySide, nextValue: number, message: string) {
    setSegments((current) => {
      const index = current.findIndex((segment) => segment.id === segmentId)

      if (index === -1) {
        return current
      }

      const minDuration = 0.8
      const next = current.map((segment) => ({ ...segment }))
      const target = next[index]
      const previous = next[index - 1] ?? null
      const following = next[index + 1] ?? null

      const lowerBound =
        side === 'start'
          ? Math.max(previous ? previous.startSec + minDuration : 0, 0)
          : target.startSec + minDuration
      const upperBound =
        side === 'start'
          ? target.endSec - minDuration
          : Math.min(following ? following.endSec - minDuration : stableResult.summary.durationSec, stableResult.summary.durationSec)
      const clamped = Number(Math.min(Math.max(nextValue, lowerBound), upperBound).toFixed(1))

      if (side === 'start') {
        target.startSec = clamped

        if (previous) {
          previous.endSec = clamped
        }
      } else {
        target.endSec = clamped

        if (following) {
          following.startSec = clamped
        }
      }

      return normalizeSegments(next)
    })
    setToolMessage(message)
  }

  function handleBoundaryNudge(side: BoundarySide, direction: -1 | 1) {
    if (!selectedSegment) {
      setToolMessage('先选中一个主修片段，再做开始/结束边界微调。')
      return
    }

    const delta = beatStep * direction
    const targetValue = side === 'start' ? selectedSegment.startSec + delta : selectedSegment.endSec + delta
    const directionLabel = direction < 0 ? '向前' : '向后'
    const sideLabel = side === 'start' ? '开始' : '结束'

    updateSegmentBoundary(
      selectedSegment.id,
      side,
      targetValue,
      `已将 ${selectedSegment.title} 的${sideLabel}边界${directionLabel}微调 1 拍。`,
    )
  }

  function handleBoundaryMicroNudge(side: BoundarySide, direction: -1 | 1) {
    if (!selectedSegment) {
      setToolMessage('先选中一个主修片段，再做精细秒级微调。')
      return
    }

    const delta = 0.1 * direction
    const targetValue = side === 'start' ? selectedSegment.startSec + delta : selectedSegment.endSec + delta
    const directionLabel = direction < 0 ? '向前' : '向后'
    const sideLabel = side === 'start' ? '开始' : '结束'

    updateSegmentBoundary(
      selectedSegment.id,
      side,
      targetValue,
      `已将 ${selectedSegment.title} 的${sideLabel}边界${directionLabel}微调 0.1 秒。`,
    )
  }

  function handleBoundarySnapToPlayhead(side: BoundarySide) {
    if (!selectedSegment) {
      setToolMessage('先选中一个主修片段，再把边界吸附到当前游标。')
      return
    }

    const sideLabel = side === 'start' ? '开始' : '结束'
    updateSegmentBoundary(
      selectedSegment.id,
      side,
      playheadTime,
      `已将 ${selectedSegment.title} 的${sideLabel}边界吸附到当前游标。`,
    )
  }

  function handleBoundaryInput(side: BoundarySide, value: string) {
    if (!selectedSegment) {
      return
    }

    const parsed = Number(value)

    if (Number.isNaN(parsed)) {
      return
    }

    const sideLabel = side === 'start' ? '开始' : '结束'

    updateSegmentBoundary(
      selectedSegment.id,
      side,
      parsed,
      `已直接修改 ${selectedSegment.title} 的${sideLabel}边界为 ${parsed.toFixed(1)} 秒。`,
    )
  }

  function handleSplitSegment() {
    const target = selectedSegment

    if (!target) {
      setToolMessage('先选中一个片段，再决定从当前游标处拆分。')
      return
    }

    const minGap = 0.8
    const splitTime = Number(
      Math.min(Math.max(playheadTime, target.startSec + minGap), target.endSec - minGap).toFixed(1),
    )

    if (splitTime <= target.startSec || splitTime >= target.endSec) {
      setToolMessage('当前游标太靠近片段边界，暂时不适合拆分。')
      return
    }

    setSegments((current) => {
      const next = current.flatMap((segment) =>
        segment.id === target.id ? buildSplitSegments(segment, splitTime, Date.now().toString(36)) : [segment],
      )
      const normalized = normalizeSegments(next)
      const nextActiveId = findFirstSegmentIdAtTime(normalized, splitTime) ?? normalized[0]?.id ?? null

      setSelectedSegmentIds(nextActiveId ? [nextActiveId] : [])
      setHighlightedSegmentId(nextActiveId)
      return normalized
    })
    setToolMessage(`已在 ${formatSeconds(splitTime)} 附近拆分当前片段，你可以继续看节拍和列表是否更顺手。`)
  }

  function handleMergeSegment(direction: -1 | 1) {
    if (!selectedSegment) {
      setToolMessage('先选中一个片段，再与前一段或后一段合并。')
      return
    }

    const selectedIndex = segments.findIndex((segment) => segment.id === selectedSegment.id)
    const neighbor = segments[selectedIndex + direction]

    if (!neighbor) {
      setToolMessage(direction < 0 ? '当前已是第一段，没有前一段可合并。' : '当前已是最后一段，没有后一段可合并。')
      return
    }

    const mergeIds = [selectedSegment.id, neighbor.id]

    setSegments((current) => {
      const ordered = current.filter((segment) => mergeIds.includes(segment.id))
      const mergedIsOutro = ordered.every(isOutroSegment)
      const merged: EditableSegment = {
        ...ordered[0],
        id: `${ordered[0].id}--merged-${Date.now().toString(36)}`,
        startSec: ordered[0].startSec,
        endSec: ordered[1].endSec,
        confidence: Number(((ordered[0].confidence + ordered[1].confidence) / 2).toFixed(2)),
        focus: Array.from(new Set([...ordered[0].focus, ...ordered[1].focus])).slice(0, 4),
        cue: `${ordered[0].cue} 同时保留 ${ordered[1].title} 的重拍与方向变化。`,
        sourceSegmentIds: Array.from(new Set([...ordered[0].sourceSegmentIds, ...ordered[1].sourceSegmentIds])),
        segmentType: mergedIsOutro ? 'outro' : undefined,
        includedByDefault: mergedIsOutro ? false : undefined,
        classificationConfidence: mergedIsOutro ? ordered[0].classificationConfidence : undefined,
        classificationReason: mergedIsOutro ? ordered[0].classificationReason : undefined,
      }

      const next = current.filter((segment) => !mergeIds.includes(segment.id))
      const normalized = normalizeSegments([...next, merged])
      setSelectedSegmentIds([merged.id])
      setHighlightedSegmentId(merged.id)
      return normalized
    })
    setToolMessage(`已与${direction < 0 ? '前一段' : '后一段'}合并，左侧时间轴已同步更新。`)
  }

  function handleSnapToBeat() {
    if (!selectedSegment) {
      setToolMessage('先选中一个主修片段，再把边界吸附到最近拍点。')
      return
    }

    setSegments((current) => {
      if (current.length < 2) {
        return current
      }

      const next = current.map((segment) => ({ ...segment }))

      for (let index = 0; index < next.length - 1; index += 1) {
        const currentSegment = next[index]
        const followingSegment = next[index + 1]
        const nearestBeat = findClosestBeat(stableResult.beats, currentSegment.endSec)
        const minBoundary = currentSegment.startSec + 0.8
        const maxBoundary = followingSegment.endSec - 0.8

        if (!nearestBeat || maxBoundary <= minBoundary) {
          continue
        }

        const snapped = Number(Math.min(Math.max(nearestBeat.timeSec, minBoundary), maxBoundary).toFixed(1))
        currentSegment.endSec = snapped
        followingSegment.startSec = snapped
      }

      return normalizeSegments(next)
    })
    setToolMessage('已把片段边界吸附到最近拍点，适合快速复核 AI 的第一轮切分。')
  }

  function handleResetCorrections() {
    const resetSegments = seedEditableSegments((baseResult ?? stableResult).segments)
    setSegments(resetSegments)
    setCountMode('beats')
    setSelectedSegmentIds(resetSegments[0]?.id ? [resetSegments[0].id] : [])
    setHighlightedSegmentId(resetSegments[0]?.id ?? null)
    setToolMessage('已回到 AI 初始结果，并重新定位到第一段。')
  }

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Parse Results"
          title="解析结果页把视频变成可学习结构"
          description={
            isDevMode
              ? '当前页面已经绑定固定的 ParseResult 结构：视频、片段时间轴、视角资源和动作拆解都来自同一份结果对象。'
              : '这里会把视频拆成节拍、片段、视角资源和动作提示，帮助你从“看视频”切到“按结构练动作”。'
          }
          tag={isDevMode ? 'Schema Locked' : undefined}
          asideTitle={displayTitle}
          asideText={`${stableResult.source.inputUrl ? `来自 ${stableResult.source.inputUrl}` : '来自本地上传视频'}，当前展示 ${segments.length} 个学习片段与 ${stableResult.summary.beatCount} 个拍点。`}
        />
      }
    >
      <div className={styles.layout}>
        <div className={styles.desktopFlow}>
          <DemoFlow
            current="result"
            taskId={stableResult.taskId}
            hasResult
            hasPractice={getPracticeRecords().some((record) => record.taskId === stableResult.taskId)}
          />
        </div>

        <section className={styles.practiceHandoff} aria-labelledby="practice-handoff-title">
          <div>
            <span className={styles.panelKicker}>Start Here</span>
            <h2 id="practice-handoff-title">小白先练{recommendedSegment ? `「${recommendedSegment.title}」` : '第一段'}</h2>
            <p className={styles.handoffCue}>
              {recommendedSegment
                ? `${recommendedSegment.cue} 建议先用 0.75× 慢速和原视频镜像跟练，练稳后再串联下一段。`
                : '当前结果没有可练片段，可以回首页换一条演示视频。'}
            </p>
            <p className={styles.mobileHandoffCue}>先慢速看示范，再完成一段。</p>
          </div>
          {recommendedSegment ? (
            <button className={styles.practiceHandoffAction} type="button" onClick={handleApplyCorrections}>
              应用当前片段并进入练习
            </button>
          ) : (
            <Link className={styles.practiceHandoffAction} to="/">重新选择视频</Link>
          )}
        </section>

        <section className={styles.correctionWorkspace} aria-label="视频与片段修正工作区">
          <section className={styles.previewCard}>
          <div className={styles.previewColumn}>
            <div className={styles.previewMain}>
              <span className={styles.panelKicker}>Source Video</span>
              <h3 className={styles.previewTitle}>{displayTitle}</h3>
              <p className={styles.previewText}>
                输入视频已经被重构为可学习对象：节拍、片段边界、视角资源和动作拆解全部从这条输入派生。
              </p>

              <div className={styles.metaRow}>
                <span>{stableResult.summary.style ?? '舞蹈风格待识别'}</span>
                <span>{stableResult.summary.bpm} BPM</span>
                <span>{formatSeconds(stableResult.summary.durationSec)}</span>
                <span>平均置信度 {Math.round(stableResult.summary.confidenceAverage * 100)}%</span>
              </div>
            </div>

            <div className={styles.previewViewport}>
              <div className={styles.previewStage} data-has-video={Boolean(sourceVideoUrl && !sourceVideoError)}>
                {sourceVideoUrl && !sourceVideoError ? (
                  <video
                    ref={sourceVideoRef}
                    className={styles.sourceVideo}
                    src={sourceVideoUrl}
                    controls
                    muted={isSourceVideoMuted}
                    playsInline
                    autoPlay
                    preload="metadata"
                    onLoadedMetadata={handleSourceVideoLoaded}
                    onCanPlay={() => setSourceVideoError(false)}
                    onTimeUpdate={handleSourceVideoTimeUpdate}
                    onVolumeChange={syncSourceVideoVolume}
                    onError={() => setSourceVideoError(true)}
                  >
                    当前浏览器无法播放该视频。
                  </video>
                ) : (
                  <div className={styles.videoUnavailable} role={sourceVideoError ? 'alert' : 'status'}>
                    <strong>{sourceVideoError ? '原视频暂时无法加载' : '当前任务没有可播放的视频资源'}</strong>
                    <span>{sourceVideoError ? '解析结果仍然保留，可刷新页面或检查媒体服务。' : '结构化结果可以继续查看。'}</span>
                  </div>
                )}
                <div className={styles.previewStageGlow} aria-hidden="true" />
                <div
                  className={styles.previewPlayline}
                  style={{ left: `${(playheadTime / stableResult.summary.durationSec) * 100}%` }}
                  aria-hidden="true"
                />
              </div>

              {sourceVideoUrl && !sourceVideoError ? (
                <div className={styles.videoVolumeBar} aria-label="原视频音量控制">
                  <button
                    className={styles.videoMuteButton}
                    type="button"
                    aria-pressed={isSourceVideoMuted}
                    aria-label={isSourceVideoMuted ? '开启原视频声音' : '将原视频静音'}
                    onClick={handleSourceVideoMuteToggle}
                  >
                    <span aria-hidden="true">{isSourceVideoMuted ? '🔇' : '🔊'}</span>
                    {isSourceVideoMuted ? '开启声音' : '静音'}
                  </button>
                  <label className={styles.videoVolumeControl}>
                    <span>音量</span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={sourceVideoVolume}
                      aria-label="视频音量"
                      onChange={(event) => handleSourceVideoVolumeChange(Number(event.target.value))}
                    />
                    <output>{isSourceVideoMuted ? '静音' : `${Math.round(sourceVideoVolume * 100)}%`}</output>
                  </label>
                </div>
              ) : null}

            </div>
          </div>

          <div className={styles.integratedTimeline}>
            <div className={styles.timelineHeader}>
              <div>
                <span className={styles.panelKicker}>Segment Timeline</span>
                <h3 className={styles.sectionTitle}>片段时间轴</h3>
              </div>
              <div className={styles.timelineContext}>
                <span className={styles.countBadgeActive}>当前计数：{countModeLabel(countMode)}</span>
                <div>
                  <strong>{previewScopeLabel}</strong>
                  <span>{previewScopeDetail}</span>
                </div>
              </div>
            </div>

            <div className={styles.timelineViewport}>
              <div
                className={styles.integratedTimelineRail}
                style={{ minWidth: `${timelineRailWidth}px` }}
                aria-label="可修正的片段时间轴"
              >
                {segments.map((segment) => (
                  <button
                    key={segment.id}
                    type="button"
                    aria-pressed={selectedSegment?.id === segment.id}
                    data-segment-type={segment.segmentType ?? 'dance'}
                    className={`${styles.timelineSegment} ${styles[`segment${segment.energy}`]} ${
                      displaySegment?.id === segment.id ? styles.timelineSegmentActive : ''
                    } ${selectedSegment?.id === segment.id ? styles.timelineSegmentSelected : ''}`}
                    style={segmentRange(segment, stableResult.summary.durationSec)}
                    onClick={() => selectSegment(segment.id)}
                    onMouseEnter={() => setHoveredSegment(segment.id)}
                    onMouseLeave={() => setHoveredSegment(null)}
                    onFocus={() => setHoveredSegment(segment.id)}
                    onBlur={() => setHoveredSegment(null)}
                  >
                    <strong>{segment.title}</strong>
                    {isOutroSegment(segment) ? <em className={styles.timelineOutroBadge}>默认不跟练</em> : null}
                    <span>{formatSeconds(segment.startSec)} - {formatSeconds(segment.endSec)}</span>
                    <small>{countLabelForSegment(segment, stableResult.beats, countMode)}</small>
                  </button>
                ))}
                <span
                  className={styles.timelinePlayhead}
                  style={{ left: `${(playheadTime / stableResult.summary.durationSec) * 100}%` }}
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className={styles.timelineFooter} aria-live="polite">
              <span>{segments.length} 个学习片段</span>
              <strong>
                {focusSegment
                  ? `${focusSegment.title} · ${formatSeconds(focusSegment.startSec)} - ${formatSeconds(
                      focusSegment.endSec,
                    )} · ${countLabelForSegment(focusSegment, stableResult.beats, countMode)}`
                  : '选择一个片段后即可开始修正'}
              </strong>
            </div>
          </div>
          </section>

          <aside className={styles.toolsCard}>
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.panelKicker}>Correction Tools</span>
                <h3 className={styles.sectionTitle}>修正工具栏</h3>
              </div>
            </div>

            <div className={styles.toolsLayout}>
              <div className={styles.toolPair}>
                <div className={`${styles.toolGroup} ${styles.toolGroupPanel}`}>
                  <label className={styles.segmentPicker}>
                    <span className={styles.toolLabel}>当前修正片段</span>
                    <select
                      value={selectedSegment?.id ?? ''}
                      onChange={(event) => selectSegment(event.target.value)}
                      aria-label="选择要修正的片段"
                    >
                      {segments.map((segment) => (
                        <option key={segment.id} value={segment.id}>
                          {segment.title} · {formatSeconds(segment.startSec)} - {formatSeconds(segment.endSec)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {selectedSegment ? (
                    <span className={styles.pickerSummary}>
                      {countLabelForSegment(selectedSegment, stableResult.beats, countMode)} · 置信度{' '}
                      {Math.round(selectedSegment.confidence * 100)}%
                    </span>
                  ) : null}
                </div>

                <div className={`${styles.toolGroup} ${styles.toolGroupPanel}`}>
                  <span className={styles.toolLabel}>计数方式</span>
                  <div className={styles.toggleRow}>
                    {(['beats', 'eight-count', 'phrases'] as CountMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={`${styles.toggleButton} ${countMode === mode ? styles.toggleButtonActive : ''}`}
                        onClick={() => {
                          setCountMode(mode)
                          setToolMessage(`已切换为 ${countModeLabel(mode)} 视图，方便你用不同方式复核当前切分。`)
                        }}
                      >
                        {countModeLabel(mode)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {selectedSegment ? (
                <div className={styles.toolGroup}>
                  <span className={styles.toolLabel}>边界微调</span>
                  <div className={styles.boundaryCard}>
                    <div className={styles.boundaryHeader}>
                      <strong>{selectedSegment.title}</strong>
                      <span className={styles.boundaryMeta}>
                        {formatSeconds(selectedSegment.startSec)} - {formatSeconds(selectedSegment.endSec)} ·{' '}
                        {countLabelForSegment(selectedSegment, stableResult.beats, countMode)}
                      </span>
                    </div>

                    <div className={styles.boundaryGrid}>
                      <div className={styles.boundaryRow}>
                        <span>开始边界</span>
                        <div className={styles.boundaryValueRow}>
                          <span className={styles.boundaryValueLabel}>{formatPreciseSeconds(selectedSegment.startSec)}</span>
                          <input
                            className={styles.boundaryValueInput}
                            type="number"
                            step="0.1"
                            min="0"
                            max={selectedSegment.endSec - 0.8}
                            value={selectedSegment.startSec.toFixed(1)}
                            aria-label={`${selectedSegment.title} 开始边界（秒）`}
                            onChange={(event) => handleBoundaryInput('start', event.target.value)}
                          />
                        </div>
                        <div className={styles.boundaryActions}>
                          <button
                            type="button"
                            className={styles.miniActionButton}
                            onClick={() => handleBoundaryMicroNudge('start', -1)}
                          >
                            -0.1s
                          </button>
                          <button type="button" className={styles.miniActionButton} onClick={() => handleBoundaryNudge('start', -1)}>
                            -1拍
                          </button>
                          <button type="button" className={styles.miniActionButton} onClick={() => handleBoundarySnapToPlayhead('start')}>
                            对齐游标
                          </button>
                          <button type="button" className={styles.miniActionButton} onClick={() => handleBoundaryNudge('start', 1)}>
                            +1拍
                          </button>
                          <button
                            type="button"
                            className={styles.miniActionButton}
                            onClick={() => handleBoundaryMicroNudge('start', 1)}
                          >
                            +0.1s
                          </button>
                        </div>
                      </div>

                      <div className={styles.boundaryRow}>
                        <span>结束边界</span>
                        <div className={styles.boundaryValueRow}>
                          <span className={styles.boundaryValueLabel}>{formatPreciseSeconds(selectedSegment.endSec)}</span>
                          <input
                            className={styles.boundaryValueInput}
                            type="number"
                            step="0.1"
                            min={selectedSegment.startSec + 0.8}
                            max={stableResult.summary.durationSec}
                            value={selectedSegment.endSec.toFixed(1)}
                            aria-label={`${selectedSegment.title} 结束边界（秒）`}
                            onChange={(event) => handleBoundaryInput('end', event.target.value)}
                          />
                        </div>
                        <div className={styles.boundaryActions}>
                          <button
                            type="button"
                            className={styles.miniActionButton}
                            onClick={() => handleBoundaryMicroNudge('end', -1)}
                          >
                            -0.1s
                          </button>
                          <button type="button" className={styles.miniActionButton} onClick={() => handleBoundaryNudge('end', -1)}>
                            -1拍
                          </button>
                          <button type="button" className={styles.miniActionButton} onClick={() => handleBoundarySnapToPlayhead('end')}>
                            对齐游标
                          </button>
                          <button type="button" className={styles.miniActionButton} onClick={() => handleBoundaryNudge('end', 1)}>
                            +1拍
                          </button>
                          <button
                            type="button"
                            className={styles.miniActionButton}
                            onClick={() => handleBoundaryMicroNudge('end', 1)}
                          >
                            +0.1s
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className={styles.toolStatus} role="status" aria-live="polite">
                <strong>当前修正状态</strong>
                <p>{toolMessage}</p>
              </div>

              <div className={`${styles.toolGroup} ${styles.toolGroupPanel}`}>
                <span className={styles.toolLabel}>片段修正</span>
                <div className={styles.actionGrid}>
                  <button type="button" className={styles.actionButton} onClick={handleSplitSegment} disabled={!selectedSegment}>
                    在游标处拆分
                  </button>
                  <button
                    type="button"
                    className={styles.actionButton}
                    onClick={() => handleMergeSegment(-1)}
                    disabled={selectedSegmentIndex <= 0}
                  >
                    与前一段合并
                  </button>
                  <button
                    type="button"
                    className={styles.actionButton}
                    onClick={() => handleMergeSegment(1)}
                    disabled={selectedSegmentIndex < 0 || selectedSegmentIndex >= segments.length - 1}
                  >
                    与后一段合并
                  </button>
                  <button type="button" className={styles.actionButton} onClick={handleSnapToBeat} disabled={!selectedSegment}>
                    吸附到最近拍点
                  </button>
                  <button type="button" className={styles.actionButtonGhost} onClick={handleResetCorrections}>
                    回到 AI 初始结果
                  </button>
                  <button type="button" className={styles.applyCorrectionButton} onClick={handleApplyCorrections}>
                    应用修正并进入练习
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </section>

        <section className={styles.listCard}>
          <div className={styles.sectionHead}>
            <div>
              <span className={styles.panelKicker}>Action Guide</span>
              <h3 className={styles.sectionTitle}>片段列表与动作拆解</h3>
            </div>
            <span className={styles.sectionMeta}>
              按时间顺序标出身体部位和移动方向，可以直接对照原视频复核。
            </span>
          </div>

          <div className={styles.segmentList}>
            {segments.map((segment) => {
              const breakdown = readableBreakdown(stableResult, segment, handPoseData, baseResult ?? stableResult)

              return (
                <article
                  key={segment.id}
                  role="button"
                  aria-pressed={selectedSegmentIds.includes(segment.id)}
                  data-segment-type={segment.segmentType ?? 'dance'}
                  className={`${styles.segmentCard} ${displaySegment?.id === segment.id ? styles.segmentCardActive : ''} ${
                    selectedSegmentIds.includes(segment.id) ? styles.segmentCardSelected : ''
                  }`}
                  tabIndex={0}
                  onClick={() => selectSegment(segment.id)}
                  onMouseEnter={() => setHoveredSegment(segment.id)}
                  onMouseLeave={() => setHoveredSegment(null)}
                  onFocus={() => setHoveredSegment(segment.id)}
                  onBlur={() => setHoveredSegment(null)}
                  onKeyDown={(event) => handleSegmentKeyDown(event, segment.id)}
                >
                  <header className={styles.segmentHeader}>
                    <div>
                      <div className={styles.segmentTitleLine}>
                        <h4>{segment.title}</h4>
                        {isOutroSegment(segment) ? <span className={styles.outroBadge}>疑似片尾</span> : null}
                      </div>
                      <p>
                        {formatSeconds(segment.startSec)} - {formatSeconds(segment.endSec)} · 置信度{' '}
                        {Math.round(segment.confidence * 100)}%
                      </p>
                      <small className={styles.segmentMetaDetail}>
                        {countLabelForSegment(segment, stableResult.beats, countMode)} · 来源 {segment.sourceSegmentIds.length} 段
                      </small>
                    </div>
                    <div className={styles.focusTags}>
                      {segment.focus.map((focus) => (
                        <span key={focus}>{focus}</span>
                      ))}
                    </div>
                  </header>

                  {isOutroSegment(segment) ? (
                    <p className={styles.outroExplanation}>
                      默认不加入舞蹈跟练。判断置信度{' '}
                      {Math.round((segment.classificationConfidence ?? 0) * 100)}%：
                      {segment.classificationReason}
                    </p>
                  ) : null}

                  {breakdown ? (
                    <div className={styles.breakdownGrid}>
                      <section className={styles.breakdownBlock}>
                        <strong>动作摘要</strong>
                        <p>{breakdown.summary}</p>
                      </section>
                      <section className={styles.breakdownBlock}>
                        <strong>练习步骤</strong>
                        <ul>
                          {breakdown.steps.map((step) => (
                            <li key={step.label}>
                              <span>{step.label}</span>
                              <p>{step.detail}</p>
                            </li>
                          ))}
                        </ul>
                      </section>
                      <section className={styles.breakdownBlock}>
                        <strong>教练提示</strong>
                        <p>{breakdown.coachCue}</p>
                      </section>
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>
        </section>

      </div>
    </PageFrame>
  )
}
