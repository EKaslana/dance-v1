import { useCallback, useEffect, useRef } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import styles from './TopLineNav.module.css'

type FalloffCurve = 'linear' | 'smooth' | 'sharp'

type NavItem = {
  label: string
  to: string
}

type TopLineNavProps = {
  items: NavItem[]
  accentColor?: string
  textColor?: string
  markerColor?: string
  showIndex?: boolean
  showMarker?: boolean
  proximityRadius?: number
  maxShift?: number
  falloff?: FalloffCurve
  markerLength?: number
  itemGap?: number
  fontSize?: number
  smoothing?: number
  defaultActive?: number | null
}

const FALLOFF_CURVES: Record<FalloffCurve, (progress: number) => number> = {
  linear: (progress) => progress,
  smooth: (progress) => progress * progress * (3 - 2 * progress),
  sharp: (progress) => progress * progress * progress,
}

function normalizePathname(pathname: string) {
  if (pathname === '/tasks') return '/'
  return pathname
}

export function TopLineNav({
  items,
  accentColor = '#A855F7',
  textColor = '#cbc4ea',
  markerColor = 'rgba(104, 184, 255, 0.5)',
  showIndex = true,
  showMarker = true,
  proximityRadius = 120,
  maxShift = 14,
  falloff = 'smooth',
  markerLength = 44,
  itemGap = 18,
  fontSize = 1,
  smoothing = 130,
  defaultActive = null,
}: TopLineNavProps) {
  const location = useLocation()
  const listRef = useRef<HTMLUListElement | null>(null)
  const itemRefs = useRef<Array<HTMLLIElement | null>>([])
  const targetsRef = useRef<number[]>([])
  const currentRef = useRef<number[]>([])
  const rafRef = useRef<number | null>(null)
  const lastRef = useRef(0)
  const activeRef = useRef<number | null>(defaultActive)
  const smoothingRef = useRef(smoothing)

  const activeIndex = items.findIndex((item) => normalizePathname(item.to) === normalizePathname(location.pathname))

  activeRef.current = activeIndex >= 0 ? activeIndex : defaultActive
  smoothingRef.current = smoothing

  const runFrame = useCallback((now: number) => {
    const dt = Math.min((now - lastRef.current) / 1000, 0.05)
    lastRef.current = now
    const tau = Math.max(smoothingRef.current, 1) / 1000
    const k = 1 - Math.exp(-dt / tau)

    let moving = false

    itemRefs.current.forEach((element, index) => {
      if (!element) return

      const target = Math.max(targetsRef.current[index] || 0, activeRef.current === index ? 1 : 0)
      const current = currentRef.current[index] || 0
      const next = current + (target - current) * k
      const settled = Math.abs(target - next) < 0.0015
      const value = settled ? target : next
      currentRef.current[index] = value
      element.style.setProperty('--effect', value.toFixed(4))

      if (!settled) moving = true
    })

    rafRef.current = moving ? requestAnimationFrame(runFrame) : null
  }, [])

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return
    lastRef.current = performance.now()
    rafRef.current = requestAnimationFrame(runFrame)
  }, [runFrame])

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLUListElement>) => {
      const list = listRef.current
      if (!list) return

      const rect = list.getBoundingClientRect()
      const pointerX = event.clientX - rect.left
      const ease = FALLOFF_CURVES[falloff] ?? FALLOFF_CURVES.linear

      itemRefs.current.forEach((element, index) => {
        if (!element) return

        const center = element.offsetLeft + element.offsetWidth / 2
        const distance = Math.abs(pointerX - center)
        targetsRef.current[index] = ease(Math.max(0, 1 - distance / proximityRadius))
      })

      startLoop()
    },
    [falloff, proximityRadius, startLoop],
  )

  const handlePointerLeave = useCallback(() => {
    targetsRef.current = targetsRef.current.map(() => 0)
    startLoop()
  }, [startLoop])

  useEffect(() => {
    startLoop()
  }, [activeIndex, startLoop])

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
      }
    }
  }, [])

  return (
    <nav
      className={styles.nav}
      style={
        {
          '--accent-color': accentColor,
          '--text-color': textColor,
          '--marker-color': markerColor,
          '--marker-length': `${markerLength}px`,
          '--item-gap': `${itemGap}px`,
          '--font-size': `${fontSize}rem`,
          '--max-shift': `${maxShift}px`,
        } as CSSProperties
      }
    >
      <ul ref={listRef} className={styles.list} onPointerMove={handlePointerMove} onPointerLeave={handlePointerLeave}>
        {items.map((item, index) => (
          <li
            key={item.to}
            ref={(element) => {
              itemRefs.current[index] = element
            }}
            className={styles.item}
            aria-current={activeIndex === index ? 'page' : undefined}
          >
            <NavLink to={item.to} className={styles.link}>
              {showMarker ? <span className={styles.marker} aria-hidden="true" /> : null}
              <span className={styles.label}>
                {showIndex ? <span className={styles.index}>{String(index + 1).padStart(2, '0')}</span> : null}
                <span className={styles.text}>{item.label}</span>
              </span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
