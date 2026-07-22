import { Link } from 'react-router-dom'
import styles from './DemoFlow.module.css'

export type DemoFlowStep = 'home' | 'task' | 'result' | 'practice' | 'growth'

type DemoFlowProps = {
  current: DemoFlowStep
  taskId?: string | null
  hasResult?: boolean
  hasPractice?: boolean
}

type FlowStep = {
  id: DemoFlowStep
  label: string
  hint: string
  pathname: string
}

const FLOW_STEPS: FlowStep[] = [
  { id: 'home', label: '首页', hint: '发现视频', pathname: '/' },
  { id: 'task', label: '解析任务', hint: '跟踪进度', pathname: '/tasks' },
  { id: 'result', label: '学习结果', hint: '选择片段', pathname: '/results' },
  { id: 'practice', label: '片段练习', hint: '慢速跟练', pathname: '/workspace' },
  { id: 'growth', label: '成长沉淀', hint: '保存完成感', pathname: '/growth' },
]

function canVisitStep(
  step: DemoFlowStep,
  taskId: string | null,
  hasResult: boolean,
  hasPractice: boolean,
) {
  if (step === 'home') return true
  if (step === 'task') return Boolean(taskId)
  if (step === 'result' || step === 'practice') return Boolean(taskId && hasResult)
  return hasPractice
}

function getStepTarget(pathname: string, taskId: string | null) {
  if (!taskId || pathname === '/') return pathname
  return `${pathname}?task=${encodeURIComponent(taskId)}`
}

export function DemoFlow({
  current,
  taskId = null,
  hasResult = false,
  hasPractice = false,
}: DemoFlowProps) {
  const currentIndex = FLOW_STEPS.findIndex((step) => step.id === current)

  return (
    <nav className={styles.flow} aria-label="完整演示流程">
      <ol className={styles.steps}>
        {FLOW_STEPS.map((step, index) => {
          const isCurrent = step.id === current
          const isAvailable = canVisitStep(step.id, taskId, hasResult, hasPractice)
          const state = isCurrent ? 'current' : index < currentIndex ? 'visited' : isAvailable ? 'available' : 'locked'
          const content = (
            <>
              <span className={styles.index} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <span className={styles.copy}>
                <strong>{step.label}</strong>
                <small>{isCurrent ? '当前步骤' : step.hint}</small>
              </span>
            </>
          )

          return (
            <li className={styles.step} data-state={state} key={step.id}>
              {isCurrent ? (
                <span className={styles.stepBody} aria-current="step">
                  {content}
                </span>
              ) : isAvailable ? (
                <Link className={styles.stepBody} to={getStepTarget(step.pathname, taskId)}>
                  {content}
                </Link>
              ) : (
                <span className={styles.stepBody} aria-disabled="true">
                  {content}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
