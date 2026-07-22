import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ParseResult } from '../parse/types'
import { savePracticeCompletion } from '../progress/store'
import type { PracticeRecord } from '../progress/types'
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
  onPracticeComplete?: () => void
}

export function PracticeWorkspace({ result, isDemo, onPracticeComplete }: PracticeWorkspaceProps) {
  const navigate = useNavigate()
  const [completionRecord, setCompletionRecord] = useState<PracticeRecord | null>(null)
  const [mobileSlot, setMobileSlot] = useState<'A' | 'B'>('A')
  const [isGuideVisible, setIsGuideVisible] = useState(() => {
    if (typeof window === 'undefined') return true
    return window.localStorage.getItem('dance-h5-guide-dismissed') !== 'true'
  })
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

  const handleSelectSegment = (segmentId: string) => {
    setCompletionRecord(null)
    selectSegment(segmentId)
  }

  const handleCompleteSegment = () => {
    const activeIndex = orderedSegments.findIndex((segment) => segment.id === activeSegment.id)
    const nextSegment = orderedSegments[activeIndex + 1]
    const record = savePracticeCompletion({
      taskId: result.taskId,
      sourceTitle: result.source.title,
      segmentId: activeSegment.id,
      segmentTitle: activeSegment.title,
      lastPlaybackRate: playbackRate,
      lastPlayMode: playMode,
      totalSegmentCount: orderedSegments.length,
      nextSegment: nextSegment
        ? { id: nextSegment.id, title: nextSegment.title, cue: nextSegment.cue }
        : undefined,
    })

    setCompletionRecord(record)
    onPracticeComplete?.()
  }

  const dismissGuide = () => {
    setIsGuideVisible(false)
    window.localStorage.setItem('dance-h5-guide-dismissed', 'true')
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

      {isGuideVisible ? (
        <section className={styles.mobileGuide} aria-label="手机跟练指引">
          <span>先看示范，再慢速跟练，完成后进入下一段。</span>
          <button type="button" onClick={dismissGuide}>知道了</button>
        </section>
      ) : null}

      <div className={styles.mobileSlotSwitch} role="tablist" aria-label="手机示范视角">
        <button
          type="button"
          role="tab"
          aria-selected={mobileSlot === 'A'}
          onClick={() => setMobileSlot('A')}
        >
          示范 A
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileSlot === 'B'}
          onClick={() => setMobileSlot('B')}
        >
          示范 B
        </button>
      </div>

      <div className={styles.workspaceGrid}>
        <SegmentQueue
          segments={orderedSegments}
          activeId={activeSegment.id}
          queuedIds={queuedSegmentIds}
          onSelect={handleSelectSegment}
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
          isMobileActive={mobileSlot === 'A'}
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
          isMobileActive={mobileSlot === 'B'}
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
        canComplete={progressPercent >= 80 && !completionRecord}
        completionRecorded={Boolean(completionRecord)}
        onTogglePlayback={togglePlayback}
        onRestart={restart}
        onCompleteSegment={handleCompleteSegment}
        onPlaybackRateChange={setPlaybackRate}
        onPlayModeChange={setPlayMode}
      />

      {completionRecord ? (
        <section className={styles.completionNotice} role="status" aria-live="polite">
          <div>
            <span className={styles.completionKicker}>Step 7 · 已写入练习记录</span>
            <h3>{completionRecord.segmentTitle}，完成得很稳。</h3>
            <p>
              这是这段的第 {completionRecord.completionCount} 次完成记录。
              {completionRecord.nextSegment
                ? ` 下一步可以继续 ${completionRecord.nextSegment.title}。`
                : ' 已经来到最后一个片段，可以去成长页查看整支进度。'}
            </p>
          </div>
          <button type="button" onClick={() => navigate('/growth')}>查看成长摘要</button>
        </section>
      ) : null}
    </div>
  )
}
