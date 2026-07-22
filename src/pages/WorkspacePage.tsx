import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { DemoFlow } from '../features/demo-flow/DemoFlow'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { getParseResult } from '../features/parse/store'
import { demoPracticeResult } from '../features/practice/demoResult'
import { PracticeWorkspace } from '../features/practice/PracticeWorkspace'
import { getPracticeRecords } from '../features/progress/store'
import styles from './WorkspacePage.module.css'

export function WorkspacePage() {
  const { isDevMode } = useDevMode()
  const [searchParams] = useSearchParams()
  const taskId = searchParams.get('task')
  const savedResult = useMemo(() => getParseResult(taskId), [taskId])
  const result = savedResult ?? demoPracticeResult
  const isDemo = !savedResult && !taskId
  const hasMissingTask = Boolean(taskId && !savedResult)
  const hasPractice = useMemo(
    () => getPracticeRecords().some((record) => record.taskId === result.taskId),
    [result.taskId],
  )

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Practice Workspace"
          title="四栏练习工作台"
          description={
            isDevMode
              ? 'Step 8 把结果页选中的解析任务带入同一套练习状态，完成后继续写入 Step 7 成长记录。'
              : '小白可以先用 0.75× 慢速看清手势，再切背面视角同方向跟练，一次只攻克一段。'
          }
          tag={isDevMode ? 'Step 8 Practice Handoff' : undefined}
          asideTitle="为什么小白跟得上"
          asideText="片段、双视角、慢速、循环和动作提示共用同一进度，不需要在多个工具之间来回找拍子。"
          asideSteps={['一次只选一个练习片段', '用 0.75× 和背面视角跟练', '主动完成后进入成长摘要']}
        />
      }
    >
      <div className={styles.layout}>
        <DemoFlow
          current="practice"
          taskId={savedResult?.taskId ?? taskId}
          hasResult={Boolean(savedResult) || isDemo}
          hasPractice={hasPractice}
        />

        {hasMissingTask ? (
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
          <PracticeWorkspace result={result} isDemo={isDemo} />
        )}
      </div>
    </PageFrame>
  )
}
