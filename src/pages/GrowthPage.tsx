import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { SkeletonPanel } from '../components/ui/SkeletonPanel'
import { useDevMode } from '../features/dev-mode/useDevMode'
import styles from './GrowthPage.module.css'

export function GrowthPage() {
  const { isDevMode } = useDevMode()

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Growth Summary"
          title="练习结果摘要"
          description={
            isDevMode
              ? '这页不做复杂看板，只保留已练视频数、已练片段数、最近突破和下一步建议，让产品看起来不是一次性解析工具。'
              : '这里会汇总你的练习结果，包括已练内容、最近突破和下一步建议，方便你持续跟练。'
          }
          tag={isDevMode ? 'Light Retention' : undefined}
          asideTitle="结果沉淀入口"
          asideText={
            isDevMode
              ? 'Step 1 先把摘要位置定下来，后续才能自然接上练习记录、下一步建议和最小留存闭环。'
              : '这里会总结你已经练过什么、最近突破了什么，以及下一步建议继续练哪里。'
          }
        />
      }
    >
      <div className={styles.layout}>
        <section className={styles.metrics}>
          <SkeletonPanel
            title="已练视频数"
            description={isDevMode ? '第一排摘要块之一，后续展示累计练习视频数量。' : '这里会记录你已经练过多少条视频。'}
            height={160}
          />
          <SkeletonPanel
            title="已练片段数"
            description={isDevMode ? '第一排摘要块之一，后续展示累计完成的片段练习数。' : '这里会记录你累计完成了多少个练习片段。'}
            height={160}
          />
          <SkeletonPanel
            title="最近突破片段"
            description={isDevMode ? '第一排摘要块之一，后续突出最近完成或提升明显的片段。' : '这里会突出你最近练得最有进展的一段。'}
            height={160}
          />
        </section>

        <SkeletonPanel
          title="下一步建议区"
          description={isDevMode ? '第二排整宽区域，后续承接基于练习记录生成的补练建议和下一条推荐路径。' : '这里会告诉你下一步更适合继续练哪一段、补哪一个动作。'}
          height={220}
        />
      </div>
    </PageFrame>
  )
}
