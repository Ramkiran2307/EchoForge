/* KathAI account flow. The public Counter always has a local demo. */
(() => {
  "use strict";
  const K = (window.KathAI = window.KathAI || {});
  const configured = () => Boolean(K.api?.available);
  let realProfile = null;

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
  /* "Keep me logged in" unticked: the login only lasts until the browser is
     closed. A cookie without an expiry date disappears when the browser
     closes, and every tab shares it. */
  const EPH_KEY = "kathai-ephemeral";
  const alive = () => /(?:^|;\s*)kathai_alive=1/.test(document.cookie);
  function setRemember(keep) {
    write(EPH_KEY, keep ? null : true);
    if (!keep) document.cookie = "kathai_alive=1; path=/; SameSite=Lax";
  }
  function ephemeralEnded() {
    if (!read(EPH_KEY, false) || alive()) return false;
    write(EPH_KEY, null); write(SESSION_KEY, null);
    if (configured()) { realProfile = null; K.api.signOut().catch(() => {}); }
    return true;
  }

  function session() {
    if (ephemeralEnded()) return null;
    if (configured()) return realProfile;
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
  /* Counter guard, in two parts:
     hold()  — in <head>: hide the page unless this is a demo visit or a
               saved session is already in this browser (no flash).
     guard() — after api.js loads: wait for the real session (Supabase or
               demo store). Logged in → show the Counter. Not logged in →
               /login, then straight back to the same section. */
  function hold() {
    if (isDemo()) return;
    const s = !configured() && read(SESSION_KEY, null);
    if (!(s && s.shop)) document.documentElement.classList.add("auth-pending");
  }
  function toLogin() {
    const section = /^#[a-z]+$/.test(location.hash) ? location.hash : "";
    location.replace("login.html?next=" + encodeURIComponent("counter" + section));
  }
  async function guard() {
    const reveal = () => document.documentElement.classList.remove("auth-pending");
    if (isDemo()) return reveal();
    const safety = setTimeout(reveal, 6000);          // never leave a blank page if the network hangs
    try { await K.api?.init?.(); } catch {}
    let s = null;
    if (configured() && !ephemeralEnded()) {
      const { data } = await (await K.api.authClient()).auth.getSession();
      if (data.session) {
        try { s = await fromSupabase(data.session.user); }
        catch (error) {
          // Signed in, but the shop server hiccuped. Open the Counter (it syncs when the server answers)
          // instead of sending a signed-in shopkeeper back to the login page.
          if (error.code !== "unauthorized") { clearTimeout(safety); return reveal(); }
        }
      }
    } else s = session();
    clearTimeout(safety);
    if (s && s.shop) return reveal();
    toLogin();                                        // no account, or the shop is not set up yet
  }
  const requireSession = () => { hold(); return session(); };   // kept for older callers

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
    async signOut() { write(SESSION_KEY, null); write(EPH_KEY, null); try { sessionStorage.removeItem(DEMO_KEY); } catch {} },
  };

  /* --------------------------------------------------------- supabase mode */
  const sb = () => K.api.authClient();
  /* The shop record, retried a few times: a cold server or one dropped request should not look like
     "signed out". An invalid session (401 after a refresh attempt) is not retried. */
  async function shopState() {
    for (let attempt = 0; ; attempt++) {
      try { return await K.api.state(); }
      catch (error) {
        if (error.code === "unauthorized" || attempt >= 2) throw error;
        await wait(error.status === 429 ? 2000 : 500 * (attempt + 1));
      }
    }
  }
  async function fromSupabase(user) {
    if (!user) return null;
    try { sessionStorage.removeItem(DEMO_KEY); } catch {}
    const state = await shopState();
    const shop = state.store.owner || state.store.name !== "My Shop" ? { ...state.store, lang: state.settings.lang } : null;
    realProfile = { user: {
      id: user.id, method: user.phone ? "phone" : "google",
      phone: user.phone?.replace(/^\+?91/, ""), email: user.email,
      name: user.user_metadata?.full_name || user.user_metadata?.name,
    }, shop };
    return realProfile;
  }
  /* Google (or Supabase) sends errors back in the URL, e.g. ?error=access_denied&error_description=… */
  function redirectError() {
    const query = new URLSearchParams(location.search);
    const hash = new URLSearchParams(location.hash.slice(1));
    const code = query.get("error") || hash.get("error");
    if (!code) return null;
    const description = query.get("error_description") || hash.get("error_description") || "";
    ["error", "error_code", "error_description"].forEach((key) => query.delete(key));
    const clean = location.pathname + (query.toString() ? "?" + query : "");
    try { history.replaceState(null, "", clean); } catch {}
    return code === "access_denied" && !/provider/i.test(description)
      ? "Google sign-in was cancelled. Try again when you are ready."
      : "Google sign-in did not finish" + (description ? " (" + description.replace(/\+/g, " ") + ")" : "") + ". Try again.";
  }
  const phoneOff = () => fail("phone_unavailable", "Mobile number login is coming soon. Please continue with Google for now.");

  const supa = {
    async sendOtp(phone) {
      if (!K.api.providers.phone) phoneOff();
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
      if (!navigator.onLine) fail("offline", "You are offline. Connect to the internet to continue with Google.");
      const redirectTo = location.origin + "/login?next=" + encodeURIComponent(next || "counter");
      const { error } = await (await sb()).auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
      if (error) fail("google_failed", /provider is not enabled/i.test(error.message)
        ? "Google sign-in is not switched on for this shop yet."
        : "Google sign-in could not start. Try again.");
      return null; // the browser leaves for Google and comes back to /login
    },
    async finishRedirect() {
      const problem = redirectError();
      const { data } = await (await sb()).auth.getSession();
      if (problem && !data.session) fail("google_failed", problem);
      if (!data.session) return null;
      try { return await fromSupabase(data.session.user); }
      catch (error) {
        if (error.code === "unauthorized") { await K.api.signOut().catch(() => {}); fail("expired", "Your sign-in expired. Continue with Google again."); }
        fail("server_unreachable", "You are signed in, but the shop server did not answer. Check your internet and reload the page.");
      }
    },
    async signOut() { await K.api.signOut(); realProfile = null; await demo.signOut(); },
  };

  /* Server unreachable is not "no Supabase": never fall back to the fake demo sign-in in that case. */
  const unreachable = {
    sendOtp: async () => fail("server_unreachable", "Could not reach KathAI sign-in. Check your internet and try again."),
    verifyOtp: async () => fail("server_unreachable", "Could not reach KathAI sign-in. Check your internet and try again."),
    google: async () => fail("server_unreachable", "Could not reach KathAI sign-in. Check your internet and try again."),
    finishRedirect: async () => null,
    signOut: () => demo.signOut(),
  };

  async function implementation() {
    await K.api?.init();
    if (configured()) return supa;
    return K.api?.unreachable ? unreachable : demo;
  }

  async function saveShop(shop) {
    const s = session();
    if (!s) return null;
    const clean = {
      name: String(shop.name || "").trim().slice(0, 60),
      owner: String(shop.owner || "").trim().slice(0, 60),
      area: String(shop.area || "").trim().slice(0, 60),
      lang: ["hi-IN", "en-IN", "te-IN", "hinglish"].includes(shop.lang) ? shop.lang : "hinglish",
    };
    if (configured()) {
      const lang = ["hi-IN", "te-IN"].includes(clean.lang) ? clean.lang : "en-IN";
      const reply = clean.lang === "en-IN" ? "english" : clean.lang === "te-IN" ? "telugu" : "hinglish";
      await K.api.patchShop({ name: clean.name, owner: clean.owner, area: clean.area, settings: { lang, reply } });
      s.shop = clean;
      return s;
    }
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
    const inside = Boolean(s && s.shop);
    root.querySelectorAll("[data-auth-in]").forEach((el) => {          // wording for a logged-in shop
      if (!el.dataset.authOutText) el.dataset.authOutText = el.textContent;
      el.textContent = inside ? el.dataset.authIn : el.dataset.authOutText;
    });
    root.querySelectorAll("[data-auth-out]").forEach((el) => (el.hidden = inside));   // only for visitors
    root.querySelectorAll("[data-auth-only]").forEach((el) => (el.hidden = !inside)); // only when logged in
    root.querySelectorAll("[data-auth-shop]").forEach((el) => (el.textContent = inside ? s.shop.name : ""));
    return s;
  }

  K.auth = {
    get mode() { return configured() ? "supabase" : K.api?.unreachable ? "unreachable" : "demo"; },
    /* Phone OTP works in the local demo, and in Supabase once its Phone provider is switched on. */
    get phoneEnabled() { return configured() ? Boolean(K.api.providers.phone) : !K.api?.unreachable; },
    get DEMO_CODE() { return configured() ? null : DEMO_CODE; },
    session, saveShop, validPhone, maskPhone, prettyPhone, requireSession, isDemo, wireLinks, hold, guard, setRemember,
    sendOtp: async (p) => (await implementation()).sendOtp(p),
    verifyOtp: async (p, c) => (await implementation()).verifyOtp(p, c),
    google: async (next) => (await implementation()).google(next),
    finishRedirect: async () => (await implementation()).finishRedirect(),
    signOut: async () => (await implementation()).signOut(),
  };
})();
