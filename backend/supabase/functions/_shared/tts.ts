// Owner voice notes with Sarvam Bulbul (same voice as the Counter).
import type { Env } from "./types.ts";

export function noteLanguage(reply?: string, lang?: string) {
  if (reply === "telugu" || lang === "te-IN") return "te-IN";
  if (reply === "english") return "en-IN";
  return "hi-IN";
}

/** MP3 bytes, or null when Sarvam is not configured or fails (the text alert still goes out). */
export async function voiceNote(text: string, language: string, env: Env, fetcher: typeof fetch): Promise<Uint8Array | null> {
  const key = env("SARVAM_API_KEY");
  if (!key || !text.trim()) return null;
  try {
    const response = await fetcher("https://api.sarvam.ai/text-to-speech", {
      method: "POST", signal: AbortSignal.timeout(15000),
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text.slice(0, 1500), language_code: language, model: env("TTS_MODEL") || "bulbul:v3",
        speaker: env("TTS_SPEAKER") || "priya", pace: 1, output_audio_codec: "mp3", speech_sample_rate: 22050,
      }),
    });
    if (!response.ok) return null;
    const encoded = (await response.json())?.audios?.[0];
    if (typeof encoded !== "string") return null;
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.length > 3 ? bytes : null;
  } catch {
    return null;
  }
}
