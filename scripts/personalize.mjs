// Makes ready-to-import copies of workflows/*.json with your own details filled in, in .local/workflows/ (gitignored).
//
// Usage: node scripts/personalize.mjs --email you@gmail.com --sheet <sheet URL> --sheets-cred <id> --gmail-cred <id>
//   --email        clinic, owner and error alerts all go here (for the demo, your demo Gmail)
//   --sheet        the "Lunti — Inquiries" spreadsheet URL
//   --sheets-cred  id of your "Google Sheets OAuth2 API" credential in n8n
//   --gmail-cred   id of your "Gmail OAuth2" credential in n8n
// Credential ids are shown in n8n (open the credential; the id is in the URL). Then import:
//   n8n import:workflow --separate --input=.local/workflows --userId=<your n8n user id>
// or in the editor: Create → Workflow → ⋯ → Import from file.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, value, i, all) => (value.startsWith("--") ? [...pairs, [value.slice(2), all[i + 1]]] : pairs), []),
);
for (const key of ["email", "sheet", "sheets-cred", "gmail-cred"]) {
  if (!args[key]) {
    console.error(`Missing --${key}. See the usage at the top of scripts/personalize.mjs.`);
    process.exit(1);
  }
}
if (!/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+/.test(args.sheet)) {
  console.error("--sheet must be a Google Sheets URL (https://docs.google.com/spreadsheets/d/...)");
  process.exit(1);
}

// The workflows find the tab by the link's gid, so keep it: ".../edit?gid=123#gid=123" → ".../edit#gid=123".
const gid = /[?#&]gid=(\d+)/.exec(args.sheet)?.[1];
if (!gid) {
  console.error("--sheet must include the tab's gid: copy the address while the Inquiries tab is open (it ends in #gid=…)");
  process.exit(1);
}
const sheetUrl = `${args.sheet.replace(/[?#].*$/, "")}#gid=${gid}`;
const VALUES = { clinicEmail: args.email, ownerEmail: args.email, sheetUrl };
const CREDENTIALS = {
  "n8n-nodes-base.googleSheets": { googleSheetsOAuth2Api: { id: args["sheets-cred"], name: "Google Sheets" } },
  "n8n-nodes-base.gmail": { gmailOAuth2: { id: args["gmail-cred"], name: "Gmail" } },
};

const src = new URL("../workflows/", import.meta.url);
const out = new URL("../.local/workflows/", import.meta.url);
mkdirSync(out, { recursive: true });
for (const file of readdirSync(src).filter((f) => f.endsWith(".json"))) {
  const wf = JSON.parse(readFileSync(new URL(file, src), "utf8"));
  for (const node of wf.nodes) {
    if (node.name === "Settings") {
      for (const a of node.parameters.assignments.assignments) if (a.name in VALUES) a.value = VALUES[a.name];
    }
    if (CREDENTIALS[node.type]) node.credentials = CREDENTIALS[node.type];
  }
  writeFileSync(new URL(file, out), `${JSON.stringify(wf, null, 2)}\n`);
  console.log(`.local/workflows/${file}`);
}
