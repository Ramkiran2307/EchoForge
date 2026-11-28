# KathAI backend

KathAI runs its existing static Counter in the browser. Signed-in shops use TypeScript Vercel Functions, Supabase Auth, Postgres and private Storage. Sarvam Saaras v4 provides final transcription. The rules parser handles confident commands first. NVIDIA Nemotron 3 Nano is the fallback, and Sarvam Bulbul returns MP3 replies. KathAI calculates money in paise and saves ledger entries only after confirmation.

## Local setup

Use Node.js 24. Run these commands in this `backend/` folder. The local server also serves the website from `../frontend`.

~~~powershell
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run dev
~~~

Open http://127.0.0.1:5173/counter.html. Without a session, the Counter runs its existing browser demo. Use `vercel dev` to exercise Vercel's local routing once the folder is linked to the intended Vercel project.

Set the values in .env.local for a connected shop. For a deployment, set the same variables in Vercel project settings.

| Variable | Purpose |
| --- | --- |
| SUPABASE_URL | Supabase project URL |
| SUPABASE_ANON_KEY | Public anon or publishable key for browser sign-in |
| SUPABASE_SERVICE_ROLE_KEY | Server-only Supabase key |
| SARVAM_API_KEY | Server-only key for transcription and speech synthesis |
| NVIDIA_API_KEY | Server-only key for the configured Nemotron endpoint |
| NVIDIA_BASE_URL | OpenAI-compatible endpoint. Defaults to https://integrate.api.nvidia.com/v1 |
| LLM_MODEL | Defaults to nvidia/nemotron-3.5-lightning-30b-a3b (NVIDIA retired nemotron-3-nano-30b-a3b on the hosted API) |
| TTS_MODEL, TTS_SPEAKER | Defaults to bulbul:v3 and priya. When changing model, select a speaker available for that model |
| APP_TIMEZONE | Defaults to Asia/Kolkata for reports and collection call hours |

Keep .env.local private. The unauthenticated session-config route publishes only the project URL and a valid anon or publishable key. Every shop endpoint checks the Supabase JWT and the shop’s request limit.

## Supabase setup

Initialize the Supabase CLI config with `supabase init` if your checkout has no config. Link a development Supabase project and apply the migrations, or run `supabase start` and `supabase db reset` for local development.

~~~powershell
supabase link --project-ref YOUR_DEVELOPMENT_PROJECT_REF
supabase db push
~~~

Enable phone OTP in Supabase Auth with your approved SMS configuration. Enable Google OAuth only if your team uses it. Allow the login callback URL for each origin, for example http://127.0.0.1:5173/login and your Vercel preview login URL. The existing Log in page uses the live provider when configured. A first sign-in lets the owner name an empty shop.

To load the optional signed-in pilot data, select a development user UUID in Supabase Auth. In the SQL Editor, run the following statement and the contents of supabase/seed.sql together in one execution.

~~~sql
select set_config('kathai.seed_owner_id', 'REPLACE_WITH_AUTH_USER_UUID', false);
~~~

The seed fills an empty shop with 20 items, eight customers and 40 days of shop history. It skips an existing shop with data. The unsigned demo continues to seed itself in the browser. Regenerate seed.sql from the frontend fixture with `node scripts/generate-seed.ts` if the demo data changes.

Shop data and recordings are isolated by owner. Confirming an entry commits the ledger and related stock, price or customer changes together. The client sends a unique request ID so the same confirmed operation can be retried. The recording bucket is private and playback URLs expire in 60 seconds. The signed-in Settings view offers a confirmed shop-data deletion action. This removes shop data and recordings and leaves the Supabase sign-in account available for a future shop.

## API routes

Authenticated requests use `Authorization: Bearer <Supabase session access token>`. The per-shop limit is 60 requests per minute. Errors use JSON with error.code and error.message.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | /api/stt | Multipart audio plus optional language. WebM/Opus or WAV, up to 2 MiB and 30 seconds. Returns transcript, language_code, confidence and clip_id |
| POST | /api/understand | Accepts text and optional sttConfidence. Returns a proposed action |
| POST | /api/entries | Accepts a confirmed action, optional clip and audit fields. Returns entry, balanceAfter, stockAfter and replyText |
| POST | /api/tts | Accepts text and optional language_code. Returns audio/mpeg |
| GET | /api/state | Returns the authenticated shop, catalog, customers, ledger and outreach history |
| GET | /api/summary?kind=plan or day | Computes the morning plan or evening summary |
| GET | /api/passport | Computes the Lending Passport and its scoring inputs |
| GET | /api/clips/:id | Returns a signed playback URL |
| POST | /api/calls/run | Logs a simulated call after server-side hour, consent, number and weekly-limit checks |
| POST | /api/outbox | Logs a simulated WhatsApp or UPI item |
| GET | /api/session-config | Public sign-in configuration |
| PATCH, POST, DELETE | /api/shop | Authenticated settings, consent and shop-data deletion |

The Sarvam REST endpoint reports a language detection probability. It can be absent when a language is fixed. The Counter uses it when provided and otherwise uses the browser confidence as a hint. The browser live words are interim during recording. Signed-in commands use the final Sarvam text, with a typed fallback, and offline audio can be retried from Home. Confirmed changes are stored in Supabase. Real phone calls, WhatsApp sends and payment collection are outside this implementation.

## Verify and deploy

~~~powershell
npm run typecheck
npm test
npm run smoke -- .\utterance.wav
~~~

The tests mock provider requests and execute the actual SQL migrations against embedded Postgres. The smoke command uses real Sarvam and NVIDIA credentials and prints provider latencies. Use a short recording with demo data. The website in `../frontend` is plain static files with the Supabase browser bundle checked in, so it needs no build step.

For a deployment, use Node.js 24 and the Other framework preset. Set the environment variables and redirects in the intended Vercel project, then create a preview with `vercel`. Confirm shop sign-in, voice capture, a confirmed entry, reload persistence, and demo mode in the preview before using `vercel --prod`.

## Verification notes

Vercel retired Node 20 for new deployments, so this project targets Node 24. NVIDIA marks the model's free endpoint deprecated. Use an authorized deployment exposing the configured Nemotron model if the default endpoint fails. The rules parser remains available during a model outage.

Live Supabase sign-in and Storage, Nemotron reliability, Bulbul's pronunciation of Latin-script Hinglish, and the stop-to-confirmation latency targets require configured services and a preview test.

- [Vercel Node.js 20 deprecation](https://vercel.com/changelog/node-js-20-is-being-deprecated)
- [NVIDIA Nemotron model availability](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b)
- [Sarvam transcription](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)
- [Sarvam speech synthesis](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
- [Supabase OTP](https://supabase.com/docs/reference/javascript/auth-signinwithotp)
