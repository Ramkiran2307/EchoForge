import type { IncomingMessage, ServerResponse } from "node:http";
import busboy from "busboy";
import { ZodError } from "zod";
import { MAX_AUDIO_BYTES } from "./audio.ts";
import { ApiError } from "./errors.ts";

type ResponseData = { data: unknown; status?: number; type?: string };
type Handler = (req: IncomingMessage, url: URL) => Promise<ResponseData> | ResponseData;

export function endpoint(methods: string | string[], handler: Handler) {
  const allowed = typeof methods === "string" ? [methods] : methods;
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      if (!allowed.includes(req.method ?? "")) {
        res.setHeader("Allow", allowed.join(", "));
        throw new ApiError(405, "method_not_allowed", "Use " + allowed.join(" or ") + " for this endpoint.");
      }
      const result = await handler(req, new URL(req.url ?? "/", "http://localhost"));
      const type = result.type ?? "application/json; charset=utf-8";
      res.writeHead(result.status ?? 200, { "Content-Type": type });
      res.end(Buffer.isBuffer(result.data) ? result.data : JSON.stringify(result.data));
    } catch (error) {
      req.resume();
      const problem = error instanceof ApiError ? error : error instanceof ZodError
        ? new ApiError(400, "invalid_input", error.issues.map((issue) => [issue.path.join("."), issue.message].filter(Boolean).join(" - ")).join("; "))
        : new ApiError(500, "internal_error", "The request could not be completed.");
      if (problem.status === 500) console.error("KathAI API error", error instanceof Error ? error.name : "unknown");
      if (problem.status === 429) res.setHeader("Retry-After", "60");
      res.writeHead(problem.status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: { code: problem.code, message: problem.message } }));
    }
  };
}

export async function rawJsonBody(req: IncomingMessage) {
  if (req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "unsupported_media_type", "Send an application/json request.");
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 65536) throw new ApiError(413, "body_too_large", "The request exceeds 64 KB.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function jsonBody(req: IncomingMessage) {
  return parseJson(await rawJsonBody(req));
}

export function parseJson(body: Buffer) {
  try {
    return JSON.parse(body.toString("utf8")) as unknown;
  } catch {
    throw new ApiError(400, "invalid_json", "Send a valid JSON object.");
  }
}

export function audioForm(req: IncomingMessage) {
  if (!req.headers["content-type"]?.toLowerCase().startsWith("multipart/form-data;")) {
    throw new ApiError(415, "unsupported_media_type", "Send a multipart form with an audio file.");
  }
  if (Number(req.headers["content-length"]) > MAX_AUDIO_BYTES + 16384) {
    throw new ApiError(413, "audio_too_large", "Audio must be no more than 2 MB.");
  }
  return new Promise<{ data: Buffer; mime: string; language?: string }>((resolve, reject) => {
    let parser;
    try {
      parser = busboy({ headers: req.headers, limits: { files: 1, fileSize: MAX_AUDIO_BYTES + 1, fields: 1, fieldSize: 32, parts: 3 } });
    } catch {
      reject(new ApiError(400, "invalid_form", "The audio form is invalid."));
      return;
    }
    const chunks: Buffer[] = [];
    let mime = "", language: string | undefined, size = 0, capped = false, invalid = false;
    parser.on("file", (name, file, info) => {
      if (name !== "audio") { invalid = true; file.resume(); return; }
      mime = info.mimeType;
      file.on("data", (chunk: Buffer) => { chunks.push(chunk); size += chunk.length; });
      file.on("limit", () => { capped = true; });
      file.on("error", () => { invalid = true; });
    });
    parser.on("field", (name, value, info) => {
      if (name !== "language" || info.valueTruncated) invalid = true;
      else language = value;
    });
    for (const event of ["filesLimit", "fieldsLimit", "partsLimit"]) parser.on(event, () => { invalid = true; });
    parser.on("error", () => reject(new ApiError(400, "invalid_form", "The audio form is invalid.")));
    req.on("aborted", () => reject(new ApiError(400, "upload_aborted", "The audio upload was interrupted.")));
    parser.on("close", () => {
      if (capped || size > MAX_AUDIO_BYTES) reject(new ApiError(413, "audio_too_large", "Audio must be no more than 2 MB."));
      else if (invalid || !mime || !size) reject(new ApiError(400, "invalid_form", "Provide one non-empty audio file."));
      else resolve({ data: Buffer.concat(chunks), mime, language });
    });
    req.pipe(parser);
  });
}
