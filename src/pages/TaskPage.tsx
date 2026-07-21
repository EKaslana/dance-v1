import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { getReadableVideoTitle } from '../features/parse/presentation'
import { getParseTask, getParseTasks, retryParseTask } from '../features/parse/store'
import type { ParseTask, ParseTaskStatus, PipelineStageStatus } from '../features/parse/types'
import styles from './TaskPage.module.css'

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const remain = Math.floor(seconds % 60)
  return `${minutes}:${remain.toString().padStart(2, '0')}`
}

function statusLabel(status: ParseTaskStatus) {
  if (status === 'pending') return '待解析'
  if (status === 'in_progress') return '解析中'
  if (status === 'completed') return '已完成'
  return '失败'
}

function stageStatusLabel(status: PipelineStageStatus) {
  if (status === 'completed') return '完成'
  if (status === 'in_progress') return '处理中'
  if (status === 'failed') return '失败'
  return '等待中'
}

function statusDescription(task: ParseTask, isDevMode: boolean) {
  if (task.status === 'pending') {
    return isDevMode
      ? '任务已经创建，前端正在等待解析链路真正开始推进。'
      : '视频已经进入队列，系统正在准备开始解析。'
  }

  if (task.status === 'in_progress') {
    const activeStage = task.pipeline.find((stage) => stage.status === 'in_progress')
    return activeStage?.detail ?? '系统正在后台处理视频。'
  }

  if (task.status === 'completed') {
    return isDevMode
      ? '整条异步链路已经闭环，现在可以进入结果页验证结构化输出。'
      : '系统已经完成解析，你现在可以进入结果页继续查看和跟练。'
  }

  return task.errorMessage ?? '当前任务失败了，可以重试一次继续生成结果。'
}

export function TaskPage() {
  const { isDevMode } = useDevMode()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const taskId = searchParams.get('task')
  const [tasks, setTasks] = useState(() => getParseTasks())

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTasks(getParseTasks())
    }, 900)

    return () => window.clearInterval(timer)
  }, [])

  const selectedTask = useMemo(() => {
    if (taskId) {
      return tasks.find((task) => task.taskId === taskId) ?? getParseTask(taskId)
    }

    return tasks[0] ?? null
  }, [taskId, tasks])

  useEffect(() => {
    if (!taskId && tasks[0]) {
      setSearchParams({ task: tasks[0].taskId }, { replace: true })
    }
  }, [setSearchParams, taskId, tasks])

  if (!selectedTask) {
    return (
      <PageFrame
        hero={
          <PageHero
            eyebrow="Parse Tasks"
            title="还没有解析任务"
            description="先回到首页创建一条解析任务，再回来查看待解析、解析中和完成后的状态变化。"
            tag={isDevMode ? 'Step 3 Empty' : undefined}
            asideTitle="先创建任务"
            asideText="Step 3 关注的是任务流本身，所以这里会在有任务之后展示完整的状态推进。"
          />
        }
      >
        <section className={styles.emptyCard}>
          <h3>当前没有可展示的任务流</h3>
          <p>回到首页发起一次视频解析后，这里就会开始展示任务状态推进、当前阶段和进入结果页的按钮。</p>
        </section>
      </PageFrame>
    )
  }

  const currentStage = selectedTask.pipeline.find((stage) => stage.status === 'in_progress')
  const failedStage = selectedTask.pipeline.find((stage) => stage.status === 'failed')
  const displayTitle = isDevMode
    ? selectedTask.source.title
    : getReadableVideoTitle(selectedTask.source.title, selectedTask.preview.style, 'task')

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Parse Tasks"
          title="解析任务页让异步处理过程真正可见"
          description={
            isDevMode
              ? '当前页面负责证明系统不是“一键跳结果”的假异步：任务创建后会经历待解析、处理中、完成或失败，并给出明确的下一步动作。'
              : '这里会实时展示视频解析到了哪一步，让你知道系统正在后台处理什么，完成后再进入结果页。'
          }
          tag={isDevMode ? 'Step 3 Task Flow' : undefined}
          asideTitle={displayTitle}
          asideText={statusDescription(selectedTask, isDevMode)}
          asideSteps={[
            '首页创建任务后先进入这里，而不是直接跳结果页。',
            '任务会依次显示待解析、处理中、已完成或失败。',
            '完成后可一键进入结果页，失败时可原地重试。',
          ]}
        />
      }
    >
      <div className={styles.layout}>
        <section className={styles.summaryGrid}>
          <article className={styles.summaryCard}>
            <span className={styles.summaryLabel}>当前状态</span>
            <strong>{statusLabel(selectedTask.status)}</strong>
            <p>{statusDescription(selectedTask, isDevMode)}</p>
          </article>
          <article className={styles.summaryCard}>
            <span className={styles.summaryLabel}>解析风格预判</span>
            <strong>{selectedTask.preview.style}</strong>
            <p>
              {selectedTask.preview.segmentCount} 段 · {selectedTask.preview.bpm} BPM · 预计{' '}
              {formatDuration(selectedTask.preview.durationSec)}
            </p>
          </article>
          <article className={styles.summaryCard}>
            <span className={styles.summaryLabel}>当前执行阶段</span>
            <strong>{failedStage?.label ?? currentStage?.label ?? '已完成全部阶段'}</strong>
            <p>{failedStage?.detail ?? currentStage?.detail ?? '结果已准备好，可以进入结果页。'}</p>
          </article>
        </section>

        <section className={styles.taskGrid}>
          <section className={styles.listCard}>
            <div className={styles.sectionHead}>
              <span className={styles.panelKicker}>Task Queue</span>
              <h3 className={styles.sectionTitle}>任务列表</h3>
            </div>

            <div className={styles.taskList}>
              {tasks.map((task) => (
                <button
                  key={task.taskId}
                  type="button"
                  className={`${styles.taskItem} ${task.taskId === selectedTask.taskId ? styles.taskItemActive : ''}`}
                  onClick={() => setSearchParams({ task: task.taskId })}
                >
                  <div className={styles.taskMain}>
                    <span className={`${styles.statusPill} ${styles[`status${task.status}`]}`}>
                      {statusLabel(task.status)}
                    </span>
                    <strong>
                      {isDevMode
                        ? task.source.title
                        : getReadableVideoTitle(task.source.title, task.preview.style, 'task')}
                    </strong>
                    <p>{statusDescription(task, isDevMode)}</p>
                  </div>
                  <div className={styles.taskMeta}>
                    <span>{task.preview.style}</span>
                    <span>{task.preview.segmentCount} 段</span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className={styles.detailCard}>
            <div className={styles.sectionHead}>
              <span className={styles.panelKicker}>Task Detail</span>
              <h3 className={styles.sectionTitle}>任务详情与状态推进</h3>
            </div>

            <div className={styles.detailMeta}>
              <span>{selectedTask.source.inputUrl}</span>
              <span>关注点：{selectedTask.preview.focusAreas.join(' / ')}</span>
            </div>

            <div className={styles.pipelineList}>
              {selectedTask.pipeline.map((stage) => (
                <article key={stage.id} className={styles.pipelineItem}>
                  <div className={`${styles.pipelineDot} ${styles[`dot${stage.status}`]}`} />
                  <div>
                    <strong>
                      {stage.label} · {stageStatusLabel(stage.status)}
                    </strong>
                    <p>{stage.detail}</p>
                  </div>
                </article>
              ))}
            </div>

            <div className={styles.noteCard}>
              <strong>{selectedTask.status === 'failed' ? '失败说明' : '低置信度提醒'}</strong>
              {selectedTask.status === 'failed' ? (
                <p>{selectedTask.errorMessage}</p>
              ) : selectedTask.lowConfidenceNotes.length > 0 ? (
                <ul className={styles.noteList}>
                  {selectedTask.lowConfidenceNotes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              ) : (
                <p>当前任务的片段置信度整体稳定，完成后可直接进入结果页。</p>
              )}
            </div>

            <div className={styles.actions}>
              {selectedTask.status === 'completed' ? (
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={() => navigate(`/results?task=${selectedTask.taskId}`)}
                >
                  进入结果页
                </button>
              ) : null}
              {selectedTask.status === 'failed' ? (
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={() => {
                    retryParseTask(selectedTask.taskId)
                    setTasks(getParseTasks())
                  }}
                >
                  重试任务
                </button>
              ) : null}
              <button type="button" className={styles.ghostButton} onClick={() => navigate('/')}>
                返回首页继续创建
              </button>
            </div>
          </section>
        </section>
      </div>
    </PageFrame>
  )
}
