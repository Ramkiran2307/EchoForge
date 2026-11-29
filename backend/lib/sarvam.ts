import { ApiError, requiredEnv } from "./errors.ts";

const STT_LANGUAGES = new Set([
  "unknown", "hi-IN", "en-IN", "bn-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN", "gu-IN",
  "as-IN", "ur-IN", "ne-IN", "kok-IN", "ks-IN", "sd-IN", "sa-IN", "sat-IN", "mni-IN", "brx-IN", "mai-IN", "doi-IN",
]);
const TTS_LANGUAGES = new Set(["hi-IN", "en-IN", "bn-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN", "gu-IN"]);
const SARVAM_URL = "https://api.sarvam.ai";

async function post(path: string, body: BodyInit, headers: Record<string, string> = {}) {
  const key = requiredEnv("SARVAM_API_KEY");
  let response: Response;
  try {
    response = await fetch(SARVAM_URL + path, {
      method: "POST", headers: { ...headers, "api-subscription-key": key },
      body, signal: AbortSignal.timeout(16000),
    });
    if (response.ok) return await response.json();
  } catch (error) {
    const timeout = error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name);
    throw new ApiError(timeout ? 504 : 502, timeout ? "speech_timeout" : "speech_unavailable", "Sarvam speech service is unavailable.");
  }
  if (response.status === 429) throw new ApiError(429, "speech_rate_limit", "Sarvam is rate limiting requests.");
  throw new ApiError(502, "speech_unavailable", "Sarvam returned a speech service error (" + response.status + ").");
}

export async function transcribe(blob: Blob, options: { language?: string; keyterms?: string[] } = {}) {
  const body = new FormData();
  body.set("file", blob, blob.type === "audio/webm" ? "utterance.webm" : "utterance.wav");
  body.set("model", "saaras:v4");
  body.set("mode", "codemix");
  body.set("language_code", options.language && STT_LANGUAGES.has(options.language) ? options.language : "unknown");
  const keyterms = [...new Set((options.keyterms ?? []).map((word) => word.trim()).filter((word) => word && word.length <= 64))].slice(0, 50);
  if (keyterms.length) body.set("keyterms", JSON.stringify(keyterms));
  const result = await post("/speech-to-text", body);
  if (typeof result?.transcript !== "string") throw new ApiError(502, "invalid_transcript", "Sarvam returned an invalid transcript.");
  const transcript = result.transcript.trim();
  if (!transcript) throw new ApiError(422, "no_speech", "No speech was detected.");
  return {
    transcript,
    language_code: typeof result.language_code === "string" ? result.language_code : null,
    // Sarvam gives no word-level confidence. Its language_probability is how sure it is of the LANGUAGE,
    // which is naturally low for Hinglish/Telugu-English mixing, so it must not gate understanding.
    confidence: null,
    request_id: typeof result.request_id === "string" ? result.request_id : null,
  };
}

export async function speak(text: string, options: { language?: string; speaker?: string } = {}) {
  const language_code = options.language ?? "hi-IN";
  if (!TTS_LANGUAGES.has(language_code)) throw new ApiError(400, "invalid_language", "Unsupported speech language.");
  const model = process.env.TTS_MODEL || "bulbul:v3";
  const speaker = options.speaker || process.env.TTS_SPEAKER || (model === "bulbul:v3" ? "priya" : undefined);
  const result = await post("/text-to-speech", JSON.stringify({
    text, language_code, model, speaker, pace: 1, output_audio_codec: "mp3", speech_sample_rate: 22050,
  }), { "Content-Type": "application/json" });

  const encoded = result?.audios?.[0];
  const audio = typeof encoded === "string" ? Buffer.from(encoded, "base64") : Buffer.alloc(0);
  if (audio.length < 4 || (audio.toString("ascii", 0, 3) !== "ID3" && !(audio[0] === 255 && (audio[1] & 224) === 224))) {
    throw new ApiError(502, "invalid_speech_audio", "Sarvam returned invalid MP3 audio.");
  }
  return audio;
}
