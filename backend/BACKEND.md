# KathAI backend

KathAI runs its existing static Counter in the browser. Signed-in shops use TypeScript Vercel Functions, Supabase Auth, Postgres and private Storage. Sarvam Saaras v4 provides final transcription. The rules parser handles confident commands first. NVIDIA Nemotron 3 Nano is the fallback, and Sarvam Bulbul returns MP3 replies. KathAI calculates money in paise and saves ledger entries only after confirmation.

## Local setup

Use Node.js 24. Run these commands in the project folder.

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
| POST | /api/outbox | Creates a Razorpay Payment Link or logs a simulated outreach item |
| POST | /api/webhooks/razorpay | Accepts signed Razorpay payment confirmations |
| GET | /api/session-config | Public sign-in configuration |
| PATCH, POST, DELETE | /api/shop | Authenticated settings, consent and shop-data deletion |

The Sarvam REST endpoint reports a language detection probability. It can be absent when a language is fixed. The Counter uses it when provided and otherwise uses the browser confidence as a hint. The browser live words are interim during recording. Signed-in commands use the final Sarvam text, with a typed fallback, and offline audio can be retried from Home. Confirmed changes are stored in Supabase. Customer calls and WhatsApp outreach use the existing simulators.

## Razorpay payment requests

1. If you manage migrations in SQL Editor, run `supabase/migrations/005_razorpay_payment_links.sql` after 001, 002 and 004. You can skip 003 in the editor because 004 removes its optional sample-data function. If you manage migrations with the linked Supabase CLI, use `supabase db push` to apply pending migrations in order.
2. Sign in and read `shopId` from the authenticated `GET /api/state` response. Put it in `RAZORPAY_SHOP_ID` to bind this merchant account to the correct shop.
3. Generate a Key ID and Key Secret in [Razorpay Test Mode](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/). Put them in `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Store the variables in `.env.local` locally or the matching Vercel environment. Keep these values server-side.
4. Add a [Razorpay webhook](https://razorpay.com/docs/webhooks/setup-edit-payments/) for `payment_link.paid` at `https://YOUR-DEPLOYMENT/api/webhooks/razorpay`. Use a publicly reachable URL. Choose a separate signing secret and enter the same value in the dashboard and `RAZORPAY_WEBHOOK_SECRET`. Use different signing secrets for Test and Live Mode.

Send the following JSON to authenticated `POST /api/outbox` to generate a link for one customer.

~~~json
{"kind":"payment_link","customer_id":"CUSTOMER_UUID","send_sms":false}
~~~

Use a customer ID from `GET /api/state`. KathAI reads the full outstanding balance from Supabase and returns `url`, `amountPaise`, `mode` and `smsRequested`. Open or share the URL for Razorpay Checkout. An unpaid link is valid for 24 hours. If the balance changes while a link is active, KathAI waits for the existing link to expire before issuing a new one.

Test Mode never requests an SMS or changes the ledger. Use the Razorpay test checkout and check the webhook result before using live credentials. To send real SMS and collect real payments, activate the Razorpay merchant account, configure Live Mode keys and a Live Mode webhook, and redeploy. When a customer has agreed to payment texts, record that consent with authenticated `POST /api/shop` using `{"customer_id":"CUSTOMER_UUID","channel":"sms","allowed":true}`. Create the live link with `send_sms:true`. Razorpay sends to the customer's saved Indian mobile number, and KathAI records the payment when Razorpay confirms it. `smsRequested` reports the link's SMS setting. Use Razorpay's dashboard to check delivery. Refunds are handled in the Razorpay dashboard and need to be reconciled separately.

The existing Counter stays as it is. Payment-link creation and SMS consent are available through the endpoints above.

## Verify and deploy

~~~powershell
npm run typecheck
npm test
npm run build
npm run smoke -- .\utterance.wav
~~~

The tests mock provider requests and execute the actual SQL migrations against embedded Postgres. The smoke command uses real Sarvam and NVIDIA credentials and prints provider latencies. Use a short recording with demo data. The static build copies the existing pages, assets and Supabase browser bundle to dist.

For a deployment, use Node.js 24 and the Other framework preset. Set the environment variables and redirects in the intended Vercel project, then create a preview with `vercel`. Confirm shop sign-in, voice capture, a confirmed entry, reload persistence, and demo mode in the preview before using `vercel --prod`.

## Verification notes

Vercel retired Node 20 for new deployments, so this project targets Node 24. NVIDIA marks the model's free endpoint deprecated. Use an authorized deployment exposing the configured Nemotron model if the default endpoint fails. The rules parser remains available during a model outage.

Live Supabase sign-in and Storage, Nemotron reliability, Bulbul's pronunciation of Latin-script Hinglish, and the stop-to-confirmation latency targets require configured services and a preview test.

- [Vercel Node.js 20 deprecation](https://vercel.com/changelog/node-js-20-is-being-deprecated)
- [NVIDIA Nemotron model availability](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b)
- [Sarvam transcription](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)
- [Sarvam speech synthesis](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
- [Supabase OTP](https://supabase.com/docs/reference/javascript/auth-signinwithotp)

## AI collection calls (Bolna)

The "Galla Bhaiya" Bolna agent calls customers with old udhaar, reminds them politely and records their reply. Two Supabase Edge Functions are the only code that talks to Bolna, so the Bolna API key never reaches the browser.

- `start-call` places one call. The Counter's **Call now** button calls it with the signed-in session, and the scheduler calls it with an internal token. A manual call sends one request with provider retries disabled. Migration `010_reserve_call.sql` reserves the recipient before dialing. The Calls screen checks Bolna for missed outcomes. Scheduled calls send the customer's details as `user_data` and ask Bolna to retry no-answer/busy after 2 hours and after a day (`bypass_call_guardrails` is never sent). If Bolna refuses the one-day gap, it keeps the 2-hour retry and books the next-day try itself.
- `bolna-webhook` receives Bolna's status updates. It requires `?token=` and one of Bolna's source IPs (13.203.39.153, 13.126.9.249, 13.202.133.53), answers 200 at once and works in the background. On `completed` it saves the transcript, reads it with Gemini Flash (Groq as backup) into a fixed JSON result, records promises, opt-outs and disputes on the customer, marks claimed payments **Verify payment** (never paid), and sends the owner a summary with a Sarvam voice note. A missed manual call produces one owner notification. After a scheduled call and two retries go unanswered, it sends a simulated WhatsApp reminder and flags the owner "not_reachable".
- Migration `008_bolna_calls.sql` adds the call, customer and alert fields, a `bolna_logs` table with every Bolna request, response and webhook, and two pg_cron jobs: at 10:00 IST it plans the day's calls across 10 am to 7 pm, and every 5 minutes it starts calls that are due. Nothing starts outside 10:00 to 19:00 IST.
- The Counter's Calls screen shows Scheduled, Completed and Promised calls and updates through Supabase Realtime.

**Test mode is the default** (`BOLNA_MODE=test`): every call goes to `BOLNA_TEST_PHONE` and scheduled calls are skipped. Set `BOLNA_MODE=live` only when you are ready to call customers.

### Deploy

1. Fill in `supabase/functions/.env` (copy `.env.example`): your own number in `BOLNA_TEST_PHONE`, plus `GEMINI_API_KEY` and/or `GROQ_API_KEY`.
2. Apply the migration and push the secrets and functions:

~~~powershell
npx supabase login
npx supabase link --project-ref bnprpczeohsjcmnlgoke
npx supabase db push
npx supabase secrets set --env-file supabase/functions/.env
npx supabase functions deploy start-call bolna-webhook --no-verify-jwt
~~~

3. In the Supabase SQL Editor, store the two values the scheduler needs (use the same `KATHAI_INTERNAL_TOKEN` as in the .env file):

~~~sql
select vault.create_secret('https://bnprpczeohsjcmnlgoke.supabase.co', 'kathai_project_url');
select vault.create_secret('<KATHAI_INTERNAL_TOKEN>', 'kathai_internal_token');
~~~

4. In Bolna, open the agent → Extractions → "Push all execution data to webhook" and paste
   `https://bnprpczeohsjcmnlgoke.supabase.co/functions/v1/bolna-webhook?token=<BOLNA_WEBHOOK_TOKEN>`, then save the agent.
5. Open a customer in the Counter and press **Call now**. In test mode Bolna rings your own number. The call appears under Calls → Scheduled and moves to Completed when it ends.

If pg_cron was not enabled when the migration ran, enable pg_cron and pg_net under Database → Extensions and run the two `cron.schedule(...)` lines at the end of the migration. Function logs: `npx supabase functions logs bolna-webhook`. Bolna traffic: `select * from bolna_logs order by created_at desc`.
