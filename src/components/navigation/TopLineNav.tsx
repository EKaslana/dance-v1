import type { CSSProperties } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import styles from './TopLineNav.module.css'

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
  maxShift?: number
  markerLength?: number
  itemGap?: number
  fontSize?: number
}

function normalizePathname(pathname: string) {
  const pathOnly = pathname.split(/[?#]/, 1)[0]
  if (pathOnly === '/tasks' || pathOnly === '/results') return '/results'
  return pathOnly
}

export function TopLineNav({
  items,
  accentColor = '#A855F7',
  textColor = '#cbc4ea',
  markerColor = 'rgba(104, 184, 255, 0.5)',
  showIndex = true,
  showMarker = true,
  maxShift = 14,
  markerLength = 44,
  itemGap = 18,
  fontSize = 1,
}: TopLineNavProps) {
  const location = useLocation()

  const activeIndex = items.findIndex((item) => normalizePathname(item.to) === normalizePathname(location.pathname))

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
      <ul className={styles.list}>
        {items.map((item, index) => (
          <li
            key={item.to}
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
