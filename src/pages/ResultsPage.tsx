import { useEffect, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { DemoFlow } from '../features/demo-flow/DemoFlow'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { getReadableVideoTitle } from '../features/parse/presentation'
import { getParseErrorMessage, parseService } from '../features/parse/service'
import { getParseResult, saveParseResult } from '../features/parse/store'
import type { BeatMarker, MotionBreakdown, ParseResult, Segment, ViewAsset } from '../features/parse/types'
import { getPracticeRecords } from '../features/progress/store'
import styles from './ResultsPage.module.css'

type CountMode = 'beats' | 'eight-count' | 'phrases'
type BoundarySide = 'start' | 'end'

type EditableSegment = Segment & {
  sourceSegmentIds: string[]
}

const viewAssetCopy: Record<ViewAsset['kind'], { label: string; benefit: string; note: string }> = {
  source: {
    label: '原视频',
    benefit: '先看完整效果',
    note: '保留原舞者的音乐、节奏和表现力，适合第一次观看和复习整段。',
  },
  front: {
    label: '正面示范',
    benefit: '看清动作细节',
    note: '从正面查看手臂、身体线条和朝向，适合拆解动作和纠正姿态。',
  },
  back: {
    label: '背面跟练',
    benefit: '跟着同方向练',
    note: '按与你相同的左右方向跟跳，适合熟悉路线后进行连续练习。',
  },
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

function seedEditableSegments(segments: Segment[]): EditableSegment[] {
  return segments.map((segment, index) => ({
    ...segment,
    title: `第 ${index + 1} 段 ${titleSuffix(segment.energy)}`,
    sourceSegmentIds: [segment.id],
  }))
}

function normalizeSegments(segments: EditableSegment[]) {
  return [...segments]
    .sort((left, right) => left.startSec - right.startSec)
    .map((segment, index) => ({
      ...segment,
      title: `第 ${index + 1} 段 ${titleSuffix(segment.energy)}`,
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

function createCorrectedResult(result: ParseResult, segments: EditableSegment[]): ParseResult {
  const correctedSegments: Segment[] = segments.map((segment) => ({
    id: segment.id,
    title: segment.title,
    startSec: segment.startSec,
    endSec: segment.endSec,
    confidence: segment.confidence,
    energy: segment.energy,
    focus: segment.focus,
    cue: segment.cue,
  }))
  const correctedBreakdowns: MotionBreakdown[] = segments.map((segment) => {
    const breakdown = combineBreakdowns(result.breakdowns, segment)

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

function emphasisLabel(emphasis: BeatMarker['emphasis']) {
  if (emphasis === 'phrase') return '乐句起点'
  if (emphasis === 'downbeat') return '强拍'
  return '普通拍'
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

function canMergeSegments(segments: EditableSegment[], selectedIds: string[]) {
  if (selectedIds.length !== 2) {
    return false
  }

  const ordered = segments.filter((segment) => selectedIds.includes(segment.id))

  if (ordered.length !== 2) {
    return false
  }

  const firstIndex = segments.findIndex((segment) => segment.id === ordered[0].id)
  const secondIndex = segments.findIndex((segment) => segment.id === ordered[1].id)

  return Math.abs(firstIndex - secondIndex) === 1
}

function findFirstSegmentIdAtTime(segments: EditableSegment[], timeSec: number) {
  return findSegmentForTime(segments, timeSec)?.id ?? null
}

export function ResultsPage() {
  const { isDevMode } = useDevMode()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const taskId = searchParams.get('task')
  const cachedResult = useMemo(() => getParseResult(taskId), [taskId])
  const [result, setResult] = useState<ParseResult | null>(cachedResult)
  const [isResultLoading, setIsResultLoading] = useState(Boolean(taskId && !cachedResult))
  const [resultError, setResultError] = useState('')
  const [segments, setSegments] = useState<EditableSegment[]>([])
  const [countMode, setCountMode] = useState<CountMode>('beats')
  const [hoveredBeatId, setHoveredBeatId] = useState<string | null>(null)
  const [highlightedSegmentId, setHighlightedSegmentId] = useState<string | null>(null)
  const [selectedSegmentIds, setSelectedSegmentIds] = useState<string[]>([])
  const [playheadTime, setPlayheadTime] = useState(0)
  const [toolMessage, setToolMessage] = useState('先选中片段，再决定是拆分、合并还是切换计数方式。')

  const selectedSegments = useMemo(
    () =>
      selectedSegmentIds
        .map((segmentId) => segments.find((segment) => segment.id === segmentId) ?? null)
        .filter((segment): segment is EditableSegment => Boolean(segment)),
    [segments, selectedSegmentIds],
  )
  const primarySelectedSegment = selectedSegments[0] ?? null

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
    const localResult = getParseResult(taskId)

    setResult(localResult)
    setResultError('')

    if (localResult || !taskId) {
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
        saveParseResult(nextResult)
        setResult(nextResult)
      })
      .catch((error) => {
        if (isActive) setResultError(getParseErrorMessage(error))
      })
      .finally(() => {
        if (isActive) setIsResultLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [taskId])

  useEffect(() => {
    if (!result) {
      setSegments([])
      return
    }

    setSegments(seedEditableSegments(result.segments))
    setCountMode('beats')
    setSelectedSegmentIds([])
    setToolMessage('先选中片段，再决定是拆分、合并还是切换计数方式。')
  }, [result])

  useEffect(() => {
    setHoveredBeatId(null)
    setHighlightedSegmentId(null)
  }, [taskId])

  useEffect(() => {
    if (!result) {
      return
    }

    setPlayheadTime(playbackStart)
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
  }, [playbackEnd, playbackStart, result])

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
  const displayTitle = isDevMode
    ? stableResult.source.title
    : getReadableVideoTitle(stableResult.source.title, stableResult.summary.style ?? '手势舞', 'result')
  const beatStep = 60 / stableResult.summary.bpm
  const hoveredBeat = hoveredBeatId ? stableResult.beats.find((beat) => beat.id === hoveredBeatId) ?? null : null
  const playheadBeat = findClosestBeat(stableResult.beats, playheadTime)
  const displayBeat = hoveredBeat ?? playheadBeat
  const highlightedSegment = highlightedSegmentId
    ? segments.find((segment) => segment.id === highlightedSegmentId) ?? null
    : null
  const selectedSegment = primarySelectedSegment
  const playheadSegment = findSegmentForTime(segments, playheadTime)
  const displaySegment = highlightedSegment ?? selectedSegment ?? playheadSegment
  const focusSegment = selectedSegment ?? highlightedSegment ?? playheadSegment
  const tooltipSegment = displayBeat ? findSegmentForTime(segments, displayBeat.timeSec) : null
  const selectedBeatIndex = Math.max(
    stableResult.beats.findIndex((beat) => beat.id === displayBeat?.id),
    0,
  )
  const currentAsset =
    stableResult.viewAssets[playheadTime > stableResult.summary.durationSec / 2 ? 1 : 0] ??
    stableResult.viewAssets[0]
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
    const correctedResult = createCorrectedResult(stableResult, segments)
    saveParseResult(correctedResult)
    navigate(`/workspace?task=${encodeURIComponent(correctedResult.taskId)}`)
  }

  function handleBeatNavigation(index: number) {
    const beat = stableResult.beats[index]

    if (!beat) {
      return
    }

    setHoveredBeatId(beat.id)
    setPlayheadTime(beat.timeSec)
  }

  function selectSegment(segmentId: string) {
    const target = segments.find((segment) => segment.id === segmentId) ?? null

    setHighlightedSegmentId(segmentId)
    setSelectedSegmentIds((current) => {
      const withoutCurrent = current.filter((id) => id !== segmentId)
      return [segmentId, ...withoutCurrent].slice(0, 2)
    })

    if (target) {
      setPlayheadTime(target.startSec)
      setToolMessage(`已定位到 ${target.title} 开头；继续点第二个片段即可准备合并。`)
    }
  }

  function removeSelectedSegment(segmentId: string) {
    setSelectedSegmentIds((current) => {
      const next = current.filter((id) => id !== segmentId)

      if (highlightedSegmentId === segmentId) {
        setHighlightedSegmentId(next[0] ?? null)
      }

      return next
    })
    setToolMessage('已从当前修正队列中移除该片段。')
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

  function handleMergeSegments() {
    if (!canMergeSegments(segments, selectedSegmentIds)) {
      setToolMessage('合并需要先选中两个相邻片段。')
      return
    }

    setSegments((current) => {
      const ordered = current.filter((segment) => selectedSegmentIds.includes(segment.id))
      const merged: EditableSegment = {
        ...ordered[0],
        id: `${ordered[0].id}--merged-${Date.now().toString(36)}`,
        startSec: ordered[0].startSec,
        endSec: ordered[1].endSec,
        confidence: Number(((ordered[0].confidence + ordered[1].confidence) / 2).toFixed(2)),
        focus: Array.from(new Set([...ordered[0].focus, ...ordered[1].focus])).slice(0, 4),
        cue: `${ordered[0].cue} 同时保留 ${ordered[1].title} 的重拍与方向变化。`,
        sourceSegmentIds: Array.from(new Set([...ordered[0].sourceSegmentIds, ...ordered[1].sourceSegmentIds])),
      }

      const next = current.filter((segment) => !selectedSegmentIds.includes(segment.id))
      const normalized = normalizeSegments([...next, merged])
      setSelectedSegmentIds([merged.id])
      setHighlightedSegmentId(merged.id)
      return normalized
    })
    setToolMessage('已合并相邻片段，建议重点检查新的计数方式和动作提示是否还合理。')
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
    setSegments(seedEditableSegments(stableResult.segments))
    setCountMode('beats')
    setSelectedSegmentIds([])
    setHighlightedSegmentId(null)
    setToolMessage('已回到 AI 初始结果，你可以重新选择片段继续修正。')
  }

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Parse Results"
          title="解析结果页把视频变成可学习结构"
          description={
            isDevMode
              ? '当前页面已经绑定固定的 ParseResult 结构：顶部摘要、节拍轨道、片段时间轴、视角资源和动作拆解都来自同一份结果对象。'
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
                ? `${recommendedSegment.cue} 建议先用 0.75× 慢速和背面跟练视角，练稳后再串联下一段。`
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
              <div className={styles.previewStage}>
                <div className={styles.previewStageGlow} aria-hidden="true" />
                <div className={styles.previewScopeBadge}>{previewScopeLabel}</div>
                <div className={styles.previewStageContent}>
                  <div className={styles.previewStageHeader}>
                    <span>{currentAsset?.label ?? '原视频'}</span>
                    <strong>{focusSegment?.title ?? '等待片段定位'}</strong>
                  </div>
                  <small className={styles.previewStageHint}>{previewScopeDetail}</small>
                  <p>
                    {focusSegment
                      ? `${formatSeconds(focusSegment.startSec)} - ${formatSeconds(focusSegment.endSec)} · ${countLabelForSegment(
                          focusSegment,
                          stableResult.beats,
                          countMode,
                        )}`
                      : '游标会循环经过整条视频，帮助你快速看到当前聚焦在哪个片段。'}
                  </p>
                </div>
                <div
                  className={styles.previewPlayline}
                  style={{ left: `${(playheadTime / stableResult.summary.durationSec) * 100}%` }}
                  aria-hidden="true"
                />
              </div>

              <div className={styles.previewCueRow}>
                {segments.map((segment) => (
                  <button
                    key={segment.id}
                    type="button"
                    className={`${styles.previewCueChip} ${
                      focusSegment?.id === segment.id ? styles.previewCueChipActive : ''
                    }`}
                    onClick={() => selectSegment(segment.id)}
                  >
                    <strong>{segment.title}</strong>
                    <span>{countLabelForSegment(segment, stableResult.beats, countMode)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className={styles.previewSidebar}>
            <div className={styles.summaryGrid}>
              <article className={styles.metricCard}>
                <strong>{segments.length}</strong>
                <span>当前片段</span>
              </article>
              <article className={styles.metricCard}>
                <strong>{stableResult.summary.beatCount}</strong>
                <span>节拍节点</span>
              </article>
              <article className={styles.metricCard}>
                <strong>{stableResult.viewAssets.length}</strong>
                <span>跟练视角</span>
              </article>
              <article className={styles.metricCard}>
                <strong>{stableResult.breakdowns.length}</strong>
                <span>动作拆解卡</span>
              </article>
            </div>

            <div className={styles.focusPanel}>
              <span className={styles.panelKicker}>Count Mode</span>
              <div className={styles.countBadgeRow}>
                <span className={styles.countBadgeActive}>当前计数：{countModeLabel(countMode)}</span>
              </div>
              <div className={styles.focusTags}>
                {stableResult.summary.focusAreas.map((focus) => (
                  <span key={focus}>{focus}</span>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className={styles.beatCard}>
          <div className={styles.sectionHead}>
            <div>
              <span className={styles.panelKicker}>Rhythm Track</span>
              <h3 className={styles.sectionTitle}>节拍轨道</h3>
            </div>
            <span className={styles.sectionMeta}>
              {isDevMode ? '强拍与乐句候选已写进统一时间轴' : '节拍会帮助你更容易找到动作该落在哪个拍子上。'}
            </span>
          </div>

          <div className={styles.beatLegend}>
            <span className={styles.legendItem}>
              <span className={`${styles.legendSwatch} ${styles.legendRegular}`} aria-hidden="true" />
              普通拍
            </span>
            <span className={styles.legendItem}>
              <span className={`${styles.legendSwatch} ${styles.legendDownbeat}`} aria-hidden="true" />
              强拍
            </span>
            <span className={styles.legendItem}>
              <span className={`${styles.legendSwatch} ${styles.legendPhrase}`} aria-hidden="true" />
              乐句起点
            </span>
            <span className={styles.legendItem}>
              <span className={`${styles.legendSwatch} ${styles.legendPlayhead}`} aria-hidden="true" />
              当前游标
            </span>
            <span className={styles.legendItem}>当前计数：{countModeLabel(countMode)}</span>
          </div>

          <div className={styles.beatInsightRow}>
            <div className={styles.beatInsightCard}>
              <span>{hoveredBeat ? '悬停拍点' : '当前游标'}</span>
              <strong>{displayBeat ? formatSeconds(displayBeat.timeSec) : '00:00'}</strong>
              <p>{displayBeat ? emphasisLabel(displayBeat.emphasis) : '等待节拍数据'}</p>
            </div>
            <div className={styles.beatInsightCard}>
              <span>{highlightedSegment ? '高亮片段' : selectedSegment ? '已选片段' : '当前片段'}</span>
              <strong>{displaySegment?.title ?? '片段切换中'}</strong>
              <p>
                {displaySegment
                  ? `${formatSeconds(displaySegment.startSec)} - ${formatSeconds(displaySegment.endSec)} · ${countLabelForSegment(
                      displaySegment,
                      stableResult.beats,
                      countMode,
                    )}`
                  : '游标会循环示意当前节奏落在哪个学习片段里。'}
              </p>
            </div>
          </div>

          <div className={styles.beatTrackShell}>
            <div className={styles.beatTrack}>
              {displaySegment ? (
                <div
                  className={styles.segmentWindow}
                  style={segmentRange(displaySegment, stableResult.summary.durationSec)}
                  aria-hidden="true"
                >
                  <span className={styles.segmentWindowLabel}>{displaySegment.title}</span>
                </div>
              ) : null}

              <div
                className={styles.playhead}
                style={{ left: `${(playheadTime / stableResult.summary.durationSec) * 100}%` }}
                aria-hidden="true"
              >
                <span className={styles.playheadDot} />
              </div>

              {stableResult.beats.map((beat) => {
                const beatSegment = findSegmentForTime(segments, beat.timeSec)
                const isInDisplaySegment = displaySegment ? beatSegment?.id === displaySegment.id : false
                const isHovered = hoveredBeatId === beat.id

                return (
                  <span
                    key={beat.id}
                    className={`${styles.beatMark} ${
                      beat.emphasis === 'phrase'
                        ? styles.beatPhrase
                        : beat.emphasis === 'downbeat'
                          ? styles.beatDownbeat
                          : styles.beatRegular
                    } ${displaySegment ? (isInDisplaySegment ? styles.beatRelated : styles.beatDimmed) : ''} ${
                      isHovered ? styles.beatActive : ''
                    }`}
                    style={{ left: `${(beat.timeSec / stableResult.summary.durationSec) * 100}%` }}
                    title={`${formatSeconds(beat.timeSec)} · ${emphasisLabel(beat.emphasis)}`}
                    onMouseEnter={() => setHoveredBeatId(beat.id)}
                    onMouseLeave={() => setHoveredBeatId(null)}
                    aria-hidden="true"
                  />
                )
              })}

              {hoveredBeat ? (
                <div
                  className={styles.beatTooltip}
                  style={{ left: `${(hoveredBeat.timeSec / stableResult.summary.durationSec) * 100}%` }}
                  role="status"
                >
                  <strong>{formatSeconds(hoveredBeat.timeSec)}</strong>
                  <span>{emphasisLabel(hoveredBeat.emphasis)}</span>
                  <small>{tooltipSegment?.title ?? '当前不在片段范围内'}</small>
                </div>
              ) : null}
            </div>

            {stableResult.beats.length > 0 ? (
              <label className={styles.beatNavigator}>
                <span>键盘节拍游标</span>
                <input
                  type="range"
                  min="0"
                  max={Math.max(stableResult.beats.length - 1, 0)}
                  step="1"
                  value={selectedBeatIndex}
                  onChange={(event) => handleBeatNavigation(Number(event.target.value))}
                />
                <output>
                  {displayBeat ? `${formatSeconds(displayBeat.timeSec)} · ${emphasisLabel(displayBeat.emphasis)}` : '暂无拍点'}
                </output>
              </label>
            ) : null}

            <div className={styles.trackFooter}>
              <span>游标会循环扫过全段，帮助你理解动作该落在什么拍点和哪一段。</span>
              <span>悬停拍点或悬停下方片段卡片时，轨道会同步高亮对应区间。</span>
            </div>
          </div>
        </section>

        <section className={styles.splitRow}>
          <section className={styles.timelineCard}>
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.panelKicker}>Segment Timeline</span>
                <h3 className={styles.sectionTitle}>片段时间轴</h3>
              </div>
              <span className={styles.sectionMeta}>
                {isDevMode ? '段落边界与时长均来自同一份 Segment 数组' : '整段视频会被拆成更容易逐段练习的学习片段。'}
              </span>
            </div>

            <div className={styles.segmentRail}>
              {segments.map((segment) => (
                <button
                  key={segment.id}
                  type="button"
                  aria-pressed={selectedSegmentIds.includes(segment.id)}
                  className={`${styles.segmentBlock} ${styles[`segment${segment.energy}`]} ${
                    displaySegment?.id === segment.id ? styles.segmentBlockActive : ''
                  } ${selectedSegmentIds.includes(segment.id) ? styles.segmentBlockSelected : ''}`}
                  onClick={() => selectSegment(segment.id)}
                  onMouseEnter={() => setHoveredSegment(segment.id)}
                  onMouseLeave={() => setHoveredSegment(null)}
                  onFocus={() => setHoveredSegment(segment.id)}
                  onBlur={() => setHoveredSegment(null)}
                >
                  <span
                    className={`${styles.segmentCheck} ${
                      selectedSegmentIds.includes(segment.id) ? styles.segmentCheckActive : ''
                    }`}
                    aria-hidden="true"
                  >
                    <span className={styles.segmentCheckBox} aria-hidden="true">
                      {selectedSegmentIds.includes(segment.id) ? '✓' : ''}
                    </span>
                  </span>
                  <div className={styles.segmentRowMain}>
                    <strong>{segment.title}</strong>
                    <span className={styles.segmentRowRange}>
                      {formatSeconds(segment.startSec)} - {formatSeconds(segment.endSec)}
                    </span>
                  </div>
                  <small>{countLabelForSegment(segment, stableResult.beats, countMode)}</small>
                </button>
              ))}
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
                  <span className={styles.toolLabel}>已选片段</span>
                  {selectedSegments.length > 0 ? (
                    <div className={styles.selectedSegmentList}>
                      {selectedSegments.map((segment, index) => (
                        <div key={segment.id} className={styles.selectedSegmentItem}>
                          <button type="button" className={styles.selectedSegmentMain} onClick={() => selectSegment(segment.id)}>
                            <strong>{index === 0 ? `主修 ${segment.title}` : `候选 ${segment.title}`}</strong>
                            <span>
                              {formatSeconds(segment.startSec)} - {formatSeconds(segment.endSec)} ·{' '}
                              {countLabelForSegment(segment, stableResult.beats, countMode)}
                            </span>
                          </button>
                          <button
                            type="button"
                            className={styles.selectedSegmentRemove}
                            onClick={() => removeSelectedSegment(segment.id)}
                            aria-label={`移除 ${segment.title}`}
                          >
                            移除
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className={styles.emptyHint}>点击时间轴或片段卡片，先选中一个片段开始修正。</div>
                  )}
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

              <div className={`${styles.toolPair} ${styles.correctionNotePair}`}>
                <div className={`${styles.toolGroup} ${styles.toolGroupPanel}`}>
                  <span className={styles.toolLabel}>片段修正</span>
                  <div className={styles.actionGrid}>
                    <button type="button" className={styles.actionButton} onClick={handleSplitSegment} disabled={!selectedSegment}>
                      拆分当前片段
                    </button>
                    <button
                      type="button"
                      className={styles.actionButton}
                      onClick={handleMergeSegments}
                      disabled={!canMergeSegments(segments, selectedSegmentIds)}
                    >
                      合并已选片段
                    </button>
                    <button type="button" className={styles.actionButton} onClick={handleSnapToBeat} disabled={!selectedSegment}>
                      吸附到最近拍点
                    </button>
                    <button type="button" className={styles.actionButtonGhost} onClick={handleResetCorrections}>
                      回到 AI 初始结果
                    </button>
                  </div>
                </div>

                <div className={`${styles.toolGroup} ${styles.toolGroupPanel}`}>
                  <span className={styles.toolLabel}>低置信度提示</span>
                  <div className={styles.noteList}>
                    {stableResult.lowConfidenceNotes.length === 0 ? (
                      <div className={styles.noteItem}>当前片段置信度整体稳定，可直接进入练习工作台。</div>
                    ) : (
                      stableResult.lowConfidenceNotes.map((note) => (
                        <div key={note} className={styles.noteItem}>
                          {note}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </section>

        <section className={styles.assetsCard}>
          <div className={styles.sectionHead}>
            <div>
              <span className={styles.panelKicker}>Practice Views</span>
              <h3 className={styles.sectionTitle}>选择跟练视角</h3>
            </div>
            <span className={styles.sectionMeta}>
              先看原动作，再用正面拆解细节，最后切到背面视角跟跳。
            </span>
          </div>

          <div className={styles.assetGrid}>
            {stableResult.viewAssets.map((asset) => {
              const copy = viewAssetCopy[asset.kind]

              return (
                <article key={asset.id} className={styles.assetCard}>
                  <strong>{copy.label}</strong>
                  <span>{copy.benefit}</span>
                  <p>{copy.note}</p>
                </article>
              )
            })}
          </div>
        </section>

        <section className={styles.listCard}>
          <div className={styles.sectionHead}>
            <div>
              <span className={styles.panelKicker}>Breakdown Cards</span>
              <h3 className={styles.sectionTitle}>片段列表与动作拆解</h3>
            </div>
            <span className={styles.sectionMeta}>
              {isDevMode ? '后续工作台可直接复用当前 breakdown 结构' : '每个片段都会配上动作提示，帮助你知道这一段应该怎么练。'}
            </span>
          </div>

          <div className={styles.segmentList}>
            {segments.map((segment) => {
              const breakdown = combineBreakdowns(stableResult.breakdowns, segment)

              return (
                <article
                  key={segment.id}
                  role="button"
                  aria-pressed={selectedSegmentIds.includes(segment.id)}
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
                      <h4>{segment.title}</h4>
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

                  <p className={styles.segmentCue}>{segment.cue}</p>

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
                        <strong>风险提醒</strong>
                        <p>{breakdown.riskNote}</p>
                      </section>
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>
        </section>

        <section className={styles.pipelineCard}>
          <div className={styles.sectionHead}>
            <div>
              <span className={styles.panelKicker}>{isDevMode ? 'Pipeline' : 'How It Was Parsed'}</span>
              <h3 className={styles.sectionTitle}>{isDevMode ? '生成链路' : '解析过程'}</h3>
            </div>
            <span className={styles.sectionMeta}>
              {isDevMode ? '这里预留给后续接真实模型或外部仓库' : '这里会告诉你系统是怎样一步步把视频拆成可学习结果的。'}
            </span>
          </div>

          <div className={styles.pipelineList}>
            {stableResult.pipeline.map((stage) => (
              <article key={stage.id} className={styles.pipelineItem}>
                <div className={styles.pipelineStatus} />
                <div>
                  <strong>{stage.label}</strong>
                  <p>{stage.detail}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </PageFrame>
  )
}
