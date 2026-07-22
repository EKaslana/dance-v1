import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MotionBreakdown, ParseResult, Segment, ViewAsset } from '../parse/types'

export type PlaybackMode = 'compare' | 'segment' | 'continuous'

export type PracticeViewOption = {
  id: string
  label: string
  kind: ViewAsset['kind']
  note: string
  asset: ViewAsset
  mirrored: boolean
}

type PracticeSlot = 'A' | 'B'
type ComparisonSlot = PracticeSlot

const DEFAULT_PLAYBACK_RATE = 0.75
const TIMER_INTERVAL_MS = 100

function createViewOptions(viewAssets: ViewAsset[]): PracticeViewOption[] {
  const options = viewAssets.map((asset) => ({
    id: asset.id,
    label: asset.label,
    kind: asset.kind,
    note: asset.note,
    asset,
    mirrored: false,
  }))
  const sourceAsset = viewAssets.find((asset) => asset.kind === 'source')

  if (!sourceAsset) {
    return options
  }

  return [
    ...options,
    {
      id: `${sourceAsset.id}:mirror`,
      label: `${sourceAsset.label}·镜像`,
      kind: sourceAsset.kind,
      note: '仅镜像翻转前端展示，不改变原始视角资源。',
      asset: sourceAsset,
      mirrored: true,
    },
  ]
}

function getDefaultViewIds(viewOptions: PracticeViewOption[]) {
  const source = viewOptions.find((option) => option.kind === 'source' && !option.mirrored) ?? viewOptions[0]
  const support =
    viewOptions.find((option) => option.kind === 'back') ??
    viewOptions.find((option) => option.kind === 'front') ??
    viewOptions.find((option) => option.id !== source?.id) ??
    source

  return {
    slotA: source?.id ?? '',
    slotB: support?.id ?? '',
  }
}

function getSegmentDuration(segment: Segment | null) {
  return segment ? Math.max(segment.endSec - segment.startSec, 0) : 0
}

export function usePracticeController(result: ParseResult) {
  const orderedSegments = useMemo(() => [...result.segments], [result.segments])
  const viewOptions = useMemo(() => createViewOptions(result.viewAssets), [result.viewAssets])
  const initialViewIds = getDefaultViewIds(viewOptions)
  const initialSegmentId = orderedSegments[0]?.id ?? ''

  const [activeSegmentId, setActiveSegmentId] = useState(initialSegmentId)
  const [queuedSegmentIds, setQueuedSegmentIds] = useState<string[]>(() =>
    initialSegmentId ? [initialSegmentId] : [],
  )
  const [slotAViewId, setSlotAViewId] = useState(initialViewIds.slotA)
  const [slotBViewId, setSlotBViewId] = useState(initialViewIds.slotB)
  const [playbackRate, setPlaybackRateState] = useState(DEFAULT_PLAYBACK_RATE)
  const [playMode, setPlayModeState] = useState<PlaybackMode>('compare')
  const [isPlaying, setIsPlaying] = useState(false)
  const [progressSec, setProgressSec] = useState(0)
  const [comparisonSlot, setComparisonSlot] = useState<ComparisonSlot>('A')
  const progressRef = useRef(0)
  const previousTaskIdRef = useRef(result.taskId)

  const activeSegment =
    orderedSegments.find((segment) => segment.id === activeSegmentId) ?? orderedSegments[0] ?? null
  const breakdown: MotionBreakdown | null = activeSegment
    ? result.breakdowns.find((item) => item.segmentId === activeSegment.id) ?? null
    : null
  const segmentDurationSec = getSegmentDuration(activeSegment)

  const slotAView = viewOptions.find((option) => option.id === slotAViewId) ?? viewOptions[0] ?? null
  const slotBView =
    viewOptions.find((option) => option.id === slotBViewId) ??
    viewOptions.find((option) => option.id !== slotAView?.id) ??
    slotAView

  const updateProgress = useCallback((nextProgressSec: number) => {
    progressRef.current = nextProgressSec
    setProgressSec(nextProgressSec)
  }, [])

  useEffect(() => {
    if (previousTaskIdRef.current === result.taskId) {
      return
    }

    previousTaskIdRef.current = result.taskId
    const nextSegments = [...result.segments]
    const nextViewOptions = createViewOptions(result.viewAssets)
    const nextViewIds = getDefaultViewIds(nextViewOptions)
    const nextSegmentId = nextSegments[0]?.id ?? ''

    setActiveSegmentId(nextSegmentId)
    setQueuedSegmentIds(nextSegmentId ? [nextSegmentId] : [])
    setSlotAViewId(nextViewIds.slotA)
    setSlotBViewId(nextViewIds.slotB)
    setPlaybackRateState(DEFAULT_PLAYBACK_RATE)
    setPlayModeState('compare')
    setIsPlaying(false)
    setComparisonSlot('A')
    updateProgress(0)
  }, [result, updateProgress])

  useEffect(() => {
    if (!isPlaying || !activeSegment || segmentDurationSec <= 0) {
      return
    }

    const timer = window.setInterval(() => {
      const nextProgress = progressRef.current + (TIMER_INTERVAL_MS / 1000) * playbackRate

      if (nextProgress < segmentDurationSec) {
        updateProgress(nextProgress)
        return
      }

      if (playMode === 'segment') {
        updateProgress(0)
        return
      }

      if (playMode === 'compare') {
        setComparisonSlot((current) => (current === 'A' ? 'B' : 'A'))
        updateProgress(0)
        return
      }

      const activeQueueIndex = queuedSegmentIds.indexOf(activeSegment.id)
      const nextSegmentId = queuedSegmentIds[activeQueueIndex + 1]

      if (nextSegmentId && orderedSegments.some((segment) => segment.id === nextSegmentId)) {
        setActiveSegmentId(nextSegmentId)
        setComparisonSlot('A')
        updateProgress(0)
        return
      }

      updateProgress(segmentDurationSec)
      setIsPlaying(false)
    }, TIMER_INTERVAL_MS)

    return () => window.clearInterval(timer)
  }, [
    activeSegment,
    isPlaying,
    orderedSegments,
    playbackRate,
    playMode,
    queuedSegmentIds,
    segmentDurationSec,
    updateProgress,
  ])

  const selectSegment = useCallback(
    (segmentId: string) => {
      if (!orderedSegments.some((segment) => segment.id === segmentId)) {
        return
      }

      setActiveSegmentId(segmentId)
      setQueuedSegmentIds((current) => (current.includes(segmentId) ? current : [...current, segmentId]))
      setComparisonSlot('A')
      updateProgress(0)
    },
    [orderedSegments, updateProgress],
  )

  const toggleSegmentQueued = useCallback(
    (segmentId: string) => {
      if (!orderedSegments.some((segment) => segment.id === segmentId)) {
        return
      }

      const isQueued = queuedSegmentIds.includes(segmentId)

      if (isQueued && queuedSegmentIds.length === 1) {
        return
      }

      const changedQueue = isQueued
        ? queuedSegmentIds.filter((queuedId) => queuedId !== segmentId)
        : [...queuedSegmentIds, segmentId]
      const nextQueue = orderedSegments
        .filter((segment) => changedQueue.includes(segment.id))
        .map((segment) => segment.id)

      setQueuedSegmentIds(nextQueue)

      if (isQueued && activeSegment?.id === segmentId) {
        setActiveSegmentId(nextQueue[0] ?? '')
        setComparisonSlot('A')
        updateProgress(0)
      }
    },
    [activeSegment?.id, orderedSegments, queuedSegmentIds, updateProgress],
  )

  const setSlotView = useCallback(
    (slot: PracticeSlot, viewId: string) => {
      if (!viewOptions.some((option) => option.id === viewId)) {
        return
      }

      if (slot === 'A') {
        setSlotAViewId(viewId)
        return
      }

      setSlotBViewId(viewId)
    },
    [viewOptions],
  )

  const setPlaybackRate = useCallback((rate: number) => {
    if (!Number.isFinite(rate) || rate <= 0) {
      return
    }

    setPlaybackRateState(rate)
  }, [])

  const setPlayMode = useCallback(
    (mode: PlaybackMode) => {
      setPlayModeState(mode)
      setComparisonSlot('A')
      updateProgress(0)
    },
    [updateProgress],
  )

  const togglePlayback = useCallback(() => {
    if (!activeSegment || segmentDurationSec <= 0) {
      return
    }

    if (!isPlaying && progressRef.current >= segmentDurationSec) {
      updateProgress(0)
    }

    setIsPlaying((current) => !current)
  }, [activeSegment, isPlaying, segmentDurationSec, updateProgress])

  const restart = useCallback(() => {
    setComparisonSlot('A')
    updateProgress(0)
  }, [updateProgress])

  const boundedProgressSec = Math.min(Math.max(progressSec, 0), segmentDurationSec)
  const progressPercent = segmentDurationSec > 0 ? (boundedProgressSec / segmentDurationSec) * 100 : 0
  const currentTimeSec = activeSegment ? activeSegment.startSec + boundedProgressSec : 0

  return {
    orderedSegments,
    activeSegment,
    breakdown,
    queuedSegmentIds,
    viewOptions,
    slotAView,
    slotBView,
    playbackRate,
    playMode,
    isPlaying,
    progressSec: boundedProgressSec,
    progressPercent,
    currentTimeSec,
    comparisonSlot,
    selectSegment,
    toggleSegmentQueued,
    setSlotView,
    setPlaybackRate,
    setPlayMode,
    togglePlayback,
    restart,
  }
}
