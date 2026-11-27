# EchoForge frontend

Responsive web app for kirana owners: voice khata, stock, AI collection calls and a Lending Passport. Phones get a bottom tab bar and a docked mic; screens 1024px and wider get a left sidebar with the mic and multi-column sections.
Runs entirely on mock data for now. Styling: Tailwind CSS v4 with shadcn/ui-style components, Fraunces display font for headings and key numbers with Inter for body text, beige/orange light theme and black/orange dark theme (toggle in the header or Settings).

## Run it

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (also reachable from your phone on the same Wi-Fi)
npm run build      # type-check + production build into dist/
```

Requires Node 20 or newer.

## Where things live

| Path | What it is |
|---|---|
| `src/pages/Login.tsx` | Login page with the product story (what, why, how, business model, FAQ). Login has no auth yet; the button opens Home. |
| `src/pages/Home.tsx` | Today's sales, udhaar outstanding, alert cards (reorder, late payers, promises due today) and the big hold-to-talk mic. |
| `src/pages/Khata.tsx`, `CustomerDetail.tsx` | Customer list with balances and Bharosa badges; entries with ▶ voice clip playback. |
| `src/pages/Stock.tsx` | Items with quantity, days of stock left, and fast / steady / slow / dead tags. |
| `src/pages/Calls.tsx` | Scheduled, completed and promised AI calls with summary cards. |
| `src/pages/Passport.tsx` | Business health card, 40-day sales chart and readiness score. |
| `src/pages/Settings.tsx` | Language, call day, shop name, owner and UPI ID (saved in the browser). |
| `src/components/ui/` | shadcn/ui-style primitives (Button, Card, Badge, Input, Tabs, Sheet, Accordion, Progress) built on Radix UI. `src/components/ui.tsx` re-exports them. |
| `src/components/common.tsx` | App-specific pieces: Logo, Avatar, Bharosa and stock badges, voice clip player, score ring, stats. |
| `src/components/MicDock.tsx` | Hold-to-talk flow: live transcript, "Sahi hai?" confirmation, two-Sharmas question, late-payer warning, low-confidence retry. |
| `src/data/mock.ts` | Seed data: 20 items, 8 customers, 40 days of sales, AI calls. |
| `src/data/voiceScripts.ts` | Simulated Whisper transcripts + LLM JSON that the mic cycles through. |
| `src/lib/metrics.ts` | All maths in code: balances (FIFO dues), Bharosa score, stock days/tags, passport metrics and readiness. |
| `src/lib/hooks.ts` | `useCountUp` (animated numbers) and `useReveal` (scroll-in sections). |
| `src/lib/i18n.ts` | UI strings in Hindi, English and Hinglish. |
| `src/context/AppContext.tsx` | In-memory app state; the place to swap in Supabase. |
