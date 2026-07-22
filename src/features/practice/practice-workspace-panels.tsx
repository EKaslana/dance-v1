import type { MotionBreakdown, Segment } from '../parse/types'
import { formatTime } from './practice-format'
import type { PlaybackMode, PracticeViewOption } from './usePracticeController'
import styles from './PracticeWorkspace.module.css'

type DirectionGuide = {
  direction: string
  leftHand: string
  rightHand: string
}

function getDirectionGuide(view: PracticeViewOption): DirectionGuide {
  if (view.mirrored) {
    return {
      direction: '镜像同侧：按自己的方向直接跟',
      leftHand: '画面左侧 = 你的左手',
      rightHand: '画面右侧 = 你的右手',
    }
  }

  if (view.kind === 'back') {
    return {
      direction: '背面同向：左右与本人一致',
      leftHand: '画面左 = 你的左手',
      rightHand: '画面右 = 你的右手',
    }
  }

  if (view.kind === 'front') {
    return {
      direction: '正面面对：左右需要反向理解',
      leftHand: '画面右 = 你的左手',
      rightHand: '画面左 = 你的右手',
    }
  }

  return {
    direction: '原片方向：先看路线，再换算到自己',
    leftHand: '先确认示范者左手',
    rightHand: '再换算本人方向',
  }
}

type SegmentQueueProps = {
  segments: Segment[]
  activeId: string
  queuedIds: string[]
  onSelect: (segmentId: string) => void
  onToggleQueued: (segmentId: string) => void
}

export function SegmentQueue({
  segments,
  activeId,
  queuedIds,
  onSelect,
  onToggleQueued,
}: SegmentQueueProps) {
  return (
    <aside className={`${styles.panel} ${styles.segmentPanel}`} aria-labelledby="segment-queue-title">
      <header className={styles.panelHeader}>
        <div>
          <span className={styles.kicker}>01 · Segment Queue</span>
          <h3 id="segment-queue-title">练习片段队列</h3>
        </div>
        <span className={styles.count}>{queuedIds.length}/{segments.length} 段</span>
      </header>

      <p className={styles.panelLead}>点击片段立即切换；勾选项会按解析顺序进入连续播放。</p>
      <ol className={styles.segmentList}>
        {segments.map((segment, index) => {
          const isActive = segment.id === activeId
          const isQueued = queuedIds.includes(segment.id)

          return (
            <li key={segment.id} className={styles.segmentItem} data-active={isActive}>
              <div className={styles.segmentLabel}>
                <label className={styles.queueToggle} title={isQueued ? '从连续播放移除' : '加入连续播放'}>
                  <input
                    type="checkbox"
                    checked={isQueued}
                    onChange={() => onToggleQueued(segment.id)}
                    aria-label={`${isQueued ? '移除' : '加入'}连续播放：${segment.title}`}
                  />
                </label>
                <button
                  type="button"
                  className={styles.segmentSelect}
                  onClick={() => onSelect(segment.id)}
                  aria-pressed={isActive}
                >
                  <span className={styles.segmentIndex}>{String(index + 1).padStart(2, '0')}</span>
                  <span className={styles.segmentCopy}>
                    <strong>{segment.title}</strong>
                    <small>{formatTime(segment.startSec)} – {formatTime(segment.endSec)}</small>
                    <em>解析置信度 {Math.round(segment.confidence * 100)}%</em>
                  </span>
                </button>
              </div>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}

type VideoSlotProps = {
  label: string
  slot: 'A' | 'B'
  viewOptions: PracticeViewOption[]
  activeView: PracticeViewOption
  segment: Segment
  tone: 'pink' | 'blue'
  isPlaying: boolean
  isComparisonActive: boolean
  isMobileActive: boolean
  progressPercent: number
  currentTimeSec: number
  onViewChange: (slot: 'A' | 'B', viewId: string) => void
  onTogglePlayback: () => void
}

export function VideoSlot({
  label,
  slot,
  viewOptions,
  activeView,
  segment,
  tone,
  isPlaying,
  isComparisonActive,
  isMobileActive,
  progressPercent,
  currentTimeSec,
  onViewChange,
  onTogglePlayback,
}: VideoSlotProps) {
  const guide = getDirectionGuide(activeView)

  return (
    <section
      className={`${styles.panel} ${styles.videoPanel}`}
      data-tone={tone}
      data-comparison-active={isComparisonActive}
      data-mobile-active={isMobileActive}
      aria-labelledby={`video-${tone}-title`}
    >
      <header className={styles.panelHeader}>
        <div>
          <span className={styles.kicker}>{label}</span>
          <h3 id={`video-${tone}-title`}>{activeView.label}</h3>
        </div>
        <span className={styles.liveDot}>{isComparisonActive ? '当前示范' : '同步'}</span>
      </header>

      <div className={styles.modeTabs} role="group" aria-label={`${label}视角`}>
        {viewOptions.map((view) => (
          <button
            key={view.id}
            type="button"
            aria-pressed={view.id === activeView.id}
            onClick={() => onViewChange(slot, view.id)}
          >
            {view.label}
          </button>
        ))}
      </div>

      <div className={styles.videoStage} data-mirrored={activeView.mirrored} data-playing={isPlaying}>
        <div className={styles.stageGrid} aria-hidden="true" />
        <div className={styles.figure} aria-hidden="true">
          <span className={styles.figureHead} />
          <span className={styles.figureBody} />
          <span className={styles.figureArmLeft} />
          <span className={styles.figureArmRight} />
        </div>
        <span className={styles.slotBadge}>{slot} · {activeView.mirrored ? 'Mirror' : activeView.kind}</span>
        <span className={styles.directionBadge}>{guide.direction}</span>
        <button
          type="button"
          className={styles.playButton}
          onClick={onTogglePlayback}
          aria-label={isPlaying ? `暂停${label}` : `播放${label}`}
        >
          <span aria-hidden="true">{isPlaying ? 'Ⅱ' : '▶'}</span>
        </button>
        <progress className={styles.stageProgress} max="100" value={progressPercent} aria-label={`${label}播放进度`} />
        <div className={styles.videoCaption} aria-live="polite">
          <strong>{segment.title}</strong>
          <span>{formatTime(currentTimeSec)} / {formatTime(segment.endSec)}</span>
        </div>
      </div>

      <p className={styles.assetNote}>{activeView.note}</p>
    </section>
  )
}

type BreakdownPanelProps = {
  segment: Segment
  breakdown: MotionBreakdown | null
  guideView: PracticeViewOption
}

export function BreakdownPanel({ segment, breakdown, guideView }: BreakdownPanelProps) {
  const guide = getDirectionGuide(guideView)
  const steps = breakdown?.steps ?? []

  return (
    <aside className={`${styles.panel} ${styles.breakdownPanel}`} aria-labelledby="breakdown-title">
      <header className={styles.panelHeader}>
        <div>
          <span className={styles.kicker}>04 · Motion Guide</span>
          <h3 id="breakdown-title">动作拆解</h3>
        </div>
        <span className={styles.confidence}>{Math.round(segment.confidence * 100)}%</span>
      </header>

      <div className={styles.mobileBreakdown}>
        <p className={styles.breakdownSummary}>{breakdown?.summary ?? segment.cue}</p>
        <ol className={styles.mobileStepList}>
          {steps.slice(0, 3).map((step, index) => (
            <li key={`mobile-${step.label}-${index}`}>
              <span>{index + 1}</span>
              <strong>{step.label}</strong>
            </li>
          ))}
        </ol>
        <div className={styles.coachCue}>
          <span>口令</span>
          <strong>{breakdown?.coachCue ?? segment.cue}</strong>
        </div>
        <details className={styles.detailToggle}>
          <summary>展开详情</summary>
          <div className={styles.handHint} aria-label="左右手和方向提示">
            <div><span>左手</span><strong>{guide.leftHand}</strong></div>
            <div><span>右手</span><strong>{guide.rightHand}</strong></div>
            <div><span>方向</span><strong>{guide.direction}</strong></div>
          </div>
          <div className={styles.riskNote}>
            <span aria-hidden="true">!</span>
            <p><strong>常见错误</strong>{breakdown?.riskNote ?? '第一遍先跟路线，不要追求速度。'}</p>
          </div>
        </details>
      </div>

      <div className={styles.desktopBreakdown}>
        <div className={styles.handHint} aria-label="左右手和方向提示">
          <div><span>左手</span><strong>{guide.leftHand}</strong></div>
          <div><span>右手</span><strong>{guide.rightHand}</strong></div>
          <div><span>当前方向</span><strong>{guide.direction}</strong></div>
        </div>
        <p className={styles.breakdownSummary}>{breakdown?.summary ?? segment.cue}</p>

        <ol className={styles.stepList}>
          {steps.map((step, index) => (
            <li key={`${step.label}-${index}`}>
              <span>{index + 1}</span>
              <div>
                <strong>{step.label}</strong>
                <p>{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className={styles.coachCue}>
          <span>教练口令</span>
          <strong>{breakdown?.coachCue ?? segment.cue}</strong>
        </div>
        <div className={styles.riskNote}>
          <span aria-hidden="true">!</span>
          <p><strong>常见错误</strong>{breakdown?.riskNote ?? '第一遍先跟路线，不要追求速度。'}</p>
        </div>
      </div>
    </aside>
  )
}

type ControlBarProps = {
  segment: Segment
  isPlaying: boolean
  playbackRate: number
  playMode: PlaybackMode
  progressPercent: number
  currentTimeSec: number
  canComplete: boolean
  completionRecorded: boolean
  onTogglePlayback: () => void
  onRestart: () => void
  onCompleteSegment: () => void
  onPlaybackRateChange: (rate: number) => void
  onPlayModeChange: (mode: PlaybackMode) => void
}

const playbackModes: { id: PlaybackMode; label: string }[] = [
  { id: 'compare', label: 'A/B 对照循环' },
  { id: 'segment', label: '单段循环' },
  { id: 'continuous', label: '连续播放' },
]

export function ControlBar({
  segment,
  isPlaying,
  playbackRate,
  playMode,
  progressPercent,
  currentTimeSec,
  canComplete,
  completionRecorded,
  onTogglePlayback,
  onRestart,
  onCompleteSegment,
  onPlaybackRateChange,
  onPlayModeChange,
}: ControlBarProps) {
  return (
    <section className={styles.controlBar} aria-label="练习控制条">
      <div className={styles.nowPracticing} aria-live="polite">
        <span>当前练习</span>
        <strong>{segment.title}</strong>
      </div>
      <div className={styles.transportGroup}>
        <button type="button" className={styles.primaryControl} onClick={onTogglePlayback}>
          {isPlaying ? '暂停' : '播放'}
        </button>
        <button type="button" className={styles.restartControl} onClick={onRestart} aria-label="从片段开头重新播放">↺</button>
        <button
          type="button"
          className={styles.completeControl}
          onClick={onCompleteSegment}
          disabled={!canComplete}
          title={!canComplete && !completionRecorded ? '至少练到本段 80% 后再记录完成' : undefined}
        >
          {completionRecorded ? '已完成' : '完成本段'}
        </button>
      </div>
      <div className={styles.progressWrap}>
        <progress className={styles.progressTrack} max="100" value={progressPercent} aria-label="当前片段播放进度" />
        <span className={styles.progressTime}>{formatTime(currentTimeSec)} / {formatTime(segment.endSec)}</span>
      </div>
      <div className={styles.controlOptions}>
        <div className={styles.controlGroup} role="group" aria-label="播放速度">
          <span className={styles.groupLabel}>速度</span>
          {[0.5, 0.75, 1].map((rate) => (
            <button key={rate} type="button" aria-pressed={playbackRate === rate} onClick={() => onPlaybackRateChange(rate)}>
              {rate}×
            </button>
          ))}
        </div>
        <div className={styles.controlGroup} role="group" aria-label="播放模式">
          <span className={styles.groupLabel}>模式</span>
          {playbackModes.map((mode) => (
            <button key={mode.id} type="button" aria-pressed={playMode === mode.id} onClick={() => onPlayModeChange(mode.id)}>
              {mode.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
