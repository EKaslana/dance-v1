import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { DevModeProvider } from './features/dev-mode/DevModeProvider'
import { router } from './router.tsx'
import './styles/tokens.css'
import './styles/global.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DevModeProvider>
      <RouterProvider router={router} />
    </DevModeProvider>
  </StrictMode>,
)
