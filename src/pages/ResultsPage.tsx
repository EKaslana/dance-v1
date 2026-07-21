import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { getReadableVideoTitle } from '../features/parse/presentation'
import { getParseResult } from '../features/parse/store'
import type { BeatMarker, MotionBreakdown, Segment } from '../features/parse/types'
import styles from './ResultsPage.module.css'

function formatSeconds(value: number) {
  const minutes = Math.floor(value / 60)
  const seconds = Math.floor(value % 60)

  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function breakdownBySegment(
  breakdowns: MotionBreakdown[],
  segmentId: string,
): MotionBreakdown | undefined {
  return breakdowns.find((breakdown) => breakdown.segmentId === segmentId)
}

function segmentWidth(segment: Segment, durationSec: number) {
  return `${Math.max((segment.endSec - segment.startSec) / durationSec, 0.08) * 100}%`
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

function findSegmentForTime(segments: Segment[], timeSec: number) {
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

export function ResultsPage() {
  const { isDevMode } = useDevMode()
  const [searchParams] = useSearchParams()
  const taskId = searchParams.get('task')
  const result = useMemo(() => getParseResult(taskId), [taskId])
  const [hoveredBeatId, setHoveredBeatId] = useState<string | null>(null)
  const [highlightedSegmentId, setHighlightedSegmentId] = useState<string | null>(null)
  const [playheadTime, setPlayheadTime] = useState(0)

  useEffect(() => {
    setHoveredBeatId(null)
    setHighlightedSegmentId(null)
  }, [taskId])

  useEffect(() => {
    if (!result) {
      return
    }

    setPlayheadTime(0)
    const durationSec = Math.max(result.summary.durationSec, 1)
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      const elapsedSec = ((Date.now() - startedAt) / 1000) % durationSec
      setPlayheadTime(elapsedSec)
    }, 80)

    return () => window.clearInterval(timer)
  }, [result?.taskId, result?.summary.durationSec])

  if (!result) {
    return (
      <PageFrame
        hero={
          <PageHero
            eyebrow="Parse Results"
            title="还没有可展示的解析结果"
            description="先回到首页输入一个视频链接，生成 ParseResult 后再进入这里查看节拍、片段和动作拆解。"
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
        <section className={styles.emptyCard}>
          <h3>{isDevMode ? '结果页已准备好接结构化数据' : '结果页会在这里展示你的解析结果'}</h3>
          <p>
            {isDevMode
              ? '下一步请从首页发起一次视频解析，我们会把输出写入本地持久化并跳回这里。'
              : '先从首页输入一条视频链接，系统会在这里展示节拍、片段和动作提示。'}
          </p>
        </section>
      </PageFrame>
    )
  }

  const displayTitle = isDevMode
    ? result.source.title
    : getReadableVideoTitle(result.source.title, result.summary.style, 'result')
  const hoveredBeat = hoveredBeatId ? result.beats.find((beat) => beat.id === hoveredBeatId) ?? null : null
  const playheadBeat = findClosestBeat(result.beats, playheadTime)
  const displayBeat = hoveredBeat ?? playheadBeat
  const highlightedSegment = highlightedSegmentId
    ? result.segments.find((segment) => segment.id === highlightedSegmentId) ?? null
    : null
  const playheadSegment = findSegmentForTime(result.segments, playheadTime)
  const displaySegment = highlightedSegment ?? playheadSegment
  const tooltipSegment = displayBeat ? findSegmentForTime(result.segments, displayBeat.timeSec) : null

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
          asideText={`来自 ${result.source.inputUrl}，共生成 ${result.summary.segmentCount} 个学习片段与 ${result.summary.beatCount} 个拍点。`}
        />
      }
    >
      <div className={styles.layout}>
        <section className={styles.previewCard}>
          <div className={styles.previewMain}>
            <span className={styles.panelKicker}>Source Video</span>
            <h3 className={styles.previewTitle}>{displayTitle}</h3>
            <p className={styles.previewText}>
              输入视频已经被重构为可学习对象：节拍、片段边界、视角资源和动作拆解全部从这条输入派生。
            </p>

            <div className={styles.metaRow}>
              <span>{result.summary.style}</span>
              <span>{result.summary.bpm} BPM</span>
              <span>{formatSeconds(result.summary.durationSec)}</span>
              <span>平均置信度 {Math.round(result.summary.confidenceAverage * 100)}%</span>
            </div>
          </div>

          <div className={styles.summaryGrid}>
            <article className={styles.metricCard}>
              <strong>{result.summary.segmentCount}</strong>
              <span>学习片段</span>
            </article>
            <article className={styles.metricCard}>
              <strong>{result.summary.beatCount}</strong>
              <span>节拍节点</span>
            </article>
            <article className={styles.metricCard}>
              <strong>{result.viewAssets.length}</strong>
              <span>视角资源位</span>
            </article>
            <article className={styles.metricCard}>
              <strong>{result.breakdowns.length}</strong>
              <span>动作拆解卡</span>
            </article>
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
          </div>

          <div className={styles.beatInsightRow}>
            <div className={styles.beatInsightCard}>
              <span>{hoveredBeat ? '悬停拍点' : '当前游标'}</span>
              <strong>{displayBeat ? formatSeconds(displayBeat.timeSec) : '00:00'}</strong>
              <p>{displayBeat ? emphasisLabel(displayBeat.emphasis) : '等待节拍数据'}</p>
            </div>
            <div className={styles.beatInsightCard}>
              <span>{highlightedSegment ? '高亮片段' : '当前片段'}</span>
              <strong>{displaySegment?.title ?? '片段切换中'}</strong>
              <p>
                {displaySegment
                  ? `${formatSeconds(displaySegment.startSec)} - ${formatSeconds(displaySegment.endSec)}`
                  : '游标会循环示意当前节奏落在哪个学习片段里。'}
              </p>
            </div>
          </div>

          <div className={styles.beatTrackShell}>
            <div className={styles.beatTrack}>
              {displaySegment ? (
                <div
                  className={styles.segmentWindow}
                  style={segmentRange(displaySegment, result.summary.durationSec)}
                  aria-hidden="true"
                >
                  <span className={styles.segmentWindowLabel}>{displaySegment.title}</span>
                </div>
              ) : null}

              <div
                className={styles.playhead}
                style={{ left: `${(playheadTime / result.summary.durationSec) * 100}%` }}
                aria-hidden="true"
              >
                <span className={styles.playheadDot} />
              </div>

              {result.beats.map((beat) => {
                const beatSegment = findSegmentForTime(result.segments, beat.timeSec)
                const isInDisplaySegment = displaySegment ? beatSegment?.id === displaySegment.id : false
                const isHovered = hoveredBeatId === beat.id

                return (
                  <button
                    key={beat.id}
                    type="button"
                    className={`${styles.beatMark} ${
                      beat.emphasis === 'phrase'
                        ? styles.beatPhrase
                        : beat.emphasis === 'downbeat'
                          ? styles.beatDownbeat
                          : styles.beatRegular
                    } ${displaySegment ? (isInDisplaySegment ? styles.beatRelated : styles.beatDimmed) : ''} ${
                      isHovered ? styles.beatActive : ''
                    }`}
                    style={{ left: `${(beat.timeSec / result.summary.durationSec) * 100}%` }}
                    title={`${formatSeconds(beat.timeSec)} · ${emphasisLabel(beat.emphasis)}`}
                    aria-label={`${formatSeconds(beat.timeSec)}，${emphasisLabel(beat.emphasis)}`}
                    onMouseEnter={() => setHoveredBeatId(beat.id)}
                    onMouseLeave={() => setHoveredBeatId(null)}
                    onFocus={() => setHoveredBeatId(beat.id)}
                    onBlur={() => setHoveredBeatId(null)}
                  />
                )
              })}

              {hoveredBeat ? (
                <div
                  className={styles.beatTooltip}
                  style={{ left: `${(hoveredBeat.timeSec / result.summary.durationSec) * 100}%` }}
                  role="status"
                >
                  <strong>{formatSeconds(hoveredBeat.timeSec)}</strong>
                  <span>{emphasisLabel(hoveredBeat.emphasis)}</span>
                  <small>{tooltipSegment?.title ?? '当前不在片段范围内'}</small>
                </div>
              ) : null}
            </div>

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
              {result.segments.map((segment) => (
                <article
                  key={segment.id}
                  className={`${styles.segmentBlock} ${styles[`segment${segment.energy}`]} ${
                    displaySegment?.id === segment.id ? styles.segmentBlockActive : ''
                  }`}
                  style={{ width: segmentWidth(segment, result.summary.durationSec) }}
                  tabIndex={0}
                  onMouseEnter={() => setHighlightedSegmentId(segment.id)}
                  onMouseLeave={() => setHighlightedSegmentId(null)}
                  onFocus={() => setHighlightedSegmentId(segment.id)}
                  onBlur={() => setHighlightedSegmentId(null)}
                >
                  <strong>{segment.title}</strong>
                  <span>
                    {formatSeconds(segment.startSec)} - {formatSeconds(segment.endSec)}
                  </span>
                </article>
              ))}
            </div>
          </section>

          <aside className={styles.toolsCard}>
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.panelKicker}>Review Notes</span>
                <h3 className={styles.sectionTitle}>修正与低置信度提示</h3>
              </div>
            </div>

            <div className={styles.noteList}>
              {result.lowConfidenceNotes.length === 0 ? (
                <div className={styles.noteItem}>当前片段置信度整体稳定，可直接进入练习工作台。</div>
              ) : (
                result.lowConfidenceNotes.map((note) => (
                  <div key={note} className={styles.noteItem}>
                    {note}
                  </div>
                ))
              )}
            </div>
          </aside>
        </section>

        <section className={styles.assetsCard}>
          <div className={styles.sectionHead}>
            <div>
              <span className={styles.panelKicker}>View Assets</span>
              <h3 className={styles.sectionTitle}>视角资源位</h3>
            </div>
            <span className={styles.sectionMeta}>
              {isDevMode ? '为后续 A/B 双视频槽位预留资源入口' : '这里会放不同视角，帮助你更容易看清动作线路和方向。'}
            </span>
          </div>

          <div className={styles.assetGrid}>
            {result.viewAssets.map((asset) => (
              <article key={asset.id} className={styles.assetCard}>
                <strong>{asset.label}</strong>
                <span>{asset.kind}</span>
                <p>{asset.note}</p>
              </article>
            ))}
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
            {result.segments.map((segment) => {
              const breakdown = breakdownBySegment(result.breakdowns, segment.id)

              return (
                <article
                  key={segment.id}
                  className={`${styles.segmentCard} ${displaySegment?.id === segment.id ? styles.segmentCardActive : ''}`}
                  tabIndex={0}
                  onMouseEnter={() => setHighlightedSegmentId(segment.id)}
                  onMouseLeave={() => setHighlightedSegmentId(null)}
                  onFocus={() => setHighlightedSegmentId(segment.id)}
                  onBlur={() => setHighlightedSegmentId(null)}
                >
                  <header className={styles.segmentHeader}>
                    <div>
                      <h4>{segment.title}</h4>
                      <p>
                        {formatSeconds(segment.startSec)} - {formatSeconds(segment.endSec)} · 置信度{' '}
                        {Math.round(segment.confidence * 100)}%
                      </p>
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
            {result.pipeline.map((stage) => (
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
