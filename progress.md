# EchoForge progress

_Last updated: 27 Nov 2026_

## Status

**Frontend foundation: done (v0.4, mock data).** Everything is in `frontend/`. Pushed to GitHub (`Ramkiran2307/EchoForge`, branch `claude/project-thread-4i5rng`) on 27 Nov.

### v0.4: typography, bigger text (27 Nov)

Feedback on v0.3: every font looked the same and text was too small. Changes:
- **Display font for the important text: Fraunces** (an elegant serif), with **Noto Serif Devanagari** for Hindi. Used for page titles, section and card headings, customer and item names on detail views, and every key figure (today's sales, udhaar totals, balances, stock quantities, readiness score, prices on the login page).
- **Body text stays Inter** (with Noto Sans Devanagari), so labels, lists and buttons stay simple and easy to read.
- **Type scale is one step larger everywhere** (body 17px instead of 16px, headings and numbers noticeably bigger; today's sales is now 52px).
- Layouts, components, colours, dark mode and transitions are unchanged.
- New packages: `@fontsource-variable/fraunces` and `@fontsource/noto-serif-devanagari`. Run `npm install` again before `npm run dev`.

### v0.3: beige and orange, dark mode, transitions (27 Nov)

Feedback on v0.2: white and green looked too plain. Changes:
- **Light theme: beige and orange.** Background `#F6EFE4`, cards `#FFFBF5`, orange `#DE580E`.
- **Dark theme: black and orange.** Background `#0A0A0A`, cards `#141414`, orange `#F97316`.
- Red stays reserved for alerts. All colours are CSS variables in `src/index.css`, swapped by a `.dark` class on `<html>`.
- **Theme toggle** (sun/moon) in every screen header, on the login page and in Settings > Appearance. The choice is saved; first visit follows the phone's system setting. The switch spreads as a circle from the button (View Transitions API, falls back to an instant switch).
- **Transitions:** each screen fades up on navigation; cards and list rows appear one after another; money values count up; the tab bar's highlight slides between tabs; progress bars, the readiness ring and the sales chart grow in; cards lift on hover and press in on tap; the mic shows soft sound waves while listening and the transcript words fade in; the login page reveals each section on scroll.
- Today's sales on Home is now an orange hero card.
- All motion respects the phone's "reduce motion" setting.

### v0.2: professional redesign (27 Nov)

Feedback on v0.1: too many colours, artificial look, animations not professional. Changes:
- Palette cut to **one brand colour (emerald `#047857`)**, slate neutrals, and **red only for alerts**. No gradients, textures or emoji.
- Font changed to **Inter** (self-hosted), with **Noto Sans Devanagari** for Hindi.
- Components rebuilt on **shadcn/ui patterns**: Button, Card, Badge, Input, Tabs, Sheet, Accordion and Progress in `src/components/ui/`, using Radix UI primitives, class-variance-authority and tailwind-merge.
- Toasts use **sonner**. The voice confirmation is a Radix dialog bottom sheet (focus trap, Esc to close).
- Animations limited to short fades and slide-ups, plus one soft pulse while the mic is listening. Removed floating chips, ripples and bouncing bars.
- Login page restyled like a standard SaaS landing page: light hero, simple phone mockup, cards, pricing table, Radix accordion FAQ.
- All six app screens restyled with list-style cards and consistent stats.

## Stack (chosen for a mobile-first prototype)

- **React 19 + TypeScript + Vite 8**: fast dev server, easy to deploy as a static site.
- **Tailwind CSS v4**: theme tokens in `src/index.css`.
- **React Router 8** with a hash router, so it works on any static host without server config.
- **shadcn/ui-style components** on **Radix UI** (`radix-ui`), with `class-variance-authority`, `clsx` and `tailwind-merge`.
- **sonner** for toasts, **lucide-react** for icons.
- Fonts: **Fraunces** (headings and key numbers) with **Noto Serif Devanagari**, and **Inter** (body) with **Noto Sans Devanagari**, all self-hosted via Fontsource (no Google Fonts request).
- No backend yet. Supabase, Whisper and the LLM plug in later (see Next steps).

Run: `cd frontend && npm install && npm run dev`

## Design

- Layout follows the reference template's structure (sticky nav, hero with phone mockup, stats strip, bento features, numbered steps, pricing tiers, FAQ, closing CTA) with original copy and branding.
- Palette (v0.3): orange as the only brand colour on beige (light) or black (dark), red reserved for alerts. Tokens live in `src/index.css` under `:root` and `.dark`.
- App screens are a phone-width column (max 480px) with a 6-tab bottom nav. Big tap targets, clear numbers, icon plus label on every status (never colour alone).
- Default language is Hinglish; Hindi and English switch instantly in Settings.

## Done

- [x] Project scaffold, theme, fonts, favicon/logo
- [x] v0.2 professional redesign (see above)
- [x] v0.3 beige/orange and black/orange themes with toggle, polished transitions (see above)
- [x] Mock data: 20 items, 8 customers (two Sharmas; Verma ji ₹2,300 for 45 days), 40 days of sales ₹6,000–9,000, 9 AI calls
- [x] Login page with the product story: problem, how it works, features, why voice first, business model, impact targets, trust & safety, FAQ. Login button goes straight to Home (no auth).
- [x] Home: today's sales with cash/UPI/udhaar split, udhaar outstanding, alert cards (reorder, late payers, promises due today), huge hold-to-talk mic
- [x] Hold-to-talk voice flow (simulated): live transcript, read-back with "Sahi hai?", Haan/Nahi buttons, chime on save, two-Sharmas question, late-payer warning, low-confidence "Thoda shor hai" retry, cash sale when no name. Saved entries update the khata, stock and today's sales.
- [x] Khata: search, filters, balances, Bharosa badges; customer page with entries, running balance and ▶ voice clip (browser text-to-speech stands in for recorded audio)
- [x] Stock: quantity, days left bar, fast / steady / slow / dead tags, reorder filter, stock value
- [x] Calls: scheduled / completed / promised tabs, summary cards, ▶ call summary, AI opening line preview
- [x] Lending Passport: passport card with readiness score ring, indicative limit, 40-day sales chart, health metrics, score breakdown and tips
- [x] Settings: language, call day, shop name, owner name, UPI ID (saved in the browser)
- [x] All maths in code (`src/lib/metrics.ts`), never in the AI
- [x] Type-check and production build pass; checked at 390px phone width and 1280px desktop

## Assumptions to confirm

- **Business model** on the login page is a proposal: Free tier, Pro at ₹99/month, and B2B revenue from lenders (per verified passport and loan referral fee) and distributors (demand insights). Adjust the numbers if you have others in mind.
- **Bharosa score** formula: promise-keeping rate, age of oldest due and balance size.
- **Readiness score** weights: record history 20%, steady sales 25%, udhaar recovery 25%, overdue control 15%, voice proof 15%. Lending-ready at 70.
- **Stock tags**: dead = no sale for 21+ days; fast = 4+ units/day; slow = under 1 unit/day; reorder when 3 days or less remain.

## Next steps

1. Supabase: tables for items, customers, entries (with audio clip URL), calls, sales; replace `AppContext` state with queries.
2. Real voice: record audio with MediaRecorder, send to Whisper, then LLM returning JSON (intent, customer, items, amount, payment type, confidence). Keep 3-second silence cut-off and the 0.6 confidence threshold.
3. Hindi number words and fuzzy alias matching in code ("dedh sau" = 150, Maggie = Maggi).
4. Text-to-speech for read-backs in the owner's language.
5. Simulated WhatsApp receipts and UPI links screen; AI call simulator.
6. Offline queue ("Baad mein process hoga").
7. Real login (phone OTP) once the backend is in.
