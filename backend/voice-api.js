const { timingSafeEqual } = require("node:crypto");
const { ApiError, transcribe, speak } = require("./providers");
const { interpret, isObject } = require("./interpret");

const AUDIO_TYPES = new Map([
  ["audio/webm", "webm"], ["audio/wav", "wav"], ["audio/x-wav", "wav"],
  ["audio/mpeg", "mp3"], ["audio/mp4", "m4a"], ["audio/ogg", "ogg"],
]);
const TTS_LANGUAGES = ["bn", "en", "gu", "hi", "kn", "ml", "mr", "od", "pa", "ta", "te"].map((lang) => lang + "-IN");
const STT_LANGUAGES = [
  ...TTS_LANGUAGES, "unknown",
  ...["as", "ur", "ne", "kok", "ks", "sd", "sa", "sat", "mni", "brx", "mai", "doi"].map((lang) => lang + "-IN"),
];

function authorize(req, requireToken) {
  const token = process.env.KATHAI_API_TOKEN?.trim();
  if (!token && requireToken) throw new ApiError(503, "api_not_configured", "Voice API access is not configured on this deployment.");
  if (!token) return;
  const expected = Buffer.from("Bearer " + token);
  const provided = Buffer.from(req.headers.authorization ?? "");
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    throw new ApiError(401, "unauthorized", "A valid voice API bearer token is required.");
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function contentType(req) {
  return req.headers["content-type"]?.split(";")[0].trim().toLowerCase();
}

async function readBytes(req, maxBytes) {
  if (Number(req.headers["content-length"]) > maxBytes) {
    throw new ApiError(413, "body_too_large", "Request body exceeds the allowed size.");
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw new ApiError(413, "body_too_large", "Request body exceeds the allowed size.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, bytes);
}

async function readJson(req) {
  if (contentType(req) !== "application/json") {
    throw new ApiError(415, "unsupported_media_type", "Send an application/json request.");
  }
  const bytes = await readBytes(req, 384 * 1024);
  let body;
  try {
    body = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new ApiError(400, "invalid_json", "Send a valid JSON object.");
  }
  if (!isObject(body)) throw new ApiError(400, "invalid_json", "Send a valid JSON object.");
  return body;
}

function voiceHandler(action, { requireToken = false } = {}) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        throw new ApiError(405, "method_not_allowed", "Use POST for this endpoint.");
      }
      if (req.headers["sec-fetch-site"] === "cross-site") throw new ApiError(403, "forbidden", "Cross-site voice requests are blocked.");
      authorize(req, requireToken);

      if (action === "transcribe") {
        const mime = contentType(req);
        const extension = AUDIO_TYPES.get(mime);
        if (!extension) throw new ApiError(415, "unsupported_audio_type", "Send raw WebM, WAV, MP3, M4A or Ogg audio.");
        const language = new URL(req.url, "http://localhost").searchParams.get("languageCode") ?? "unknown";
        if (!STT_LANGUAGES.includes(language)) throw new ApiError(400, "invalid_language", "Unsupported transcription language.");
        const audio = await readBytes(req, 2 * 1024 * 1024);
        if (!audio.length) throw new ApiError(400, "empty_audio", "Send a non-empty audio recording.");
        return sendJson(res, 200, await transcribe(audio, mime, extension, language));
      }

      const body = await readJson(req);
      if (action === "interpret") return sendJson(res, 200, await interpret(body));

      const text = typeof body.text === "string" ? body.text.trim() : "";
      if (!text || text.length > 500) throw new ApiError(400, "invalid_text", "text must contain 1 to 500 characters.");
      const language = body.languageCode ?? "hi-IN";
      if (!TTS_LANGUAGES.includes(language)) throw new ApiError(400, "invalid_language", "Unsupported speech language.");
      const wav = await speak(text, language);
      res.writeHead(200, { "Content-Type": "audio/wav", "Content-Length": wav.length });
      return res.end(wav);
    } catch (error) {
      req.resume();
      if (error instanceof ApiError) return sendJson(res, error.status, { error: { code: error.code, message: error.message } });
      console.error("KathAI voice request failed", action, error.name);
      return sendJson(res, 500, { error: { code: "internal_error", message: "The voice endpoint could not process the request." } });
    }
  };
}

module.exports = { voiceHandler };
