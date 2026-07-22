import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { getParseResult } from '../features/parse/store'
import { demoPracticeResult } from '../features/practice/demoResult'
import { PracticeWorkspace } from '../features/practice/PracticeWorkspace'
import styles from './WorkspacePage.module.css'

export function WorkspacePage() {
  const { isDevMode } = useDevMode()
  const [searchParams] = useSearchParams()
  const taskId = searchParams.get('task')
  const savedResult = useMemo(() => getParseResult(taskId), [taskId])
  const result = savedResult ?? demoPracticeResult
  const isDemo = !savedResult && !taskId
  const hasMissingTask = Boolean(taskId && !savedResult)

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Practice Workspace"
          title="四栏练习工作台"
          description={
            isDevMode
              ? 'Step 5 已将 ParseResult 的片段、视角资源与动作拆解映射到同一个响应式工作台，播放联动留待 Step 6。'
              : '选定片段，同时对照原视频、背面跟练和简化动作提示，先把一段练清楚。'
          }
          tag={isDevMode ? 'Step 5 Ready' : undefined}
          asideTitle="一个页面，四种信息"
          asideText="片段队列、A/B 视频、动作拆解和练习控制条已同时成立。"
          asideSteps={['选一个解析片段', '对照两个独立视角', '按动作口令逐步理解']}
        />
      }
    >
      <div className={styles.layout}>
        {hasMissingTask ? (
          <section className={styles.emptyState} role="status">
            <span>找不到对应结果</span>
            <h2>这条任务暂时不能进入练习工作台</h2>
            <p>请回到解析结果页选择一条已完成的任务，或移除当前链接中的 task 参数查看演示工作台。</p>
          </section>
        ) : (
          <PracticeWorkspace result={result} isDemo={isDemo} />
        )}
      </div>
    </PageFrame>
  )
}
