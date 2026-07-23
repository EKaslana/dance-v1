import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { DemoFlow } from '../features/demo-flow/DemoFlow'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { parseRepositoryKind } from '../features/parse/repository'
import { parseService } from '../features/parse/service'
import { getParseResult, isLocalParseResultRevision, saveParseResult } from '../features/parse/store'
import type { ParseResult } from '../features/parse/types'
import { DEMO_TASK_ID, demoPracticeResult } from '../features/practice/demoResult'
import { PracticeWorkspace } from '../features/practice/PracticeWorkspace'
import { getPracticeRecords } from '../features/progress/store'
import styles from './WorkspacePage.module.css'

export function WorkspacePage() {
  const { isDevMode } = useDevMode()
  const [searchParams] = useSearchParams()
  const taskId = searchParams.get('task')
  const requestedSegmentId = searchParams.get('segment')
  const isDemo = !taskId || taskId === DEMO_TASK_ID
  const cachedResult = useMemo(
    () => (isDemo ? demoPracticeResult : getParseResult(taskId)),
    [isDemo, taskId],
  )
  const shouldRefreshFromApi = parseRepositoryKind === 'api' && Boolean(taskId) && !isDemo
  const [savedResult, setSavedResult] = useState<ParseResult | null>(shouldRefreshFromApi ? null : cachedResult)
  const [isResultLoading, setIsResultLoading] = useState(Boolean(taskId && (!cachedResult || shouldRefreshFromApi)))
  const result = savedResult ?? demoPracticeResult
  const hasMissingTask = Boolean(taskId && !savedResult && !isResultLoading)
  const [hasPractice, setHasPractice] = useState(
    () => getPracticeRecords().some((record) => record.taskId === result.taskId),
  )

  useEffect(() => {
    setHasPractice(getPracticeRecords().some((record) => record.taskId === result.taskId))
  }, [result.taskId])

  useEffect(() => {
    let isActive = true
    const localResult = isDemo ? demoPracticeResult : taskId ? getParseResult(taskId) : null

    setSavedResult(shouldRefreshFromApi ? null : localResult)

    if (isDemo || (localResult && !shouldRefreshFromApi)) {
      setIsResultLoading(false)
      return () => {
        isActive = false
      }
    }

    setIsResultLoading(true)
    void parseService
      .getResult(taskId)
      .then((nextResult) => {
        if (!isActive) return
        const displayResult =
          localResult && isLocalParseResultRevision(localResult, nextResult)
            ? localResult
            : nextResult
        saveParseResult(displayResult)
        setSavedResult(displayResult)
      })
      .catch(() => {
        if (isActive) setSavedResult(null)
      })
      .finally(() => {
        if (isActive) setIsResultLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [isDemo, shouldRefreshFromApi, taskId])

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Practice Workspace"
          title="四栏练习工作台"
          description={
            isDevMode
              ? 'Step 8 把结果页选中的解析任务带入同一套练习状态，完成后继续写入 Step 7 成长记录。'
              : '小白可以先用 0.75× 慢速看清手势，再切原视频镜像按同侧方向跟练，一次只攻克一段。'
          }
          tag={isDevMode ? 'Step 8 Practice Handoff' : undefined}
          asideTitle="为什么小白跟得上"
          asideText="片段、双视角、慢速、循环和动作提示共用同一进度，不需要在多个工具之间来回找拍子。"
          asideSteps={['一次只选一个练习片段', '用 0.75× 和原视频镜像跟练', '主动完成后进入成长摘要']}
        />
      }
    >
      <div className={styles.layout}>
        <div className={styles.desktopFlow}>
          <DemoFlow
            current="practice"
            taskId={savedResult?.taskId ?? taskId}
            hasResult={Boolean(savedResult) || isDemo}
            hasPractice={hasPractice}
          />
        </div>

        {isResultLoading ? (
          <section className={styles.emptyState} role="status">
            <span>正在恢复结果</span>
            <h2>正在按任务 ID 读取练习数据</h2>
            <p>结果返回后会自动打开对应的片段、视角和动作拆解。</p>
          </section>
        ) : hasMissingTask ? (
          <section className={styles.emptyState} role="status">
            <span>找不到对应结果</span>
            <h2>这条任务暂时不能进入练习工作台</h2>
            <p>请回到解析结果页选择一条已完成的任务，或移除当前链接中的 task 参数查看演示工作台。</p>
            <div className={styles.emptyActions}>
              <Link to={taskId ? `/results?task=${encodeURIComponent(taskId)}` : '/results'}>回解析结果页</Link>
              <Link to="/workspace">打开兜底演示工作台</Link>
            </div>
          </section>
        ) : (
          <PracticeWorkspace
            result={result}
            isDemo={isDemo}
            initialSegmentId={requestedSegmentId}
            onPracticeComplete={() => setHasPractice(true)}
          />
        )}
      </div>
    </PageFrame>
  )
}
