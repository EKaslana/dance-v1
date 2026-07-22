import { Link } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { DemoFlow } from '../features/demo-flow/DemoFlow'
import styles from './NotFoundPage.module.css'

export function NotFoundPage() {
  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Fallback / 404"
          title="这一步没有对应页面"
          description="当前地址不在演示链路中，但已保存的解析结果和练习记录不会因此丢失。"
          asideTitle="回到可继续的位置"
          asideText="从首页重新开始，或用顶部导航回到结果、练习与成长页面。"
          asideSteps={['检查当前地址', '返回首页', '重新进入完整演示']}
        />
      }
    >
      <div className={styles.layout}>
        <DemoFlow current="home" />
        <section className={styles.card} role="status">
          <span>404 / Route Fallback</span>
          <h2>页面没有找到，演示数据仍然安全</h2>
          <p>这是一条可恢复的兜底路径，不会让观众停在空白页，也不会自动创建或清除任务。</p>
          <Link to="/">返回首页</Link>
        </section>
      </div>
    </PageFrame>
  )
}
