import { createBrowserRouter, createHashRouter } from 'react-router-dom'
import { AppShell } from './app/AppShell'
import {
  normalizeBrowserDeploymentPath,
  shouldUseHashRouter,
} from './app/normalize-deployment-path'
import { GrowthPage } from './pages/GrowthPage'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ResultsPage } from './pages/ResultsPage'
import { TaskPage } from './pages/TaskPage'
import { WorkspacePage } from './pages/WorkspacePage'

const routes = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      {
        index: true,
        element: <HomePage />,
      },
      {
        path: 'tasks',
        element: <TaskPage />,
      },
      {
        path: 'results',
        element: <ResultsPage />,
      },
      {
        path: 'workspace',
        element: <WorkspacePage />,
      },
      {
        path: 'growth',
        element: <GrowthPage />,
      },
      {
        path: '*',
        element: <NotFoundPage />,
      },
    ],
  },
]

const useHashRouter = shouldUseHashRouter(import.meta.env.BASE_URL)

if (!useHashRouter) {
  normalizeBrowserDeploymentPath()
}

export const router = useHashRouter
  ? createHashRouter(routes)
  : createBrowserRouter(routes)
