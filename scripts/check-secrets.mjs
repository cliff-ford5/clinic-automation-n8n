// Fails if any exported workflow carries credentials or secrets (run before every commit).
// n8n workflow exports reference credentials by id and name only; this makes sure nothing more slipped in.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = new URL("../workflows/", import.meta.url);
const SUSPICIOUS = [
  /"(clientSecret|client_secret|accessToken|access_token|refreshToken|refresh_token|password|apiKey|api_key|privateKey|oauthTokenData)"\s*:/i,
  /\bya29\.[\w-]+/, // Google access tokens
  /\b1\/\/[\w-]{20,}/, // Google refresh tokens
  /GOCSPX-[\w-]+/, // Google client secrets
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /@(?!example\.com)[a-z0-9-]+\.(com|ph|net|org)\b/i, // a real email address (demo data uses example.com)
];

let problems = 0;
for (const file of readdirSync(DIR).filter((f) => f.endsWith(".json"))) {
  const text = readFileSync(join(DIR.pathname.replace(/^\/([A-Za-z]:)/, "$1"), file), "utf8");
  for (const pattern of SUSPICIOUS) {
    const match = pattern.exec(text);
    if (match) {
      problems++;
      console.log(`FAIL  ${file}: matches ${pattern} → "${match[0].slice(0, 40)}"`);
    }
  }
}
if (problems === 0) console.log("PASS  no credentials, tokens or real email addresses in workflows/");
process.exitCode = problems ? 1 : 0;
