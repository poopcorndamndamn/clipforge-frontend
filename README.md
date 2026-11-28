# CLIPFORGE — web app (frontend)

Next.js 16 (App Router) · TypeScript strict · Tailwind v4 · TanStack Query · React Hook Form + Zod.
This repository is only the web interface; the API, worker, rights engine and deployment files live in the private `clipforge-backend` repository.

```bash
npm install
cp .env.example .env.local     # set BACKEND_URL to the running API (default http://127.0.0.1:8000)
npm run dev                    # http://localhost:3000
npm run build && npm start     # production build
npm run test                   # unit tests (vitest)
npm run test:e2e               # Playwright against a real backend (see playwright.config.ts)
```

`NEXT_PUBLIC_DEMO_MODE=false` hides the demo sign-in shortcuts. Never commit `.env.local`.
