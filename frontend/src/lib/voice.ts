/**
 * Browser-only voice helpers for the prototype.
 * - speak(): reads text aloud with the device's Hindi voice (stands in for real TTS).
 * - chime(): the soft "saved" sound.
 * Real speech-to-text (Whisper) and recorded clips plug in later; see progress.md.
 */

export function speak(text: string, onEnd?: () => void) {
  try {
    const synth = window.speechSynthesis
    if (!synth) {
      onEnd?.()
      return () => {}
    }
    synth.cancel()
    const u = new SpeechSynthesisUtterance(text)
    const voices = synth.getVoices()
    const hindi = voices.find((v) => v.lang === 'hi-IN') ?? voices.find((v) => v.lang.startsWith('en-IN'))
    if (hindi) u.voice = hindi
    u.lang = hindi?.lang ?? 'hi-IN'
    u.rate = 0.95
    u.onend = () => onEnd?.()
    u.onerror = () => onEnd?.()
    synth.speak(u)
    return () => synth.cancel()
  } catch {
    onEnd?.()
    return () => {}
  }
}

export function stopSpeaking() {
  try {
    window.speechSynthesis?.cancel()
  } catch {
    /* ignore */
  }
}

let ctx: AudioContext | null = null
export function chime() {
  try {
    ctx ??= new AudioContext()
    const now = ctx.currentTime
    ;[880, 1320].forEach((freq, i) => {
      const o = ctx!.createOscillator()
      const g = ctx!.createGain()
      o.type = 'sine'
      o.frequency.value = freq
      g.gain.setValueAtTime(0, now + i * 0.12)
      g.gain.linearRampToValueAtTime(0.18, now + i * 0.12 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.6)
      o.connect(g).connect(ctx!.destination)
      o.start(now + i * 0.12)
      o.stop(now + i * 0.12 + 0.65)
    })
  } catch {
    /* audio may be blocked; saving still works */
  }
}

export function vibrate(ms = 20) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* ignore */
  }
}
