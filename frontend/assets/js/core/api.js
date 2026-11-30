/* KathAI authenticated Counter API. Demo data stays in the existing local store. */
(() => {
  "use strict";
  const K = window.KathAI = window.KathAI || {};
  let client = null, session = null, initialization;
  let unreachable = false;                       // sign-in config could not be loaded (network), as opposed to "not configured"
  let providers = { google: false, phone: false };
  const listeners = new Set();
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  class RequestError extends Error {
    constructor(code, message, status) {
      super(message);
      this.code = code;
      this.status = status;
    }
  }

  async function request(path, options = {}) {
    try {
      return await send(path, options);
    } catch (error) {
      // A tab that slept past the token lifetime sends an expired token. Refresh once and retry.
      if (error.status !== 401 || options.publicRequest || !client || !session) throw error;
      const { data } = await client.auth.refreshSession().catch(() => ({ data: {} }));
      if (!data?.session) throw error;
      session = data.session;
      return send(path, options);
    }
  }

  async function send(path, { method = "GET", data, publicRequest = false, signal } = {}) {
    const headers = {};
    if (!publicRequest) {
      if (!session) throw new RequestError("unauthorized", "Sign in to your shop.", 401);
      headers.Authorization = "Bearer " + session.access_token;
    }
    const form = data instanceof FormData;
    if (data !== undefined && !form) headers["Content-Type"] = "application/json";
    let response;
    try {
      response = await fetch("/api/" + path, {
        method, headers, signal, body: data === undefined || form ? data : JSON.stringify(data),
      });
    } catch (error) {
      if (error.name === "AbortError") throw error;
      throw new RequestError("network", "Could not reach the shop server. Try again when online.", 0);
    }
    if (!response.ok) {
      const { error } = await response.json().catch(() => ({}));
      throw new RequestError(error?.code || "request_failed", error?.message || "The shop server could not complete the request.", response.status);
    }
    return response.headers.get("content-type")?.startsWith("audio/") ? response.blob() : response.json();
  }

  function init() {
    initialization ??= loadSession().then(() => {
      // A network failure must not stick for the whole page: the next call tries again.
      if (unreachable) initialization = undefined;
    });
    return initialization;
  }

  async function loadConfig() {
    for (let attempt = 0; ; attempt++) {
      try {
        return await request("session-config", { publicRequest: true });
      } catch (error) {
        if (attempt >= 2) throw error;
        await wait(400 * (attempt + 1));
      }
    }
  }

  // Which sign-in methods the Supabase project has switched on. Phone stays off until an SMS provider is set up.
  async function loadProviders(config) {
    try {
      const response = await fetch(config.url + "/auth/v1/settings", { headers: { apikey: config.anonKey } });
      const settings = await response.json();
      providers = { google: Boolean(settings.external?.google), phone: Boolean(settings.external?.phone) };
    } catch {
      providers = { google: true, phone: false };
    }
  }

  async function loadSession() {
    if (!window.supabase?.createClient || client) return;
    let config;
    try {
      config = await loadConfig();
      unreachable = false;
    } catch {
      unreachable = true;                          // offline or server down: not the same as "demo"
      return;
    }
    if (config.disabled) return;                   // no Supabase keys: the local demo runs
    try {
      const providersLoaded = loadProviders(config);
      client = window.supabase.createClient(config.url, config.anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
      client.auth.onAuthStateChange((_event, value) => {
        const changed = session?.user.id !== value?.user.id;
        session = value;
        if (changed) setTimeout(() => listeners.forEach((listener) => listener()), 0);
      });
      const result = await client.auth.getSession();
      session = result.data.session;
      await providersLoaded;
    } catch {
      // A damaged saved session should not break the page. The person can sign in again.
      session = null;
    }
  }

  async function authClient() { await init(); return client; }

  async function signOut() {
    session = null;
    if (!client) return;
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) throw error;
  }

  function stt(blob, language, signal) {
    const form = new FormData();
    form.set("audio", blob, blob.type === "audio/wav" ? "utterance.wav" : "utterance.webm");
    if (language) form.set("language", language);
    return request("stt", { method: "POST", data: form, signal });
  }

  async function saveEntry(data) {
    try {
      return await request("entries", { method: "POST", data });
    } catch (error) {
      if (!data.request_id || !["network", "database_unavailable"].includes(error.code) || !navigator.onLine) throw error;
      return request("entries", { method: "POST", data });
    }
  }

  /* ---------------------------------------------------- Bolna AI calls
     The browser only talks to the start-call Edge Function and reads its own shop's rows
     (row-level security). The Bolna API key stays in Supabase secrets. */
  const CALL_ERRORS = {
    invalid_phone: "This customer's phone number is not valid. Fix it (10 digits, starting 6-9) and try again.",
    rate_limited: "Bolna is busy right now. Wait a minute and try again.",
    bolna_down: "Bolna did not confirm whether the call was placed. Check the call in Bolna.",
  };
  async function startCall(customerId) {
    await init();
    if (!client || !session) throw new RequestError("unauthorized", "Sign in to your shop.", 401);
    let result;
    try { result = await client.functions.invoke("start-call", { body: { customer_id: customerId, request_id: crypto.randomUUID() } }); }
    catch { throw new RequestError("network", "Could not reach the calling service. Check your internet.", 0); }
    if (!result.error) return result.data;
    let detail = null;
    try { detail = (await result.error.context?.json())?.error; } catch { /* not JSON */ }
    if (!detail && result.error.name === "FunctionsFetchError") throw new RequestError("network", "Could not reach the calling service. Check your internet.", 0);
    const code = detail?.code || "call_failed";
    throw new RequestError(code, CALL_ERRORS[code] || detail?.message || "The call could not be started.", result.error.context?.status || 0);
  }
  async function syncCallStatus() {
    await init();
    if (!client || !session) return;
    const result = await client.functions.invoke("start-call", { body: { action: "sync_status" } });
    if (result.error) throw new Error("Could not refresh call status from Bolna.");
  }
  async function liveCalls() {
    await init();
    if (!client || !session) return { calls: [], notes: [] };
    const [calls, notes] = await Promise.all([
      client.from("calls").select("id,customer_id,execution_id,status,attempt,source,scheduled_for,created_at,updated_at,summary,outcome,promise_date,result,test_mode,error,recording_url")
        .neq("source", "simulated").order("created_at", { ascending: false }).limit(80),
      client.from("owner_notifications").select("id,customer_id,call_id,kind,title,body,flags,audio_path,created_at")
        .order("created_at", { ascending: false }).limit(30),
    ]);
    if (calls.error) throw new RequestError("database_unavailable", "Could not load calls.", 503);
    return { calls: calls.data || [], notes: notes.data || [] };
  }
  /** Realtime: calls and owner alerts for this shop. Returns a stop function. */
  function watchCalls(shopId, onChange) {
    if (!client || !shopId) return () => {};
    const channel = client.channel("kathai-calls-" + shopId)
      .on("postgres_changes", { event: "*", schema: "public", table: "calls", filter: "shop_id=eq." + shopId }, (change) => onChange("call", change))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "owner_notifications", filter: "shop_id=eq." + shopId }, (change) => onChange("note", change))
      .subscribe();
    return () => client.removeChannel(channel);
  }
  async function noteUrl(path) {
    if (!client || !path) return null;
    const { data, error } = await client.storage.from("voice-clips").createSignedUrl(path, 120);
    return error ? null : data.signedUrl;
  }

  K.api = {
    init, authClient, signOut, stt, saveEntry, startCall, liveCalls, syncCallStatus, watchCalls, noteUrl,
    onSession(listener) { listeners.add(listener); },
    get DEMO_MODE() { return !session || Boolean(K.auth?.isDemo()); },
    get available() { return Boolean(client); },
    get unreachable() { return unreachable; },
    get providers() { return { ...providers }; },
    get user() { return this.DEMO_MODE ? null : session.user.id; },
    get account() { return this.DEMO_MODE ? null : session.user; },
    understand: (text, sttConfidence) => request("understand", { method: "POST", data: { text, sttConfidence } }),
    tts: (text, language_code, signal) => request("tts", { method: "POST", data: { text, language_code }, signal }),
    state: () => request("state"),
    summary: (kind) => request("summary?kind=" + kind),
    passport: () => request("passport"),
    clip: (id) => request("clips/" + encodeURIComponent(id)),
    runCall: (customer_id, simulate_outcome) => request("calls/run", { method: "POST", data: { customer_id, simulate_outcome } }),
    outbox: (customer_id, kind) => request("outbox", { method: "POST", data: { customer_id, kind } }),
    paymentLink: (customer_id) => request("outbox", { method: "POST", data: { customer_id, kind: "payment_link", send_sms: false } }),
    patchShop: (data) => request("shop", { method: "PATCH", data }),
    removeEntry: (entryId, revision) => request("entries", { method: "PATCH", data: { entry_id: entryId, confirmed: true, revision } }),
    renameCustomer: (customer_id, name) => request("shop", { method: "POST", data: { customer_id, name } }),
    removeCustomer: (customer_id) => request("shop", { method: "POST", data: { customer_id, remove: true } }),
    setPhone: (customer_id, phone) => request("shop", { method: "POST", data: { customer_id, phone } }),
    consent: (customer_id, channel, allowed) => request("shop", { method: "POST", data: { customer_id, channel, allowed } }),
    deleteShop: () => request("shop", { method: "DELETE", data: { confirm: "DELETE" } }),
  };
})();
