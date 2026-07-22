import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageFrame } from '../components/layout/PageFrame'
import { PageHero } from '../components/layout/PageHero'
import { DemoFlow } from '../features/demo-flow/DemoFlow'
import { useDevMode } from '../features/dev-mode/useDevMode'
import { getReadableVideoTitle } from '../features/parse/presentation'
import { parseRepositoryKind } from '../features/parse/repository'
import { getParseErrorMessage, parseService } from '../features/parse/service'
import { getPracticeRecords } from '../features/progress/store'
import { practiceHighlights, valueHighlights } from '../features/home/content'
import type { ParseResult, ParseTask } from '../features/parse/types'
import styles from './HomePage.module.css'

const acceptedVideoTypes = 'video/mp4,video/quicktime,video/webm,.m4v'

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function fileTitle(filename: string) {
  return filename.replace(/\.[^.]+$/, '').trim()
}

function isSupportedVideoFile(file: File) {
  return /\.(mp4|mov|webm|m4v)$/i.test(file.name)
}

function taskSnapshot(task: ParseTask, result: ParseResult | undefined, isDevMode: boolean) {
  const styleLabel = result?.summary.style?.trim() || '舞蹈'

  if (task.status === 'completed') {
    return {
      id: task.id,
      label: '已生成结果',
      status: 'completed' as const,
      title: getReadableVideoTitle(task.source.title, styleLabel, 'result'),
      detail: result
        ? `${result.summary.segmentCount} 段学习片段 · ${result.summary.bpm} BPM · 可直接进入结果页查看。`
        : '任务已完成；结果数据暂未恢复，请稍后重试。',
    }
  }

  if (task.status === 'failed') {
    return {
      id: task.id,
      label: '解析失败',
      status: 'queued' as const,
      title: getReadableVideoTitle(task.source.title, styleLabel, 'task'),
      detail:
        task.errorMessage ??
        (isDevMode ? '视角补全阶段失败，需要人工重试任务。' : '这次解析没有成功，可以进入任务页重试。'),
    }
  }

  if (task.status !== 'pending') {
    return {
      id: task.id,
      label: '解析中',
      status: 'running' as const,
      title: getReadableVideoTitle(task.source.title, '手势舞', 'task'),
      detail: isDevMode
        ? `后台正在推进 ${task.status}，契约进度 ${task.progress}%。`
        : `系统正在后台分析视频，当前进度 ${task.progress}%。`,
    }
  }

  return {
    id: task.id,
    label: '待解析',
    status: 'queued' as const,
    title: getReadableVideoTitle(task.source.title, '手势舞', 'task'),
    detail: isDevMode ? '任务已创建，等待解析链路真正开始执行。' : '视频已经入队，系统马上会开始解析。',
  }
}

export function HomePage() {
  const { isDevMode } = useDevMode()
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [inputUrl, setInputUrl] = useState('')
  const [title, setTitle] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [recentResults, setRecentResults] = useState<ParseResult[]>([])
  const [parseTasks, setParseTasks] = useState<ParseTask[]>([])
  const [practiceRecords, setPracticeRecords] = useState(() => getPracticeRecords())
  const latestResult = recentResults[0]
  const hasVideoSource = Boolean(selectedFile || inputUrl.trim())
  const isMockRepository = parseRepositoryKind === 'mock'

  useEffect(() => {
    let isActive = true

    async function refresh() {
      try {
        const tasks = await parseService.listTasks()
        const results = await parseService.listAvailableResults(tasks)
        if (!isActive) return
        setRecentResults(results)
        setParseTasks(tasks)
        setPracticeRecords(getPracticeRecords())
      } catch {
        // Keep the last valid snapshot while the repository is temporarily unavailable.
      }
    }

    void refresh()
    const timer = window.setInterval(() => {
      void refresh()
    }, 900)

    return () => {
      isActive = false
      window.clearInterval(timer)
    }
  }, [])

  const taskSnapshots = useMemo(() => {
    const resultsByTask = new Map(recentResults.map((result) => [result.taskId, result]))
    return parseTasks
      .map((task) => taskSnapshot(task, resultsByTask.get(task.id), isDevMode))
      .slice(0, 4)
  }, [isDevMode, parseTasks, recentResults])

  const practiceSnapshots = useMemo(() => {
    if (practiceRecords.length === 0) {
      return practiceHighlights
    }

    return practiceRecords.slice(0, 3).map((record) => ({
      id: record.id,
      title: record.segmentTitle,
      progress: `已完成 ${record.completionCount} 次 · ${record.lastPlaybackRate}× 跟练`,
      cue: record.nextSegment?.cue ?? '单段已完成，下一步用连续播放检查衔接。',
      benefit: `来自「${record.sourceTitle}」的本地练习记录。`,
    }))
  }, [practiceRecords])

  async function startGuidedDemo(shouldFail = false) {
    if (isSubmitting || !isMockRepository) return

    setIsSubmitting(true)
    setSubmitError('')

    try {
      const task = await parseService.createTask({
        inputUrl: shouldFail
          ? 'https://www.douyin.com/video/demo-fail'
          : 'https://www.douyin.com/video/beginner-hand-dance-demo',
        title: shouldFail ? '失败恢复演示' : '小白手势舞·第一支',
      })
      navigate(`/tasks?task=${task.id}`)
    } catch (error) {
      setSubmitError(getParseErrorMessage(error))
      setIsSubmitting(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (isSubmitting || !hasVideoSource) {
      return
    }

    setIsSubmitting(true)
    setSubmitError('')

    try {
      const resolvedTitle = title.trim() || (selectedFile ? fileTitle(selectedFile.name) : undefined)
      const task = await parseService.createTask(
        selectedFile
          ? { file: selectedFile, title: resolvedTitle }
          : { inputUrl: inputUrl.trim(), title: resolvedTitle },
      )
      navigate(`/tasks?task=${task.id}`)
    } catch (error) {
      setSubmitError(getParseErrorMessage(error))
      setIsSubmitting(false)
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null

    if (file && !isSupportedVideoFile(file)) {
      event.target.value = ''
      setSelectedFile(null)
      setSubmitError('请选择 MP4、MOV、WebM 或 M4V 视频文件。')
      return
    }

    setSelectedFile(file)
    setSubmitError('')
  }

  function removeSelectedFile() {
    setSelectedFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <PageFrame
      hero={
        <PageHero
          eyebrow="Home / Intake"
          title="抖音舞蹈视频 -> AI 解析 -> 跟练工作台"
          description={
            isDevMode
              ? 'Step 8 已把首页收束为演示起点：可一键创建契约兼容任务，查看可追踪进度，并沿同一 task ID 走到结果、练习和成长。'
              : '在这里贴入想学的舞蹈视频后，系统会完成解析、展示任务进度，并把结果整理成一个可直接跟练的学习工作台。'
          }
          tag={isDevMode ? 'Step 8 Demo Start' : undefined}
          asideTitle="新手使用步骤"
          asideText=""
          asideSteps={[
            '选择本地视频或贴入视频链接。',
            '先查看契约状态和进度，完成后再进入结果页。',
            '从推荐片段进入慢速跟练，完成后到成长页查看沉淀。',
          ]}
        />
      }
    >
      <div className={styles.layout}>
        <div className={styles.desktopFlow}>
          <DemoFlow
            current="home"
            taskId={latestResult?.taskId ?? parseTasks[0]?.id}
            hasResult={Boolean(latestResult)}
            hasPractice={practiceRecords.length > 0}
          />
        </div>

        <section className={styles.workbench}>
          <form className={styles.intakeCard} onSubmit={handleSubmit}>
            <div className={styles.cardHead}>
              <span className={styles.cardKicker}>Video Intake</span>
              <h3 className={styles.cardTitle}>把一条抖音舞蹈视频变成可练的学习工作台</h3>
              <p className={styles.cardText}>
                {isDevMode
                  ? `选择本地视频或输入链接，当前使用 ${isMockRepository ? 'mock workflow' : '真实 API'} 创建解析任务。`
                  : '选择本地视频或输入链接，系统会把视频转换成节拍、片段和动作提示。'}
              </p>
              <p className={styles.mobileValueNote}>选本地视频或贴链接，开始生成可跟练片段。</p>
            </div>

            <div className={styles.heroStats}>
              <div className={styles.statPill}>
                <strong>1</strong>
                <span>投喂视频</span>
              </div>
              <div className={styles.statPill}>
                <strong>2</strong>
                <span>AI 解析结构</span>
              </div>
              <div className={styles.statPill}>
                <strong>3</strong>
                <span>进入跟练工作台</span>
              </div>
            </div>

            <fieldset className={styles.sourceFieldset} aria-describedby="video-source-help">
              <legend className={styles.fieldLabel}>视频来源（至少选一项）</legend>
              <p id="video-source-help" className={styles.sourceHelp}>
                支持 MP4、MOV、WebM 和 M4V；也可以只填入可访问的视频链接。同时提供时优先上传本地视频。
              </p>
              <div className={styles.sourceGrid}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>本地视频</span>
                  <input
                    ref={fileInputRef}
                    className={styles.fileInput}
                    type="file"
                    accept={acceptedVideoTypes}
                    disabled={isSubmitting}
                    onChange={handleFileChange}
                  />
                </label>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>视频链接</span>
                  <input
                    className={styles.input}
                    type="url"
                    placeholder="https://www.douyin.com/video/..."
                    value={inputUrl}
                    disabled={isSubmitting}
                    onChange={(event) => setInputUrl(event.target.value)}
                  />
                </label>
              </div>

              {selectedFile ? (
                <div className={styles.selectedFile} role="status">
                  <div>
                    <strong>{selectedFile.name}</strong>
                    <span>{formatFileSize(selectedFile.size)} · 已选择本地视频</span>
                  </div>
                  <button
                    type="button"
                    aria-label={`移除 ${selectedFile.name}`}
                    disabled={isSubmitting}
                    onClick={removeSelectedFile}
                  >
                    移除
                  </button>
                </div>
              ) : null}
            </fieldset>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>视频标题（可选）</span>
              <input
                className={styles.input}
                type="text"
                placeholder="例如：夏夜 urban choreo"
                value={title}
                disabled={isSubmitting}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>

            <div className={styles.helperRow}>
              <span className={styles.helperChip}>输出对象：ParseResult / Segment / MotionBreakdown</span>
              <span className={styles.helperHint}>
                {isMockRepository ? '当前为本地演示模式' : '当前已连接真实解析服务'}
              </span>
            </div>

            {submitError ? <p className={styles.helperHint} role="alert">{submitError}</p> : null}

            <div className={styles.actions}>
              <button className={styles.submitButton} type="submit" disabled={isSubmitting || !hasVideoSource}>
                {isSubmitting ? '正在创建任务...' : '创建解析任务'}
              </button>
              <button
                className={styles.ghostButton}
                type="button"
                disabled={!latestResult}
                onClick={() => latestResult && navigate(`/results?task=${latestResult.taskId}`)}
              >
                查看最近结果
              </button>
              {isMockRepository ? (
                <button
                  className={styles.ghostButton}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void startGuidedDemo(false)}
                >
                  一键开始完整演示
                </button>
              ) : null}
              {isDevMode && isMockRepository ? (
                <button
                  className={styles.ghostButton}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void startGuidedDemo(true)}
                >
                  演示失败与重试
                </button>
              ) : null}
            </div>
          </form>

          <section className={styles.recentCard}>
            <div className={styles.cardHead}>
              <span className={styles.cardKicker}>Recent Tasks</span>
              <h3 className={styles.cardTitle}>最近解析任务</h3>
              <p className={styles.cardText}>
                {isDevMode
                  ? '首页右侧直接展示任务快照，让用户理解“视频投喂后不是立刻结束，而是会进入一个可追踪的 AI 解析流程”。'
                  : '这里会显示视频解析到了哪一步，方便你随时回来看进度，或者直接继续进入结果页。'}
              </p>
            </div>

            <div className={styles.recentList}>
              {taskSnapshots.length === 0 ? (
                <div className={styles.emptyState} role="status">
                  <strong>还没有解析任务</strong>
                  <span>{isMockRepository ? '选择视频或使用完整演示，这里会显示可追踪的处理进度。' : '选择本地视频或输入链接创建任务，这里会显示真实处理进度。'}</span>
                </div>
              ) : taskSnapshots.map((task) => (
                <button
                  key={task.id}
                  className={styles.recentItem}
                  type="button"
                  onClick={() =>
                    task.status === 'completed' ? navigate(`/results?task=${task.id}`) : navigate(`/tasks?task=${task.id}`)
                  }
                >
                  <div className={styles.recentCopy}>
                    <span className={`${styles.statusPill} ${styles[`status${task.status}`]}`}>{task.label}</span>
                    <strong>{task.title}</strong>
                    <span>{task.detail}</span>
                  </div>
                  <div className={styles.recentMeta}>
                    <span>{task.status === 'completed' ? '可查看' : '排队中'}</span>
                    <span>{task.status === 'completed' ? '结果页' : '首页追踪'}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </section>

        <section className={styles.bottomGrid}>
          <section className={styles.infoCard}>
            <span className={styles.cardKicker}>Recent Practice</span>
            <h3 className={styles.cardTitle}>最近练习</h3>
            <div className={styles.practiceList}>
              {practiceSnapshots.map((practice) => (
                <article key={practice.id} className={styles.practiceItem}>
                  <div>
                    <strong>{practice.title}</strong>
                    <p>{practice.progress}</p>
                  </div>
                  <span className={styles.practiceCue}>{practice.cue}</span>
                  <small>{practice.benefit}</small>
                </article>
              ))}
            </div>
          </section>

          <section className={`${styles.infoCard} ${styles.valueCard}`}>
            <span className={styles.cardKicker}>Why This Matters</span>
            <h3 className={styles.cardTitle}>价值说明</h3>
            <div className={styles.valueList}>
              {valueHighlights.map((item) => (
                <article key={item.id} className={styles.valueItem}>
                  <strong>{item.title}</strong>
                  <p>{isDevMode ? item.devDetail : item.userDetail}</p>
                </article>
              ))}
            </div>
          </section>
        </section>
      </div>
    </PageFrame>
  )
}
