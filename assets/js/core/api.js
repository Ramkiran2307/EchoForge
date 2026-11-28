/* KathAI authenticated Counter API. Demo data stays in the existing local store. */
(() => {
  "use strict";
  const K = window.KathAI = window.KathAI || {};
  let client = null, session = null, initialization;
  const listeners = new Set();

  class RequestError extends Error {
    constructor(code, message, status) {
      super(message);
      this.code = code;
      this.status = status;
    }
  }

  async function request(path, { method = "GET", data, publicRequest = false, signal } = {}) {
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

  function init() { return initialization ??= loadSession(); }

  async function loadSession() {
    if (!window.supabase?.createClient) return;
    try {
      const config = await request("session-config", { publicRequest: true });
      if (config.disabled) return;
      client = window.supabase.createClient(config.url, config.anonKey);
      client.auth.onAuthStateChange((_event, value) => {
        const changed = session?.user.id !== value?.user.id;
        session = value;
        if (changed) setTimeout(() => listeners.forEach((listener) => listener()), 0);
      });
      const result = await client.auth.getSession();
      session = result.data.session;
    } catch {
      // The public demo can still run when auth or the server is unavailable.
    }
  }

  async function authClient() { await init(); return client; }

  async function signOut() {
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

  K.api = {
    init, authClient, signOut, stt, saveEntry,
    onSession(listener) { listeners.add(listener); },
    get DEMO_MODE() { return !session || Boolean(K.auth?.isDemo()); },
    get available() { return Boolean(client); },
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
    patchShop: (data) => request("shop", { method: "PATCH", data }),
    consent: (customer_id, channel, allowed) => request("shop", { method: "POST", data: { customer_id, channel, allowed } }),
    deleteShop: () => request("shop", { method: "DELETE", data: { confirm: "DELETE" } }),
  };
})();
