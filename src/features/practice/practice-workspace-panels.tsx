import { useEffect, useRef, useState } from 'react'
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

      <p className={styles.panelLead}>点击片段立即切换；勾选项会按解析顺序循环播放。</p>
      <ol className={styles.segmentList}>
        {segments.map((segment, index) => {
          const isActive = segment.id === activeId
          const isQueued = queuedIds.includes(segment.id)
          const isOutro = segment.segmentType === 'outro'

          return (
            <li
              key={segment.id}
              className={styles.segmentItem}
              data-active={isActive}
              data-segment-type={segment.segmentType ?? 'dance'}
            >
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
                    <span className={styles.segmentTitleLine}>
                      <strong>{segment.title}</strong>
                      {isOutro ? <span className={styles.outroBadge}>疑似片尾</span> : null}
                    </span>
                    <small>{formatTime(segment.startSec)} – {formatTime(segment.endSec)}</small>
                    {isOutro && !isQueued ? (
                      <small className={styles.outroQueueHint}>默认不加入连续播放</small>
                    ) : null}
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
  isMaster: boolean
  isMobileActive: boolean
  progressPercent: number
  currentTimeSec: number
  mediaUrl: string | null
  playbackRate: number
  shouldPlay: boolean
  isMuted: boolean
  volume: number
  onViewChange: (slot: 'A' | 'B', viewId: string) => void
  onTogglePlayback: () => void
  onMasterTimeUpdate: (timeSec: number) => void
}

export function VideoSlot({
  label,
  slot,
  viewOptions,
  activeView,
  segment,
  tone,
  isPlaying,
  isMaster,
  isMobileActive,
  progressPercent,
  currentTimeSec,
  mediaUrl,
  playbackRate,
  shouldPlay,
  isMuted,
  volume,
  onViewChange,
  onTogglePlayback,
  onMasterTimeUpdate,
}: VideoSlotProps) {
  const guide = getDirectionGuide(activeView)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [mediaError, setMediaError] = useState(false)

  useEffect(() => {
    setMediaError(false)
  }, [mediaUrl])

  useEffect(() => {
    const video = videoRef.current
    if (!video || mediaError) return

    video.playbackRate = playbackRate
    video.muted = isMuted
    video.volume = volume
    const driftTolerance = isMaster ? 0.4 : 0.16
    if (Math.abs(video.currentTime - currentTimeSec) > driftTolerance) {
      video.currentTime = currentTimeSec
    }

    if (shouldPlay) {
      void video.play().catch(() => undefined)
    } else {
      video.pause()
    }
  }, [currentTimeSec, isMaster, isMuted, mediaError, playbackRate, shouldPlay, volume])

  function handleMediaLoaded() {
    const video = videoRef.current
    if (!video) return
    video.currentTime = currentTimeSec
    video.playbackRate = playbackRate
    video.muted = isMuted
    video.volume = volume
    if (shouldPlay) void video.play().catch(() => undefined)
  }

  function handleMediaTimeUpdate() {
    const video = videoRef.current
    if (isMaster && video) onMasterTimeUpdate(video.currentTime)
  }

  return (
    <section
      className={`${styles.panel} ${styles.videoPanel}`}
      data-tone={tone}
      data-master={isMaster}
      data-mobile-active={isMobileActive}
      aria-labelledby={`video-${tone}-title`}
    >
      <header className={styles.panelHeader}>
        <div>
          <span className={styles.kicker}>{label}</span>
          <h3 id={`video-${tone}-title`}>{activeView.label}</h3>
        </div>
        <span className={styles.liveDot}>{isMaster ? (isMuted ? '主画面 · 静音' : '主画面 · 声音') : '同步画面 · 静音'}</span>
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
        {mediaUrl && !mediaError ? (
          <video
            ref={videoRef}
            className={styles.practiceVideo}
            src={mediaUrl}
            muted={isMuted}
            playsInline
            preload="auto"
            onLoadedMetadata={handleMediaLoaded}
            onTimeUpdate={handleMediaTimeUpdate}
            onEnded={handleMediaTimeUpdate}
            onError={() => setMediaError(true)}
          >
            当前浏览器无法播放该视频。
          </video>
        ) : mediaUrl && mediaError ? (
          <div className={styles.mediaError} role="alert">
            <strong>视频加载失败</strong>
            <span>结构化动作提示仍然可用，请刷新或检查媒体服务。</span>
          </div>
        ) : (
          <div className={styles.figure} aria-hidden="true">
            <span className={styles.figureHead} />
            <span className={styles.figureBody} />
            <span className={styles.figureArmLeft} />
            <span className={styles.figureArmRight} />
          </div>
        )}
        <span className={styles.slotBadge}>{slot} · {activeView.mirrored ? 'Mirror' : activeView.kind}</span>
        <span className={styles.directionBadge}>{guide.direction}</span>
        <button
          type="button"
          className={styles.playButton}
          onClick={onTogglePlayback}
          aria-label={isPlaying ? '暂停双屏视频' : '播放双屏视频'}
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
  isMuted: boolean
  volume: number
  canComplete: boolean
  completionRecorded: boolean
  onTogglePlayback: () => void
  onRestart: () => void
  onCompleteSegment: () => void
  onPlaybackRateChange: (rate: number) => void
  onPlayModeChange: (mode: PlaybackMode) => void
  onToggleMute: () => void
  onVolumeChange: (volume: number) => void
}

const playbackModes: { id: PlaybackMode; label: string }[] = [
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
  isMuted,
  volume,
  canComplete,
  completionRecorded,
  onTogglePlayback,
  onRestart,
  onCompleteSegment,
  onPlaybackRateChange,
  onPlayModeChange,
  onToggleMute,
  onVolumeChange,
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
        <div className={styles.audioControl}>
          <button
            type="button"
            aria-pressed={isMuted}
            aria-label={isMuted ? '开启练习视频声音' : '将练习视频静音'}
            onClick={onToggleMute}
          >
            <span aria-hidden="true">{isMuted ? '🔇' : '🔊'}</span>
            {isMuted ? '开启声音' : '静音'}
          </button>
          <label>
            <span className={styles.groupLabel}>音量</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              aria-label="练习视频音量"
              onChange={(event) => onVolumeChange(Number(event.target.value))}
            />
            <output>{isMuted ? '静音' : `${Math.round(volume * 100)}%`}</output>
          </label>
        </div>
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
