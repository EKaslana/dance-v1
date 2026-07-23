import { createContext, useEffect, useMemo, type PropsWithChildren } from 'react'

type DevModeContextValue = {
  isDevMode: boolean
  toggleDevMode: () => void
  setDevMode: (value: boolean) => void
}

const STORAGE_KEY = 'dance-ui-dev-mode'

const DevModeContext = createContext<DevModeContextValue | null>(null)

export function DevModeProvider({ children }: PropsWithChildren) {
  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    window.localStorage.setItem(STORAGE_KEY, 'user')
  }, [])

  const value = useMemo<DevModeContextValue>(
    () => ({
      isDevMode: false,
      toggleDevMode: () => undefined,
      setDevMode: () => undefined,
    }),
    [],
  )

  return <DevModeContext.Provider value={value}>{children}</DevModeContext.Provider>
}

export { DevModeContext }
