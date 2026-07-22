import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { DemoFlow } from '../features/demo-flow/DemoFlow'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { getReadableVideoTitle } from '../features/parse/presentation'
import { createParseTask, getParseResult, getParseResults, getParseTasks } from '../features/parse/store'
import { getPracticeRecords } from '../features/progress/store'
import { practiceHighlights, valueHighlights } from '../features/home/content'
import type { ParseTask } from '../features/parse/types'
import styles from './HomePage.module.css'

function taskSnapshot(task: ParseTask, isDevMode: boolean) {
  const result = task.resultAvailable ? getParseResult(task.id) : null

  if (task.status === 'completed') {
    return {
      id: task.id,
      label: '已生成结果',
      status: 'completed' as const,
      title: getReadableVideoTitle(task.source.title, result?.summary.style ?? '手势舞', 'result'),
      detail: result
        ? `${result.summary.segmentCount} 段学习片段 · ${result.summary.bpm} BPM · 可直接进入结果页查看。`
        : '任务已完成，正在恢复结果数据。',
    }
  }

  if (task.status === 'failed') {
    return {
      id: task.id,
      label: '解析失败',
      status: 'queued' as const,
      title: getReadableVideoTitle(task.source.title, result?.summary.style ?? '手势舞', 'task'),
      detail:
        task.errorMessage ??
        (isDevMode ? '视角补全阶段失败，需要人工重试任务。' : '这次解析没有成功，可以进入任务页重试。'),
    }
  }

  if (task.status !== 'pending') {
    return {
      id: task.id,
      label: '解析中',
      status: 'running' as const,
      title: getReadableVideoTitle(task.source.title, '手势舞', 'task'),
      detail: isDevMode
        ? `后台正在推进 ${task.status}，契约进度 ${task.progress}%。`
        : `系统正在后台分析视频，当前进度 ${task.progress}%。`,
    }
  }

  return {
    id: task.id,
    label: '待解析',
    status: 'queued' as const,
    title: getReadableVideoTitle(task.source.title, '手势舞', 'task'),
    detail: isDevMode ? '任务已创建，等待解析链路真正开始执行。' : '视频已经入队，系统马上会开始解析。',
  }
}

export function HomePage() {
  const { isDevMode } = useDevMode()
  const navigate = useNavigate()
  const [inputUrl, setInputUrl] = useState('')
  const [title, setTitle] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [recentResults, setRecentResults] = useState(() => getParseResults())
  const [parseTasks, setParseTasks] = useState(() => getParseTasks())
  const [practiceRecords, setPracticeRecords] = useState(() => getPracticeRecords())
  const latestResult = recentResults[0]

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRecentResults(getParseResults())
      setParseTasks(getParseTasks())
      setPracticeRecords(getPracticeRecords())
    }, 900)

    return () => window.clearInterval(timer)
  }, [])

  const taskSnapshots = useMemo(() => {
    return parseTasks.map((task) => taskSnapshot(task, isDevMode)).slice(0, 4)
  }, [isDevMode, parseTasks])

  const practiceSnapshots = useMemo(() => {
    if (practiceRecords.length === 0) {
      return practiceHighlights
    }

    return practiceRecords.slice(0, 3).map((record) => ({
      id: record.id,
      title: record.segmentTitle,
      progress: `已完成 ${record.completionCount} 次 · ${record.lastPlaybackRate}× 跟练`,
      cue: record.nextSegment?.cue ?? '单段已完成，下一步用连续播放检查衔接。',
      benefit: `来自「${record.sourceTitle}」的本地练习记录。`,
    }))
  }, [practiceRecords])

  function startGuidedDemo(shouldFail = false) {
    setIsSubmitting(true)
    const task = createParseTask({
      inputUrl: shouldFail
        ? 'https://www.douyin.com/video/demo-fail'
        : 'https://www.douyin.com/video/beginner-hand-dance-demo',
      title: shouldFail ? '失败恢复演示' : '小白手势舞·第一支',
    })

    navigate(`/tasks?task=${task.id}`)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!inputUrl.trim()) {
      return
    }

    setIsSubmitting(true)

    const task = createParseTask({
      inputUrl: inputUrl.trim(),
      title: title.trim(),
    })

    setParseTasks(getParseTasks())
    setRecentResults(getParseResults())
    navigate(`/tasks?task=${task.id}`)
  }

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Home / Intake"
          title="抖音舞蹈视频 -> AI 解析 -> 跟练工作台"
          description={
            isDevMode
              ? 'Step 8 已把首页收束为演示起点：可一键创建契约兼容任务，查看可追踪进度，并沿同一 task ID 走到结果、练习和成长。'
              : '在这里贴入想学的舞蹈视频后，系统会完成解析、展示任务进度，并把结果整理成一个可直接跟练的学习工作台。'
          }
          tag={isDevMode ? 'Step 8 Demo Start' : undefined}
          asideTitle="新手使用步骤"
          asideText=""
          asideSteps={[
            '贴入视频链接，或一键启动比赛演示样例。',
            '先查看契约状态和进度，完成后再进入结果页。',
            '从推荐片段进入慢速跟练，完成后到成长页查看沉淀。',
          ]}
        />
      }
    >
      <div className={styles.layout}>
        <DemoFlow
          current="home"
          taskId={latestResult?.taskId ?? parseTasks[0]?.id}
          hasResult={Boolean(latestResult)}
          hasPractice={practiceRecords.length > 0}
        />

        <section className={styles.workbench}>
          <form className={styles.intakeCard} onSubmit={handleSubmit}>
            <div className={styles.cardHead}>
              <span className={styles.cardKicker}>Video Intake</span>
              <h3 className={styles.cardTitle}>把一条抖音舞蹈视频变成可练的学习工作台</h3>
              <p className={styles.cardText}>
                {isDevMode
                  ? '先输入一个视频链接，我们会用 mock workflow 演示“投喂 -> 解析 -> 进入结果页”的主链路。现在重点是把入口、任务和后续体验讲清楚。'
                  : '先输入一个视频链接，系统会把视频转换成节拍、片段和动作提示，再带你进入结果页继续跟练。'}
              </p>
            </div>

            <div className={styles.heroStats}>
              <div className={styles.statPill}>
                <strong>1</strong>
                <span>投喂视频</span>
              </div>
              <div className={styles.statPill}>
                <strong>2</strong>
                <span>AI 解析结构</span>
              </div>
              <div className={styles.statPill}>
                <strong>3</strong>
                <span>进入跟练工作台</span>
              </div>
            </div>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>视频链接</span>
              <input
                className={styles.input}
                type="url"
                placeholder="https://www.douyin.com/video/..."
                value={inputUrl}
                onChange={(event) => setInputUrl(event.target.value)}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>视频标题（可选）</span>
              <input
                className={styles.input}
                type="text"
                placeholder="例如：夏夜 urban choreo"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>

            <div className={styles.helperRow}>
              <span className={styles.helperChip}>输出对象：ParseResult / Segment / MotionBreakdown</span>
              <span className={styles.helperHint}>
                {isDevMode ? '后续直接替换成真实模型与任务系统' : '当前可先体验演示结果结构'}
              </span>
            </div>

            <div className={styles.actions}>
              <button className={styles.submitButton} type="submit" disabled={isSubmitting || !inputUrl.trim()}>
                {isSubmitting ? '正在生成结果...' : '生成演示解析结果'}
              </button>
              <button
                className={styles.ghostButton}
                type="button"
                disabled={!latestResult}
                onClick={() => latestResult && navigate(`/results?task=${latestResult.taskId}`)}
              >
                查看最近结果
              </button>
              <button className={styles.ghostButton} type="button" onClick={() => startGuidedDemo(false)}>
                一键开始完整演示
              </button>
              {isDevMode ? (
                <button className={styles.ghostButton} type="button" onClick={() => startGuidedDemo(true)}>
                  演示失败与重试
                </button>
              ) : null}
            </div>
          </form>

          <section className={styles.recentCard}>
            <div className={styles.cardHead}>
              <span className={styles.cardKicker}>Recent Tasks</span>
              <h3 className={styles.cardTitle}>最近解析任务</h3>
              <p className={styles.cardText}>
                {isDevMode
                  ? '首页右侧直接展示任务快照，让用户理解“视频投喂后不是立刻结束，而是会进入一个可追踪的 AI 解析流程”。'
                  : '这里会显示视频解析到了哪一步，方便你随时回来看进度，或者直接继续进入结果页。'}
              </p>
            </div>

            <div className={styles.recentList}>
              {taskSnapshots.length === 0 ? (
                <div className={styles.emptyState} role="status">
                  <strong>还没有真实的演示任务</strong>
                  <span>点击左侧“一键开始完整演示”，这里将立即出现可追踪的任务，不再使用会断链的静态占位数据。</span>
                </div>
              ) : taskSnapshots.map((task) => (
                <button
                  key={task.id}
                  className={styles.recentItem}
                  type="button"
                  onClick={() =>
                    task.status === 'completed' ? navigate(`/results?task=${task.id}`) : navigate(`/tasks?task=${task.id}`)
                  }
                >
                  <div className={styles.recentCopy}>
                    <span className={`${styles.statusPill} ${styles[`status${task.status}`]}`}>{task.label}</span>
                    <strong>{task.title}</strong>
                    <span>{task.detail}</span>
                  </div>
                  <div className={styles.recentMeta}>
                    <span>{task.status === 'completed' ? '可查看' : '排队中'}</span>
                    <span>{task.status === 'completed' ? '结果页' : '首页追踪'}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </section>

        <section className={styles.bottomGrid}>
          <section className={styles.infoCard}>
            <span className={styles.cardKicker}>Recent Practice</span>
            <h3 className={styles.cardTitle}>最近练习</h3>
            <div className={styles.practiceList}>
              {practiceSnapshots.map((practice) => (
                <article key={practice.id} className={styles.practiceItem}>
                  <div>
                    <strong>{practice.title}</strong>
                    <p>{practice.progress}</p>
                  </div>
                  <span className={styles.practiceCue}>{practice.cue}</span>
                  <small>{practice.benefit}</small>
                </article>
              ))}
            </div>
          </section>

          <section className={`${styles.infoCard} ${styles.valueCard}`}>
            <span className={styles.cardKicker}>Why This Matters</span>
            <h3 className={styles.cardTitle}>价值说明</h3>
            <div className={styles.valueList}>
              {valueHighlights.map((item) => (
                <article key={item.id} className={styles.valueItem}>
                  <strong>{item.title}</strong>
                  <p>{isDevMode ? item.devDetail : item.userDetail}</p>
                </article>
              ))}
            </div>
          </section>
        </section>
      </div>
    </PageFrame>
  )
}
