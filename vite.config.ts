import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const githubPagesRepo = (process.env.GITHUB_PAGES_REPO ?? 'dance-v1').replace(
  /^\/|\/$/g,
  '',
)

export default defineConfig({
  plugins: [react()],
  base: process.env.GITHUB_PAGES === 'true' ? `/${githubPagesRepo}/` : '/',
})
