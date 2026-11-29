/* ==========================================================================
   KathAI core · voice
   - Listen: browser speech recognition with a live transcript, stops after
     N ms of silence. (Swap in Whisper via KathAI.voice.transcribe later.)
   - Record: every utterance is also recorded as an audio clip (evidence).
   - Speak: text-to-speech read-back in an Indian voice.
   - Clips: stored in IndexedDB so they survive reloads.
   ========================================================================== */
(function (K) {
  "use strict";

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const supported = { stt: !!SR, tts: "speechSynthesis" in window, rec: !!(navigator.mediaDevices && window.MediaRecorder) };

  /* ------------------------------------------------------------------------
     Clip store (IndexedDB)
     ------------------------------------------------------------------------ */
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      try {
        const r = indexedDB.open("kathai-audio", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("clips");
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      } catch (e) { rej(e); }
    });
    return dbp;
  }
  const clips = {
    async put(id, blob) { try { const d = await db(); await new Promise((res, rej) => { const tx = d.transaction("clips", "readwrite"); tx.objectStore("clips").put(blob, id); tx.oncomplete = res; tx.onerror = rej; }); return true; } catch (_) { return false; } },
    async get(id) { try { const d = await db(); return await new Promise((res) => { const r = d.transaction("clips").objectStore("clips").get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch (_) { return null; } },
    async remove(id) { try { const d = await db(); await new Promise((res, rej) => { const tx = d.transaction("clips", "readwrite"); tx.objectStore("clips").delete(id); tx.oncomplete = res; tx.onerror = rej; }); } catch (_) {} },
    async clear() { try { const d = await db(); await new Promise((res) => { const tx = d.transaction("clips", "readwrite"); tx.objectStore("clips").clear(); tx.oncomplete = res; }); } catch (_) {} },
  };

  /* ------------------------------------------------------------------------
     Recorder — one shared mic stream, one MediaRecorder per utterance
     ------------------------------------------------------------------------ */
  let stream = null;
  async function micStream() {
    if (stream && stream.active) return stream;
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    return stream;
  }
  function startRecording(s) {
    if (!supported.rec || !s) return null;
    const chunks = [];
    let mr;
    try {
      const webm = "audio/webm;codecs=opus";
      mr = MediaRecorder.isTypeSupported(webm) ? new MediaRecorder(s, { mimeType: webm }) : new MediaRecorder(s);
    } catch (_) { return null; }
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise((res) => { mr.onstop = () => res(chunks.length ? new Blob(chunks, { type: mr.mimeType || "audio/webm" }) : null); });
    mr.start();
    const t0 = performance.now();
    return { stop: async () => { if (mr.state !== "inactive") mr.stop(); const blob = await done; return { blob, secs: (performance.now() - t0) / 1000 }; } };
  }

  /* ------------------------------------------------------------------------
     Live analyser (for the waveform)
     ------------------------------------------------------------------------ */
  let actx = null;
  function analyser(s) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const src = actx.createMediaStreamSource(s);
      const an = actx.createAnalyser();
      an.fftSize = 64;
      src.connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      return { level() { an.getByteFrequencyData(buf); return buf; }, disconnect() { try { src.disconnect(); } catch (_) {} } };
    } catch (_) { return null; }
  }

  /* ------------------------------------------------------------------------
     Voice meter: is someone actually speaking? Measures loudness from the mic itself, so the
     mic stops on real silence even when the browser's captions stay quiet (Telugu) or invent
     words from a fan or TV. The noise floor adapts, so steady room noise does not count as speech.
     ------------------------------------------------------------------------ */
  function voiceMeter(s) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume().catch(() => {});
      const src = actx.createMediaStreamSource(s);
      const an = actx.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      const buf = new Float32Array(an.fftSize);
      let floor = null, peak = 0;
      return {
        /** loudest moment so far: anything above a whisper means there was sound worth transcribing */
        heardSound: () => peak >= 0.01,
        /** true while the level is clearly above the room's own noise */
        speaking() {
          an.getFloatTimeDomainData(buf);
          let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
          const rms = Math.sqrt(sum / buf.length);
          peak = Math.max(peak, rms);
          // start from a quiet floor, so someone talking the moment the mic opens is not learnt as "background"
          floor = floor == null ? Math.min(rms, 0.006) : rms < floor ? rms : floor + (rms - floor) * 0.005;   // drops fast, rises slowly
          return rms > Math.max(0.012, Math.min(floor * 3, 0.03));   // clearly loud sound always counts as speech
        },
        disconnect() { try { src.disconnect(); } catch (_) {} },
      };
    } catch (_) { return null; }
  }

  /* ------------------------------------------------------------------------
     Listen: resolves with { text, confidence, clip, secs, speech } or rejects
     Stops when nobody speaks for noSpeechMs (6 s), or silenceMs after the person stops, or at maxMs.
     ------------------------------------------------------------------------ */
  let active = null;
  function listen(opts = {}) {
    const { lang = "en-IN", silenceMs = 3000, maxMs = 15000, noSpeechMs = 6000, onInterim = () => {}, onLevel = null, record = true, recordOnly = false } = opts;
    if (active) active.abort();
    return new Promise(async (resolve, reject) => {
      let s = null, rec = null, an = null, raf = 0;
      try { s = await micStream(); } catch (e) { return reject(Object.assign(new Error("mic"), { code: "mic" })); }
      if (record) rec = startRecording(s);
      if (onLevel) { an = analyser(s); const loop = () => { if (an) onLevel(an.level()); raf = requestAnimationFrame(loop); }; loop(); }

      // one silence watcher for both paths: loudness (meter) or recognised words mark "speaking"
      const meter = voiceMeter(s), t0 = performance.now();
      let lastVoice = 0, speech = false, onStop = () => {};
      const markVoice = () => { lastVoice = performance.now(); speech = true; };
      const watch = setInterval(() => {
        const now = performance.now();
        if (meter && meter.speaking()) markVoice();
        if (now - t0 >= maxMs || (!speech && now - t0 >= noSpeechMs) || (speech && now - lastVoice >= silenceMs)) onStop();
      }, 100);
      const cleanup = () => { clearInterval(watch); cancelAnimationFrame(raf); an && an.disconnect(); meter && meter.disconnect(); };

      if (!SR || recordOnly) {
        // no recogniser: record only (offline / unsupported); the recording is transcribed later
        let stopped = false;
        const stopAll = async () => { if (stopped) return; stopped = true; cleanup(); const r = rec ? await rec.stop() : {}; active = null; resolve({ text: "", confidence: 0, clip: r.blob || null, secs: r.secs || 0, noStt: true, speech: speech || !meter || meter.heardSound() }); };
        onStop = stopAll;
        active = { stop: stopAll, abort: stopAll };
        return;
      }

      const r = new SR();
      r.lang = lang; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
      let finalText = "", confs = [], ended = false;
      r.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) { finalText += res[0].transcript + " "; if (res[0].confidence) confs.push(res[0].confidence); }
          else interim += res[0].transcript;
        }
        markVoice();
        onInterim((finalText + interim).trim(), !interim);
      };
      const finish = async (err) => {
        if (ended) return; ended = true;
        cleanup();
        const rr = rec ? await rec.stop() : {};
        active = null;
        if (err && err !== "no-speech" && err !== "aborted") return reject(Object.assign(new Error(err), { code: err, clip: rr.blob || null, speech: speech || !meter || meter.heardSound() }));
        const conf = confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : (finalText ? 0.8 : 0);
        resolve({ text: finalText.trim(), confidence: conf, clip: rr.blob || null, secs: rr.secs || 0, speech: speech || Boolean(finalText.trim()) || !meter || meter.heardSound() });
      };
      r.onerror = (e) => finish(e.error);
      // Chrome ends recognition by itself after a pause; keep listening until our own watcher decides
      r.onend = () => { if (ended) return; const now = performance.now(); const done = now - t0 >= maxMs || (!speech && now - t0 >= noSpeechMs) || (speech && now - lastVoice >= silenceMs); if (done) finish(); else { try { r.start(); } catch (_) { finish(); } } };
      onStop = () => { if (ended) return; r.onend = () => finish(); try { r.stop(); } catch (_) { finish(); } };
      active = { stop: () => onStop(), abort: () => { r.onend = () => finish(); try { r.abort(); } catch (_) {} } };
      try { r.start(); } catch (e) { finish("start"); }
    });
  }
  const stop = () => active && active.stop();
  const abort = () => active && active.abort();

  /* ------------------------------------------------------------------------
     Speak
     ------------------------------------------------------------------------ */
  let voices = [];
  function loadVoices() { voices = supported.tts ? speechSynthesis.getVoices() : []; }
  if (supported.tts) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  function pickVoice(text) {
    const deva = /[ऀ-ॿ]/.test(text);
    const telugu = /[ఀ-౿]/.test(text);
    const pref = telugu ? ["te-IN"] : deva ? ["hi-IN"] : ["en-IN", "hi-IN"];
    for (const p of pref) {
      const v = voices.find((x) => x.lang === p && /google/i.test(x.name)) || voices.find((x) => x.lang === p) || voices.find((x) => x.lang.replace("_", "-").startsWith(p.slice(0, 2)) && (p.startsWith("hi") || p.startsWith("te")));
      if (v) return v;
    }
    return null;
  }
  function speak(text, opts = {}) {
    return new Promise((res) => {
      if (!supported.tts || opts.mute) return res();
      speechSynthesis.cancel();
      const telugu = /[ఀ-౿]/.test(text);
      const spokenText = telugu
        ? String(text).replace(/(\d),(\d)/g, "$1$2").replace(/₹\s?([\d.]+)/g, "$1 రూపాయలు")
        : String(text).replace(/₹/g, opts.english ? "rupees " : "rupaye ").replace(/(\d),(\d)/g, "$1$2");
      const v = pickVoice(text);
      // Most Windows PCs and Chrome have no Telugu voice. Without one, the browser reads Telugu
      // letters with an English voice (silence or garbage), so stay quiet and say why, once.
      // Signed-in shops hear Telugu from Sarvam instead (counter.js plays that before reaching here).
      if (telugu && !v) {
        if (!speak.warned) { speak.warned = true; window.dispatchEvent(new CustomEvent("kathai:no-voice", { detail: { lang: "te-IN" } })); }
        return res();
      }
      const u = new SpeechSynthesisUtterance(spokenText);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-IN";
      u.rate = opts.rate || 0.95;
      let done = false;
      const end = () => { if (!done) { done = true; res(); } };
      u.onend = end; u.onerror = end;
      setTimeout(end, Math.min(20000, 1500 + text.length * 90));
      speechSynthesis.speak(u);
    });
  }
  let audio = null, stopAudio = null;
  function play(src, rate = 1) {
    hush();
    return new Promise((resolve) => {
      const player = new Audio(src);
      audio = player; player.playbackRate = rate;
      const done = (ok) => {
        if (audio === player) { audio = null; stopAudio = null; }
        player.onended = null; player.onerror = null; resolve(ok);
      };
      stopAudio = () => { player.pause(); done(true); };
      player.onended = () => done(true); player.onerror = () => done(false);
      player.play().catch(() => done(false));
    });
  }
  const hush = () => { stopAudio?.(); if (supported.tts) speechSynthesis.cancel(); };

  /* ------------------------------------------------------------------------
     Chime (soft, two notes)
     ------------------------------------------------------------------------ */
  let cctx = null;
  function chime(kind = "ok") {
    try {
      cctx = cctx || new (window.AudioContext || window.webkitAudioContext)();
      const t = cctx.currentTime;
      const notes = kind === "ok" ? [[1318.5, 0], [1760, 0.09]] : kind === "ask" ? [[880, 0]] : [[440, 0], [330, 0.12]];
      notes.forEach(([f, d]) => {
        const o = cctx.createOscillator(), g = cctx.createGain();
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0, t + d);
        g.gain.linearRampToValueAtTime(0.08, t + d + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.6);
        o.connect(g).connect(cctx.destination);
        o.start(t + d); o.stop(t + d + 0.65);
      });
    } catch (_) {}
  }

  /** Play a stored clip, or read the entry text aloud if there is no recording. */
  async function replay(clipId, fallbackText) {
    if (clipId) {
      const blob = await clips.get(clipId);
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = new Audio(url);
        await new Promise((res) => { a.onended = res; a.onerror = res; a.play().catch(res); });
        URL.revokeObjectURL(url);
        return "clip";
      }
    }
    if (fallbackText) { await speak(fallbackText); return "tts"; }
    return null;
  }

  K.voice = { supported, listen, stop, abort, speak, hush, chime, clips, replay, play };
})(window.KathAI = window.KathAI || {});
