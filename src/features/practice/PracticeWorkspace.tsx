import type { ParseResult } from '../parse/types'
import {
  BreakdownPanel,
  ControlBar,
  SegmentQueue,
  VideoSlot,
} from './practice-workspace-panels'
import { formatTime } from './practice-format'
import { usePracticeController } from './usePracticeController'
import styles from './PracticeWorkspace.module.css'

type PracticeWorkspaceProps = {
  result: ParseResult
  isDemo: boolean
}

export function PracticeWorkspace({ result, isDemo }: PracticeWorkspaceProps) {
  const controller = usePracticeController(result)
  const {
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
  } = controller

  if (!activeSegment || !slotAView || !slotBView) {
    return <div className={styles.emptyState} role="status">当前解析结果缺少可练习片段或视角资源。</div>
  }

  return (
    <div className={styles.workspace}>
      <header className={styles.workspaceHeader}>
        <div>
          <span className={styles.sourceLabel}>{isDemo ? '契约兼容交互演示' : '当前解析结果'}</span>
          <h2>{result.source.title}</h2>
          <p className={styles.sessionStatus} aria-live="polite">
            {isPlaying ? `${playbackRate}× 播放中` : '已暂停'} · {playMode === 'compare' ? `A/B 对照 · 当前 ${comparisonSlot}` : playMode === 'segment' ? '单段循环' : '连续播放'}
          </p>
        </div>
        <dl className={styles.summaryList}>
          <div><dt>BPM</dt><dd>{result.summary.bpm}</dd></div>
          <div><dt>时长</dt><dd>{formatTime(result.summary.durationSec)}</dd></div>
          <div><dt>片段</dt><dd>{result.summary.segmentCount}</dd></div>
        </dl>
      </header>

      <div className={styles.workspaceGrid}>
        <SegmentQueue
          segments={orderedSegments}
          activeId={activeSegment.id}
          queuedIds={queuedSegmentIds}
          onSelect={selectSegment}
          onToggleQueued={toggleSegmentQueued}
        />
        <VideoSlot
          label="02 · Video A"
          slot="A"
          viewOptions={viewOptions}
          activeView={slotAView}
          segment={activeSegment}
          tone="pink"
          isPlaying={isPlaying}
          isComparisonActive={playMode === 'compare' && comparisonSlot === 'A'}
          progressPercent={progressPercent}
          currentTimeSec={currentTimeSec}
          onViewChange={setSlotView}
          onTogglePlayback={togglePlayback}
        />
        <VideoSlot
          label="03 · Video B"
          slot="B"
          viewOptions={viewOptions}
          activeView={slotBView}
          segment={activeSegment}
          tone="blue"
          isPlaying={isPlaying}
          isComparisonActive={playMode === 'compare' && comparisonSlot === 'B'}
          progressPercent={progressPercent}
          currentTimeSec={currentTimeSec}
          onViewChange={setSlotView}
          onTogglePlayback={togglePlayback}
        />
        <BreakdownPanel segment={activeSegment} breakdown={breakdown} guideView={slotBView} />
      </div>

      <ControlBar
        segment={activeSegment}
        isPlaying={isPlaying}
        playbackRate={playbackRate}
        playMode={playMode}
        progressPercent={progressPercent}
        currentTimeSec={currentTimeSec}
        onTogglePlayback={togglePlayback}
        onRestart={restart}
        onPlaybackRateChange={setPlaybackRate}
        onPlayModeChange={setPlayMode}
      />
    </div>
  )
}
