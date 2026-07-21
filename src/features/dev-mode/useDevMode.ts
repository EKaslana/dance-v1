import { useContext } from 'react'
import { DevModeContext } from './DevModeProvider'

export function useDevMode() {
  const context = useContext(DevModeContext)

  if (!context) {
    throw new Error('useDevMode must be used within DevModeProvider')
  }

  return context
}
