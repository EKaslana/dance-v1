# dance-v1 frontend

This project is a Vite + React frontend prepared for two deployment targets:

- GitHub Pages via `.github/workflows/deploy-pages.yml`
- Render Static Site via `render.yaml`

## Local development

```bash
npm install
npm run dev
```

To connect the frontend to the real parser, create `.env.local` from
`.env.example` and set `VITE_PARSE_API_BASE_URL` to the running backend URL.
Without these variables, the frontend keeps using its built-in mock workflow.

## Build commands

```bash
npm run build
npm run build:pages
```

`npm run build` targets root-path hosting such as Render.

`npm run build:pages` sets the GitHub Pages base path for the `dance-v1` repo and creates:

- `dist/404.html` for SPA route refreshes
- `dist/.nojekyll` for static asset publishing

## GitHub Pages

After pushing this project to `EKaslana/dance-v1`, open the repository settings and set:

1. `Settings` -> `Pages`
2. `Source` -> `GitHub Actions`

The included workflow will build and deploy the site on every push to `main`.

## Render

Create a `Static Site` in Render and point it at the `dance-v1` repository. The included `render.yaml` already sets:

- build command: `npm ci && npm run build`
- publish directory: `dist`
- SPA rewrite from `/*` to `/index.html`
