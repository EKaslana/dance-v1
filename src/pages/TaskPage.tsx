import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { DemoFlow } from '../features/demo-flow/DemoFlow'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { getReadableVideoTitle } from '../features/parse/presentation'
import { getParseResult, getParseTask, getParseTasks, retryParseTask } from '../features/parse/store'
import type { ParseTask, ParseTaskStatus, PipelineStageStatus } from '../features/parse/types'
import { getPracticeRecords } from '../features/progress/store'
import styles from './TaskPage.module.css'

const PROCESSING_SEQUENCE: Exclude<ParseTaskStatus, 'pending' | 'completed' | 'failed'>[] = [
  'preprocessing',
  'rhythm_analyzing',
  'pose_analyzing',
  'segmenting',
  'breakdown_generating',
]

const STATUS_COPY: Record<ParseTaskStatus, { label: string; stage: string; detail: string }> = {
  pending: { label: '待解析', stage: '任务已建立', detail: '视频已入队，正在准备预处理。' },
  preprocessing: { label: '预处理中', stage: '视频预处理', detail: '正在校验视频基础信息与可用性。' },
  rhythm_analyzing: { label: '节拍分析中', stage: '节拍与乐句分析', detail: '正在识别拍点、强拍和乐句边界。' },
  pose_analyzing: { label: '姿态分析中', stage: '姿态与方向分析', detail: '正在识别手部路径、方向变化和能量峰值。' },
  segmenting: { label: '片段生成中', stage: '学习片段切分', detail: '正在把拍点与动作变化合并为学习片段。' },
  breakdown_generating: { label: '拆解生成中', stage: '动作拆解与视角准备', detail: '正在生成动作提示、风险提醒与跟练视角。' },
  completed: { label: '已完成', stage: '结果已就绪', detail: '解析结果已与任务 ID 绑定，可以进入结果页。' },
  failed: { label: '解析失败', stage: '等待恢复', detail: '当前任务已停止，可以保留原 ID 直接重试。' },
}

const STAGE_DETAILS = [
  STATUS_COPY.preprocessing,
  STATUS_COPY.rhythm_analyzing,
  STATUS_COPY.pose_analyzing,
  STATUS_COPY.segmenting,
  STATUS_COPY.breakdown_generating,
]

function statusTone(status: ParseTaskStatus) {
  if (status === 'pending' || status === 'completed' || status === 'failed') return status
  return 'in_progress'
}

function stageStatusLabel(status: PipelineStageStatus) {
  if (status === 'completed') return '完成'
  if (status === 'in_progress') return '处理中'
  return '等待中'
}

function buildStageRows(task: ParseTask) {
  const currentIndex = PROCESSING_SEQUENCE.indexOf(
    task.status as Exclude<ParseTaskStatus, 'pending' | 'completed' | 'failed'>,
  )
  const completedFromProgress = Math.min(
    Math.floor((task.progress / 100) * PROCESSING_SEQUENCE.length),
    PROCESSING_SEQUENCE.length,
  )

  return STAGE_DETAILS.map((copy, index) => {
    let status: PipelineStageStatus = 'pending'

    if (task.status === 'completed' || index < currentIndex || (task.status === 'failed' && index < completedFromProgress)) {
      status = 'completed'
    } else if (index === currentIndex) {
      status = 'in_progress'
    }

    return { id: PROCESSING_SEQUENCE[index], ...copy, status }
  })
}

function statusDescription(task: ParseTask, isDevMode: boolean) {
  if (task.status === 'failed') {
    return task.errorMessage ?? STATUS_COPY.failed.detail
  }

  if (isDevMode) {
    return `${STATUS_COPY[task.status].detail} 当前契约进度 ${task.progress}%。`
  }

  return STATUS_COPY[task.status].detail
}

export function TaskPage() {
  const { isDevMode } = useDevMode()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const taskId = searchParams.get('task')
  const [tasks, setTasks] = useState(() => getParseTasks())

  useEffect(() => {
    const timer = window.setInterval(() => setTasks(getParseTasks()), 900)
    return () => window.clearInterval(timer)
  }, [])

  const selectedTask = useMemo(() => {
    if (taskId) return tasks.find((task) => task.id === taskId) ?? getParseTask(taskId)
    return tasks[0] ?? null
  }, [taskId, tasks])

  useEffect(() => {
    if (!taskId && tasks[0]) {
      setSearchParams({ task: tasks[0].id }, { replace: true })
    }
  }, [setSearchParams, taskId, tasks])

  if (!selectedTask) {
    return (
      <PageFrame
        hero={
          <PageHero
            eyebrow="Parse Tasks"
            title="还没有解析任务"
            description="先回到首页创建一条解析任务，再回来查看规范的状态流转。"
            tag={isDevMode ? 'Step 8 Empty' : undefined}
            asideTitle="先创建任务"
            asideText="页面不会用静态占位任务冒充真实演示链路。"
          />
        }
      >
        <div className={styles.layout}>
          <DemoFlow current="task" />
          <section className={styles.emptyCard}>
            <h3>当前没有可展示的任务流</h3>
            <p>回首页一键开始完整演示，即可进入可追踪、可失败、可重试的任务状态。</p>
            <button type="button" className={styles.primaryButton} onClick={() => navigate('/')}>回首页开始演示</button>
          </section>
        </div>
      </PageFrame>
    )
  }

  const result = selectedTask.resultAvailable ? getParseResult(selectedTask.id) : null
  const stages = buildStageRows(selectedTask)
  const displayTitle = isDevMode
    ? selectedTask.source.title
    : getReadableVideoTitle(selectedTask.source.title, result?.summary.style ?? '手势舞', 'task')
  const hasPractice = getPracticeRecords().some((record) => record.taskId === selectedTask.id)

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Parse Tasks"
          title="解析任务页让每个处理阶段可见"
          description={
            isDevMode
              ? '任务页现已直接使用 SHARED_CONTRACT v1 的细分状态、进度和 resultAvailable，不再使用简化 in_progress 状态。'
              : '你可以看到视频正在预处理、分析节拍、识别姿态还是生成动作拆解。'
          }
          tag={isDevMode ? 'Contract-aligned Task Flow' : undefined}
          asideTitle={displayTitle}
          asideText={statusDescription(selectedTask, isDevMode)}
          asideSteps={['首页创建任务', '按契约状态跟踪进度', '完成后进入结果页，失败则原地重试']}
        />
      }
    >
      <div className={styles.layout}>
        <DemoFlow
          current="task"
          taskId={selectedTask.id}
          hasResult={selectedTask.resultAvailable}
          hasPractice={hasPractice}
        />

        <section className={styles.summaryGrid}>
          <article className={styles.summaryCard}>
            <span className={styles.summaryLabel}>当前状态</span>
            <strong>{STATUS_COPY[selectedTask.status].label}</strong>
            <p>{statusDescription(selectedTask, isDevMode)}</p>
          </article>
          <article className={styles.summaryCard}>
            <span className={styles.summaryLabel}>契约进度</span>
            <strong>{selectedTask.progress}%</strong>
            <p>progress 始终保持 0–100；只有完成后 resultAvailable 才会变为 true。</p>
          </article>
          <article className={styles.summaryCard}>
            <span className={styles.summaryLabel}>当前执行阶段</span>
            <strong>{STATUS_COPY[selectedTask.status].stage}</strong>
            <p>{selectedTask.resultAvailable ? '结果已安全绑定到当前任务。' : '结果未就绪前不会把任务冒充为解析结果。'}</p>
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
                  key={task.id}
                  type="button"
                  className={`${styles.taskItem} ${task.id === selectedTask.id ? styles.taskItemActive : ''}`}
                  onClick={() => setSearchParams({ task: task.id })}
                >
                  <div className={styles.taskMain}>
                    <span className={`${styles.statusPill} ${styles[`status${statusTone(task.status)}`]}`}>
                      {STATUS_COPY[task.status].label}
                    </span>
                    <strong>{task.source.title}</strong>
                    <p>{statusDescription(task, isDevMode)}</p>
                  </div>
                  <div className={styles.taskMeta}>
                    <span>{task.progress}%</span>
                    <span>{task.resultAvailable ? '结果可用' : '结果未就绪'}</span>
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
              <span>{selectedTask.source.inputUrl ?? selectedTask.source.originalFilename ?? '未提供输入名称'}</span>
              <span>任务 ID：{selectedTask.id}</span>
            </div>

            <div className={styles.pipelineList}>
              {stages.map((stage) => (
                <article key={stage.id} className={styles.pipelineItem}>
                  <div className={`${styles.pipelineDot} ${styles[`dot${stage.status}`]}`} />
                  <div>
                    <strong>{stage.stage} · {stageStatusLabel(stage.status)}</strong>
                    <p>{stage.detail}</p>
                  </div>
                </article>
              ))}
            </div>

            <div className={styles.noteCard}>
              <strong>{selectedTask.status === 'failed' ? '失败说明' : result ? '低置信度提醒' : '结果门禁'}</strong>
              {selectedTask.status === 'failed' ? (
                <p>{selectedTask.errorMessage}</p>
              ) : result?.lowConfidenceNotes.length ? (
                <ul className={styles.noteList}>
                  {result.lowConfidenceNotes.map((note) => <li key={note}>{note}</li>)}
                </ul>
              ) : (
                <p>{result ? '当前结果置信度整体稳定，可以进入结果页。' : '任务未完成前，结果页与练习页保持锁定。'}</p>
              )}
            </div>

            <div className={styles.actions}>
              {selectedTask.resultAvailable ? (
                <button type="button" className={styles.primaryButton} onClick={() => navigate(`/results?task=${selectedTask.id}`)}>
                  进入结果页
                </button>
              ) : null}
              {selectedTask.status === 'failed' ? (
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={() => {
                    retryParseTask(selectedTask.id)
                    setTasks(getParseTasks())
                  }}
                >
                  重试任务
                </button>
              ) : null}
              <button type="button" className={styles.ghostButton} onClick={() => navigate('/')}>返回首页继续创建</button>
            </div>
          </section>
        </section>
      </div>
    </PageFrame>
  )
}
