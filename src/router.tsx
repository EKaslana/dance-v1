import { createBrowserRouter } from 'react-router-dom'
import { AppShell } from './app/AppShell'
import { GrowthPage } from './pages/GrowthPage'
import { HomePage } from './pages/HomePage'
import { ResultsPage } from './pages/ResultsPage'
import { TaskPage } from './pages/TaskPage'
import { WorkspacePage } from './pages/WorkspacePage'

export const router = createBrowserRouter([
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
    ],
  },
], {
  basename: import.meta.env.BASE_URL,
})
