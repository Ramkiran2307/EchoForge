# KathAI

A voice-first khata for India's kirana shops. Speak to record udhaar, bills, stock and prices. An AI calls customers to collect dues, and the shop's records become a Lending Passport.

```
frontend/   the website: landing page, login (the bahi-khata), and the Counter
backend/    the server: Vercel API functions, Supabase migrations, tests
docs/       the backend brief
```

All money maths runs in code (`frontend/assets/js/core/data.js` in the browser, `backend/lib/ledger.ts` on the server), never in the language model.

## Run with Docker Compose

From the repository root, with Docker running:

```sh
docker compose up --build
```

Open [KathAI](http://localhost:5173) or the [Counter demo](http://localhost:5173/counter.html?demo). The app starts without an environment file or credentials. The Counter demo uses sample data in the browser.

For a connected shop, copy the root `.env.example` to `.env.local` and fill in the settings for your configured providers. See [backend setup](backend/BACKEND.md) for Supabase and voice configuration. Stop the containers with `docker compose down`.

## Run it on your computer

Needs Node.js 24.

```powershell
cd backend
npm ci
Copy-Item .env.example .env.local   # then fill in the keys
npm run dev
```

Open http://127.0.0.1:5173. The same server serves the website from `frontend/` and the API under `/api`. Without keys, the Counter runs on demo data in the browser and the login runs in demo mode (code `123456`).

## Frontend

Plain HTML, CSS and JavaScript, no build step.

| Page | File |
| --- | --- |
| Landing | `frontend/index.html`, `assets/js/site.js`, `assets/css/site.css` |
| Login | `frontend/login.html`, `assets/js/login.js`, `assets/css/login.css` |
| Counter | `frontend/counter.html`, `assets/js/counter.js`, `assets/css/counter.css` |
| Shared | `assets/js/core/` — `auth.js` (sessions, 30-day remember), `api.js` (server calls), `data.js` (seed data and maths), `nlu.js` (rule parser), `voice.js` (mic, clips, speech) |

## Backend

TypeScript Vercel Functions on Node 24, Supabase (Auth, Postgres, Storage), Sarvam for speech to text and text to speech, NVIDIA Nemotron 3 Nano as the language model fallback behind the rule parser. Setup, environment variables, migrations and tests are in [backend/BACKEND.md](backend/BACKEND.md).

```powershell
cd backend
npm run typecheck
npm test
```

`backend/legacy/` holds the first Gemini-based voice routes (`api/voice/*`), kept until the new routes replace them.

## Deploying on Vercel

Two Vercel projects from this one repo:

1. **Backend** — Root Directory `backend`, framework preset Other, Node 24. Add the environment variables from `backend/.env.example`.
2. **Frontend** — Root Directory `frontend`, framework preset Other. The website calls `/api/...` on its own address, so add this rewrite to `frontend/vercel.json` with your backend's URL:

```json
"rewrites": [{ "source": "/api/:path*", "destination": "https://YOUR-BACKEND.vercel.app/api/:path*" }]
```

Without the rewrite the frontend still works in demo mode.
