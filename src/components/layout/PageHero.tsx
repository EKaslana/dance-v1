import styles from './PageHero.module.css'

type PageHeroProps = {
  eyebrow: string
  title: string
  description: string
  tag?: string
  asideTitle: string
  asideText: string
  asideSteps?: string[]
}

export function PageHero({
  eyebrow,
  title,
  description,
  tag,
  asideTitle,
  asideText,
  asideSteps,
}: PageHeroProps) {
  return (
    <div className={styles.hero}>
      <div className={styles.copy}>
        <span className={styles.eyebrow}>{eyebrow}</span>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.description}>{description}</p>
      </div>

      <aside className={styles.aside}>
        {tag ? <span className={styles.tag}>{tag}</span> : null}
        <h3 className={styles.asideTitle}>{asideTitle}</h3>
        {asideSteps && asideSteps.length > 0 ? (
          <ol className={styles.stepList}>
            {asideSteps.map((step, index) => (
              <li key={`${index + 1}-${step}`} className={styles.stepItem}>
                <span className={styles.stepIndex}>{index + 1}</span>
                <span className={styles.stepText}>{step}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={styles.asideText}>{asideText}</p>
        )}
      </aside>
    </div>
  )
}
