import { type MouseEvent, useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { TopLineNav } from '../components/navigation/TopLineNav'
import styles from './AppShell.module.css'

const navItems = [
  { label: '首页', to: '/' },
  { label: '解析结果', to: '/results' },
  { label: '练习工作台', to: '/workspace' },
  { label: '成长摘要', to: '/growth' },
]

const pageNames: Record<string, string> = {
  '/': '首页',
  '/tasks': '解析任务',
  '/results': '解析结果',
  '/workspace': '练习工作台',
  '/growth': '成长摘要',
}

export function AppShell() {
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const pageName = pageNames[location.pathname] ?? '页面未找到'
  const taskId = new URLSearchParams(location.search).get('task')
  const scopedNavItems = navItems.map((item) =>
    taskId && (item.to === '/results' || item.to === '/workspace')
      ? { ...item, to: `${item.to}?${new URLSearchParams({ task: taskId })}` }
      : item,
  )

  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true })
  }, [location.pathname, location.search])

  useEffect(() => {
    document.documentElement.classList.remove('h5-preview')
    window.localStorage.setItem('dance-display-mode', 'web')
  }, [])

  const handleSkipToContent = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    mainRef.current?.focus()
  }

  return (
    <div className={styles.shell} data-display-mode="web">
      <div className={styles.glowA} aria-hidden="true" />
      <div className={styles.glowB} aria-hidden="true" />
      <a className={styles.skipLink} href="#main-content" onClick={handleSkipToContent}>跳到主要内容</a>

      <header className={styles.header}>
        <div className={styles.brandBlock}>
          <span className={styles.brandKicker}>Douyin Dance AI</span>
          <div>
            <h1 className={styles.brandTitle}>舞刻</h1>
            <p className={styles.brandSubtitle}>抖音舞蹈视频解析跟练工作台</p>
          </div>
        </div>

        <div className={styles.navSlot}>
          <TopLineNav
            items={scopedNavItems}
            accentColor="#A855F7"
            textColor="#cbc4ea"
            markerColor="rgba(103, 184, 255, 0.52)"
            showIndex
            showMarker
            maxShift={14}
            markerLength={44}
            itemGap={18}
            fontSize={1}
          />
        </div>

      </header>

      <p className={styles.routeAnnouncement} role="status" aria-live="polite" aria-atomic="true">
        {pageName}页面已加载
      </p>

      <main
        id="main-content"
        ref={mainRef}
        className={styles.main}
        tabIndex={-1}
        aria-label={`${pageName}页面内容`}
      >
        <Outlet />
      </main>
    </div>
  )
}
