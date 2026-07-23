import { type MouseEvent, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useDevMode } from '../features/dev-mode/useDevMode'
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
  const { isDevMode, toggleDevMode } = useDevMode()
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const hasH5Query =
    new URLSearchParams(location.search).get('h5') === '1' ||
    new URLSearchParams(window.location.search).get('h5') === '1'
  const hasWebQuery =
    new URLSearchParams(location.search).get('h5') === '0' ||
    new URLSearchParams(window.location.search).get('h5') === '0'
  const [isH5Preview, setIsH5Preview] = useState(() => {
    if (hasH5Query) return true
    if (hasWebQuery) return false
    return window.localStorage.getItem('dance-display-mode') === 'h5'
  })
  const pageName = pageNames[location.pathname] ?? '页面未找到'
  const taskId = new URLSearchParams(location.search).get('task')
  const scopedSearchParams = new URLSearchParams(location.search)
  const h5Query = isH5Preview ? 'h5=1' : ''
  const scopedNavItems = navItems.map((item) =>
    taskId && (item.to === '/results' || item.to === '/workspace')
      ? { ...item, to: `${item.to}?${new URLSearchParams({ task: taskId, ...(isH5Preview ? { h5: '1' } : {}) })}` }
      : isH5Preview
        ? { ...item, to: `${item.to}?${h5Query}` }
      : item,
  )

  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true })
  }, [location.pathname, location.search])

  useEffect(() => {
    if (hasH5Query) {
      setIsH5Preview(true)
      window.localStorage.setItem('dance-display-mode', 'h5')
      return
    }

    if (hasWebQuery) {
      setIsH5Preview(false)
      window.localStorage.setItem('dance-display-mode', 'web')
    }
  }, [hasH5Query, hasWebQuery])

  useEffect(() => {
    document.documentElement.classList.toggle('h5-preview', isH5Preview)
    return () => document.documentElement.classList.remove('h5-preview')
  }, [isH5Preview])

  const handleSkipToContent = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    mainRef.current?.focus()
  }

  return (
    <div className={styles.shell} data-display-mode={isH5Preview ? 'h5' : 'web'}>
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

        <div className={styles.systemMeta}>
          {isH5Preview ? <span className={styles.metaChip}>H5 Preview</span> : isDevMode ? <span className={styles.metaChip}>Step Build View</span> : null}
          {isDevMode && !isH5Preview ? <span className={styles.metaHint}>Desktop First</span> : null}
          {!isH5Preview ? (
            <a className={styles.h5Link} href={`#${location.pathname}?${new URLSearchParams({ ...Object.fromEntries(scopedSearchParams), h5: '1' })}`}>
              H5 版
            </a>
          ) : (
            <a className={styles.h5Link} href={`#${location.pathname}?${new URLSearchParams({ ...Object.fromEntries(scopedSearchParams), h5: '0' })}`}>
              Web 版
            </a>
          )}
          <button className={styles.modeToggle} type="button" onClick={toggleDevMode}>
            {isDevMode ? '切换到用户视图' : '切换到开发视图'}
          </button>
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
