/* ==========================================================================
   KathAI · login — the bahi-khata
   Flow:  start ─┬─ Google ──────────────┐
                 └─ phone → code (verify) ┴─→ shop (first time) → done → Counter
   Motion: the closed book opens on load · every step forward turns a page ·
   the left page writes what you just did · a stamp closes the flow.
   Remembered: a logged-in shop never sees this page; it goes straight in.
   ========================================================================== */
(() => {
  "use strict";
  const A = window.KathAI.auth;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const params = new URLSearchParams(location.search);

  /* where to go after login: only our own Counter, optionally a section */
  const nextHref = (() => {
    const m = /^counter(?:\.html)?(?:#([a-z]+))?$/.exec(params.get("next") || "");
    return "counter.html" + (m && m[1] ? "#" + m[1] : "");
  })();

  /* Remembered shop: skip the page entirely (unless they came to switch account) */

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = () => matchMedia("(max-width: 860px)").matches;
  const book = $("#book"), cover = $("#cover"), right = $("#rightPage"), turns = $("#turns");
  $("#btnOpen").href = $("#btnContinue").href = nextHref;

  const today = new Date();
  $("#ledDate").textContent = today.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  $("#coverYear").textContent = today.getFullYear();
  $("#stampDate").textContent = [today.getDate(), today.getMonth() + 1, today.getFullYear()].map((n) => String(n).padStart(2, "0")).join(" · ");

  const STEP_OF = { start: "sign", google: "sign", otp: "verify", shop: "shop", done: "counter", signed: "counter" };
  const ORDER = ["sign", "verify", "shop", "counter"];
  let screen = "start";
  let ready = false;            // the book is open
  let busyTurn = Promise.resolve();
  let method = null;            // "phone" | "google"
  let phone = "";               // 10 digits
  let user = null, shop = null;
  let attempts = 0, resendTimer = 0, googleRun = 0;

  /* -------------------------------------------------------------- ledger */
  /* The left page is a real day of the khata. When a shop is set up, its
     own first line is written at the bottom, in the munim's red ink. */
  function renderLedger(root, name, animate) {
    const line = root && root.querySelector && root.querySelector(".led__new");
    if (!line) return;
    const show = Boolean(shop) && (name === "done" || name === "signed");
    const text = show ? `Naya khata khula · ${shop.name}${shop.area ? ", " + shop.area : ""}` : "";
    line.hidden = !show;
    if (line.textContent === text) return;
    line.textContent = text;
    if (animate && text) { line.classList.remove("is-writing"); void line.offsetWidth; line.classList.add("is-writing"); }
  }

  /* ------------------------------------------------------------ screens */
  function swap(name) {
    screen = name;
    $$(".screen", right).forEach((el) => (el.hidden = el.dataset.screen !== name));
    right.dataset.screenNow = name;
    hideAlert();
    renderLedger(right, name, false);   // the one-line ledger on phones
  }
  function focusScreen() {
    const scr = $(`.screen[data-screen="${screen}"]`, right);
    const t = screen === "start" ? $("#btnGoogle")
      : scr && (scr.querySelector("input:not([type=radio]):not([type=checkbox]):not(:disabled)") || scr.querySelector("h1"));
    if (!t) return;
    if (t.tagName === "H1") t.tabIndex = -1;
    t.focus({ preventScroll: true });
  }
  /* Go to a screen. Forward steps turn a page; going back just swaps. */
  function go(name, { turn = false } = {}) {
    busyTurn = busyTurn.then(() => (turn && ready && !reduced ? turnTo(name) : Promise.resolve(swapAndWrite(name))));
    return busyTurn;
  }
  function swapAndWrite(name) {
    swap(name);
    renderLedger($("#ledger"), name, ready);
    if (ready) focusScreen();
  }

  /* The page turn: a copy of the current right page lifts and turns over the
     spine. The real page underneath already shows the next step. When it
     lands, the left page writes the new entry. */
  function sanitize(node) {
    node.removeAttribute("id");
    $$("[id]", node).forEach((n) => n.removeAttribute("id"));
    $$("input, button, a", node).forEach((n) => n.setAttribute("tabindex", "-1"));
    node.classList.add("is-clone");
    node.setAttribute("inert", "");
    return node;
  }
  async function turnTo(name) {
    const leaf = document.createElement("div");
    leaf.className = "leaf";
    const front = document.createElement("div"); front.className = "leaf__face leaf__face--front";
    const back = document.createElement("div"); back.className = "leaf__face leaf__face--back";
    front.append(sanitize(right.cloneNode(true)));
    if (mobile()) { const blank = document.createElement("div"); blank.className = "paper paper--blank"; back.append(blank); }
    else back.append(sanitize($(".paper--left").cloneNode(true)));
    const shF = document.createElement("i"); shF.className = "leaf__shade"; front.append(shF);
    const shB = document.createElement("i"); shB.className = "leaf__shade"; back.append(shB);
    leaf.append(front, back);
    const under = document.createElement("i"); under.className = "under-shade";
    turns.append(under, leaf);

    swap(name);                                   // the next step waits underneath
    const D = 950, E = "cubic-bezier(0.55, 0.02, 0.22, 1)";
    const m = mobile();
    const anims = [
      leaf.animate(m
        ? [{ transform: "rotateY(0deg)", opacity: 1 }, { transform: "rotateY(-150deg)", opacity: 1, offset: 0.8 }, { transform: "rotateY(-180deg)", opacity: 0 }]
        : [{ transform: "rotateY(0deg)" }, { transform: "rotateY(-180deg)" }], { duration: D, easing: E, fill: "forwards" }),
      shF.animate([{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], { duration: D, easing: E, fill: "forwards" }),
      shB.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration: D, easing: E, fill: "forwards" }),
      under.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: D * 0.7, easing: "ease-out", fill: "forwards" }),
    ];
    await anims[0].finished.catch(() => {});
    renderLedger($("#ledger"), name, true);       // the munim writes the entry
    leaf.remove(); under.remove();
    focusScreen();
  }

  /* -------------------------------------------------------- opening intro */
  let introAnims = [];
  async function openBook() {
    if (!cover.querySelector(".cover__shade")) { const sh = document.createElement("i"); sh.className = "cover__shade"; $(".cover__front").append(sh); }
    const finish = () => {
      book.classList.remove("is-closed");
      cover.classList.add("is-open");
      if (mobile()) cover.style.visibility = "hidden";
      introAnims.forEach((a) => a.cancel());
      document.body.classList.remove("is-intro");
      ready = true;
      renderLedger($("#ledger"), screen, true);
      focusScreen();
    };
    if (reduced) return finish();

    const m = mobile();
    const pw = book.querySelector(".book__right").getBoundingClientRect().width;
    const shift = m ? 0 : -pw / 2;
    const E = "cubic-bezier(0.62, 0.02, 0.22, 1)";
    const enter = book.animate([{ opacity: 0, transform: `translate(${shift}px, 28px) rotate(-1.5deg)` }, { opacity: 1, transform: `translate(${shift}px, 0) rotate(0deg)` }], { duration: 650, easing: "cubic-bezier(0.2, 0.7, 0.1, 1)", fill: "forwards" });
    introAnims.push(enter);
    await enter.finished.catch(() => {});
    if (!document.body.classList.contains("is-intro")) return;

    const strap = $("#strap");
    const snap = strap.animate([{ transform: "translateX(0)", opacity: 1 }, { transform: "translateX(-6px)", opacity: 1, offset: 0.3 }, { transform: "translateX(64px) rotate(6deg)", opacity: 0 }], { duration: 420, delay: 120, easing: "cubic-bezier(0.5, 0, 0.75, 0)", fill: "forwards" });
    introAnims.push(snap);
    await snap.finished.catch(() => {});
    if (!document.body.classList.contains("is-intro")) return;

    const D = 1300;
    const open = cover.animate(m
      ? [{ transform: "rotateY(0deg)", opacity: 1 }, { transform: "rotateY(-150deg)", opacity: 1, offset: 0.75 }, { transform: "rotateY(-180deg)", opacity: 0 }]
      : [{ transform: "rotateY(0deg)" }, { transform: "rotateY(-180deg)" }], { duration: D, easing: E, fill: "forwards" });
    const slide = book.animate([{ transform: `translate(${shift}px, 0)` }, { transform: "translate(0, 0)" }], { duration: D, easing: E, fill: "forwards" });
    const shade = $(".cover__shade").animate([{ opacity: 0 }, { opacity: 0.5, offset: 0.5 }, { opacity: 0.5 }], { duration: D, easing: E, fill: "forwards" });
    introAnims.push(open, slide, shade);
    await open.finished.catch(() => {});
    if (document.body.classList.contains("is-intro")) finish();
  }
  function skipIntro() {
    if (!document.body.classList.contains("is-intro")) return;
    document.body.classList.remove("is-intro");
    introAnims.forEach((a) => a.cancel());
    book.classList.remove("is-closed");
    cover.classList.add("is-open");
    if (mobile()) cover.style.visibility = "hidden";
    ready = true;
    renderLedger($("#ledger"), screen, false);
    focusScreen();
  }
  $("#skip").addEventListener("click", skipIntro);
  book.addEventListener("click", () => { if (document.body.classList.contains("is-intro")) skipIntro(); });
  addEventListener("keydown", (e) => { if (document.body.classList.contains("is-intro") && (e.key === "Escape" || e.key === "Enter" || e.key === " ")) { e.preventDefault(); skipIntro(); } });

  /* ------------------------------------------------------------- helpers */
  function alertBox(msg) { const a = $("#alert"); a.textContent = msg; a.hidden = false; }
  function hideAlert() { $("#alert").hidden = true; }
  function fieldError(id, msg, box) {
    const el = $(id);
    el.textContent = msg || ""; el.hidden = !msg;
    if (box) box.classList.toggle("is-bad", !!msg);
  }
  function busy(btn, on, text) {
    const label = btn.querySelector("span");
    if (on) { btn.dataset.label = label.textContent; label.textContent = text; }
    else if (btn.dataset.label) label.textContent = btn.dataset.label;
    btn.disabled = on; btn.classList.toggle("is-busy", on);
  }
  const nudge = (el) => { if (!reduced) el.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(5px)" }, { transform: "translateX(-3px)" }, { transform: "translateX(0)" }], { duration: 320, easing: "ease-out" }); };

  /* -------------------------------------------------------------- phone */
  const phoneIn = $("#phone"), phoneField = $("#phoneField");
  /* Mobile-number login is shown but switched off until Supabase has an SMS provider.
     It starts off (no flash of a working field) and turns on by itself once Phone is enabled. */
  function setPhone(on) {
    $("#phoneForm").classList.toggle("is-off", !on);
    phoneIn.disabled = !on;
    $("#btnSend").disabled = !on;
    $("#btnSend").hidden = !on;
    $("#phoneSoon").hidden = on;
    $("#phoneNote").hidden = on;
    if (!on) fieldError("#phoneErr", "", phoneField);
  }
  setPhone(false);
  const digitsOf = (v) => {
    let d = v.replace(/\D/g, "");
    if (d.length > 10 && d.startsWith("91")) d = d.slice(2);
    if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
    return d.slice(0, 10);
  };
  phoneIn.addEventListener("input", () => {
    const d = digitsOf(phoneIn.value);
    phoneIn.value = d.length > 5 ? d.slice(0, 5) + " " + d.slice(5) : d;
    fieldError("#phoneErr", "", phoneField);
  });
  $("#phoneForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!A.phoneEnabled) return setPhone(false);
    const d = digitsOf(phoneIn.value);
    if (d.length !== 10) { nudge(phoneField); return fieldError("#phoneErr", "Enter all 10 digits of your mobile number.", phoneField); }
    if (!A.validPhone(d)) { nudge(phoneField); return fieldError("#phoneErr", "Indian mobile numbers start with 6, 7, 8 or 9.", phoneField); }
    const btn = $("#btnSend");
    busy(btn, true, "Sending OTP…");
    try {
      await A.sendOtp(d);
      phone = d; method = "phone"; attempts = 0;
      $("#otpTo").textContent = A.prettyPhone(d);
      setOtp("");
      startResend();
      go("otp", { turn: true });
    } catch (err) {
      fieldError("#phoneErr", err.message || "We could not send the code. Try again.", phoneField);
    } finally { busy(btn, false); }
  });

  /* ---------------------------------------------------------------- otp */
  const otpIn = $("#otp"), otpBox = $("#otpBox");
  const cells = $$(".otp__cells span");
  function setOtp(v) {
    otpIn.value = v;
    const focused = document.activeElement === otpIn;
    cells.forEach((c, i) => { c.textContent = v[i] || ""; c.classList.toggle("is-cur", focused && i === Math.min(v.length, 5)); });
  }
  otpIn.addEventListener("input", () => {
    setOtp(otpIn.value.replace(/\D/g, "").slice(0, 6));
    fieldError("#otpErr", "", otpBox);
    if (otpIn.value.length === 6 && !$("#btnVerify").disabled) $("#otpForm").requestSubmit();
  });
  otpIn.addEventListener("focus", () => setOtp(otpIn.value));
  otpIn.addEventListener("blur", () => setOtp(otpIn.value));
  $("#otpForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = otpIn.value;
    if (code.length !== 6) return fieldError("#otpErr", "Enter all 6 digits from the SMS.", otpBox);
    if (attempts >= 5) return fieldError("#otpErr", "Too many wrong codes. Ask for a new code below.", otpBox);
    const btn = $("#btnVerify");
    busy(btn, true, "Verifying…");
    try {
      A.setRemember($("#keep").checked);
      const s = await A.verifyOtp(phone, code);
      stopResend();
      afterSignIn(s);
    } catch (err) {
      attempts++;
      setOtp("");
      nudge(otpBox);
      fieldError("#otpErr", attempts >= 5 ? "Too many wrong codes. Ask for a new code below." : `${err.message || "That code is not right."} ${5 - attempts} ${5 - attempts === 1 ? "try" : "tries"} left.`, otpBox);
      otpIn.focus();
    } finally { busy(btn, false); }
  });
  function startResend() {
    stopResend();
    let left = 30;
    const tick = () => {
      $("#resendSec").textContent = `0:${String(left).padStart(2, "0")}`;
      $("#resendWait").hidden = left <= 0;
      $("#resendNow").hidden = left > 0;
      if (left-- <= 0) stopResend();
    };
    tick();
    resendTimer = setInterval(tick, 1000);
  }
  function stopResend() { clearInterval(resendTimer); resendTimer = 0; }
  $("#btnResend").addEventListener("click", async () => {
    const btn = $("#btnResend");
    btn.disabled = true; btn.textContent = "Sending…";
    try { await A.sendOtp(phone); attempts = 0; setOtp(""); fieldError("#otpErr", "", otpBox); startResend(); otpIn.focus(); }
    catch (err) { fieldError("#otpErr", err.message, otpBox); }
    finally { btn.disabled = false; btn.textContent = "Resend OTP"; }
  });
  const editNumber = () => { stopResend(); method = null; phone = ""; go("start"); setTimeout(() => phoneIn.select(), 0); };
  $("#btnChange").addEventListener("click", editNumber);
  $("#btnBack").addEventListener("click", editNumber);

  /* ------------------------------------------------------------- google */
  const googleBtn = $("#btnGoogle");
  googleBtn.addEventListener("click", async () => {
    if (googleBtn.disabled) return;                // a double tap must not start two sign-ins
    const run = ++googleRun;
    method = "google";
    googleBtn.disabled = true;
    A.setRemember($("#keep").checked);
    go("google");
    try {
      const s = await A.google(nextHref.replace(".html", ""));
      if (run !== googleRun) { if (s) await A.signOut(); return; }
      if (s) afterSignIn(s);                      // Supabase mode leaves the page instead
    } catch (err) {
      if (run !== googleRun) return;
      method = null; googleBtn.disabled = false;
      await go("start"); alertBox(err.message || "Google sign-in did not finish. Try again.");
    }
  });
  $("#btnGoogleCancel").addEventListener("click", () => { googleRun++; method = null; googleBtn.disabled = false; go("start"); });
  /* Pressing Back on Google's page restores this page from the browser cache, frozen on
     "waiting for Google". Put it back on the start screen. */
  addEventListener("pageshow", (e) => {
    if (!e.persisted || screen !== "google") return;
    googleRun++; method = null; googleBtn.disabled = false; go("start");
  });

  /* --------------------------------------------------------------- shop */
  $("#shopForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const name = f.shopName.value.trim(), owner = f.ownerName.value.trim();
    $$(".wline", f).forEach((b) => b.classList.remove("is-bad"));
    if (!name || !owner) {
      const bad = (!name ? f.shopName : f.ownerName);
      fieldError("#shopErr", !name ? "Add your shop name. It goes on bills and reminders." : "Add the name KathAI should call you.");
      bad.closest(".wline").classList.add("is-bad"); nudge(bad.closest(".wline")); bad.focus();
      return;
    }
    fieldError("#shopErr", "");
    const btn = f.querySelector("button[type=submit]");
    busy(btn, true);
    try {
      const s = await A.saveShop({ name, owner, area: f.area.value, lang: f.lang.value });
      if (s) await finish(s, true);
    } catch (error) { fieldError("#shopErr", error.message); }
    finally { busy(btn, false); }
  });
  $$("#shopForm input[type=text]").forEach((i) => i.addEventListener("input", () => { i.closest(".wline").classList.remove("is-bad"); fieldError("#shopErr", ""); }));

  /* --------------------------------------------------------------- flow */
  function afterSignIn(s) {
    user = s.user; method = s.user.method;
    if (s.user.phone) phone = s.user.phone;
    if (!s.shop) {
      const f = $("#shopForm");
      if (s.user.name && !f.ownerName.value && !/demo/i.test(s.user.name)) f.ownerName.value = s.user.name.split(" ")[0] + " ji";
      return go("shop", { turn: true });
    }
    finish(s, false);
  }
  async function finish(s, isNew) {
    user = s.user; shop = s.shop;
    $("#doneTitle").textContent = `${isNew ? "All set" : "Welcome back"}, ${s.shop.owner}`;
    $("#doneSub").textContent = `Opening ${s.shop.name}…`;
    await go("done", { turn: true });
    const stamp = $("#stamp");
    if (reduced) { stamp.style.opacity = 1; return setTimeout(() => location.assign(nextHref), 1200); }
    await stamp.animate([{ opacity: 0, transform: "translateY(-30px) scale(1.7) rotate(-16deg)" }, { opacity: 1, transform: "translateY(0) scale(1) rotate(-9deg)" }], { duration: 230, easing: "cubic-bezier(0.55, 0, 0.9, 0.45)", fill: "forwards" }).finished;
    book.animate([{ transform: "translateY(0)" }, { transform: "translateY(3px)" }, { transform: "translateY(0)" }], { duration: 200, easing: "ease-out" });
    await new Promise((r) => setTimeout(r, 1100));
    await $("#desk").animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.06)" }], { duration: 450, easing: "cubic-bezier(0.55, 0, 0.75, 0.2)", fill: "forwards" }).finished;
    location.assign(nextHref);
  }
  function showSigned(s) {
    user = s.user; shop = s.shop; method = s.user.method; phone = s.user.phone || "";
    $("#acctAv").textContent = (s.shop.name || "K").trim().charAt(0).toUpperCase();
    $("#acctShop").textContent = s.shop.name;
    $("#acctId").textContent = s.user.method === "phone" ? A.maskPhone(s.user.phone) : s.user.email || "Google account";
    swap("signed");
  }
  $("#btnSwitch").addEventListener("click", async () => {
    await A.signOut().catch(() => {});
    method = null; phone = ""; user = null; shop = null; googleBtn.disabled = false; go("start");
  });

  addEventListener("offline", () => alertBox("You are offline. Signing in needs the internet. You can still try the demo."));
  addEventListener("online", hideAlert);

  /* ------------------------------------------------------------ start up */
  (async () => {
    let problem = "";
    const back = await A.finishRedirect().catch((error) => { problem = error.message; return null; });
    $("#demoNote").hidden = A.mode !== "demo";
    setPhone(A.phoneEnabled);
    if (A.mode === "unreachable" && !problem) problem = "Could not reach KathAI sign-in. Check your internet and reload the page.";
    const s = back || A.session();
    if (s?.shop && !back && !params.has("account")) { location.replace(nextHref); return; }
    if (s?.shop && back && !params.has("account")) { user = s.user; shop = s.shop; method = s.user.method; swap("start"); await openBook(); return finish(s, false); }
    if (s && s.shop) showSigned(s);                               // came with ?account
    else if (s) { user = s.user; method = s.user.method; phone = s.user.phone || ""; swap("shop"); }
    else swap("start");
    if (problem) alertBox(problem);                               // after swap(), which clears the alert
    openBook();
  })();
})();
