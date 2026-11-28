// KathAI local development server.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stt, interpret, tts, clip } from "./lib/routes/voice.ts";
import { entries } from "./lib/routes/entries.ts";
import { calls, outbox } from "./lib/routes/outreach.ts";
import { state, summary, passport, shop, sessionConfig } from "./lib/routes/shop.ts";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(ROOT, ".env.local");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const PORT = Number(process.env.PORT ?? 5173);
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp",
  ".ico": "image/x-icon", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".webm": "audio/webm",
};
const routes = new Map(Object.entries({
  "/api/stt": stt, "/api/understand": interpret, "/api/tts": tts, "/api/entries": entries,
  "/api/calls/run": calls, "/api/outbox": outbox, "/api/state": state, "/api/summary": summary,
  "/api/passport": passport, "/api/shop": shop, "/api/session-config": sessionConfig,
}));

http.createServer((req, res) => {
  let route;
  try {
    route = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    res.writeHead(400);
    return res.end("Invalid request URL");
  }
  const handler = routes.get(route) ?? routes.get(route.replace(/\/$/, ""));
  if (handler) return handler(req, res);
  if (/^\/api\/clips\/[^/]+\/?$/.test(route)) return clip(req, res);

  if (!["GET", "HEAD"].includes(req.method)) {
    res.writeHead(405, { Allow: "GET, HEAD" });
    return res.end();
  }
  if (route.endsWith("/")) route += "index.html";
  if (["/counter", "/login"].includes(route)) route += ".html";
  const file = route === "/assets/js/vendor-supabase.js"
    ? path.join(ROOT, "node_modules/@supabase/supabase-js/dist/umd/supabase.js")
    : path.resolve(ROOT, "." + route);
  const relative = path.relative(ROOT, file);
  const parts = relative.split(path.sep);
  const publicAsset = route === "/assets/js/vendor-supabase.js" || (["assets", "_unused-new-design"].includes(parts[0]) &&
    parts.length > 1 && parts.every((part) => part && !part.startsWith(".") && !part.includes(":")));
  if (!publicAsset && !["index.html", "counter.html", "login.html"].includes(relative)) {
    res.writeHead(404);
    return res.end("Not found");
  }
  fs.readFile(file, (error, data) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      return res.end("Not found");
    }
    res.writeHead(200, {
      "Content-Type": TYPES[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    res.end(req.method === "HEAD" ? undefined : data);
  });
}).listen(PORT, "127.0.0.1", function () {
  console.log("KathAI running at http://127.0.0.1:" + this.address().port);
});
