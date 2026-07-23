import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { DemoFlow } from '../features/demo-flow/DemoFlow'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { getReadableVideoTitle } from '../features/parse/presentation'
import { ParseRepositoryError } from '../features/parse/repository'
import { getParseErrorMessage, parseService } from '../features/parse/service'
import type { ParseResult, ParseTask, ParseTaskStatus } from '../features/parse/types'
import {
  DEMO_TASK_ID,
  demoParseTask,
  demoPracticeResult,
} from '../features/practice/demoResult'
import { getPracticeRecords } from '../features/progress/store'
import styles from './TaskPage.module.css'

const STATUS_COPY: Record<ParseTaskStatus, { label: string; stage: string; detail: string }> = {
  pending: { label: '待解析', stage: '任务已建立', detail: '视频已入队，等待解析服务开始处理。' },
  preprocessing: { label: '预处理中', stage: '视频预处理', detail: '正在校验视频基础信息与可用性。' },
  rhythm_analyzing: { label: '节拍分析中', stage: '节拍与乐句分析', detail: '正在识别拍点、强拍和乐句边界。' },
  pose_analyzing: { label: '姿态分析中', stage: '姿态与方向分析', detail: '正在识别手部路径、方向变化和能量峰值。' },
  segmenting: { label: '片段生成中', stage: '学习片段切分', detail: '正在把拍点与动作变化合并为学习片段。' },
  breakdown_generating: { label: '拆解生成中', stage: '动作拆解与视角准备', detail: '正在整理动作说明、练习步骤与跟练视角。' },
  completed: { label: '已完成', stage: '结果已就绪', detail: '解析结果已与任务 ID 绑定，可以进入结果页。' },
  failed: { label: '解析失败', stage: '等待恢复', detail: '当前任务已停止，可以创建一个新的任务再次尝试。' },
}

const CONTRACT_SEQUENCE = [
  { id: 'pending', label: '待解析', detail: '任务持久化后进入等待队列。' },
  { id: 'preprocessing', label: '视频预处理', detail: '校验视频基础信息与可用性。' },
  { id: 'rhythm_analyzing', label: '节拍分析', detail: '识别拍点、强拍和乐句边界。' },
  { id: 'pose_analyzing', label: '姿态分析', detail: '识别动作路径、方向变化和能量峰值。' },
  { id: 'segmenting', label: '学习片段切分', detail: '按照节拍与动作变化生成学习片段。' },
  { id: 'breakdown_generating', label: '动作拆解生成', detail: '整理动作说明、练习步骤与跟练视角。' },
  { id: 'completed', label: '结果就绪', detail: '结果可用后任务进入完成态。' },
]

function statusTone(status: ParseTaskStatus) {
  if (status === 'pending' || status === 'completed' || status === 'failed') return status
  return 'in_progress'
}

function isTerminalTask(task: ParseTask) {
  return task.status === 'completed' || task.status === 'failed'
}

function progressDescription(status: ParseTaskStatus) {
  const descriptions: Record<ParseTaskStatus, string> = {
    pending: '视频已进入队列，系统正在准备开始解析。',
    preprocessing: '正在检查视频并准备解析，请稍候。',
    rhythm_analyzing: '正在识别音乐节拍和停顿位置，请稍候。',
    pose_analyzing: '正在分析身体与手部动作，这一步可能需要几分钟。',
    segmenting: '正在根据节拍和动作变化生成练习片段。',
    breakdown_generating: '正在整理动作说明和跟练视角，即将完成。',
    completed: '解析已完成，可以进入结果页查看片段和动作拆解。',
    failed: '解析已停止，请查看下方的失败说明后重试。',
  }

  return descriptions[status]
}

function progressIndicatorState(status: ParseTaskStatus) {
  if (status === 'completed' || status === 'failed') return status
  return 'running'
}

function progressStateLabel(status: ParseTaskStatus) {
  if (status === 'pending') return '等待开始'
  if (status === 'completed') return '解析完成'
  if (status === 'failed') return '处理异常'
  return '正在解析'
}

function pipelineStageTone(status: ParseTaskStatus, stageIndex: number) {
  if (status === 'failed') return 'pending'
  if (status === 'completed') return 'completed'

  const currentIndex = CONTRACT_SEQUENCE.findIndex((stage) => stage.id === status)
  if (stageIndex < currentIndex) return 'completed'
  if (stageIndex === currentIndex) return 'in_progress'
  return 'pending'
}

function statusDescription(task: ParseTask, isDevMode: boolean) {
  if (task.status === 'failed') {
    return task.errorMessage ?? STATUS_COPY.failed.detail
  }

  if (isDevMode) {
    return `${STATUS_COPY[task.status].detail} 当前解析进度 ${task.progress}%。`
  }

  return STATUS_COPY[task.status].detail
}

export function TaskPage() {
  const { isDevMode } = useDevMode()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const taskId = searchParams.get('task')
  const isDemoTask = taskId === DEMO_TASK_ID
  const [tasks, setTasks] = useState<ParseTask[]>([])
  const [result, setResult] = useState<ParseResult | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [retryError, setRetryError] = useState('')
  const [retryingTaskId, setRetryingTaskId] = useState<string | null>(null)

  useEffect(() => {
    if (taskId) return

    let isActive = true

    async function loadLatestTask() {
      try {
        const listedTasks = await parseService.listTasks()
        if (isActive) setTasks(listedTasks.slice(0, 1))
      } catch {
        // Keep the last valid snapshot while the repository is temporarily unavailable.
      } finally {
        if (isActive) setIsLoading(false)
      }
    }

    void loadLatestTask()
    return () => {
      isActive = false
    }
  }, [taskId])

  useEffect(() => {
    if (!taskId || isDemoTask) return

    const selectedTaskId = taskId
    let isActive = true
    let pollTimer: number | null = null
    setIsLoading(true)

    async function pollSelectedTask() {
      try {
        const nextTask = await parseService.getTask(selectedTaskId)
        if (!isActive) return

        setTasks([nextTask])

        if (!isTerminalTask(nextTask)) {
          pollTimer = window.setTimeout(() => void pollSelectedTask(), 1_500)
        }
      } catch (error) {
        if (
          isActive &&
          !(error instanceof ParseRepositoryError && error.code === 'TASK_NOT_FOUND')
        ) {
          pollTimer = window.setTimeout(() => void pollSelectedTask(), 1_500)
        }
      } finally {
        if (isActive) setIsLoading(false)
      }
    }

    void pollSelectedTask()
    return () => {
      isActive = false
      if (pollTimer !== null) window.clearTimeout(pollTimer)
    }
  }, [isDemoTask, taskId])

  useEffect(() => {
    if (!isDemoTask) return

    setTasks([demoParseTask])
    setResult(demoPracticeResult)
    setIsLoading(false)
  }, [isDemoTask])

  const selectedTask = useMemo(() => {
    if (taskId) return tasks.find((task) => task.id === taskId) ?? null
    return tasks[0] ?? null
  }, [taskId, tasks])

  useEffect(() => {
    let isActive = true
    if (!selectedTask?.resultAvailable) {
      setResult(null)
      return () => {
        isActive = false
      }
    }

    if (selectedTask.id === DEMO_TASK_ID) {
      setResult(demoPracticeResult)
      setIsLoading(false)
      return () => {
        isActive = false
      }
    }

    void parseService
      .getResult(selectedTask.id)
      .then((nextResult) => {
        if (isActive) setResult(nextResult)
      })
      .catch(() => {
        if (isActive) setResult(null)
      })

    return () => {
      isActive = false
    }
  }, [selectedTask?.id, selectedTask?.resultAvailable])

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
            title={isLoading ? '正在读取解析任务' : '还没有解析任务'}
            description={isLoading ? '正在从任务仓库恢复最新状态。' : '先回到首页创建一条解析任务，再回来查看规范的状态流转。'}
            tag={isDevMode ? 'Step 8 Empty' : undefined}
            asideTitle="先创建任务"
            asideText="页面不会用静态占位任务冒充真实演示链路。"
          />
        }
      >
        <div className={styles.layout}>
          <DemoFlow current="task" />
          <section className={styles.emptyCard}>
            <h3>{isLoading ? '任务加载中' : '当前没有可展示的任务流'}</h3>
            <p>{isLoading ? '请稍候，页面会自动更新。' : '回首页一键开始完整演示，即可进入可追踪、可失败、可重试的任务状态。'}</p>
            {!isLoading ? <button type="button" className={styles.primaryButton} onClick={() => navigate('/')}>回首页开始演示</button> : null}
          </section>
        </div>
      </PageFrame>
    )
  }

  const styleLabel = result?.summary.style?.trim() || '舞蹈'
  const displayTitle = isDevMode
    ? selectedTask.source.title
    : getReadableVideoTitle(selectedTask.source.title, styleLabel, 'task')
  const hasPractice = getPracticeRecords().some((record) => record.taskId === selectedTask.id)
  const canRetryFromUrl = Boolean(selectedTask.source.inputUrl)

  async function handleRetry(task: ParseTask) {
    setRetryError('')
    setRetryingTaskId(task.id)
    try {
      const nextTask = await parseService.retryTask(task)
      setTasks([nextTask])
      setSearchParams({ task: nextTask.id })
    } catch (error) {
      setRetryError(getParseErrorMessage(error))
    } finally {
      setRetryingTaskId(null)
    }
  }

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Parse Tasks"
          title="解析任务页让当前状态与契约顺序可见"
          description={
            isDevMode
              ? '任务页现已直接使用 SHARED_CONTRACT v1.2 的细分状态、进度和 resultAvailable，不再使用简化 in_progress 状态。'
              : '你可以看到后端当前返回的任务状态，也可以了解完整解析流程的约定顺序。'
          }
          tag={isDevMode ? 'Contract-aligned Task Flow' : undefined}
          asideTitle={displayTitle}
          asideText={statusDescription(selectedTask, isDevMode)}
          asideSteps={[
            '首页创建任务',
            '按后端状态跟踪进度',
            selectedTask.status === 'failed' && !canRetryFromUrl
              ? '本地文件任务失败后需要重新选择视频'
              : '完成后进入结果页，URL 任务可创建新任务重试',
          ]}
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

        <section className={styles.taskGrid}>
          <div className={styles.taskOverview}>
            <section className={styles.listCard}>
              <div className={styles.sectionHead}>
                <span className={styles.panelKicker}>Current Task</span>
                <h3 className={styles.sectionTitle}>当前解析任务</h3>
              </div>
              <div className={styles.taskList}>
                <article className={`${styles.taskItem} ${styles.taskItemActive}`}>
                  <div className={styles.taskMain}>
                    <span className={`${styles.statusPill} ${styles[`status${statusTone(selectedTask.status)}`]}`}>
                      {STATUS_COPY[selectedTask.status].label}
                    </span>
                    <strong>{selectedTask.source.title}</strong>
                    <p>{statusDescription(selectedTask, isDevMode)}</p>
                  </div>
                  <div className={styles.taskMeta}>
                    <span>{selectedTask.progress}%</span>
                    <span>{selectedTask.resultAvailable ? '结果可用' : '结果未就绪'}</span>
                  </div>
                </article>
              </div>
            </section>

            <section className={styles.summaryGrid} aria-label="当前任务解析状态">
              <article className={styles.summaryCard}>
                <span className={styles.summaryLabel}>当前状态</span>
                <strong>{STATUS_COPY[selectedTask.status].label}</strong>
                <p>{statusDescription(selectedTask, isDevMode)}</p>
              </article>
              <article className={styles.summaryCard} role="status" aria-live="polite">
                <div className={styles.progressHeader}>
                  <span className={styles.summaryLabel}>解析进度</span>
                  <span
                    className={styles.progressIndicator}
                    data-state={progressIndicatorState(selectedTask.status)}
                    role="img"
                    aria-label={
                      selectedTask.status === 'completed'
                        ? '解析已完成'
                        : selectedTask.status === 'failed'
                          ? '解析已停止'
                          : '解析正在进行'
                    }
                  >
                    {selectedTask.status === 'completed' ? '✓' : selectedTask.status === 'failed' ? '!' : ''}
                  </span>
                </div>
                <div className={styles.progressValue}>
                  <strong>{selectedTask.progress}%</strong>
                  <span>{progressStateLabel(selectedTask.status)}</span>
                </div>
                <p>{progressDescription(selectedTask.status)}</p>
              </article>
              <article className={styles.summaryCard}>
                <span className={styles.summaryLabel}>当前执行阶段</span>
                <strong>{STATUS_COPY[selectedTask.status].stage}</strong>
                <p>{selectedTask.resultAvailable ? '结果已安全绑定到当前任务。' : '结果未就绪前不会把任务冒充为解析结果。'}</p>
              </article>
            </section>
          </div>

          <section className={styles.detailCard}>
            <div className={styles.sectionHead}>
              <span className={styles.panelKicker}>Task Detail</span>
              <h3 className={styles.sectionTitle}>任务详情与契约顺序</h3>
            </div>

            <div className={styles.detailMeta}>
              <span>{selectedTask.source.inputUrl ?? selectedTask.source.originalFilename ?? '未提供输入名称'}</span>
              <span>任务 ID：{selectedTask.id}</span>
            </div>

            <div className={styles.noteCard}>
              <strong>当前后端状态：{STATUS_COPY[selectedTask.status].label}</strong>
              <p>下方只说明共享契约规定的合法处理顺序，不根据 progress 推断任何阶段是否完成。</p>
            </div>

            <div className={styles.pipelineList} aria-label="共享契约规定的任务状态顺序">
              {CONTRACT_SEQUENCE.map((stage, index) => {
                const tone = pipelineStageTone(selectedTask.status, index)

                return (
                <article key={stage.id} className={styles.pipelineItem} data-state={tone}>
                  <div className={`${styles.pipelineDot} ${styles[`dot${tone}`]}`} />
                  <div>
                    <strong>{index + 1}. {stage.label}</strong>
                    <p>{stage.detail}</p>
                  </div>
                </article>
                )
              })}
            </div>

            <div className={styles.noteCard}>
              <strong>{selectedTask.status === 'failed' ? '失败说明' : result ? '低置信度提醒' : '结果门禁'}</strong>
              {selectedTask.status === 'failed' ? (
                <p>
                  {selectedTask.errorMessage ?? '解析任务失败，但服务未返回具体原因。'}
                  {!canRetryFromUrl && selectedTask.source.originalFilename
                    ? ` 由于浏览器不会在刷新后保留「${selectedTask.source.originalFilename}」，请回首页重新选择该视频。`
                    : ''}
                </p>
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
              {selectedTask.status === 'failed' && canRetryFromUrl ? (
                <button
                  type="button"
                  className={styles.primaryButton}
                  disabled={retryingTaskId === selectedTask.id}
                  onClick={() => void handleRetry(selectedTask)}
                >
                  {retryingTaskId === selectedTask.id ? '正在创建新任务...' : '创建新任务重试'}
                </button>
              ) : null}
              {selectedTask.status === 'failed' && !canRetryFromUrl ? (
                <button type="button" className={styles.primaryButton} onClick={() => navigate('/')}>
                  重新选择本地视频
                </button>
              ) : null}
              {retryError ? <p role="alert">{retryError}</p> : null}
              <button type="button" className={styles.ghostButton} onClick={() => navigate('/')}>返回首页继续创建</button>
            </div>
          </section>
        </section>
      </div>
    </PageFrame>
  )
}
