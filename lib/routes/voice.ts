import { randomUUID } from "node:crypto";
import { z } from "zod";
import { checkedAudio } from "../audio.ts";
import { ApiError } from "../errors.ts";
import { audioForm, endpoint, jsonBody } from "../http.ts";
import { understand } from "../llm.ts";
import { speak, transcribe } from "../sarvam.ts";
import { authorize, clipBucket, dbError, readLexicon } from "../supabase.ts";

export const stt = endpoint("POST", async (req) => {
  const scope = await authorize(req.headers.authorization);
  const input = await audioForm(req);
  const { clip, type, seconds } = checkedAudio(input.data, input.mime);
  const { settings, customers, items } = await readLexicon(scope);
  const aliases = items.flatMap(({ aliases }) => aliases);
  const keyterms = [...customers.map(({ name }) => name), ...items.map(({ aliases, name }) => aliases[0] ?? name), ...aliases];
  const detected = await transcribe(clip, { language: input.language ?? (settings.lang === "en-IN" ? "unknown" : settings.lang), keyterms });
  const id = randomUUID();
  const path = scope.shopId + "/" + id + (type === "audio/webm" ? ".webm" : ".wav");
  const storage = scope.db.storage.from(clipBucket);
  const upload = await storage.upload(path, input.data, { contentType: type, upsert: false });
  if (upload.error) dbError(upload.error);
  const record = await scope.db.rpc("kathai_record_clip", {
    p_shop: scope.shopId, p_id: id, p_path: path, p_seconds: seconds, p_transcript: detected.transcript,
    p_language: detected.language_code, p_request: detected.request_id,
  });
  if (record.error) {
    await storage.remove([path]);
    dbError(record.error);
  }
  return { data: { transcript: detected.transcript, language_code: detected.language_code, confidence: detected.confidence, clip_id: id } };
});

const parseInput = z.object({ text: z.string().trim().min(1).max(1500), sttConfidence: z.number().min(0).max(1).optional() });
export const interpret = endpoint("POST", async (req) => {
  const scope = await authorize(req.headers.authorization);
  const input = parseInput.parse(await jsonBody(req));
  const state = await readLexicon(scope);
  return { data: await understand(input.text, state, input.sttConfidence) };
});

const ttsInput = z.object({ text: z.string().trim().min(1).max(2500), language_code: z.string().max(12).optional() });
export const tts = endpoint("POST", async (req) => {
  await authorize(req.headers.authorization);
  const input = ttsInput.parse(await jsonBody(req));
  return { data: await speak(input.text, { language: input.language_code }), type: "audio/mpeg" };
});

export const clip = endpoint("GET", async (req, url) => {
  const { db, shopId } = await authorize(req.headers.authorization);
  const id = z.uuid().parse(url.pathname.split("/").filter(Boolean).at(-1));
  const { data, error } = await db.from("voice_clips").select("storage_path").eq("shop_id", shopId).eq("id", id).maybeSingle();
  if (error) dbError(error);
  if (!data) throw new ApiError(404, "clip_not_found", "Recording not found.");
  const signed = await db.storage.from(clipBucket).createSignedUrl(data.storage_path, 60);
  if (signed.error) dbError(signed.error);
  return { data: { url: signed.data.signedUrl, expires_in: 60 } };
});
