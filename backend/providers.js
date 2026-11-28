const SARVAM_URL = "https://api.sarvam.ai";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";

class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function providerKey(name, provider) {
  const key = process.env[name]?.trim();
  if (!key) throw new ApiError(503, "provider_not_configured", provider + " is not configured on this server.");
  return key;
}

async function providerJson(provider, url, options) {
  try {
    const response = await fetch(url, { ...options, method: "POST", signal: AbortSignal.timeout(25000) });
    if (response.status === 429) throw new ApiError(429, "provider_rate_limit", provider + " is rate limiting requests.");
    if (!response.ok) throw new ApiError(502, "provider_failure", provider + " rejected the request (" + response.status + ").");
    return await response.json();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      throw new ApiError(504, "provider_timeout", provider + " took too long to respond.");
    }
    throw new ApiError(502, "provider_failure", provider + " could not return a usable response.");
  }
}

async function transcribe(audio, mime, extension, languageCode) {
  const body = new FormData();
  body.set("file", new Blob([audio], { type: mime }), "utterance." + extension);
  body.set("model", "saaras:v4");
  body.set("mode", "codemix");
  body.set("language_code", languageCode);
  const result = await providerJson("Sarvam STT", SARVAM_URL + "/speech-to-text", {
    headers: { "api-subscription-key": providerKey("SARVAM_API_KEY", "Sarvam STT") },
    body,
  });
  if (typeof result?.transcript !== "string") {
    throw new ApiError(502, "invalid_transcript", "Sarvam did not return a transcript.");
  }
  const transcript = result.transcript.trim();
  if (!transcript) throw new ApiError(422, "no_speech", "No speech was detected in the recording.");
  return { transcript, languageCode: result.language_code ?? null };
}

async function generateIntent(instructions, input, schema) {
  const key = providerKey("GEMINI_API_KEY", "Gemini");
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
  const url = GEMINI_URL + "/" + encodeURIComponent(model) + ":generateContent";
  const result = await providerJson("Gemini", url, {
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: instructions }] },
      contents: [{ role: "user", parts: [{ text: JSON.stringify(input) }] }],
      generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema },
    }),
  });
  const candidate = result?.candidates?.[0];
  try {
    if (candidate?.finishReason !== "STOP") throw new Error("Incomplete response");
    const output = candidate.content.parts.filter((part) => !part.thought).map((part) => part.text).join("");
    return JSON.parse(output);
  } catch {
    throw new ApiError(502, "invalid_interpretation", "Gemini did not return a complete command.");
  }
}

async function speak(text, languageCode) {
  const result = await providerJson("Sarvam TTS", SARVAM_URL + "/text-to-speech", {
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": providerKey("SARVAM_API_KEY", "Sarvam TTS"),
    },
    body: JSON.stringify({ text, language_code: languageCode, model: "bulbul:v4-flash", output_audio_codec: "wav" }),
  });
  const encoded = result?.audios?.[0];
  const audio = typeof encoded === "string" ? Buffer.from(encoded, "base64") : Buffer.alloc(0);
  if (audio.length < 44 || audio.toString("ascii", 0, 4) !== "RIFF" || audio.toString("ascii", 8, 12) !== "WAVE") {
    throw new ApiError(502, "invalid_speech_audio", "Sarvam did not return a WAV recording.");
  }
  return audio;
}

module.exports = { ApiError, transcribe, generateIntent, speak };
