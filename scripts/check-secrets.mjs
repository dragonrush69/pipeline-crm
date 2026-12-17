// S-10 / S-12: fails if the built site contains a secret key or the test sign-in password.
// Usage: node scripts/check-secrets.mjs out
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const dir = process.argv[2] ?? "out";
const files = (function walk(d) {
  return readdirSync(d).flatMap((n) => (statSync(path.join(d, n)).isDirectory() ? walk(path.join(d, n)) : [path.join(d, n)]));
})(dir).filter((f) => /\.(js|html|txt|json)$/.test(f));

const problems = [];
for (const f of files) {
  const text = readFileSync(f, "utf8");
  if (/sb_secret_[\w-]{10,}/.test(text)) problems.push(`${f}: a Supabase secret key`);
  if (text.includes("LocalTest-Only")) problems.push(`${f}: the local test password`);
  for (const m of text.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g)) {
    try {
      if (JSON.parse(Buffer.from(m[1], "base64url").toString()).role === "service_role") problems.push(`${f}: a service-role key`);
    } catch {}
  }
}
if (problems.length) {
  for (const p of problems) console.error(`::error::${p}`);
  process.exit(1);
}
console.log(`No secrets found in ${files.length} files.`);
