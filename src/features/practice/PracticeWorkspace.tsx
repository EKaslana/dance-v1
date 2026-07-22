import type { MotionBreakdown, ParseResult, Segment, ViewAsset } from '../parse/types'
import styles from './PracticeWorkspace.module.css'

type PracticeWorkspaceProps = {
  result: ParseResult
  isDemo: boolean
}

function formatTime(value: number) {
  const minutes = Math.floor(value / 60)
  const seconds = Math.floor(value % 60)
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function SegmentQueue({ segments, activeId }: { segments: Segment[]; activeId: string }) {
  return (
    <aside className={`${styles.panel} ${styles.segmentPanel}`} aria-labelledby="segment-queue-title">
      <header className={styles.panelHeader}>
        <div>
          <span className={styles.kicker}>01 · Segment Queue</span>
          <h3 id="segment-queue-title">解析片段顺序</h3>
        </div>
        <span className={styles.count}>{segments.length} 段</span>
      </header>

      <p className={styles.panelLead}>先沿解析顺序建立练习队列，难度排序留待后续契约字段。</p>
      <ol className={styles.segmentList}>
        {segments.map((segment, index) => (
          <li key={segment.id} className={styles.segmentItem} data-active={segment.id === activeId}>
            <label className={styles.segmentLabel}>
              <input
                type="checkbox"
                checked={index === 0}
                readOnly
                disabled
                aria-label={`${segment.title}${index === 0 ? '已加入当前练习' : '将在 Step 6 开放选择'}`}
              />
              <span className={styles.segmentIndex}>{String(index + 1).padStart(2, '0')}</span>
              <span className={styles.segmentCopy}>
                <strong>{segment.title}</strong>
                <small>{formatTime(segment.startSec)} – {formatTime(segment.endSec)}</small>
                <em>解析置信度 {Math.round(segment.confidence * 100)}%</em>
              </span>
            </label>
          </li>
        ))}
      </ol>
    </aside>
  )
}

function VideoSlot({ label, asset, segment, tone }: { label: string; asset: ViewAsset; segment: Segment; tone: 'pink' | 'blue' }) {
  const modes = asset.kind === 'source' ? ['原视频', '镜像'] : ['正面', '背面']
  const activeModeIndex = asset.kind === 'back' ? 1 : 0

  return (
    <section className={`${styles.panel} ${styles.videoPanel}`} data-tone={tone} aria-labelledby={`video-${tone}-title`}>
      <header className={styles.panelHeader}>
        <div>
          <span className={styles.kicker}>{label}</span>
          <h3 id={`video-${tone}-title`}>{asset.label}</h3>
        </div>
        <span className={styles.liveDot}>已对齐</span>
      </header>

      <div className={styles.modeTabs} aria-label={`${label}视角`}>
        {modes.map((mode, index) => <span key={mode} data-active={index === activeModeIndex}>{mode}</span>)}
      </div>

      <div className={styles.videoStage}>
        <div className={styles.stageGrid} aria-hidden="true" />
        <div className={styles.figure} aria-hidden="true">
          <span className={styles.figureHead} />
          <span className={styles.figureBody} />
          <span className={styles.figureArmLeft} />
          <span className={styles.figureArmRight} />
        </div>
        <span className={styles.slotBadge}>{label.replace('02 · ', '').replace('03 · ', '')}</span>
        <button type="button" className={styles.playButton} disabled aria-label={`${label}播放将在 Step 6 启用`}>
          <span aria-hidden="true">▶</span>
        </button>
        <div className={styles.videoCaption}>
          <strong>{segment.title}</strong>
          <span>{formatTime(segment.startSec)} – {formatTime(segment.endSec)}</span>
        </div>
      </div>

      <p className={styles.assetNote}>{asset.note}</p>
    </section>
  )
}

function BreakdownPanel({ segment, breakdown }: { segment: Segment; breakdown: MotionBreakdown | null }) {
  return (
    <aside className={`${styles.panel} ${styles.breakdownPanel}`} aria-labelledby="breakdown-title">
      <header className={styles.panelHeader}>
        <div>
          <span className={styles.kicker}>04 · Motion Guide</span>
          <h3 id="breakdown-title">动作拆解</h3>
        </div>
        <span className={styles.confidence}>{Math.round(segment.confidence * 100)}%</span>
      </header>

      <div className={styles.handHint}>
        <span>左手</span>
        <strong>{segment.focus[0] ?? '保持定位'}</strong>
        <span>右手</span>
      </div>
      <p className={styles.breakdownSummary}>{breakdown?.summary ?? segment.cue}</p>

      <ol className={styles.stepList}>
        {(breakdown?.steps ?? []).map((step, index) => (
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
    </aside>
  )
}

function ControlBar({ segment }: { segment: Segment }) {
  return (
    <section className={styles.controlBar} aria-label="练习控制条">
      <div className={styles.nowPracticing}>
        <span>当前练习</span>
        <strong>{segment.title}</strong>
      </div>
      <div className={styles.progressTrack} aria-hidden="true"><span /></div>
      <span className={styles.progressTime}>{formatTime(segment.startSec)} / {formatTime(segment.endSec)}</span>
      <div className={styles.controlGroup}>
        <button type="button" disabled title="Step 6 启用慢速切换">0.75× 慢速</button>
        <button type="button" disabled title="Step 6 启用 A/B 循环">A/B 循环</button>
        <button type="button" disabled title="Step 6 启用单片段循环">单段循环</button>
        <button type="button" disabled title="Step 6 启用连续播放">连续播放</button>
      </div>
    </section>
  )
}

export function PracticeWorkspace({ result, isDemo }: PracticeWorkspaceProps) {
  const orderedSegments = [...result.segments]
  const activeSegment = orderedSegments[0]
  const sourceAsset = result.viewAssets.find((asset) => asset.kind === 'source') ?? result.viewAssets[0]
  const supportAsset = result.viewAssets.find((asset) => asset.kind === 'back') ?? result.viewAssets[1] ?? sourceAsset
  const breakdown = result.breakdowns.find((item) => item.segmentId === activeSegment?.id) ?? null

  if (!activeSegment || !sourceAsset || !supportAsset) {
    return <div className={styles.emptyState} role="status">当前解析结果缺少可练习片段或视角资源。</div>
  }

  return (
    <div className={styles.workspace}>
      <header className={styles.workspaceHeader}>
        <div>
          <span className={styles.sourceLabel}>{isDemo ? '契约兼容演示数据' : '当前解析结果'}</span>
          <h2>{result.source.title}</h2>
        </div>
        <dl className={styles.summaryList}>
          <div><dt>BPM</dt><dd>{result.summary.bpm}</dd></div>
          <div><dt>时长</dt><dd>{formatTime(result.summary.durationSec)}</dd></div>
          <div><dt>片段</dt><dd>{result.summary.segmentCount}</dd></div>
        </dl>
      </header>

      <div className={styles.workspaceGrid}>
        <SegmentQueue segments={orderedSegments} activeId={activeSegment.id} />
        <VideoSlot label="02 · Video A" asset={sourceAsset} segment={activeSegment} tone="pink" />
        <VideoSlot label="03 · Video B" asset={supportAsset} segment={activeSegment} tone="blue" />
        <BreakdownPanel segment={activeSegment} breakdown={breakdown} />
      </div>

      <ControlBar segment={activeSegment} />
    </div>
  )
}
