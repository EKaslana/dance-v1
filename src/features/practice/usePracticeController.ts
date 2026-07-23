import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { organizeActionBreakdown } from '../parse/action-description'
import type { HandPoseData, MotionBreakdown, ParseResult, Segment, ViewAsset } from '../parse/types'

export type PlaybackMode = 'segment' | 'continuous'

export type PracticeViewOption = {
  id: string
  label: string
  kind: ViewAsset['kind']
  note: string
  asset: ViewAsset
  mirrored: boolean
}

type PracticeSlot = 'A' | 'B'
const DEFAULT_PLAYBACK_RATE = 0.75
const TIMER_INTERVAL_MS = 100

type PracticeControllerOptions = {
  hasMedia: boolean
  handPoseData?: HandPoseData | null
}

export function createPracticeResultSignature(result: ParseResult) {
  const segmentSignature = result.segments
    .map(
      (segment) =>
        `${segment.id}:${segment.startSec}:${segment.endSec}:${segment.segmentType ?? 'dance'}:${
          segment.includedByDefault ?? true
        }`,
    )
    .join('|')
  const viewSignature = result.viewAssets
    .map((asset) => `${asset.id}:${asset.status ?? 'legacy'}:${asset.mediaUrl ?? ''}`)
    .join('|')

  return `${result.taskId}::${result.generatedAt}::${segmentSignature}::${viewSignature}`
}

export function createViewOptions(viewAssets: ViewAsset[]): PracticeViewOption[] {
  const playableAssets = viewAssets.filter((asset) => {
    if (asset.kind === 'source') return asset.status !== 'unavailable'
    return asset.status === 'ready' && Boolean(asset.mediaUrl)
  })
  const options = playableAssets.map((asset) => {
    if (asset.kind === 'back') {
      return {
        id: asset.id,
        label: asset.label,
        kind: asset.kind,
        note: asset.note,
        asset,
        mirrored: false,
      }
    }

    if (asset.kind === 'front') {
      return {
        id: asset.id,
        label: asset.label,
        kind: asset.kind,
        note: asset.note,
        asset,
        mirrored: false,
      }
    }

    return {
      id: asset.id,
      label: asset.label,
      kind: asset.kind,
      note: asset.note,
      asset,
      mirrored: false,
    }
  })
  const sourceAsset = playableAssets.find((asset) => asset.kind === 'source')

  if (!sourceAsset) {
    return options
  }

  return [
    ...options,
    {
      id: `${sourceAsset.id}:mirror`,
      label: '原视频·镜像跟练',
      kind: sourceAsset.kind,
      note: '仅在播放器中水平翻转原视频，不改变原始媒体，也不表示生成了真实背面视角。',
      asset: sourceAsset,
      mirrored: true,
    },
  ]
}

export function getDefaultViewIds(viewOptions: PracticeViewOption[]) {
  const source = viewOptions.find((option) => option.kind === 'source' && !option.mirrored) ?? viewOptions[0]
  const support =
    viewOptions.find((option) => option.kind === 'source' && option.mirrored) ??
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

export function isSegmentIncludedByDefault(segment: Segment) {
  return segment.includedByDefault !== false
}

export function getInitialPracticeSegmentIds(segments: Segment[]) {
  const firstIncludedSegment = segments.find(isSegmentIncludedByDefault)
  return firstIncludedSegment ? [firstIncludedSegment.id] : []
}

export function canRecordPracticeCompletion(completionRecorded: boolean) {
  return !completionRecorded
}

export function getNextQueuedSegmentId(
  activeSegmentId: string,
  queuedSegmentIds: string[],
  orderedSegmentIds: string[],
) {
  const validQueue = orderedSegmentIds.filter((segmentId) => queuedSegmentIds.includes(segmentId))
  if (validQueue.length === 0) return null

  const activeQueueIndex = validQueue.indexOf(activeSegmentId)
  return validQueue[(activeQueueIndex + 1) % validQueue.length] ?? validQueue[0]
}

export function usePracticeController(
  result: ParseResult,
  { hasMedia, handPoseData }: PracticeControllerOptions,
) {
  const orderedSegments = useMemo(() => [...result.segments], [result.segments])
  const viewOptions = useMemo(() => createViewOptions(result.viewAssets), [result.viewAssets])
  const initialViewIds = getDefaultViewIds(viewOptions)
  const initialSegmentIds = getInitialPracticeSegmentIds(orderedSegments)
  const initialSegmentId = initialSegmentIds[0] ?? orderedSegments[0]?.id ?? ''

  const [activeSegmentId, setActiveSegmentId] = useState(initialSegmentId)
  const [queuedSegmentIds, setQueuedSegmentIds] = useState<string[]>(() => initialSegmentIds)
  const [slotAViewId, setSlotAViewId] = useState(initialViewIds.slotA)
  const [slotBViewId, setSlotBViewId] = useState(initialViewIds.slotB)
  const [playbackRate, setPlaybackRateState] = useState(DEFAULT_PLAYBACK_RATE)
  const [playMode, setPlayModeState] = useState<PlaybackMode>('segment')
  const [isPlaying, setIsPlaying] = useState(false)
  const [progressSec, setProgressSec] = useState(0)
  const progressRef = useRef(0)
  const boundaryHandledRef = useRef(false)
  const resultSignature = createPracticeResultSignature(result)
  const previousResultSignatureRef = useRef(resultSignature)

  const activeSegment =
    orderedSegments.find((segment) => segment.id === activeSegmentId) ?? orderedSegments[0] ?? null
  const baseBreakdown: MotionBreakdown | null = activeSegment
    ? result.breakdowns.find((item) => item.segmentId === activeSegment.id) ?? null
    : null
  const breakdown: MotionBreakdown | null = activeSegment
    ? organizeActionBreakdown({
        segment: activeSegment,
        baseBreakdown,
        motionEvidence: result.motionEvidence,
        handPoseData,
        preferBaseBreakdown: true,
      })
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
    if (previousResultSignatureRef.current === resultSignature) {
      return
    }

    previousResultSignatureRef.current = resultSignature
    const nextSegments = [...result.segments]
    const nextViewOptions = createViewOptions(result.viewAssets)
    const nextViewIds = getDefaultViewIds(nextViewOptions)
    const nextQueuedSegmentIds = getInitialPracticeSegmentIds(nextSegments)
    const nextSegmentId = nextQueuedSegmentIds[0] ?? nextSegments[0]?.id ?? ''

    setActiveSegmentId(nextSegmentId)
    setQueuedSegmentIds(nextQueuedSegmentIds)
    setSlotAViewId(nextViewIds.slotA)
    setSlotBViewId(nextViewIds.slotB)
    setPlaybackRateState(DEFAULT_PLAYBACK_RATE)
    setPlayModeState('segment')
    setIsPlaying(false)
    boundaryHandledRef.current = false
    updateProgress(0)
  }, [result, resultSignature, updateProgress])

  const finishCurrentPass = useCallback(() => {
    if (!activeSegment) return

    boundaryHandledRef.current = true
    if (playMode === 'segment') {
      updateProgress(0)
      return
    }

    const nextSegmentId = getNextQueuedSegmentId(
      activeSegment.id,
      queuedSegmentIds,
      orderedSegments.map((segment) => segment.id),
    )

    if (nextSegmentId) {
      setActiveSegmentId(nextSegmentId)
      updateProgress(0)
      return
    }

    updateProgress(segmentDurationSec)
    setIsPlaying(false)
  }, [activeSegment, orderedSegments, playMode, queuedSegmentIds, segmentDurationSec, updateProgress])

  useEffect(() => {
    if (hasMedia || !isPlaying || !activeSegment || segmentDurationSec <= 0) {
      return
    }

    const timer = window.setInterval(() => {
      const nextProgress = progressRef.current + (TIMER_INTERVAL_MS / 1000) * playbackRate

      if (nextProgress < segmentDurationSec) {
        updateProgress(nextProgress)
        return
      }

      finishCurrentPass()
    }, TIMER_INTERVAL_MS)

    return () => window.clearInterval(timer)
  }, [
    activeSegment,
    finishCurrentPass,
    hasMedia,
    isPlaying,
    playbackRate,
    segmentDurationSec,
    updateProgress,
  ])

  const selectSegment = useCallback(
    (segmentId: string) => {
      const targetSegment = orderedSegments.find((segment) => segment.id === segmentId)
      if (!targetSegment) {
        return
      }

      setActiveSegmentId(segmentId)
      if (isSegmentIncludedByDefault(targetSegment)) {
        setQueuedSegmentIds((current) => (current.includes(segmentId) ? current : [...current, segmentId]))
      }
      boundaryHandledRef.current = false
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
        boundaryHandledRef.current = false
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
      boundaryHandledRef.current = false
      updateProgress(0)
    },
    [updateProgress],
  )

  const togglePlayback = useCallback(() => {
    if (!activeSegment || segmentDurationSec <= 0) {
      return
    }

    if (!isPlaying && progressRef.current >= segmentDurationSec) {
      boundaryHandledRef.current = false
      updateProgress(0)
    }

    setIsPlaying((current) => !current)
  }, [activeSegment, isPlaying, segmentDurationSec, updateProgress])

  const restart = useCallback(() => {
    boundaryHandledRef.current = false
    updateProgress(0)
  }, [updateProgress])

  const syncProgressFromMedia = useCallback(
    (mediaTimeSec: number) => {
      if (!activeSegment || !Number.isFinite(mediaTimeSec)) return

      const nextProgress = Math.min(Math.max(mediaTimeSec - activeSegment.startSec, 0), segmentDurationSec)
      if (nextProgress >= segmentDurationSec - 0.04) {
        if (!boundaryHandledRef.current) finishCurrentPass()
        return
      }

      if (nextProgress < segmentDurationSec - 0.2) boundaryHandledRef.current = false
      updateProgress(nextProgress)
    },
    [activeSegment, finishCurrentPass, segmentDurationSec, updateProgress],
  )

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
    selectSegment,
    toggleSegmentQueued,
    setSlotView,
    setPlaybackRate,
    setPlayMode,
    togglePlayback,
    restart,
    syncProgressFromMedia,
  }
}
