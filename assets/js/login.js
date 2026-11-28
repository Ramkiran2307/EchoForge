/* ==========================================================================
   KathAI · login page
   start ─┬─ Google ──────────────┐
          └─ phone → OTP (verify) ┴─→ shop (first time only) → done → Counter
   Already signed in → "signed" screen (continue, or log out and switch).
   ========================================================================== */
(() => {
  "use strict";
  const A = window.KathAI.auth;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* where to go after login: only our own Counter, optionally a section */
  const nextHref = (() => {
    const raw = new URLSearchParams(location.search).get("next") || "";
    const m = /^counter(?:\.html)?(#[a-z]+)?$/.exec(raw);
    return "counter.html" + (m && m[1] ? m[1] : "");
  })();
  $("#btnOpen").href = $("#btnContinue").href = nextHref;

  const STEP_OF = { start: "sign", google: "sign", otp: "verify", shop: "shop", done: "counter", signed: "counter" };
  const ORDER = ["sign", "verify", "shop", "counter"];
  let method = null;      // "phone" | "google"
  let phone = "";         // 10 digits
  let attempts = 0, resendTimer = 0, googleRun = 0;

  /* ------------------------------------------------------------ screens */
  function show(name, { focus = true } = {}) {
    $$(".lg-screen").forEach((el) => (el.hidden = el.dataset.screen !== name));
    hideAlert();
    const cur = ORDER.indexOf(STEP_OF[name]);
    const skipVerify = method === "google";
    const mark = (el) => {
      const i = ORDER.indexOf(el.dataset.step);
      el.classList.toggle("is-done", i < cur);
      el.classList.toggle("is-now", i === cur);
      el.classList.toggle("is-skip", el.dataset.step === "verify" && skipVerify && cur > 0);
      const s = el.querySelector(".lg-steps__s");
      if (s) s.textContent = el.classList.contains("is-skip") ? "Not needed" : i < cur ? "Done" : i === cur ? "Now" : "";
    };
    $$("#guide li").forEach(mark);
    $$("#stepper span").forEach(mark);
    $("#stepper").hidden = name === "done" || name === "signed";
    $("#card").dataset.screen = name;
    if (focus) {
      const scr = $(`.lg-screen[data-screen="${name}"]`);
      const target = scr.querySelector("input:not([type=radio])") || scr.querySelector("h2");
      if (target) { if (target.tagName === "H2") target.tabIndex = -1; target.focus({ preventScroll: true }); }
    }
  }

  function alertBox(msg) { const a = $("#alert"); a.textContent = msg; a.hidden = false; }
  function hideAlert() { $("#alert").hidden = true; }
  function fieldError(id, msg) {
    const el = $(id);
    el.textContent = msg || ""; el.hidden = !msg;
    const box = el.previousElementSibling;
    if (box) box.classList.toggle("is-bad", !!msg);
  }
  function busy(btn, on, text) {
    const label = btn.querySelector("span");
    if (on) { btn.dataset.label = label.textContent; label.textContent = text; }
    else if (btn.dataset.label) label.textContent = btn.dataset.label;
    btn.disabled = on; btn.classList.toggle("is-busy", on);
  }

  /* -------------------------------------------------------------- phone */
  const phoneIn = $("#phone");
  const digitsOf = (v) => {
    let d = v.replace(/\D/g, "");
    if (d.length > 10 && d.startsWith("91")) d = d.slice(2);
    if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
    return d.slice(0, 10);
  };
  phoneIn.addEventListener("input", () => {
    const d = digitsOf(phoneIn.value);
    phoneIn.value = d.length > 5 ? d.slice(0, 5) + " " + d.slice(5) : d;
    fieldError("#phoneErr", "");
  });

  $("#phoneForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = digitsOf(phoneIn.value);
    if (d.length !== 10) return fieldError("#phoneErr", "Enter all 10 digits of your mobile number.");
    if (!A.validPhone(d)) return fieldError("#phoneErr", "Indian mobile numbers start with 6, 7, 8 or 9.");
    const btn = $("#btnSend");
    busy(btn, true, "Sending code…");
    try {
      await A.sendOtp(d);
      phone = d; method = "phone"; attempts = 0;
      $("#otpTo").textContent = A.prettyPhone(d);
      setOtp("");
      startResend();
      show("otp");
    } catch (err) {
      fieldError("#phoneErr", err.message || "We could not send the code. Try again.");
    } finally { busy(btn, false); }
  });

  /* ---------------------------------------------------------------- otp */
  const otpIn = $("#otp");
  const cells = $$(".lg-otp__cells span");
  function setOtp(v) {
    otpIn.value = v;
    cells.forEach((c, i) => { c.textContent = v[i] || ""; c.classList.toggle("is-cur", i === Math.min(v.length, 5) && document.activeElement === otpIn); c.classList.toggle("is-fill", !!v[i]); });
  }
  otpIn.addEventListener("input", () => {
    setOtp(otpIn.value.replace(/\D/g, "").slice(0, 6));
    fieldError("#otpErr", "");
    if (otpIn.value.length === 6 && !$("#btnVerify").disabled) $("#otpForm").requestSubmit();
  });
  otpIn.addEventListener("focus", () => setOtp(otpIn.value));
  otpIn.addEventListener("blur", () => setOtp(otpIn.value));

  $("#otpForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = otpIn.value;
    if (code.length !== 6) return fieldError("#otpErr", "Enter all 6 digits from the SMS.");
    if (attempts >= 5) return fieldError("#otpErr", "Too many wrong codes. Ask for a new code below.");
    const btn = $("#btnVerify");
    busy(btn, true, "Checking…");
    try {
      const s = await A.verifyOtp(phone, code);
      stopResend();
      afterSignIn(s);
    } catch (err) {
      attempts++;
      setOtp("");
      fieldError("#otpErr", attempts >= 5 ? "Too many wrong codes. Ask for a new code below." : `${err.message || "That code is not right."} ${5 - attempts} ${5 - attempts === 1 ? "try" : "tries"} left.`);
      otpIn.focus();
    } finally { busy(btn, false); }
  });

  function startResend() {
    stopResend();
    let left = 30;
    const tick = () => {
      $("#resendSec").textContent = `0:${String(left).padStart(2, "0")}`;
      $("#resendWait").hidden = left <= 0;
      $("#btnResend").hidden = left > 0;
      if (left-- <= 0) stopResend();
    };
    tick();
    resendTimer = setInterval(tick, 1000);
  }
  function stopResend() { clearInterval(resendTimer); resendTimer = 0; }

  $("#btnResend").addEventListener("click", async () => {
    const btn = $("#btnResend");
    btn.disabled = true; btn.textContent = "Sending…";
    try {
      await A.sendOtp(phone);
      attempts = 0; setOtp(""); fieldError("#otpErr", "");
      startResend(); otpIn.focus();
    } catch (err) { fieldError("#otpErr", err.message); }
    finally { btn.disabled = false; btn.textContent = "Send a new code"; }
  });
  $("#btnChange").addEventListener("click", () => { stopResend(); method = null; show("start"); phoneIn.select(); });

  /* ------------------------------------------------------------- google */
  $("#btnGoogle").addEventListener("click", async () => {
    const run = ++googleRun;
    method = "google";
    show("google");
    try {
      const s = await A.google(nextHref.replace(".html", ""));
      if (run !== googleRun) { if (s) await A.signOut(); return; } // cancelled meanwhile
      if (s) afterSignIn(s); // supabase mode leaves the page instead
    } catch (err) {
      if (run !== googleRun) return;
      method = null; show("start"); alertBox(err.message || "Google sign-in did not finish. Try again.");
    }
  });
  $("#btnGoogleCancel").addEventListener("click", () => { googleRun++; method = null; show("start"); });

  /* --------------------------------------------------------------- shop */
  $("#shopForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const name = f.shopName.value.trim(), owner = f.ownerName.value.trim();
    $$(".lg-field", f).forEach((b) => b.classList.remove("is-bad"));
    if (!name || !owner) {
      fieldError("#shopErr", !name ? "Add your shop name. It appears on bills and reminders." : "Add the name KathAI should call you.");
      (!name ? f.shopName : f.ownerName).closest(".lg-field, .wline")?.classList.add("is-bad");
      (!name ? f.shopName : f.ownerName).focus();
      return;
    }
    fieldError("#shopErr", "");
    const button = f.querySelector("button[type=submit]");
    busy(button, true);
    try {
      const s = await A.saveShop({ name, owner, area: f.area.value, lang: f.lang.value });
      if (s) finish(s, true);
    } catch (error) { fieldError("#shopErr", error.message); }
    finally { busy(button, false); }
  });
  $$("#shopForm input[type=text]").forEach((i) => i.addEventListener("input", () => { i.closest(".lg-field, .wline")?.classList.remove("is-bad"); fieldError("#shopErr", ""); }));

  /* --------------------------------------------------------------- flow */
  function afterSignIn(s) {
    if (!s.shop) {
      const f = $("#shopForm");
      if (s.user.name && !f.ownerName.value) f.ownerName.value = s.user.name.split(" ")[0] + " ji";
      return show("shop");
    }
    finish(s, false);
  }
  function finish(s, isNew) {
    $("#doneTitle").textContent = `${isNew ? "All set" : "Welcome back"}, ${s.shop.owner}`;
    $("#doneSub").textContent = `Opening ${s.shop.name}'s Counter…`;
    show("done");
    setTimeout(() => location.assign(nextHref), 1500);
  }
  function showSigned(s) {
    method = s.user.method;
    $("#acctAv").textContent = (s.shop.name || "K").trim().charAt(0).toUpperCase();
    $("#acctShop").textContent = s.shop.name;
    $("#acctId").textContent = s.user.method === "phone" ? A.maskPhone(s.user.phone) : s.user.email || "Google account";
    show("signed", { focus: false });
  }
  $("#btnSwitch").addEventListener("click", async () => { await A.signOut(); method = null; show("start"); });

  addEventListener("offline", () => alertBox("You are offline. You can still try the demo; signing in needs the internet."));
  addEventListener("online", hideAlert);

  /* ------------------------------------------------------------ start up */
  (async () => {
    const back = await A.finishRedirect().catch((error) => { alertBox(error.message); return null; });
    $("#demoNote").hidden = A.mode !== "demo"; // returning from Google (supabase mode)
    const s = back || A.session();
    if (!s) return show("start", { focus: false });
    method = s.user.method;
    if (!s.shop) return show("shop");
    if (back) return finish(s, false);
    showSigned(s);
  })();
})();
