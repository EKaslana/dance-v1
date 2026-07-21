import type { CSSProperties, ReactNode } from 'react'
import { useDevMode } from '../../features/dev-mode/useDevMode'
import styles from './SkeletonPanel.module.css'

type SkeletonPanelProps = {
  title: string
  description: string
  height?: number
  children?: ReactNode
}

export function SkeletonPanel({ title, description, height = 180, children }: SkeletonPanelProps) {
  const { isDevMode } = useDevMode()

  return (
    <article className={styles.panel}>
      <header className={styles.header}>
        <div>
          <h3 className={styles.title}>{title}</h3>
          <p className={styles.description}>{description}</p>
        </div>
        {isDevMode ? <span className={styles.badge}>Step 1 Skeleton</span> : null}
      </header>

      <div className={styles.surface} style={{ '--panel-height': `${height}px` } as CSSProperties}>
        {children ?? (
          <div className={styles.placeholder}>
            <span className={styles.barWide} />
            <span className={styles.barMid} />
            <span className={styles.barThin} />
          </div>
        )}
      </div>
    </article>
  )
}
