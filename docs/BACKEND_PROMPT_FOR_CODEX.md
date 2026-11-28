# KathAI — Backend build brief (paste this whole file into GPT Codex)

You are working in an existing repository: **KathAI**, a voice-first khata (credit ledger) website for Indian kirana shops. The frontend is finished and deployed on Vercel as static files. Your job is to **add a real backend** without changing the look or behaviour of the UI.

Read this whole brief before writing code. Work in small, reviewable commits. Do not invent features that are not listed here.

---

## 1. What exists today (read these files first)

| File | What it does today |
|---|---|
| `index.html`, `assets/css/site.css`, `assets/js/site.js`, `assets/js/pixel.js` | Marketing landing page. **Do not modify** except where this brief says. |
| `counter.html`, `assets/css/counter.css`, `assets/js/counter.js` | The product UI ("Counter"): Home, Khata, Stock, Calls, Passport, Settings, plus the voice conversation sheet and mic dock. |
| `assets/js/core/data.js` | Seed data (20 items, 8 customers, 40 days of history), the localStorage store, and **all maths** (balances, overdue days, stock days-left, passport score, morning plan, evening summary, `apply()` mutations). |
| `assets/js/core/nlu.js` | Rule-based understanding: Devanagari → Latin, number words ("dedh sau" = 150, "saadhe teen" = 3.5), fuzzy item/customer matching, corrections ("nahi nahi"), returns `{intent, customer, items, amount, payment_type, confidence, ...}`. |
| `assets/js/core/voice.js` | Browser Web Speech API for live transcript, MediaRecorder voice clips stored in IndexedDB, browser TTS, chime. |
| `vercel.json` | `cleanUrls: true`, headers (microphone allowed). |

Everything currently runs in the browser with no server. WhatsApp, UPI links and AI phone calls are **simulated** in `counter.js`.

**Core rule of the product (never break it): all maths happens in code, never in the LLM.** The LLM only extracts structured data from speech. Totals, balances, stock counts, scores are computed by deterministic code.

---

## 2. Target architecture

```
Browser (existing UI)
   │  mic audio (webm/opus, < 30 s)          text to speak
   ▼                                           ▲
Vercel Serverless Functions  /api/*  (Node 20, TypeScript)
   ├── Sarvam AI  speech-to-text  (saaras:v4, mode=codemix)
   ├── NVIDIA NIM  LLM  nvidia/nemotron-3-nano-30b-a3b  (OpenAI-compatible)
   ├── Sarvam AI  text-to-speech  (bulbul:v3, or bulbul:v4-flash)
   └── Supabase  Postgres + Storage (voice clips) + Auth
```

- Keep the frontend static; add an `api/` folder at the repo root so Vercel deploys functions automatically in the same project.
- Language: **TypeScript**. Add `package.json`, `tsconfig.json`. Use `zod` for validation, `@supabase/supabase-js`, `openai` (pointed at NVIDIA's base URL), and the official Sarvam JS SDK `sarvamai` **or** plain `fetch` (prefer `fetch` if the SDK adds friction).
- No secrets in the browser. Ever.

### Environment variables (Vercel project settings + `.env.example`, never commit real values)
```
SARVAM_API_KEY=
NVIDIA_API_KEY=
NVIDIA_BASE_URL=https://integrate.api.nvidia.com/v1
LLM_MODEL=nvidia/nemotron-3-nano-30b-a3b
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=      # server only
SUPABASE_ANON_KEY=              # browser, for auth only
TTS_MODEL=bulbul:v3
TTS_SPEAKER=priya
APP_TIMEZONE=Asia/Kolkata
```

---

## 3. External APIs — exact details (verified Nov 2026; re-check docs if a call fails)

### 3.1 Sarvam speech-to-text
- `POST https://api.sarvam.ai/speech-to-text` — `multipart/form-data`
- Header: `api-subscription-key: <SARVAM_API_KEY>`
- Fields: `file` (webm/opus is accepted), `model=saaras:v4`, `mode=codemix` (Hinglish/mixed speech), `language_code=unknown` (auto-detect) or the shop's setting (`hi-IN`, `en-IN`, …), `keyterms` = JSON array (max 50) of **customer names and item aliases** for this shop to boost recognition.
- REST is for clips **under ~30 s** (our utterances are 2–10 s).
- Response: `{ request_id, transcript, language_code, language_probability }`.
- Docs: https://docs.sarvam.ai/api-reference/speech-to-text/transcribe

### 3.2 Sarvam text-to-speech
- `POST https://api.sarvam.ai/text-to-speech` — JSON
- Header: `api-subscription-key`
- Body: `{ text (≤2500 chars), language_code: "hi-IN", model: "bulbul:v3", speaker: "priya", pace: 1.0, output_audio_codec: "mp3", speech_sample_rate: 22050 }`
- Response: `{ request_id, audios: [base64] }` → return `audio/mpeg` to the browser.
- Replies are Hinglish in Latin script (e.g. "Ramesh ji ke ₹450 likh diye. Ab kul ₹1,650 baaki."). **Test** whether bulbul pronounces Latin Hinglish well; if not, convert the reply to Devanagari before TTS (keep it a small isolated function).
- Docs: https://docs.sarvam.ai/api-reference/text-to-speech/convert

### 3.3 NVIDIA Nemotron 3 Nano 30B-A3B (LLM)
- OpenAI-compatible: `baseURL = https://integrate.api.nvidia.com/v1`, `Authorization: Bearer <NVIDIA_API_KEY>`, `model = "nvidia/nemotron-3-nano-30b-a3b"`.
- **Turn reasoning off for speed**: `extra_body: { chat_template_kwargs: { enable_thinking: false } }`.
- Use `temperature: 0.2`, `max_tokens: 400`.
- Structured-output / `response_format` support is **not confirmed** for this model on the hosted API. Therefore: instruct "return only JSON", then **parse + validate with zod**, retry once with the validation error appended, and if it still fails fall back to the rule parser. If `response_format: {type:"json_object"}` works in testing, use it as an extra guard.
- Model card: https://build.nvidia.com/nvidia/nemotron-3-nano-30b-a3b

---

## 4. Database (Supabase) — create `supabase/migrations/001_init.sql`

```sql
create table shops (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users not null,
  name text not null, owner_name text, area text, upi_id text,
  settings jsonb not null default '{}'::jsonb,      -- lang, tts, silenceMs, callStart, callEnd, maxCallsPerWeek
  created_at timestamptz default now()
);
create table items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops on delete cascade not null,
  slug text not null, name text not null, unit text not null check (unit in ('kg','pc')),
  sell_price numeric(10,2) not null, buy_price numeric(10,2) not null,
  stock numeric(12,2) not null default 0, pack_size int, is_daily boolean default false,
  aliases text[] not null default '{}', unique (shop_id, slug)
);
create table customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops on delete cascade not null,
  name text not null, short_name text, phone text, area text, language text,
  consent_call boolean default false, consent_whatsapp boolean default false,
  flags text[] default '{}', aliases text[] default '{}', created_at timestamptz default now()
);
create table voice_clips (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops on delete cascade not null,
  storage_path text not null, seconds numeric(5,2), transcript text, language_code text,
  stt_request_id text, created_at timestamptz default now()
);
create table ledger_entries (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops on delete cascade not null,
  type text not null check (type in ('sale','udhaar','payment','stock','price','customer')),
  customer_id uuid references customers, pay_type text check (pay_type in ('cash','upi','udhaar')),
  amount numeric(12,2) not null default 0,
  lines jsonb not null default '[]'::jsonb,          -- [{item_id, qty, price}]
  spoken_text text, clip_id uuid references voice_clips, source text check (source in ('voice','typed','seed')),
  llm_json jsonb, confidence numeric(3,2), confirmed_at timestamptz not null,   -- only confirmed entries are stored
  created_at timestamptz default now()
);
create table calls (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops on delete cascade not null, customer_id uuid references customers not null,
  outcome text, summary text, promise_date date, transcript jsonb, created_at timestamptz default now()
);
create table outbox (       -- WhatsApp receipts / reminders / UPI links (simulated for now)
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops on delete cascade not null, customer_id uuid references customers,
  kind text, body text, status text default 'simulated', created_at timestamptz default now()
);
```
- Enable **Row Level Security** on every table: a user may only read/write rows whose `shop_id` belongs to a shop where `owner_user_id = auth.uid()`.
- Storage bucket `voice-clips` — **private**; serve playback through short-lived signed URLs.
- Add `supabase/seed.sql` that reproduces the current seed data from `assets/js/core/data.js` (same items, prices, aliases, the two Sharmas, Verma ji ₹2,300 overdue 45 days, 40 days of sales ₹6,000–9,000/day).

---

## 5. Shared domain code (`lib/`)

1. **Port `assets/js/core/data.js` maths to `lib/ledger.ts`** (pure functions, unit-tested): `balance`, `overdueDays` (FIFO: payments settle the oldest udhaar first), `itemStats` (avg/day over 14 days, days left, fast/slow/dead), `today`, `daySeries`, `passport` (same sub-scores and weights), `morningPlan`, `eveningSummary`, `callList` (rules below), and `applyAction` (returns the rows to insert + stock updates).
2. **Port `assets/js/core/nlu.js` to `lib/nlu-rules.ts`** unchanged in behaviour (number words, Devanagari map, fuzzy matching, corrections). It stays the fast path and the fallback.
3. `lib/llm.ts` — the Nemotron call (section 6).
4. `lib/sarvam.ts` — `transcribe(blob, {language, keyterms})`, `speak(text, {language, speaker})`.
5. Money is integers in paise inside calculations; format as `₹1,23,456` (en-IN) only at the edge.

---

## 6. Understanding pipeline (the important part)

`POST /api/understand` → `{ text, sttConfidence }` → returns the same JSON shape the frontend already uses.

1. Run `nlu-rules` first. If `confidence ≥ 0.8` and intent ≠ `unknown`, return it (no LLM call — fast and free).
2. Otherwise call Nemotron with a **system prompt** like:

```
You extract shop ledger actions from what a kirana owner said (Hindi, English or Hinglish,
Latin or Devanagari script). Return ONLY one JSON object, no prose, no markdown.
Never calculate totals or balances. Never invent customers or items.
Schema:
{"intent": "sale|udhaar|payment|udhaar_or_payment|stock_in|price|new_customer|balance|stock_query|plan|summary|call|cancel|unknown",
 "customer_heard": string|null, "area_heard": string|null, "phone": string|null,
 "items": [{"heard": string, "qty": number, "unit": "kg"|"g"|"pc"|"carton"|null}],
 "pack_size": number|null, "amount": number|null,
 "payment_type": "cash"|"upi"|"udhaar"|null,
 "corrected": boolean, "confidence": number}
Rules: "nahi nahi"/"galat" means the words after it replace the earlier value.
Number words: dedh=1.5, dhai=2.5, saadhe X = X+0.5, sau=100, hazaar=1000.
A bill with no name is a cash sale. "diye/mile/jama" means payment.
```
   and a **user message** containing the utterance plus this shop's **customer names + areas and item slugs + aliases** (so the model can only pick from real ones).
3. Validate with zod. Then **resolve names to IDs in code** (reuse the fuzzy matcher from `nlu-rules`): multiple matches → return candidates so the UI asks "Gali 4 wale ya Station Road wale?"; no match → `unknown_name` so the UI asks "Naya khata bana doon?".
4. Confidence = min(STT confidence, model confidence, match quality). Below 0.6 the UI says "Thoda shor hai, ek baar phir boliye."
5. Log `llm_json` with the entry for audit.

Edge cases that must keep working (write tests for each): two Sharmas, unknown name, "dedh sau" = 150, "saadhe teen kilo cheeni" = 3.5 kg, "teen kilo atta… nahi nahi, do kilo" = 2 kg, "Parle-G paanch carton aaya, 48 ka carton" = +240, "Atta 45 ka kar do" = price change, amounts > ₹10,000 or > 5× usual → second confirmation, late payer (≥ 30 days overdue) → warning before more udhaar, missing payment type → ask "Cash ya udhaar?".

---

## 7. API endpoints (`api/*.ts`)

All endpoints: require a Supabase session (Bearer JWT), resolve the user's shop, validate input with zod, return JSON errors `{error:{code,message}}`, and rate-limit per shop (e.g. 60 req/min).

| Method & path | Input | Output |
|---|---|---|
| `POST /api/stt` | multipart `audio` (≤ 30 s, ≤ 2 MB) | `{ transcript, language_code, confidence, clip_id }` — also uploads the clip to Storage and inserts `voice_clips` |
| `POST /api/understand` | `{ text, sttConfidence }` | parsed action (section 6) |
| `POST /api/entries` | `{ action, clip_id?, spoken_text, confirmed: true }` | `{ entry, balanceAfter, stockAfter, replyText }` — **rejects if `confirmed !== true`**; maths via `lib/ledger.ts` inside one DB transaction (Postgres RPC) |
| `POST /api/tts` | `{ text, language_code? }` | `audio/mpeg` |
| `GET /api/state` | — | shop, items, customers, recent entries (so the Counter can render from the DB) |
| `GET /api/summary?kind=plan\|day` | — | `{ text }` computed in code |
| `GET /api/passport` | — | score + sub-scores + facts |
| `GET /api/clips/:id` | — | short-lived signed URL for playback |
| `POST /api/calls/run` | `{ customer_id, simulate_outcome? }` | enforces call rules, returns transcript + summary (still simulated) |
| `POST /api/outbox` | `{ customer_id, kind }` | simulated WhatsApp receipt/reminder row |

**Call rules enforced on the server** (not only in the UI): only between `callStart`–`callEnd` in Asia/Kolkata (default 08:00–19:00), max `maxCallsPerWeek` (default 2) per customer, only if `consent_call = true`, never to numbers flagged `wrong`. The AI script always says it is an AI assistant and that the call is recorded, and is always polite and never threatening.

Telephony (Exotel / Plivo / Twilio), WhatsApp Cloud API and real UPI collection (Razorpay) are **out of scope now**: create `lib/providers/{telephony,whatsapp,payments}.ts` interfaces with a `Simulated*` implementation so real providers can plug in later.

---

## 8. Frontend changes (minimal — do not redesign anything)

1. Add `assets/js/core/api.js`: a tiny client (`api.stt(blob)`, `api.understand(text)`, `api.saveEntry(...)`, `api.tts(text)`, `api.state()`), plus Supabase auth (magic-link or phone OTP) on a simple login view reached from the existing "Open Counter"/"Log in" buttons.
2. In `voice.js`: keep the browser Web Speech API **only for the live interim transcript on screen**; when the owner stops speaking, send the recorded clip to `/api/stt` and use **Sarvam's transcript as the final text**. If the network is down, keep the existing offline queue ("Baad mein process hoga") and upload later.
3. In `counter.js`: replace `N.understand(...)` with `api.understand(...)` (fall back to the local rule parser if the API fails), replace `D.apply(...)` + localStorage writes with `api.saveEntry(...)`, play TTS from `/api/tts` (fall back to browser speech).
4. Add a `DEMO_MODE` flag: when there is no session, the Counter keeps working exactly as today on local seed data, so the public demo on Vercel never breaks.

---

## 9. Security, privacy and compliance

- Secrets only in Vercel env vars; `.env*` in `.gitignore`; never log API keys or full phone numbers.
- RLS on every table; the service-role key is used only inside API functions.
- Validate audio MIME type and size; reject files > 2 MB or > 30 s.
- Consent is stored per customer (call, WhatsApp) and checked server-side before any outreach.
- Follow India's DPDP Act 2023 basics: purpose-limited data, consent records, a delete-my-data path for a shop.
- Customer phone numbers never appear in the Lending Passport export.

---

## 10. Tests and acceptance criteria

- Unit tests (`vitest`) for `lib/ledger.ts` and `lib/nlu-rules.ts` covering every edge case in section 6, using the seed data. Expected values: Ramesh balance 1,200 → +450 udhaar = 1,650 → payment 300 = 1,350; Sharma ji (Gali 4) bill 2 kg atta + 1 Fortune = ₹255; Parle-G stock 240 + 240 = 480.
- Contract tests for each `/api/*` route with mocked Sarvam/NVIDIA responses (no real network in CI).
- A manual script `scripts/smoke.ts` that hits the real Sarvam + NVIDIA APIs with one sample WAV and prints latency.
- Target latency for one voice entry (stop speaking → confirmation card): **< 2.5 s** on the rules fast path, **< 4 s** with the LLM.
- The deployed site still works with no login (demo mode), and the landing page is unchanged.

## 11. Deliverables
1. `api/`, `lib/`, `supabase/migrations/001_init.sql`, `supabase/seed.sql`, `package.json`, `tsconfig.json`, `.env.example`, updated `vercel.json` if needed.
2. The small frontend changes in section 8.
3. `BACKEND.md`: how to set env vars, run locally (`vercel dev`), run tests, apply migrations, and deploy.
4. A short list of anything you could not verify (e.g. bulbul pronunciation of Latin Hinglish, Nemotron JSON reliability) with what you observed.

Do not delete existing files. Do not change the visual design. Ask before adding any paid service not named here.
