const { cpSync, mkdirSync } = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "dist");
mkdirSync(output, { recursive: true });
for (const entry of ["index.html", "counter.html", "login.html", "assets"]) {
  cpSync(path.join(root, entry), path.join(output, entry), { recursive: true });
}

cpSync(path.join(root, "node_modules/@supabase/supabase-js/dist/umd/supabase.js"), path.join(output, "assets/js/vendor-supabase.js"));
