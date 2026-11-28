/* ==========================================================================
   KathAI · hand cursor + pixel flow hover
   - A hand pointer replaces the square cursor (fine pointers only).
   - Hovering a button or icon floods it with square pixels that flow out
     from where the cursor entered: orange first, settling to black
     (or black first, settling to orange on orange elements).
   ========================================================================== */
(() => {
  "use strict";
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ORANGE = "#e03c1f", INK = "#282828";

  /* --------------------------------------------------------------- cursor */
  if (fine) {
    const cur = document.createElement("div");
    cur.className = "hand";
    cur.setAttribute("aria-hidden", "true");
    cur.innerHTML = `
      <svg viewBox="0 0 24 24" width="28" height="28">
        <path class="hand__fill" d="M9 2.5c-.9 0-1.6.7-1.6 1.6v8.3l-1.3-1.4c-.6-.7-1.7-.7-2.3-.1-.6.6-.6 1.5-.1 2.2l3.6 4.6c1.2 1.6 3 2.6 5 2.6h1.6c3 0 5.3-2.4 5.3-5.3V11c0-.9-.7-1.6-1.6-1.6s-1.6.7-1.6 1.6v-.6c0-.9-.7-1.6-1.6-1.6s-1.6.7-1.6 1.6V10c0-.9-.7-1.6-1.6-1.6s-1.6.7-1.6 1.6V4.1c0-.9-.7-1.6-1.6-1.6Z"/>
        <path class="hand__line" d="M10.6 10v3.6M13.8 10.4v3.2M17 11v3"/>
      </svg>
      <span class="hand__label"></span>`;
    document.body.appendChild(cur);
    document.documentElement.classList.add("has-hand");
    const label = cur.querySelector(".hand__label");
    let x = -100, y = -100, raf = 0;
    const paint = () => { raf = 0; cur.style.transform = `translate3d(${x - 10.5}px, ${y - 3}px, 0)`; };
    addEventListener("pointermove", (e) => { x = e.clientX; y = e.clientY; if (!raf) raf = requestAnimationFrame(paint); cur.classList.add("is-on"); }, { passive: true });
    addEventListener("pointerdown", () => cur.classList.add("is-down"));
    addEventListener("pointerup", () => cur.classList.remove("is-down"));
    document.addEventListener("mouseleave", () => cur.classList.remove("is-on"));
    document.addEventListener("pointerover", (e) => {
      const t = e.target.closest("a, button, [data-cursor], label, summary, select");
      cur.classList.toggle("is-link", !!t);
      cur.classList.toggle("is-text", !!e.target.closest("input, textarea"));
      const l = e.target.closest("[data-cursor]");
      label.textContent = l ? l.dataset.cursor : "";
      cur.classList.toggle("has-label", !!l);
    });
  }

  /* ----------------------------------------------------------- pixel flow */
  if (!fine || reduced) return;
  document.documentElement.classList.add("px");
  const CELL = 8;

  function attach(el) {
    if (el.__px) return;
    el.__px = true;
    el.classList.add("px-host");
    const toOrange = el.matches("[data-px='orange'], .nav__cta, .hero__more, .k-play, .play, .langs__nav button");
    const from = toOrange ? INK : ORANGE, to = toOrange ? ORANGE : INK;
    let cv = null, ctx = null, cells = [], t = 0, target = 0, last = 0, raf = 0, W = 0, H = 0;

    function setup(ox, oy) {
      const dpr = Math.min(2, devicePixelRatio || 1);
      W = el.clientWidth; H = el.clientHeight;
      if (!cv) { cv = document.createElement("canvas"); cv.className = "px-canvas"; el.prepend(cv); ctx = cv.getContext("2d"); }
      cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
      const far = Math.max(Math.hypot(ox, oy), Math.hypot(W - ox, oy), Math.hypot(ox, H - oy), Math.hypot(W - ox, H - oy)) || 1;
      cells = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const cx = c * CELL + CELL / 2, cy = r * CELL + CELL / 2;
        cells.push({ x: c * CELL, y: r * CELL, d: (Math.hypot(cx - ox, cy - oy) / far) * 0.55 + Math.random() * 0.15 });
      }
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      for (const k of cells) {
        const p = (t - k.d) / 0.3;
        if (p <= 0) continue;
        ctx.fillStyle = p < 0.6 ? from : to;
        ctx.fillRect(k.x, k.y, CELL, CELL);
      }
    }
    function tick(now) {
      const dt = Math.min(48, now - last); last = now;
      const speed = target ? 1 / 420 : 1 / 320;
      t = target ? Math.min(1.05, t + dt * speed) : Math.max(0, t - dt * speed);
      el.classList.toggle("px-on", t > 0.45);
      draw();
      if ((target && t < 1.05) || (!target && t > 0)) raf = requestAnimationFrame(tick);
      else { raf = 0; if (!target) ctx.clearRect(0, 0, W, H); }
    }
    function run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
    el.addEventListener("pointerenter", (e) => {
      const r = el.getBoundingClientRect();
      if (t === 0 || !cv) setup(e.clientX - r.left, e.clientY - r.top);
      target = 1; run();
    });
    el.addEventListener("pointerleave", () => { target = 0; run(); });
  }

  const SELECTORS = [
    // landing
    ".bx", ".nav__cell", ".nav__cta", ".hero__more", ".hero__try", ".langs__nav button", ".k-play", ".ledger__mk", ".use", ".outcome", ".hero__steps button",
    // counter
    ".ct-nav a", ".ct-icon", ".play", ".dock__chips button", ".vs-opts button", ".kh__sort button", ".filters button", ".sim button", ".toggle",
  ].join(",");
  const scan = (root = document) => root.querySelectorAll(SELECTORS).forEach(attach);
  scan();
  // the Counter re-renders its views, so pick up new elements as they appear
  new MutationObserver((muts) => { for (const m of muts) m.addedNodes.forEach((n) => { if (n.nodeType === 1) { if (n.matches(SELECTORS)) attach(n); scan(n); } }); })
    .observe(document.body, { childList: true, subtree: true });
})();
