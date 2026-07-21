import { Outlet } from 'react-router-dom'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { TopLineNav } from '../components/navigation/TopLineNav'
import styles from './AppShell.module.css'

const navItems = [
  { label: '首页', to: '/' },
  { label: '解析结果', to: '/results' },
  { label: '练习工作台', to: '/workspace' },
  { label: '成长摘要', to: '/growth' },
]

export function AppShell() {
  const { isDevMode, toggleDevMode } = useDevMode()

  return (
    <div className={styles.shell}>
      <div className={styles.glowA} aria-hidden="true" />
      <div className={styles.glowB} aria-hidden="true" />

      <header className={styles.header}>
        <div className={styles.brandBlock}>
          <span className={styles.brandKicker}>Douyin Dance AI</span>
          <div>
            <h1 className={styles.brandTitle}>舞刻</h1>
            <p className={styles.brandSubtitle}>抖音舞蹈视频解析跟练工作台</p>
          </div>
        </div>

        <TopLineNav
          items={navItems}
          accentColor="#A855F7"
          textColor="#cbc4ea"
          markerColor="rgba(103, 184, 255, 0.52)"
          showIndex
          showMarker
          proximityRadius={132}
          maxShift={14}
          falloff="smooth"
          markerLength={44}
          itemGap={18}
          fontSize={1}
          smoothing={130}
          defaultActive={0}
        />

        <div className={styles.systemMeta}>
          {isDevMode ? <span className={styles.metaChip}>Step Build View</span> : null}
          {isDevMode ? <span className={styles.metaHint}>Desktop First</span> : null}
          <button className={styles.modeToggle} type="button" onClick={toggleDevMode}>
            {isDevMode ? '切换到用户视图' : '切换到开发视图'}
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  )
}
