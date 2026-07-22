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
              ? 'Step 6 已把片段、双视角、慢速播放、循环策略和动作提示收束为同一套练习状态。'
              : '选定片段，同时对照原视频、背面跟练和简化动作提示，先把一段练清楚。'
          }
          tag={isDevMode ? 'Step 6 Interactive' : undefined}
          asideTitle="从观看进入跟练"
          asideText="两个视角共用同一播放进度，切片段、切视角、改倍速时，动作提示会同步更新。"
          asideSteps={['选择或勾选练习片段', '切换 A/B 独立视角', '用 0.75× 慢速循环跟练']}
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
