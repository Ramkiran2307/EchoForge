/* ==========================================================================
   KathAI — marketing site
   GSAP + ScrollTrigger + Lenis. Line art is generated in code so it can be
   drawn stroke-by-stroke on scroll.
   ========================================================================== */
(() => {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasGSAP = !!(window.gsap && window.ScrollTrigger);
  const rupee = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
  const SVGNS = "http://www.w3.org/2000/svg";
  const INK = "#282828", RED = "#e03c1f", BLUE = "rgba(58,91,160,.38)", HAND = "#2b3a7a";

  /* ------------------------------------------------------------------------
     Tiny SVG helper
     ------------------------------------------------------------------------ */
  function s(parent, tag, attrs = {}, text) {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    parent.appendChild(n);
    return n;
  }

  /* ------------------------------------------------------------------------
     ART 1 — Kirana shop elevation (statement section)
     ------------------------------------------------------------------------ */
  function buildShop(svg) {
    const defs = s(svg, "defs");
    const pat = s(defs, "pattern", { id: "hatch", width: 5, height: 5, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
    s(pat, "line", { x1: 0, y1: 0, x2: 0, y2: 5, stroke: INK, "stroke-width": 0.9 });

    s(svg, "circle", { class: "sun", cx: 470, cy: 196, r: 112, fill: RED, style: "mix-blend-mode:multiply" });

    const fills = s(svg, "g", { class: "fillin" });
    for (let k = 0; k < 10; k += 2) s(fills, "rect", { x: 90 + 46 * k, y: 150, width: 46, height: 50, fill: "url(#hatch)", opacity: 0.55 });
    s(fills, "rect", { x: 110, y: 416, width: 420, height: 124, fill: "url(#hatch)", opacity: 0.12 });

    const g = s(svg, "g", { class: "draw", fill: "none", stroke: INK, "stroke-width": 1.3, "stroke-linecap": "round", "stroke-linejoin": "round" });
    const P = (d, extra = {}) => s(g, "path", { d, ...extra });
    const R = (x, y, w, h, extra = {}) => s(g, "rect", { x, y, width: w, height: h, ...extra });
    const L = (x1, y1, x2, y2, extra = {}) => s(g, "line", { x1, y1, x2, y2, ...extra });

    // ground + hatching
    L(10, 540, 630, 540, { "stroke-width": 1.6 });
    for (let x = 22; x < 630; x += 14) L(x, 540, x - 8, 550, { "stroke-width": 0.8 });

    // sign board
    R(140, 60, 360, 60); R(148, 68, 344, 44, { "stroke-width": 0.8 });
    L(180, 120, 180, 150); L(460, 120, 460, 150);

    // shop walls + awning
    P("M90 540V150H550V540");
    for (let k = 0; k <= 10; k++) L(90 + 46 * k, 150, 90 + 46 * k, 200, { "stroke-width": 0.9 });
    P("M90 200" + " a23 16 0 0 0 46 0".repeat(10));

    // shelf uprights + shelves
    L(115, 214, 115, 404); L(525, 214, 525, 404);
    [250, 310, 370].forEach((y) => { L(115, y, 525, y); L(115, y + 4, 525, y + 4, { "stroke-width": 0.6 }); });

    // shelf 1: jars, boxes, bottles, packets
    [125, 160, 195].forEach((x) => { R(x, 218, 26, 32); R(x + 3, 212, 20, 6); L(x + 4, 230, x + 22, 230, { "stroke-width": 0.6 }); });
    R(238, 222, 44, 28); R(288, 228, 36, 22);
    [340, 362, 384].forEach((x) => P(`M${x} 250V232Q${x} 224 ${x + 4} 222V212H${x + 8}V222Q${x + 12} 224 ${x + 12} 232V250`));
    [416, 438, 460, 482].forEach((x) => R(x, 226, 18, 24));
    R(504, 232, 16, 18);

    // shelf 2: Parle-G stacks + oil cans + boxes
    [125, 159, 193, 227].forEach((x) => R(x, 292, 30, 18));
    [142, 176, 210].forEach((x) => R(x, 274, 30, 18));
    [300, 336, 372].forEach((x) => { R(x, 276, 30, 34); P(`M${x + 8} 276v-6h14v6`); });
    R(420, 282, 50, 28); R(476, 288, 42, 22);

    // shelf 3: tins + big jar + packets
    [125, 153, 181, 209, 237].forEach((x) => { R(x, 340, 22, 30); L(x, 348, x + 22, 348, { "stroke-width": 0.6 }); });
    R(298, 330, 44, 40); R(304, 322, 32, 8);
    [366, 392, 418, 444, 470, 496].forEach((x, i) => R(x, 344 + (i % 2) * 4, 20, 26 - (i % 2) * 4));

    // counter
    R(100, 404, 440, 12, { "stroke-width": 1.5 }); R(110, 416, 420, 124);
    [215, 320, 425].forEach((x) => L(x, 416, x, 540));
    [122, 227, 332, 437].forEach((x) => R(x, 430, 81, 96, { "stroke-width": 0.7 }));

    // taraazu (balance scale)
    R(148, 396, 24, 8); L(160, 396, 160, 330); L(120, 334, 200, 334); s(g, "circle", { cx: 160, cy: 327, r: 4 });
    P("M120 334L108 372M120 334L132 372M102 372Q120 388 138 372Z");
    P("M200 334L188 372M200 334L212 372M182 372Q200 388 218 372Z");

    // phone on the counter + sound waves
    R(302, 350, 34, 54, { rx: 4 }); R(306, 357, 26, 39, { "stroke-width": 0.7 });
    P("M346 366A14 14 0 0 1 346 388", { stroke: RED, "stroke-width": 1.6 });
    P("M355 358A25 25 0 0 1 355 396", { stroke: RED, "stroke-width": 1.6 });
    P("M364 350A36 36 0 0 1 364 404", { stroke: RED, "stroke-width": 1.6 });

    // sacks on counter
    P("M440 404C436 380 444 362 456 356L476 356C488 362 496 380 492 404Z"); P("M452 356Q466 348 480 356");
    P("M497 404C494 384 500 370 509 365L525 365C534 370 539 384 536 404Z"); P("M505 365Q517 359 529 365");

    // floor: sack left, crate right
    P("M28 540C24 500 34 478 50 472L66 472C82 478 90 500 86 540Z"); P("M44 472Q58 464 72 472");
    R(566, 500, 48, 40); L(566, 500, 614, 540, { "stroke-width": 0.7 }); L(614, 500, 566, 540, { "stroke-width": 0.7 });

    // dimension lines
    const dim = { "stroke-width": 0.8, stroke: "#72726f" };
    L(90, 575, 550, 575, dim); L(90, 568, 90, 582, dim); L(550, 568, 550, 582, dim);
    L(60, 150, 60, 540, dim); L(53, 150, 67, 150, dim); L(53, 540, 67, 540, dim);

    // text (fades in, not drawn)
    const t = s(svg, "g", { class: "txt", fill: INK, "font-family": "Geistmono, 'Geist Mono', monospace", "font-size": 13 });
    s(t, "text", { x: 320, y: 95, "text-anchor": "middle", "letter-spacing": 3, "font-size": 15 }, "GUPTA KIRANA STORE");
    s(t, "text", { x: 466, y: 388, "text-anchor": "middle", "font-size": 9 }, "ATTA");
    s(t, "text", { x: 320, y: 596, "text-anchor": "middle", fill: "#72726f", "font-size": 10 }, "4.60 M");
    s(t, "text", { x: 44, y: 345, "text-anchor": "middle", fill: "#72726f", "font-size": 10, transform: "rotate(-90 44 345)" }, "3.90 M");
    s(t, "text", { x: 90, y: 614, fill: "#72726f", "font-size": 9 }, "ELEVATION A · COUNTER");

    // orange markers (pop in last)
    const mk = s(svg, "g", { class: "mk" });
    [[319, 340, "01"], [466, 346, "02"], [160, 318, "03"]].forEach(([x, y, n]) => {
      const m = s(mk, "g", { transform: `translate(${x} ${y})` });
      s(m, "rect", { x: -6, y: -6, width: 12, height: 12, fill: RED });
      s(m, "text", { x: 10, y: 4, fill: RED, "font-family": "Geistmono, monospace", "font-size": 10 }, n);
    });
  }

  /* ------------------------------------------------------------------------
     ART 2 — Isometric problem icons
     ------------------------------------------------------------------------ */
  function buildIso(svg, kind) {
    const cx = 100, cy = 112;
    let sc = 0.8;
    const pr = (x, y, z) => [cx + (x - y) * 0.866 * sc, cy + (x + y) * 0.5 * sc - z * sc];
    const pt = (p) => p[0].toFixed(1) + " " + p[1].toFixed(1);
    const g = s(svg, "g", { class: "draw", fill: "none", stroke: "#8f8b83", "stroke-width": 1.1, "stroke-linejoin": "round" });
    const solid = (d) => s(g, "path", { d });
    const dashed = (d) => s(g, "path", { d, class: "dash", "stroke-dasharray": "4 3", opacity: 0.8 });

    function box(x, y, z, w, d, h, allDashed = false) {
      const A = pr(x, y, z), B = pr(x + w, y, z), C = pr(x + w, y + d, z), D = pr(x, y + d, z);
      const E = pr(x, y, z + h), F = pr(x + w, y, z + h), G = pr(x + w, y + d, z + h), H = pr(x, y + d, z + h);
      const vis = `M${pt(E)}L${pt(F)}L${pt(G)}L${pt(H)}ZM${pt(B)}L${pt(F)}M${pt(C)}L${pt(G)}M${pt(D)}L${pt(H)}M${pt(B)}L${pt(C)}L${pt(D)}`;
      const hid = `M${pt(A)}L${pt(B)}M${pt(A)}L${pt(D)}M${pt(A)}L${pt(E)}`;
      if (allDashed) dashed(vis + hid); else { solid(vis); dashed(hid); }
      return { A, B, C, D, E, F, G, H };
    }
    function cyl(x, y, z, r, h) {
      const [bx, by] = pr(x, y, z), [tx, ty] = pr(x, y, z + h);
      const rx = r * 1.2247 * sc, ry = r * 0.7071 * sc;
      s(g, "ellipse", { cx: tx, cy: ty, rx, ry });
      solid(`M${bx - rx} ${by}A${rx} ${ry} 0 0 0 ${bx + rx} ${by}`);
      dashed(`M${bx - rx} ${by}A${rx} ${ry} 0 0 1 ${bx + rx} ${by}`);
      solid(`M${bx - rx} ${by}L${tx - rx} ${ty}M${bx + rx} ${by}L${tx + rx} ${ty}`);
    }
    const axis = () => { const a = pr(0, 0, -30), b = pr(0, 0, 120); dashed(`M${pt(a)}L${pt(b)}`); };

    if (kind === "chits") {
      sc = 0.95;
      axis();
      box(-36, -30, 0, 66, 60, 4);
      box(-30, -38, 10, 66, 60, 4);
      const top = box(-40, -26, 20, 66, 60, 4);
      for (let k = 0; k < 4; k++) { const a = pr(-32, -16 + k * 11, 24), b = pr(14 - k * 6, -16 + k * 11, 24); solid(`M${pt(a)}L${pt(b)}`); }
      box(18, -70, 62, 44, 40, 3, true); // the lost chit, floating away
      const f1 = pr(-7, 4, 24), f2 = pr(40, -50, 62); dashed(`M${pt(f1)}L${pt(f2)}`);
      void top;
    } else if (kind === "pair") {
      sc = 0.85;
      const a = box(-78, -18, 0, 40, 40, 40), b = box(32, -18, 0, 40, 40, 40);
      const ta = pr(-58, 2, 40), tb = pr(52, 2, 40); dashed(`M${pt(ta)}L${pt(tb)}`);
      const m = pr(-3, 2, 70); s(g, "circle", { cx: m[0], cy: m[1], r: 14 });
      dashed(`M${m[0] - 14 * 1.0} ${m[1]}A14 6 0 0 0 ${m[0] + 14} ${m[1]}`);
      const mm = pr(-3, 2, 40); dashed(`M${pt(mm)}L${m[0]} ${m[1] + 14}`);
      void a; void b;
    } else if (kind === "crate") {
      sc = 0.85;
      const c = pr(0, 0, 30);
      s(g, "circle", { cx: c[0], cy: c[1], r: 86 });
      const bx = box(-36, -36, 0, 72, 72, 62);
      dashed(`M${pt(bx.A)}L${pt(bx.G)}M${pt(bx.B)}L${pt(bx.H)}`);
      dashed(`M${c[0] - 86} ${c[1]}A86 30 0 0 0 ${c[0] + 86} ${c[1]}`);
    } else if (kind === "bank") {
      sc = 0.72;
      axis();
      box(-64, -64, 0, 128, 128, 8);
      box(-56, -56, 8, 112, 112, 6);
      [-40, -14, 12, 38].forEach((x) => cyl(x, 40, 14, 6, 50));
      box(-60, -60, 64, 120, 120, 8);
      const p1 = pr(-60, 60, 72), p2 = pr(60, 60, 72), p3 = pr(60, 0, 98), p4 = pr(-60, 0, 98), p5 = pr(60, -60, 72);
      solid(`M${pt(p1)}L${pt(p2)}L${pt(p3)}L${pt(p4)}ZM${pt(p2)}L${pt(p5)}L${pt(p3)}`);
    }
  }

  /* ------------------------------------------------------------------------
     ART 3 — Khata bahi (open ledger) for the pinned sequence
     ------------------------------------------------------------------------ */
  function buildLedger(svg) {
    const fills = s(svg, "g", { class: "fillin" });
    s(fills, "rect", { x: 14, y: 24, width: 952, height: 556, fill: "rgba(224,60,31,.07)" });
    s(fills, "path", { d: "M490 40Q300 30 34 44L34 560Q300 548 490 566Z", fill: "#fbf8f0" });
    s(fills, "path", { d: "M490 40Q680 30 946 44L946 560Q680 548 490 566Z", fill: "#fbf8f0" });

    const g = s(svg, "g", { class: "draw", fill: "none", stroke: INK, "stroke-width": 1.3, "stroke-linecap": "round" });
    s(g, "rect", { x: 14, y: 24, width: 952, height: 556, stroke: RED, "stroke-width": 2 });
    s(g, "path", { d: "M14 64L54 24M926 24L966 64M14 540L54 580M926 580L966 540", stroke: RED });
    s(g, "path", { d: "M490 40Q300 30 34 44L34 560Q300 548 490 566" });
    s(g, "path", { d: "M490 40Q680 30 946 44L946 560Q680 548 490 566" });
    s(g, "path", { d: "M490 40V566" });
    s(g, "path", { d: "M480 50V556M500 50V556", "stroke-width": 0.6, opacity: 0.5 });
    s(g, "path", { d: "M60 104H470M510 104H920", "stroke-width": 1 });
    for (let y = 148; y <= 508; y += 36) s(g, "path", { d: `M60 ${y}H470M510 ${y}H920`, stroke: BLUE, "stroke-width": 1 });
    s(g, "path", { d: "M104 70V540M109 70V540M566 70V540M571 70V540", stroke: RED, "stroke-width": 1, opacity: 0.7 });
    s(g, "path", { d: "M398 104V540", "stroke-width": 0.8, opacity: 0.6 });
    s(g, "circle", { cx: 880, cy: 214, r: 22, stroke: RED, "stroke-width": 1.6 });
    s(g, "path", { d: "M600 430l14-10 12 12 14-12 12 12 14-12 12 12 14-12", stroke: HAND, "stroke-width": 1.4 });

    const t = s(svg, "g", { class: "txt", fill: "#72726f", "font-family": "Geistmono, 'Geist Mono', monospace", "font-size": 11 });
    s(t, "text", { x: 66, y: 94 }, "#");
    s(t, "text", { x: 120, y: 94 }, "NAAM / SAAMAAN");
    s(t, "text", { x: 410, y: 94 }, "RAKAM");
    s(t, "text", { x: 582, y: 94 }, "NOTES · YAAD RAKHNA");
    s(t, "text", { x: 880, y: 94 }, "P. 27");
    s(t, "text", { x: 880, y: 220, "text-anchor": "middle", fill: RED, "font-family": "Kalam, cursive", "font-size": 18 }, "??");
  }

  /* ------------------------------------------------------------------------
     Build all art up front
     ------------------------------------------------------------------------ */
  const shopSvg = $("#shopArt");
  if (shopSvg) buildShop(shopSvg);
  $$("svg.iso").forEach((svg) => buildIso(svg, svg.dataset.iso));
  const ledgerSvg = $("#ledgerArt");
  if (ledgerSvg) buildLedger(ledgerSvg);

  // decorative clip bars
  $$("[data-bars]").forEach((el) => {
    const n = +el.dataset.bars;
    el.innerHTML = Array.from({ length: n }, (_, i) =>
      `<i class="${i < n * 0.45 ? "on" : ""}" style="height:${Math.min(100, 28 + Math.abs(Math.sin(i * 1.7) * 62))}%"></i>`).join("");
  });

  /* ------------------------------------------------------------------------
     Text splitting
     ------------------------------------------------------------------------ */
  function splitInto(el, wrap) {
    const nodes = [...el.childNodes];
    el.textContent = "";
    const out = [];
    nodes.forEach((n) => {
      if (n.nodeType !== 3) { el.appendChild(n); return; }
      n.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { el.appendChild(document.createTextNode(" ")); return; }
        out.push(wrap(el, part));
      });
    });
    return out;
  }
  const maskWord = (el, w) => {
    const m = document.createElement("span"); m.className = "sw-m";
    const i = document.createElement("span"); i.className = "sw-i"; i.textContent = w;
    m.appendChild(i); el.appendChild(m); return i;
  };
  const plainWord = (el, w) => { const sp = document.createElement("span"); sp.className = "w"; sp.textContent = w; el.appendChild(sp); return sp; };

  const splitMap = new Map();
  $$("[data-split]").forEach((el) => splitMap.set(el, splitInto(el, maskWord)));
  const fillMap = new Map();
  $$("[data-fill], [data-words]").forEach((el) => fillMap.set(el, splitInto(el, plainWord)));

  /* ------------------------------------------------------------------------
     Scramble text (mono labels)
     ------------------------------------------------------------------------ */
  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+/<>";
  function scramble(el, dur = 700) {
    const final = el.dataset.final || (el.dataset.final = el.textContent);
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const n = Math.floor(final.length * p);
      el.textContent = final.slice(0, n) + [...final.slice(n)].map((c) => (c === " " ? " " : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join("");
      if (p < 1) requestAnimationFrame(step); else el.textContent = final;
    };
    requestAnimationFrame(step);
  }

  /* ------------------------------------------------------------------------
     Stroke-draw preparation
     ------------------------------------------------------------------------ */
  function drawables(root) {
    return $$(".draw > *", root).filter((n) => !n.classList.contains("dash") && typeof n.getTotalLength === "function").map((n) => {
      const len = Math.ceil(n.getTotalLength()) + 1;
      n.style.strokeDasharray = len;
      n.style.strokeDashoffset = len;
      return n;
    });
  }

  /* ------------------------------------------------------------------------
     Sound
     ------------------------------------------------------------------------ */
  let audioCtx = null, userInteracted = false;
  ["pointerdown", "keydown"].forEach((ev) => addEventListener(ev, () => { userInteracted = true; }, { once: true, passive: true }));
  function chime() {
    if (!userInteracted) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const t = audioCtx.currentTime;
      [[1318.5, 0], [1760, 0.09]].forEach(([f, d]) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0, t + d);
        g.gain.linearRampToValueAtTime(0.07, t + d + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.7);
        o.connect(g).connect(audioCtx.destination);
        o.start(t + d); o.stop(t + d + 0.75);
      });
    } catch (_) {}
  }
  function speak(text) {
    if (!("speechSynthesis" in window)) return null;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "hi-IN"; u.rate = 0.95;
    const hi = speechSynthesis.getVoices().find((v) => v.lang.startsWith("hi"));
    if (hi) u.voice = hi;
    speechSynthesis.speak(u);
    return u;
  }

  /* ------------------------------------------------------------------------
     Small UI bits: ticker, languages carousel, khata replay, coords
     ------------------------------------------------------------------------ */
  const ticker = $("#ticker");
  if (ticker) { const items = ticker.innerHTML; ticker.innerHTML = items + items + items + items; }

  const langTrack = $("#langTrack");
  if (langTrack) {
    let idx = 0;
    const max = langTrack.children.length - 5;
    const go = (d) => { idx = (idx + d + max + 1) % (max + 1); langTrack.style.transform = `translateX(-${idx * 20}%)`; };
    $("#langPrev").addEventListener("click", () => go(-1));
    $("#langNext").addEventListener("click", () => go(1));
    let hover = false;
    langTrack.parentElement.addEventListener("pointerenter", () => (hover = true));
    langTrack.parentElement.addEventListener("pointerleave", () => (hover = false));
    if (!reduced) setInterval(() => { if (!hover && !document.hidden) go(1); }, 3200);
  }

  const khataClips = ["Sharma ji, do kilo atta, ek Fortune, udhaar.", "Ramesh ne teen sau diye.", "Verma ji ko do sau ka saamaan, udhaar.", "Station Road wale Sharma ji ne poora hisaab kar diya."];
  $$(".k-play").forEach((btn, i) => btn.addEventListener("click", () => {
    const was = btn.classList.contains("is-playing");
    $$(".k-play").forEach((b) => b.classList.remove("is-playing"));
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    if (was) return;
    btn.classList.add("is-playing");
    const done = () => btn.classList.remove("is-playing");
    const u = speak(khataClips[i]);
    if (u) { u.onend = done; u.onerror = done; }
    setTimeout(done, 4500);
  }));

  const heroVisual = $("#heroVisual");
  const cxEl = $("#cx"), cyEl = $("#cy");
  if (heroVisual) {
    const set = (x, y) => { cxEl.textContent = Math.round(x); cyEl.textContent = Math.round(y); };
    set(heroVisual.clientWidth / 2, heroVisual.clientHeight / 2);
    heroVisual.addEventListener("pointermove", (e) => { const r = heroVisual.getBoundingClientRect(); set(e.clientX - r.left, e.clientY - r.top); });
  }

  // fit the phone into the hero visual height
  const phone = $("#demoPhone");
  const fitPhone = () => { if (heroVisual && phone) phone.style.setProperty("--ps", Math.min(1, (heroVisual.clientHeight - 56) / 616).toFixed(3)); };
  fitPhone();
  addEventListener("resize", fitPhone);

  /* ------------------------------------------------------------------------
     HERO DEMO — the voice loop
     ------------------------------------------------------------------------ */
  const stage = $("#phStage"), micBar = $("#phMic"), hint = $("#phHint");
  const salesEl = $("#phSales"), dueEl = $("#phDue");
  const stepBtns = $$("#demoSteps button");
  const notes = Object.fromEntries($$("[data-note]").map((n) => [n.dataset.note, n]));
  const st = { sales: 7165, due: 18640 };
  let runId = 0, stageVisible = true, visWaiters = [];

  if (heroVisual) {
    new IntersectionObserver(([e]) => {
      stageVisible = e.isIntersecting;
      if (stageVisible) { visWaiters.forEach((r) => r()); visWaiters = []; }
    }, { threshold: 0.15 }).observe(heroVisual);
  }

  class Abort extends Error {}
  const wait = (ms, id) => new Promise((res, rej) => setTimeout(async () => {
    if (id !== runId) return rej(new Abort());
    if (!stageVisible || document.hidden) await new Promise((r) => visWaiters.push(r));
    if (id !== runId) return rej(new Abort());
    res();
  }, ms));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && stageVisible) { visWaiters.forEach((r) => r()); visWaiters = []; } });

  const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const push = (html) => { const n = el(html); stage.appendChild(n); return n; };
  async function clearStage(id) { [...stage.children].forEach((c) => c.classList.add("is-out")); await wait(340, id); stage.innerHTML = ""; }
  const listening = (on, text) => { micBar.classList.toggle("is-listening", on); hint.textContent = text; };
  function note(key, kv) {
    const n = notes[key]; if (!n) return;
    if (!kv) { n.classList.remove("is-on"); return; }
    $("[data-n-k]", n).textContent = kv[0]; $("[data-n-v]", n).textContent = kv[1];
    n.classList.add("is-on");
  }
  const notesOff = () => Object.keys(notes).forEach((k) => note(k, null));
  const bump = (elm, v) => { elm.textContent = rupee(v); elm.classList.add("flash"); setTimeout(() => elm.classList.remove("flash"), 900); };
  const progress = (i, p) => stepBtns.forEach((b, j) => { b.classList.toggle("is-active", j === i); b.style.setProperty("--p", j < i ? 1 : j === i ? p : 0); });
  async function typeInto(node, text, id, speed = 36) {
    for (let i = 1; i <= text.length; i++) { node.innerHTML = text.slice(0, i) + '<span class="caret"></span>'; await wait(text[i - 1] === " " ? speed * 0.6 : speed, id); }
  }
  const sayB = (t) => `<div class="ph-say"><svg width="12" height="12"><use href="#i-mic"/></svg>${t}</div>`;
  const cardBtns = '<span class="ph-card__btns"><i class="no">Nahi</i><i class="yes">Haan</i></span>';

  const scenes = [
    {
      steps: 7,
      speech: "Sharma ji, teen kilo atta, ek Fortune, udhaar… nahi nahi, atta do kilo",
      final: 'Sharma ji, <s>teen kilo</s> atta, ek Fortune, udhaar… <span class="fix">nahi nahi, atta do kilo</span>',
      heard: ["Conf 0.93", "Heard in Hinglish"],
      clarify: { q: "Do Sharma ji hain. Gali 4 wale ya Station Road wale?", a: "Gali 4 wale", note: ["Two Sharmas", "Asked only what's missing"] },
      card: `<div class="ph-card"><div class="ph-card__head"><span class="ph-card__who">Sharma ji<small>Gali 4</small></span><span class="tag">Udhaar</span></div><div class="ph-card__rows"><div class="ph-row"><span>Atta 1kg × 2</span><span>₹90</span></div><div class="ph-row"><span>Fortune Oil × 1</span><span>₹165</span></div></div><div class="ph-card__total"><span>Kul</span><b>₹255</b></div><div class="ph-card__ask"><span>Sahi hai?</span>${cardBtns}</div></div>`,
      reply: "Haan", accept: true,
      saved: ["₹255 udhaar mein likh diye", "Sharma ji ka kul ₹1,495 baaki"],
      clip: ["Voice clip · 0:04", "Saved as proof"], wa: ["WhatsApp", "Receipt sent to Sharma ji"],
      apply: () => { st.sales += 255; st.due += 255; bump(salesEl, st.sales); bump(dueEl, st.due); },
    },
    {
      steps: 5, speech: "Ramesh ne 300 diye", heard: ["Conf 0.97", "Payment detected"],
      card: `<div class="ph-card"><div class="ph-card__head"><span class="ph-card__who">Ramesh Verma<small>Gali 4</small></span><span class="tag tag--fast">Payment</span></div><div class="ph-card__rows"><div class="ph-row"><span>Pehle baaki</span><span>₹1,650</span></div><div class="ph-row"><span>Mile (cash)</span><span style="color:var(--leaf)">− ₹300</span></div></div><div class="ph-card__total"><span>Ab baaki</span><b>₹1,350</b></div><div class="ph-card__ask"><span>Sahi hai?</span>${cardBtns}</div></div>`,
      reply: "Haan ji", accept: true, saved: ["₹300 mil gaye", "Ab ₹1,350 baaki"],
      clip: ["Voice clip · 0:02", "Saved as proof"], wa: ["WhatsApp", "Receipt sent to Ramesh ji"],
      apply: () => { st.due -= 300; bump(dueEl, st.due); },
    },
    {
      steps: 5, speech: "Parle-G paanch carton aaya, 48 ka carton", heard: ["Conf 0.91", "Stock in · 5 cartons"],
      card: `<div class="ph-card"><div class="ph-card__head"><span class="ph-card__who">Stock aaya<small>Parle-G · ₹4.20 kharid</small></span><span class="tag">Stock</span></div><div class="ph-card__rows"><div class="ph-row"><span>5 carton × 48</span><span>+240</span></div><div class="ph-row"><span>Pehle stock</span><span>240</span></div></div><div class="ph-card__total"><span>Ab stock</span><b>480</b></div><div class="ph-card__ask"><span>Sahi hai?</span>${cardBtns}</div></div>`,
      reply: "Haan", accept: true, saved: ["240 Parle-G jod diye", "Ab stock 480"],
      clip: ["Voice clip · 0:03", "Saved as proof"], wa: null, apply: () => {},
    },
    {
      steps: 5, speech: "Verma ji ko 200 ka saamaan, udhaar", heard: ["Conf 0.95", "Late payer · 45 din"],
      card: `<div class="ph-card ph-card--warn"><div class="ph-card__head"><span class="ph-card__who">Verma ji<small>Late payer · 3 vaade toote</small></span><span class="tag tag--dead">45 din</span></div><div class="ph-card__note">Verma ji ke <b>₹2,300</b> pehle se baaki hain, 45 din se. Phir bhi likh doon?</div><div class="ph-card__ask"><span>₹200 udhaar?</span>${cardBtns}</div></div>`,
      reply: "Nahi, ruko", accept: false, saved: ["Entry nahi likhi", "Bina “Haan” ke kuch save nahi hota"],
      clip: null, wa: ["Safety", "Nothing saved without “Haan”"], apply: () => {},
    },
  ];

  async function playScene(i, id) {
    const sc = scenes[i];
    let k = 0;
    const tick = () => progress(i, ++k / sc.steps);
    progress(i, 0.04);
    notesOff();
    stage.innerHTML = "";

    listening(true, "Sun rahi hoon…");
    const tr = push(`<div class="ph-transcript"><span class="ph-label"><i class="live"></i>Live transcript</span><p></p></div>`);
    const p = $("p", tr);
    await wait(500, id);
    await typeInto(p, sc.speech, id);
    tick();

    listening(false, "Samajh rahi hoon…");
    p.innerHTML = sc.final || sc.speech;
    $(".ph-label", tr).textContent = "Suna gaya";
    await wait(650, id);
    note("a", sc.heard);
    tick();

    if (sc.clarify) {
      push(`<div class="ph-ai">${sc.clarify.q}</div>`);
      note("a", sc.clarify.note);
      hint.textContent = "Sirf jo missing hai";
      await wait(1500, id);
      listening(true, "Sun rahi hoon…");
      await wait(700, id);
      push(sayB(sc.clarify.a));
      listening(false, "Theek hai");
      await wait(900, id);
      await clearStage(id);
      tick();
    } else {
      await wait(150, id);
      tr.classList.add("is-out");
      await wait(300, id);
      tr.remove();
    }

    const card = push(sc.card);
    hint.textContent = "Padh ke suna rahi hai…";
    await wait(1700, id);
    tick();

    listening(true, "Sahi hai?");
    await wait(800, id);
    push(sayB(sc.reply));
    listening(false, sc.accept ? "Save ho raha hai…" : "Cancel");
    const btn = $(sc.accept ? ".yes" : ".no", card);
    btn.classList.add("pressed");
    if (!sc.accept) Object.assign(btn.style, { background: "var(--ink)", color: "var(--cream)", borderColor: "transparent" });
    await wait(900, id);
    tick();

    await clearStage(id);
    if (sc.accept) {
      chime();
      sc.apply();
      push(`<div class="ph-saved"><span class="check"><svg width="13" height="13"><use href="#i-check"/></svg></span><span>${sc.saved[0]}<small>${sc.saved[1]}</small></span></div>`);
      note("b", sc.clip);
      await wait(500, id);
      push(`<div class="clip"><span class="play"><svg width="10" height="10"><use href="#i-play"/></svg></span><span class="bars">${Array.from({ length: 26 }, (_, j) => `<i class="on" style="height:${30 + Math.abs(Math.sin(j * 1.3 + i) * 65)}%"></i>`).join("")}</span><time>${sc.clip[0].split("· ")[1]}</time></div>`);
      if (sc.wa) {
        await wait(500, id);
        note("c", sc.wa);
        push(`<div class="ph-wa"><span class="ph-wa__icon"><svg width="15" height="15" style="color:#fff"><use href="#i-wa"/></svg></span><span><b>WhatsApp voice receipt</b><span class="ph-wa__wave">${Array.from({ length: 22 }, (_, j) => `<i style="height:${25 + Math.abs(Math.cos(j * 1.1) * 75)}%"></i>`).join("")}</span></span><span style="margin-left:auto;color:#34b7f1;font-weight:700">✓✓</span></div>`);
      }
      hint.textContent = "Ho gaya ✓";
    } else {
      push(`<div class="ph-saved" style="background:var(--paper-2);color:var(--ink-2)"><span class="check" style="background:var(--ink-2)"><svg width="13" height="13" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4"/></svg></span><span>${sc.saved[0]}<small style="color:var(--muted)">${sc.saved[1]}</small></span></div>`);
      note("a", null);
      note("c", sc.wa);
      hint.textContent = "Theek hai, nahi likha";
    }
    tick();
    await wait(2800, id);
  }

  async function runDemo(start = 0) {
    const id = ++runId;
    let i = start;
    try { for (;;) { await playScene(i, id); i = (i + 1) % scenes.length; } }
    catch (e) { if (!(e instanceof Abort)) console.error(e); }
  }
  function staticDemo() {
    const sc = scenes[0];
    stage.innerHTML = "";
    push(`<div class="ph-transcript"><span class="ph-label">Suna gaya</span><p>${sc.final}</p></div>`);
    push(sc.card);
    hint.textContent = "Sahi hai?";
    note("a", sc.heard);
    progress(0, 1);
  }
  stepBtns.forEach((b) => b.addEventListener("click", () => { if (!reduced) { listening(false, "Dabaa ke boliye"); runDemo(+b.dataset.step); } }));

  /* ------------------------------------------------------------------------
     AI CALLS
     ------------------------------------------------------------------------ */
  const OPEN = "Namaste Ramesh ji, Gupta Store ki taraf se AI sahayak bol rahi hoon. Call record ho rahi hai. Aapke ₹1,350 baaki hain. Kab tak de payenge?";
  const ICON = {
    ok: ["var(--leaf-soft)", "var(--leaf)", '<path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.4" fill="none"/>'],
    warn: ["var(--sindoor-soft)", "var(--sindoor)", '<path d="M12 7v7m0 3v1" stroke="currentColor" stroke-width="2.4" fill="none"/>'],
    info: ["var(--haldi-soft)", "#8a5c00", '<path d="M4 6h16v10H8l-4 4V6Z" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/>'],
  };
  const CALLS = {
    date: { lines: [["c", "Haan ji, 5 tareekh tak de dunga."], ["a", "Ji, 5 tareekh likh liya. UPI link bhej rahi hoon. Dhanyavaad!"]], sum: { ic: "ok", k: "Vaada · 5 Dec", t: "Ramesh ji ne 5 tareekh ka vaada kiya. UPI link bhej diya.", upi: 1350 } },
    part: { lines: [["c", "Abhi poora nahi, 500 de sakta hoon."], ["a", "Koi baat nahi. Baaki ₹850 kab tak?"], ["c", "Agle hafte, pakka."], ["a", "Theek hai, likh liya. ₹500 ka UPI link bhej rahi hoon."]], sum: { ic: "ok", k: "Part payment", t: "₹500 abhi aayenge, baaki ₹850 agle hafte ka vaada.", upi: 500 } },
    dispute: { lines: [["c", "Maine to pichhle hafte de diya tha!"], ["a", "Main dukaandar ji ko bata deti hoon. Woh aapse baat kar lenge."]], sum: { ic: "warn", k: "Vivaad · check karein", t: "Ramesh ji kehte hain paisa de diya. Khata ke voice clips sun kar milaa lijiye." } },
    cant: { lines: [["c", "Abhi haath bahut tang hai, nahi de paunga."], ["a", "Samajh sakti hoon. Koi din bata dijiye?"], ["c", "Agle mahine 10 tareekh tak."], ["a", "Ji, 10 tareekh likh liya. Dhanyavaad."]], sum: { ic: "info", k: "Vaada · 10 Dec", t: "Abhi mushkil hai. 10 tareekh ka vaada, tab tak naya udhaar sambhal ke." } },
    stop: { lines: [["c", "Mujhe baar baar call mat karo."], ["a", "Theek hai, aage se sirf WhatsApp. Maaf kijiye."]], sum: { ic: "info", k: "Consent badla", t: "Ramesh ji ko ab sirf WhatsApp reminder jayenge, call nahi." } },
    wrong: { lines: [["c", "Kaun Ramesh? Yeh galat number hai."], ["a", "Maaf kijiye, aapko pareshani hui. Dhanyavaad."]], sum: { ic: "warn", k: "Galat number · flagged", t: "+91 98765 43210 galat nikla. Ramesh ji ka sahi number update kijiye." } },
  };
  const ORDER = $$("#outcomes .outcome").map((b) => b.dataset.outcome);
  const callBody = $("#callBody"), callwin = $("#callwin"), timerEl = $("#callTimer");
  const outcomeBtns = $$("#outcomes .outcome");
  let callRun = 0, callTimer = null, autoCycle = true, callsStarted = false;
  const cwait = (ms, id) => new Promise((res, rej) => setTimeout(() => (id === callRun ? res() : rej(new Abort())), ms));
  const scrollCall = () => { callBody.scrollTop = callBody.scrollHeight; };
  function startTimer() {
    clearInterval(callTimer);
    let sec = 0; timerEl.textContent = "00:00";
    callTimer = setInterval(() => { sec++; timerEl.textContent = `${String((sec / 60) | 0).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`; }, 1000);
  }
  async function say(role, text, id) {
    const who = role === "a" ? "AI sahayak" : "Ramesh ji", cls = role === "a" ? "ai" : "cust";
    const typing = el(`<div class="msg msg--${cls} msg--typing"><span class="msg__who">${who}</span><span class="msg__text"><i></i><i></i><i></i></span></div>`);
    callBody.appendChild(typing); scrollCall();
    await cwait(reduced ? 0 : Math.min(1800, 500 + text.length * 14), id);
    typing.replaceWith(el(`<div class="msg msg--${cls}"><span class="msg__who">${who}</span><span class="msg__text">${text}</span></div>`));
    scrollCall();
    await cwait(reduced ? 0 : 450, id);
  }
  async function playCall(key) {
    const id = ++callRun;
    outcomeBtns.forEach((b) => { const on = b.dataset.outcome === key; b.classList.toggle("is-active", on); b.setAttribute("aria-selected", String(on)); });
    callBody.innerHTML = ""; callwin.classList.add("is-live"); startTimer();
    try {
      await say("a", OPEN, id);
      for (const [r, t] of CALLS[key].lines) await say(r, t, id);
      callwin.classList.remove("is-live"); clearInterval(callTimer);
      await cwait(reduced ? 0 : 500, id);
      const sm = CALLS[key].sum, [bg, fg, path] = ICON[sm.ic];
      callBody.appendChild(el(`<div class="summary"><span class="summary__ic" style="background:${bg};color:${fg}"><svg width="20" height="20" viewBox="0 0 24 24">${path}</svg></span><span class="summary__k">Owner ko summary · ${sm.k}</span><span class="summary__t">${sm.t}</span>${sm.upi ? `<span class="upi"><span>upi://pay?pa=guptastore@upi&amp;am=${sm.upi}</span><span style="color:var(--leaf)">Bheja ✓</span></span>` : ""}</div>`));
      scrollCall();
      if (autoCycle && !reduced) { await cwait(4200, id); playCall(ORDER[(ORDER.indexOf(key) + 1) % ORDER.length]); }
    } catch (e) { if (!(e instanceof Abort)) console.error(e); }
  }
  outcomeBtns.forEach((b) => b.addEventListener("click", () => { autoCycle = false; playCall(b.dataset.outcome); }));
  if (callwin) new IntersectionObserver(([e], o) => { if (e.isIntersecting && !callsStarted) { callsStarted = true; o.disconnect(); playCall("date"); } }, { threshold: 0.3 }).observe(callwin);

  /* ------------------------------------------------------------------------
     Ledger markers → popups
     ------------------------------------------------------------------------ */
  const POPS = [
    ["Entry 01 · Udhaar", "Sharma ji (Gali 4) · ₹255", "0:04", "Sharma ji, do kilo atta, ek Fortune, udhaar."],
    ["Entry 02 · Payment", "Ramesh Verma · ₹300 mile", "0:02", "Ramesh ne teen sau diye."],
    ["Entry 03 · Stock", "Parle-G · +240 packets", "0:03", "Parle-G paanch carton aaya, adtaalees ka carton."],
    ["Entry 04 · Warning", "Verma ji · ₹2,300 · 45 din", "0:03", "Verma ji ko do sau ka saamaan, udhaar."],
  ];
  const pop = $("#ledgerPop");
  let popIdx = -1;
  $$(".ledger__mk").forEach((mk) => mk.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = +mk.dataset.mk;
    $$(".ledger__mk").forEach((m) => m.classList.toggle("is-open", m === mk));
    const [k, v, t] = POPS[i];
    $("[data-p-k]", pop).textContent = k; $("[data-p-v]", pop).textContent = v; $("[data-p-t]", pop).textContent = t;
    pop.style.left = `calc(${mk.style.left} + 26px)`;
    pop.style.top = `calc(${mk.style.top} - 18px)`;
    pop.classList.add("is-on");
    popIdx = i;
  }));
  if (pop) {
    $(".x", pop).addEventListener("click", () => { pop.classList.remove("is-on"); $$(".ledger__mk").forEach((m) => m.classList.remove("is-open")); });
    $("[data-p-clip]", pop).addEventListener("click", () => { if (popIdx >= 0) speak(POPS[popIdx][3]); });
  }

  /* ------------------------------------------------------------------------
     Main CTA: example phrases type themselves, KathAI replies
     ------------------------------------------------------------------------ */
  (function ctaLoop() {
    const phraseEl = $("#ctaPhrase"), replyEl = $("#ctaReply"), stateEl = $("#ctaState"), waveEl = $(".cta__wave");
    if (!phraseEl) return;
    const LINES = [
      ["Sharma ji, 2 kilo atta, udhaar", "Sahi hai?"],
      ["Ramesh ne 300 diye", "₹300 mil gaye"],
      ["Parle-G paanch carton aaya", "240 jod diye"],
      ["Aaj ka hisaab", "₹7,840 ki bikri"],
    ];
    if (reduced) return;
    let visible = false, i = 0, timer = 0;
    const sleep = (ms) => new Promise((r) => (timer = setTimeout(r, ms)));
    async function run() {
      while (visible) {
        const [say, reply] = LINES[i % LINES.length];
        replyEl.classList.add("is-hidden"); waveEl.classList.remove("is-quiet"); stateEl.textContent = "Listening…";
        for (let n = 1; n <= say.length && visible; n++) { phraseEl.textContent = `“${say.slice(0, n)}`; await sleep(45); }
        if (!visible) break;
        phraseEl.textContent = `“${say}”`;
        waveEl.classList.add("is-quiet"); stateEl.textContent = "Heard";
        await sleep(450);
        replyEl.textContent = reply; replyEl.classList.remove("is-hidden");
        await sleep(2200);
        i++;
      }
    }
    new IntersectionObserver(([e]) => { const was = visible; visible = e.isIntersecting; if (visible && !was) run(); if (!visible) clearTimeout(timer); }, { threshold: 0.3 }).observe(phraseEl);
  })();

  /* ------------------------------------------------------------------------
     Passport helpers
     ------------------------------------------------------------------------ */
  function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const spark = $("#spark");
  if (spark) {
    const rnd = mulberry32(404);
    const days = Array.from({ length: 40 }, (_, i) => 6000 + rnd() * 2400 + (i % 7 >= 5 ? 900 : 0) + i * 12);
    spark.setAttribute("d", days.map((v, i) => `${i ? "L" : "M"}${((i / 39) * 200).toFixed(1)},${(32 - ((v - 5800) / 3800) * 30).toFixed(1)}`).join(" "));
  }
  const passport3d = $("#passport3d"), passportStage = $("#passportStage");
  if (passport3d && matchMedia("(hover: hover)").matches && !reduced) {
    passportStage.addEventListener("pointermove", (e) => {
      const r = passportStage.getBoundingClientRect();
      passport3d.style.transform = `rotateY(${((e.clientX - r.left) / r.width - 0.5) * 16}deg) rotateX(${-((e.clientY - r.top) / r.height - 0.5) * 12}deg)`;
    });
    passportStage.addEventListener("pointerleave", () => { passport3d.style.transform = ""; });
  }

  /* ------------------------------------------------------------------------
     No GSAP / reduced motion → static but complete page
     ------------------------------------------------------------------------ */
  const loader = $("#loader");
  if (!hasGSAP || reduced) {
    loader?.remove();
    document.body.classList.remove("is-loading");
    $("#scoreFill")?.setAttribute("stroke-dashoffset", String(289 * 0.22));
    const sn = $("#scoreNum"); if (sn) sn.textContent = "78";
    $$(".s-bar i").forEach((i) => (i.style.transform = "none"));
    $$(".intro__msg").forEach((m, i, a) => (m.style.opacity = i === a.length - 1 ? 1 : 0));
    if (stage) reduced ? staticDemo() : runDemo(0);
    return;
  }

  /* ========================================================================
     GSAP from here on
     ======================================================================== */
  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);
  gsap.defaults({ ease: "power3.out" });

  // Lenis smooth scroll, synced with ScrollTrigger
  let lenis = null;
  if (window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.09, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
    window.__lenis = lenis;
  }
  $$('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => {
    const id = a.getAttribute("href");
    const target = id === "#top" ? 0 : $(id);
    if (target === null) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(target, { offset: -64, duration: 1.4 });
    else (target === 0 ? scrollTo({ top: 0, behavior: "smooth" }) : target.scrollIntoView({ behavior: "smooth" }));
  }));

  /* ---------------------------- Cursor + magnetic ------------------------ */
  (function cursorAndMagnet() {
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!fine) return;
    const cur = $("#cur"), lab = $("#curLabel");
    if (cur) {
      document.documentElement.classList.add("has-cursor");
      const dot = cur.querySelector(".cur__dot"), ring = cur.querySelector(".cur__ring");
      const dx = gsap.quickTo(dot, "x", { duration: 0.08 }), dy = gsap.quickTo(dot, "y", { duration: 0.08 });
      const rx = gsap.quickTo(ring, "x", { duration: 0.45, ease: "power3" }), ry = gsap.quickTo(ring, "y", { duration: 0.45, ease: "power3" });
      addEventListener("pointermove", (e) => { dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY); }, { passive: true });
      addEventListener("pointerdown", () => cur.classList.add("is-down"));
      addEventListener("pointerup", () => cur.classList.remove("is-down"));
      document.addEventListener("mouseleave", () => gsap.to(cur, { autoAlpha: 0, duration: 0.2 }));
      document.addEventListener("mouseenter", () => gsap.to(cur, { autoAlpha: 1, duration: 0.2 }));
      document.addEventListener("pointerover", (e) => {
        const t = e.target.closest("[data-cursor], a, button, .outcome, .use, .parse");
        cur.classList.toggle("is-hover", !!t);
        const l = t && t.closest("[data-cursor]");
        cur.classList.toggle("is-label", !!l);
        if (l) lab.textContent = l.dataset.cursor;
      });
    }
    $$(".bx, .nav__cta, .hero__more, .hero__try, .cta__mic").forEach((el) => {
      const strength = el.classList.contains("cta__mic") ? 0.35 : 0.22;
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * strength, y: (e.clientY - r.top - r.height / 2) * strength, duration: 0.4, ease: "power3.out" });
      });
      el.addEventListener("pointerleave", () => gsap.to(el, { x: 0, y: 0, duration: 0.8, ease: "elastic.out(1, 0.4)" }));
    });
  })();

  // initial hidden states (set before first paint of content under the loader)
  const heroH1 = splitMap.get($(".hero .h-xl")) || [];
  gsap.set(heroH1, { yPercent: 110 });
  gsap.set(".guide-h", { scaleX: 0 });
  gsap.set(".guide-v", { scaleY: 0 });
  gsap.set(".hero .sq, .hero .plus", { scale: 0 });
  gsap.set(".hero__phone-wrap", { y: 80, autoAlpha: 0 });
  gsap.set(".hero__coords, .hero__badge, .hero__steps, .hero .body, .hero__more, .ticker", { autoAlpha: 0 });

  /* ---------------------------- Preloader -------------------------------- */
  function runLoader() {
    const lines = $$("#loaderLog div"), pctEl = $("#loaderPct");
    const tl = gsap.timeline({ onComplete: heroIntro });
    const counter = { v: 0 };
    tl.to(counter, { v: 100, duration: 1.5, ease: "power2.inOut", onUpdate: () => (pctEl.textContent = Math.round(counter.v)) }, 0)
      .to("#loaderBar", { scaleX: 1, duration: 1.5, ease: "power2.inOut" }, 0);
    lines.forEach((ln, i) => {
      tl.call(() => { ln.classList.add("on"); if (lines[i - 1]) lines[i - 1].classList.add("done"); }, null, 0.05 + i * 0.2);
    });
    tl.call(() => lines[lines.length - 1].classList.add("done"), null, 1.5)
      .to(loader, { yPercent: -100, duration: 0.9, ease: "expo.inOut" }, 1.65)
      .call(() => { loader.remove(); document.body.classList.remove("is-loading"); lenis?.start(); }, null, 2.5);
  }

  /* ---------------------------- Hero intro ------------------------------- */
  function heroIntro() {
    const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
    tl.to(".guide-h", { scaleX: 1, duration: 1.4 }, 0)
      .to(".guide-v", { scaleY: 1, duration: 1.4 }, 0.1)
      .to(".hero .sq, .hero .plus", { scale: 1, duration: 0.6, stagger: 0.07, ease: "back.out(3)" }, 0.5)
      .to(".hero__phone-wrap", { y: 0, autoAlpha: 1, duration: 1.4 }, 0.35)
      .to(heroH1, { yPercent: 0, duration: 1.1, stagger: 0.05 }, 0.5)
      .to(".hero .body, .hero__more, .ticker", { autoAlpha: 1, duration: 0.8, stagger: 0.1, ease: "power2.out" }, 0.9)
      .to(".hero__coords, .hero__badge, .hero__steps", { autoAlpha: 1, duration: 0.8, stagger: 0.1, ease: "power2.out" }, 1.0)
      .call(() => runDemo(0), null, 1.2);
    initScroll();
  }

  /* ---------------------------- Scroll choreography ---------------------- */
  function initScroll() {
    // headings: words rise from a mask
    splitMap.forEach((words, h) => {
      if (h.closest(".hero")) return;
      gsap.from(words, { yPercent: 110, duration: 1.1, ease: "expo.out", stagger: 0.045, scrollTrigger: { trigger: h, start: "top 88%", once: true } });
    });

    // paragraphs fade up
    $$("[data-fade]").forEach((p) => {
      if (p.closest(".hero")) return;
      gsap.from(p, { y: 24, autoAlpha: 0, duration: 1, scrollTrigger: { trigger: p, start: "top 90%", once: true } });
    });

    // mono labels scramble in
    $$("[data-scramble]").forEach((l) => ScrollTrigger.create({ trigger: l, start: "top 92%", once: true, onEnter: () => scramble(l) }));

    // grids: staggered rise
    ["pcard", "pui", "feat", "outcome", "verb", "parse", "pfeat", "use", "stack__item", "footer__col"].forEach((c) => {
      const items = $$("." + c);
      if (!items.length) return;
      gsap.set(items, { autoAlpha: 0, y: 34 });
      ScrollTrigger.batch(items, { start: "top 92%", once: true, onEnter: (b) => gsap.to(b, { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.08, ease: "power3.out" }) });
    });

    // hero: phone drifts as hero scrolls away
    gsap.to(".hero__phone-wrap", { y: 90, ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });

    // statement paragraph: grey → ink, word by word
    $$("[data-fill]").forEach((p) => {
      gsap.to(fillMap.get(p), { color: "#282828", stagger: 0.1, ease: "none", scrollTrigger: { trigger: p, start: "top 78%", end: "bottom 42%", scrub: 0.6 } });
    });

    // shop elevation: drawn by scroll, sun rises, markers pop
    if (shopSvg) {
      const strokes = drawables(shopSvg);
      gsap.set(shopSvg.querySelectorAll(".fillin, .txt, .draw .dash"), { autoAlpha: 0 });
      gsap.set(shopSvg.querySelector(".sun"), { scale: 0, svgOrigin: "470 196" });
      gsap.set(shopSvg.querySelectorAll(".mk g"), { scale: 0, transformOrigin: "center", transformBox: "fill-box" });
      const tl = gsap.timeline({ scrollTrigger: { trigger: ".statement", start: "top 70%", end: "center 35%", scrub: 0.8 } });
      tl.to(strokes, { strokeDashoffset: 0, duration: 3, stagger: { amount: 4 }, ease: "none" }, 0)
        .to(shopSvg.querySelector(".sun"), { scale: 1, duration: 2.2, ease: "power2.out" }, 1.2)
        .to(shopSvg.querySelectorAll(".fillin, .txt"), { autoAlpha: 1, duration: 1.2 }, 5)
        .to(shopSvg.querySelectorAll(".mk g"), { scale: 1, duration: 0.6, stagger: 0.25, ease: "back.out(3)" }, 6);
      gsap.to(shopSvg.querySelector(".sun"), { y: -60, ease: "none", scrollTrigger: { trigger: ".statement", start: "top bottom", end: "bottom top", scrub: true } });
    }

    // isometric icons draw in
    $$("svg.iso").forEach((svg) => {
      const strokes = drawables(svg);
      const dashes = svg.querySelectorAll(".dash");
      gsap.set(dashes, { autoAlpha: 0 });
      gsap.timeline({ scrollTrigger: { trigger: svg, start: "top 85%", once: true } })
        .to(strokes, { strokeDashoffset: 0, duration: 1.4, stagger: 0.08, ease: "power2.inOut" })
        .to(dashes, { autoAlpha: 0.8, duration: 0.6, stagger: 0.05 }, "-=0.6");
    });

    // pinned counter sequence
    buildPin();

    // stock bars + verb lines
    if ($("#stockList")) gsap.to(".s-bar i", { scaleX: 1, duration: 1.4, stagger: 0.12, ease: "expo.out", scrollTrigger: { trigger: "#stockList", start: "top 85%", once: true } });
    gsap.to(".verb__line i", { scaleX: 1, duration: 1.2, stagger: 0.18, ease: "expo.inOut", scrollTrigger: { trigger: ".verbs", start: "top 80%", once: true } });

    // passport
    const scoreFill = $("#scoreFill"), scoreNum = $("#scoreNum");
    if (scoreFill) {
      const len = spark ? spark.getTotalLength() : 0;
      if (spark) gsap.set(spark, { strokeDasharray: len, strokeDashoffset: len });
      gsap.from("#passportReveal", { y: 60, rotateX: 18, autoAlpha: 0, duration: 1.4, ease: "expo.out", scrollTrigger: { trigger: passportStage, start: "top 75%", once: true } });
      const obj = { v: 0 };
      gsap.timeline({ scrollTrigger: { trigger: passportStage, start: "top 60%", once: true } })
        .to(obj, { v: 78, duration: 2, ease: "power3.out", onUpdate: () => { scoreNum.textContent = Math.round(obj.v); scoreFill.setAttribute("stroke-dashoffset", String(289 * (1 - obj.v / 100))); } }, 0.3)
        .to(spark, { strokeDashoffset: 0, duration: 2, ease: "power2.inOut" }, 0.3)
        .fromTo("#ppStamp", { scale: 1.8, autoAlpha: 0, rotate: -14 }, { scale: 1, autoAlpha: 1, rotate: -14, duration: 0.5, ease: "back.out(2.5)" }, 2.1);
    }

    // CTA mic + footer wordmark
    gsap.from(".cta__mic", { scale: 0.4, autoAlpha: 0, duration: 1.2, ease: "back.out(2)", scrollTrigger: { trigger: ".cta", start: "top 70%", once: true } });
    gsap.from("#footWord span", { yPercent: 100, stagger: 0.06, ease: "none", scrollTrigger: { trigger: "#footWord", start: "top bottom", end: "bottom bottom", scrub: 0.6 } });

    // A day at the counter: pinned, moves sideways like a clock
    const dayTrack = $("#dayTrack");
    if (dayTrack) {
      const dist = () => Math.max(0, dayTrack.scrollWidth - innerWidth + 32);
      const horiz = gsap.to(dayTrack, {
        x: () => -dist(), ease: "none",
        scrollTrigger: {
          trigger: ".day", start: "top top", end: () => "+=" + dist(), pin: true, scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1, refreshPriority: 1,
          onUpdate: (s) => gsap.set("#dayBar", { scaleX: s.progress }),
        },
      });
      $$(".dp:not(.dp--intro)").forEach((panel) => {
        gsap.from(panel.querySelector(".dp__time"), { yPercent: 40, autoAlpha: 0, duration: 1, ease: "expo.out", scrollTrigger: { trigger: panel, containerAnimation: horiz, start: "left 85%", toggleActions: "play none none reverse" } });
        gsap.from(panel.querySelectorAll(".dp__body > *"), { y: 30, autoAlpha: 0, stagger: 0.08, duration: 0.9, ease: "power3.out", scrollTrigger: { trigger: panel, containerAnimation: horiz, start: "left 75%", toggleActions: "play none none reverse" } });
      });
    }

    // Section HUD
    const hud = $("#hud"), hudSec = $("#hudSec");
    if (hud) {
      const SECS = [[".hero", "Intro"], [".statement", "Statement"], ["#problems", "Problems"], ["#counter", "At the counter"], ["#product", "Product"], ["#day", "A day"], ["#calls", "AI calls"], ["#why", "Why us"], ["#language", "Language"], ["#passport", "Passport"], ["#uses", "Use cases"], ["#stack", "Technology"], ["#start", "Try it"]];
      SECS.forEach(([sel, name], i) => {
        const el = $(sel); if (!el) return;
        ScrollTrigger.create({ trigger: el, start: "top 55%", end: "bottom 55%", onToggle: (s) => { if (s.isActive) { hudSec.dataset.final = `[${String(i).padStart(2, "0")}/${SECS.length - 1}] ${name}`; scramble(hudSec, 400); } } });
      });
      ScrollTrigger.create({ start: 0, end: "max", onUpdate: (s) => { gsap.set("#hudBar", { scaleX: s.progress }); hud.classList.toggle("on", s.scroll() > innerHeight * 0.6); } });
    }

    ScrollTrigger.refresh();
  }

  /* ---------------------------- Pinned ledger ---------------------------- */
  function buildPin() {
    const pinEl = $("#counter");
    if (!pinEl) return;
    const s1 = fillMap.get($("#pinS1")), s2 = fillMap.get($("#pinS2"));
    const lines = $$(".ledger__line"), mks = $$(".ledger__mk"), tags = $$(".ledger__tag");
    const msgs = $$(".intro__msg"), hintEl = $("#introHint");
    const strokes = drawables(ledgerSvg);
    gsap.set(s1.concat(s2), { color: "#c4c0b6" });
    gsap.set(ledgerSvg.querySelectorAll(".fillin, .txt"), { autoAlpha: 0 });
    gsap.set("#intro, #pinSide", { autoAlpha: 0, y: 20 });

    const tl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: pinEl, start: "top top", end: "+=340%", pin: true, scrub: 0.8, anticipatePin: 1, refreshPriority: 2,
        onUpdate: (self) => {
          gsap.set("#introBar", { scaleX: self.progress });
          hintEl.textContent = self.progress > 0.93 ? "[Click on an entry]" : "[Scroll to continue]";
          if (self.progress < 0.85) { pop.classList.remove("is-on"); mks.forEach((m) => m.classList.remove("is-open")); }
        },
      },
    });
    tl.to(s1, { color: "#282828", stagger: 0.25, duration: 0.4 }, 0)
      .to("#pinS1", { yPercent: -60, autoAlpha: 0, duration: 0.6, ease: "power2.in" }, 1.7)
      .fromTo("#pinS2", { yPercent: 60, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.6, ease: "power2.out" }, 2.1)
      .to(s2, { color: "#282828", stagger: 0.25, duration: 0.4 }, 2.5)
      .to("#pinS2", { yPercent: -60, autoAlpha: 0, duration: 0.6, ease: "power2.in" }, 3.9)
      .fromTo("#pinLedger", { autoAlpha: 0, scale: 0.92 }, { autoAlpha: 1, scale: 1, duration: 1, ease: "power2.out" }, 4.2)
      .to(strokes, { strokeDashoffset: 0, duration: 1.4, stagger: { amount: 1.2 } }, 4.2)
      .to(ledgerSvg.querySelectorAll(".fillin"), { autoAlpha: 1, duration: 0.8 }, 4.6)
      .to(ledgerSvg.querySelectorAll(".txt"), { autoAlpha: 1, duration: 0.6 }, 5.2)
      .to("#intro", { autoAlpha: 1, y: 0, duration: 0.5, ease: "power2.out" }, 4.6)
      .fromTo(msgs[0], { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.4 }, 4.8);
    lines.slice(0, 4).forEach((ln, i) => tl.to(ln, { clipPath: "inset(-20% 0% -20% 0)", duration: 0.5 }, 5.6 + i * 0.4));
    lines.slice(4).forEach((ln, i) => tl.to(ln, { clipPath: "inset(-20% 0% -20% 0)", duration: 0.45 }, 6.0 + i * 0.4));
    tl.to(msgs[0], { autoAlpha: 0, y: -10, duration: 0.3 }, 6.4)
      .fromTo(msgs[1], { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.4 }, 6.6)
      .to(mks, { scale: 1, duration: 0.35, stagger: 0.18, ease: "back.out(3)" }, 7.8)
      .to(tags, { autoAlpha: 1, duration: 0.35, stagger: 0.18 }, 8.0)
      .to(msgs[1], { autoAlpha: 0, y: -10, duration: 0.3 }, 8.2)
      .fromTo(msgs[2], { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.4 }, 8.4)
      .to("#pinSide", { autoAlpha: 1, y: 0, duration: 0.4 }, 8.6)
      .to({}, { duration: 1.2 }, 8.8); // hold at the end so the reader can click markers
  }

  /* ---------------------------- Go --------------------------------------- */
  const start = () => runLoader();
  if (document.fonts && document.fonts.ready) Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]).then(start);
  else start();
})();
