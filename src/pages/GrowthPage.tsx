import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { DemoFlow } from '../features/demo-flow/DemoFlow'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { demoPracticeResult } from '../features/practice/demoResult'
import { getWorkspacePath } from '../features/progress/navigation'
import { getPracticeRecords } from '../features/progress/store'
import type { PracticeRecord } from '../features/progress/types'
import styles from './GrowthPage.module.css'

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

function findFirstCompletedDance(records: PracticeRecord[]) {
  const recordsByTask = new Map<string, PracticeRecord[]>()

  records.forEach((record) => {
    recordsByTask.set(record.taskId, [...(recordsByTask.get(record.taskId) ?? []), record])
  })

  return [...recordsByTask.values()]
    .filter((taskRecords) => taskRecords.length >= taskRecords[0].totalSegmentCount)
    .sort((a, b) => {
      const aCompletedAt = Math.max(...a.map((record) => Date.parse(record.firstCompletedAt)))
      const bCompletedAt = Math.max(...b.map((record) => Date.parse(record.firstCompletedAt)))
      return aCompletedAt - bCompletedAt
    })[0]?.[0]
}

export function GrowthPage() {
  const { isDevMode } = useDevMode()
  const records = useMemo(
    () => [...getPracticeRecords()].sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt)),
    [],
  )
  const latestRecord = records[0]
  const firstRecord = [...records].sort(
    (a, b) => Date.parse(a.firstCompletedAt) - Date.parse(b.firstCompletedAt),
  )[0]
  const firstCompletedDance = findFirstCompletedDance(records)
  const practicedVideoCount = new Set(records.map((record) => record.taskId)).size
  const completionCount = records.reduce((total, record) => total + record.completionCount, 0)
  const latestTaskCompletedCount = latestRecord
    ? records.filter((record) => record.taskId === latestRecord.taskId).length
    : 0
  const latestTaskRemaining = latestRecord
    ? Math.max(latestRecord.totalSegmentCount - latestTaskCompletedCount, 0)
    : 0

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Growth Summary"
          title="练习结果摘要"
          description={
            isDevMode
              ? 'Step 8 在 Step 7 PracticeRecord 之上收束完整演示链路：首页发现、解析、选段、练习、完成均可连续回读。'
              : '每完成一个片段，这里都会留下结果、鼓励和下一步方向，让每次练习都能继续积累。'
          }
          tag={isDevMode ? 'Step 8 Closed Loop' : undefined}
          asideTitle={records.length > 0 ? '第一步已经留下来了' : '从完成一个片段开始'}
          asideText={
            latestRecord
              ? `最近完成「${latestRecord.segmentTitle}」，累计留下 ${completionCount} 次完成记录。`
              : '回到练习工作台，选一段跟练并点击“完成本段”，你的第一条成长记录就会出现在这里。'
          }
          asideSteps={
            records.length > 0
              ? ['完成结果已保存到本地', '刷新页面仍能恢复', '按下一步建议继续练习']
              : ['选择一个片段', '慢速或循环练习', '完成后回来查看摘要']
          }
        />
      }
    >
      <div className={styles.layout}>
        <DemoFlow
          current="growth"
          taskId={latestRecord?.taskId}
          hasResult={Boolean(latestRecord)}
          hasPractice={records.length > 0}
        />

        <section className={styles.metrics} aria-label="练习数据摘要">
          <article className={styles.metricItem}>
            <span>已练视频</span>
            <strong>{practicedVideoCount}</strong>
            <p>{practicedVideoCount > 0 ? '支舞蹈已经开始沉淀' : '完成第一段后开始累计'}</p>
          </article>
          <article className={styles.metricItem}>
            <span>已完成片段</span>
            <strong>{records.length}</strong>
            <p>{completionCount > records.length ? `包含 ${completionCount} 次重复巩固` : '每一段只统计一次完成'}</p>
          </article>
          <article className={styles.metricItem}>
            <span>最近突破</span>
            <strong className={styles.metricText}>{latestRecord?.segmentTitle ?? '等待第一条记录'}</strong>
            <p>{latestRecord ? dateFormatter.format(new Date(latestRecord.completedAt)) : '练完一段就会显示在这里'}</p>
          </article>
        </section>

        {latestRecord ? (
          <div className={styles.summaryGrid}>
            <section className={styles.milestone} aria-labelledby="milestone-title">
              <div className={styles.sectionHeading}>
                <span>First Milestone</span>
                <strong>01</strong>
              </div>
              <h2 id="milestone-title">
                {firstCompletedDance ? '第一支手势舞已经完整练完' : '第一支手势舞正在成形'}
              </h2>
              <p>
                {firstCompletedDance
                  ? `「${firstCompletedDance.sourceTitle}」的所有片段都已经留下完成记录。`
                  : `你从「${firstRecord?.sourceTitle ?? latestRecord.sourceTitle}」开始，当前这支舞已经完成 ${latestTaskCompletedCount}/${latestRecord.totalSegmentCount} 段。`}
              </p>
              <div className={styles.progressLine}>
                <span style={{ width: `${Math.min((latestTaskCompletedCount / latestRecord.totalSegmentCount) * 100, 100)}%` }} />
              </div>
              <small>{latestTaskRemaining > 0 ? `距离整支完成还差 ${latestTaskRemaining} 段` : '本支舞片段已经全部完成'}</small>
            </section>

            <section className={styles.nextStep} aria-labelledby="next-step-title">
              <div className={styles.sectionHeading}>
                <span>Next Practice</span>
                <strong>02</strong>
              </div>
              <h2 id="next-step-title">{latestRecord.nextSegment?.title ?? '回到工作台做一次完整串联'}</h2>
              <p>
                {latestRecord.nextSegment?.cue
                  ?? '单段都练过后，用连续播放把已勾选片段串起来，检查衔接和方向是否稳定。'}
              </p>
              <Link className={styles.primaryLink} to={getWorkspacePath(latestRecord)}>继续练习</Link>
            </section>
          </div>
        ) : (
          <section className={styles.emptyState} role="status">
            <span>还没有练习记录</span>
            <h2>先完成一个片段，建立你的第一条成长轨迹</h2>
            <p>记录只会在你主动点击“完成本段”后写入，不会把循环播放误算成练习成果。</p>
            <Link
              className={styles.primaryLink}
              to={getWorkspacePath(undefined, demoPracticeResult.segments[0]?.id)}
            >
              去练习第一段
            </Link>
          </section>
        )}

        {records.length > 0 ? (
          <section className={styles.history} aria-labelledby="history-title">
            <header>
              <div>
                <span>Recent Records</span>
                <h2 id="history-title">最近完成记录</h2>
              </div>
              <small>本地保存 · 刷新可恢复</small>
            </header>
            <ol>
              {records.slice(0, 4).map((record, index) => (
                <li key={record.id}>
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <div>
                    <strong>{record.segmentTitle}</strong>
                    <p>{record.sourceTitle}</p>
                  </div>
                  <div className={styles.recordMeta}>
                    <span>{record.lastPlaybackRate}× · 第 {record.completionCount} 次</span>
                    <time dateTime={record.completedAt}>{dateFormatter.format(new Date(record.completedAt))}</time>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
    </PageFrame>
  )
}
