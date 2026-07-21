import { createContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react'

type DevModeContextValue = {
  isDevMode: boolean
  toggleDevMode: () => void
  setDevMode: (value: boolean) => void
}

const STORAGE_KEY = 'dance-ui-dev-mode'

const DevModeContext = createContext<DevModeContextValue | null>(null)

export function DevModeProvider({ children }: PropsWithChildren) {
  const [isDevMode, setIsDevMode] = useState(true)

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === 'user') {
      setIsDevMode(false)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    window.localStorage.setItem(STORAGE_KEY, isDevMode ? 'dev' : 'user')
  }, [isDevMode])

  const value = useMemo<DevModeContextValue>(
    () => ({
      isDevMode,
      toggleDevMode: () => setIsDevMode((current) => !current),
      setDevMode: (next) => setIsDevMode(next),
    }),
    [isDevMode],
  )

  return <DevModeContext.Provider value={value}>{children}</DevModeContext.Provider>
}

export { DevModeContext }
