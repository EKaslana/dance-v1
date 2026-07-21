import type { PropsWithChildren, ReactNode } from 'react'
import styles from './PageFrame.module.css'

type PageFrameProps = PropsWithChildren<{
  hero: ReactNode
}>

export function PageFrame({ hero, children }: PageFrameProps) {
  return (
    <section className={styles.frame}>
      <div className={styles.hero}>{hero}</div>
      <div className={styles.content}>{children}</div>
    </section>
  )
}
