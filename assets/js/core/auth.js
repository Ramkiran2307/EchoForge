/* ==========================================================================
   KathAI · auth
   One small interface for sign-in, so the login page never changes when the
   real provider is plugged in.

     mode "demo"      (now)  — no network. Phone OTP is always 123456,
                               Google returns a demo account. Session lives in
                               this browser only. NOT real security.
     mode "supabase"  (next) — Supabase Auth: Google OAuth + phone OTP (SMS).
                               Turn on by defining, before this file loads:
                               window.KATHAI_CONFIG = { auth: "supabase",
                                 supabaseUrl: "...", supabaseAnonKey: "..." }
                               (the anon key is public by design; never put the
                               service-role key in the browser)

   Remembering the shop: a session lasts 30 days and renews itself on every
   visit, so a shop that keeps using KathAI is never asked to log in again.
   Log out (Counter sidebar) ends it.

   API (window.KathAI.auth):
     mode, session(), sendOtp(phone10), verifyOtp(phone10, code),
     google(next), finishRedirect(), saveShop(shop), signOut(), maskPhone(p),
     requireSession() — guard for the Counter: no session and no demo pass
                        → go to /login and come back here after
     isDemo()         — the Counter was opened with "Try the demo"
   ========================================================================== */
(() => {
  "use strict";
  const K = (window.KathAI = window.KathAI || {});
  const CFG = window.KATHAI_CONFIG || {};
  const mode = CFG.auth === "supabase" && CFG.supabaseUrl && CFG.supabaseAnonKey ? "supabase" : "demo";

  const SESSION_KEY = "kathai-session-v1";
  const DEMO_KEY = "kathai-demo";                 // sessionStorage: demo pass for this tab
  const DAY = 864e5, TTL = 30 * DAY;              // remember the shop for 30 days
  const ACCOUNTS_KEY = "kathai-accounts-v1"; // demo only: remembers shops per account
  const DEMO_CODE = "123456";

  const read = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fb; } catch { return fb; } };
  const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: session lasts for this page only */ } };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  const validPhone = (p) => /^[6-9]\d{9}$/.test(p);
  const maskPhone = (p) => (p && p.length === 10 ? `+91 ${p.slice(0, 2)}··· ··${p.slice(7)}` : "");
  const prettyPhone = (p) => (p && p.length === 10 ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : "");

  function fail(code, message) { const e = new Error(message); e.code = code; throw e; }

  /* Session shape (both modes):
     { user: { id, method: "phone"|"google", phone?, email?, name? }, shop: {name, owner, area, lang} | null, at } */
  function session() {
    const s = read(SESSION_KEY, null);
    if (!s || !s.user) return null;
    const now = Date.now();
    if (!s.exp || s.exp < now) { write(SESSION_KEY, null); return null; }   // expired: log in again
    if (s.exp - now < TTL - DAY) { s.exp = now + TTL; write(SESSION_KEY, s); } // sliding renewal, at most once a day
    return s;
  }
  function setSession(user) {
    const shop = read(ACCOUNTS_KEY, {})[user.id] || null;
    const s = { user, shop, at: Date.now(), exp: Date.now() + TTL };
    write(SESSION_KEY, s);
    try { sessionStorage.removeItem(DEMO_KEY); } catch {}
    return s;
  }

  /* Demo pass: "Try the demo" opens counter.html?demo. It lasts for this tab only. */
  function isDemo() {
    try {
      if (new URLSearchParams(location.search).has("demo")) sessionStorage.setItem(DEMO_KEY, "1");
      return sessionStorage.getItem(DEMO_KEY) === "1";
    } catch { return new URLSearchParams(location.search).has("demo"); }
  }
  /* Guard for the Counter. Runs in <head>, before anything renders. */
  function requireSession() {
    const s = session();
    if (s && s.shop) return s;
    if (!s && isDemo()) return null;
    const section = /^#[a-z]+$/.test(location.hash) ? location.hash : "";
    location.replace("login.html?next=" + encodeURIComponent("counter" + section));
    return null;
  }

  /* ------------------------------------------------------------- demo mode */
  const demo = {
    async sendOtp(phone) {
      if (!validPhone(phone)) fail("invalid_phone", "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.");
      if (!navigator.onLine) fail("offline", "You are offline. Connect to the internet to get a code.");
      await wait(700);
      return { ok: true, demoCode: DEMO_CODE };
    },
    async verifyOtp(phone, code) {
      await wait(600);
      if (code !== DEMO_CODE) fail("wrong_code", "That code is not right. Check the SMS and try again.");
      return setSession({ id: "phone:" + phone, method: "phone", phone });
    },
    async google() {
      if (!navigator.onLine) fail("offline", "You are offline. Connect to the internet to continue with Google.");
      await wait(1100);
      return setSession({ id: "google:demo", method: "google", email: "demo.shop@gmail.com", name: "Demo shopkeeper" });
    },
    async finishRedirect() { return null; },
    async signOut() { write(SESSION_KEY, null); try { sessionStorage.removeItem(DEMO_KEY); } catch {} },
  };

  /* --------------------------------------------------------- supabase mode */
  // Not exercised yet: there is no Supabase project. Kept here so the next step
  // only fills KATHAI_CONFIG and enables Google + Phone in the Supabase dashboard.
  let client = null;
  async function sb() {
    if (client) return client;
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm");
    client = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true } });
    return client;
  }
  const fromSupabase = (u) => setSession({
    id: u.id, method: u.app_metadata?.provider === "google" ? "google" : "phone",
    phone: u.phone ? u.phone.replace(/^\+?91/, "") : undefined, email: u.email || undefined,
    name: u.user_metadata?.full_name || u.user_metadata?.name || undefined,
  });
  const supa = {
    async sendOtp(phone) {
      if (!validPhone(phone)) fail("invalid_phone", "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.");
      const { error } = await (await sb()).auth.signInWithOtp({ phone: "+91" + phone });
      if (error) fail(error.status === 429 ? "rate_limited" : "send_failed", error.status === 429 ? "Too many codes requested. Wait a minute and try again." : "We could not send the code. Try again.");
      return { ok: true };
    },
    async verifyOtp(phone, code) {
      const { data, error } = await (await sb()).auth.verifyOtp({ phone: "+91" + phone, token: code, type: "sms" });
      if (error) fail(/expired/i.test(error.message) ? "expired" : "wrong_code", /expired/i.test(error.message) ? "This code has expired. Ask for a new one." : "That code is not right. Check the SMS and try again.");
      return fromSupabase(data.user);
    },
    async google(next) {
      const redirectTo = location.origin + "/login?next=" + encodeURIComponent(next || "counter");
      const { error } = await (await sb()).auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
      if (error) fail("google_failed", "Google sign-in could not start. Try again.");
      return null; // the browser leaves for Google and comes back to /login
    },
    async finishRedirect() {
      const { data } = await (await sb()).auth.getSession();
      return data.session ? fromSupabase(data.session.user) : null;
    },
    async signOut() { try { await (await sb()).auth.signOut(); } finally { write(SESSION_KEY, null); try { sessionStorage.removeItem(DEMO_KEY); } catch {} } },
  };

  const impl = mode === "supabase" ? supa : demo;

  function saveShop(shop) {
    const s = session();
    if (!s) return null;
    const clean = {
      name: String(shop.name || "").trim().slice(0, 60),
      owner: String(shop.owner || "").trim().slice(0, 60),
      area: String(shop.area || "").trim().slice(0, 60),
      lang: ["hi-IN", "en-IN", "hinglish"].includes(shop.lang) ? shop.lang : "hinglish",
    };
    const accounts = read(ACCOUNTS_KEY, {});
    accounts[s.user.id] = clean;
    write(ACCOUNTS_KEY, accounts);
    s.shop = clean;
    write(SESSION_KEY, s);
    return s;
  }

  /* Landing links that open the Counter: straight in when logged in,
     through /login (and back) when not. <a data-auth="counter#passport"> */
  function wireLinks(root = document) {
    const s = session();
    root.querySelectorAll("a[data-auth]").forEach((a) => {
      const target = a.dataset.auth || "counter";
      const [page, hash = ""] = target.split("#");
      a.href = s && s.shop ? `${page}.html${hash ? "#" + hash : ""}` : `login.html?next=${encodeURIComponent(target)}`;
    });
    root.querySelectorAll("[data-auth-label]").forEach((el) => {
      if (s && s.shop) { el.textContent = s.shop.name; el.title = "Logged in · open your khata"; el.href = "counter.html"; }
    });
    return s;
  }

  K.auth = {
    mode, DEMO_CODE: mode === "demo" ? DEMO_CODE : null,
    session, saveShop, validPhone, maskPhone, prettyPhone, requireSession, isDemo, wireLinks,
    sendOtp: (p) => impl.sendOtp(p),
    verifyOtp: (p, c) => impl.verifyOtp(p, c),
    google: (next) => impl.google(next),
    finishRedirect: () => impl.finishRedirect(),
    signOut: () => impl.signOut(),
  };
})();
