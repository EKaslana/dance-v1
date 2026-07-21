import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { SkeletonPanel } from '../components/ui/SkeletonPanel'
import { useDevMode } from '../features/dev-mode/useDevMode'
import styles from './WorkspacePage.module.css'

export function WorkspacePage() {
  const { isDevMode } = useDevMode()

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Practice Workspace"
          title="四栏练习工作台"
          description={
            isDevMode
              ? '桌面端优先保留片段栏、双视频槽位和动作拆解区，底部预留练习控制区，占住产品最核心的学习工作台结构。'
              : '这里会是最核心的跟练页面：选片段、看双视角、对照动作提示，直接在一个工作台里练起来。'
          }
          tag={isDevMode ? 'Core Page' : undefined}
          asideTitle="四栏先于交互"
          asideText={
            isDevMode
              ? 'Step 1 只做结构定型，不接视频和动作数据；重点是让页面一眼看出它比原视频学习更有价值。'
              : '这里会是后续真正跟练的核心页面：左边选片段，中间看双视角，右边看动作提示。'
          }
        />
      }
    >
      <div className={styles.layout}>
        <section className={styles.grid}>
          <SkeletonPanel
            title="片段栏"
            description={isDevMode ? '第一栏较窄，后续用于勾选片段、快速切换段落与练习顺序。' : '这里会列出可练习的片段，方便你逐段切换和反复练。'}
            height={420}
          />
          <SkeletonPanel
            title="视频槽位 A"
            description={isDevMode ? '第二栏主视区，默认承接原视频或主视角学习内容。' : '这里会放主视角视频，帮助你先看清当前片段的整体动作。'}
            height={420}
          />
          <SkeletonPanel
            title="视频槽位 B"
            description={isDevMode ? '第三栏主视区，默认承接补充视角、正面或背面资源。' : '这里会放补充视角，方便你对照动作方向和身体线路。'}
            height={420}
          />
          <SkeletonPanel
            title="动作拆解区"
            description={isDevMode ? '第四栏中等偏宽，后续承接动作步骤、提示词与错误提醒。' : '这里会显示动作提示、练习要点和常见错误，帮助你知道该怎么练。'}
            height={420}
          />
        </section>

        <SkeletonPanel
          title="练习控制区"
          description={isDevMode ? '预留在四栏下方，后续放入倍速、循环、连续播放和 A/B 对照控制。' : '这里会提供倍速、循环和对照播放，让你更方便地重复练同一段。'}
          height={108}
        />
      </div>
    </PageFrame>
  )
}
