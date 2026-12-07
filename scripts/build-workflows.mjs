// Builds the importable n8n workflows in workflows/ from the tested code in code/.
// Edit code/*.js or this file, then: npm run build && npm test && npm run check:secrets.
// Node types and versions match n8n 2.44 (read from the installed n8n-nodes-base on 2026-10-23).
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const root = new URL("..", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

// n8n's Code node can't require() local files: inline the module source, minus its require/exports lines.
const strip = (src) =>
  src
    .split("\n")
    .filter((line) => !/^\s*(module\.exports|const .*= require\()/.test(line))
    .join("\n")
    .trim();
const TIDY_SRC = strip(read("code/tidy-inquiry.js"));
const SUMMARY_SRC = strip(read("code/daily-summary.js"));
const header = (file) => `// Generated from ${file} by scripts/build-workflows.mjs. Edit that file (it has tests), not this node.\n`;

/** Stable node ids, so rebuilding doesn't churn the files. */
const uuid = (seed) => {
  const h = createHash("sha1").update(seed).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const node = (workflow, name, type, typeVersion, position, parameters, extra = {}) => ({
  id: uuid(`${workflow}/${name}`),
  name,
  type,
  typeVersion,
  position,
  parameters,
  ...extra,
});
const connect = (pairs) =>
  pairs.reduce((acc, [from, to]) => {
    const targets = Array.isArray(to) ? to : [to];
    acc[from] = { main: [targets.map((t) => ({ node: t, type: "main", index: 0 }))] };
    return acc;
  }, {});

const ERROR_WORKFLOW_ID = "luntiErrorAlert0";
const SETTINGS = (workflow, position, fields) =>
  node(workflow, "Settings", "n8n-nodes-base.set", 3.4, position, {
    assignments: {
      assignments: fields.map(([name, value]) => ({ id: uuid(`${workflow}/settings/${name}`), name, value, type: "string" })),
    },
    options: {},
  }, { notes: "Fill in your own addresses and sheet URL after importing (docs/setup.md, step 5)." });

const CLINIC_EMAIL = ["clinicEmail", "clinic@example.com"];
const OWNER_EMAIL = ["ownerEmail", "owner@example.com"];
/** Copy the address while the Inquiries tab is open, so it ends in #gid=… (the tab's id). */
const SHEET_URL = ["sheetUrl", "https://docs.google.com/spreadsheets/d/PASTE_YOUR_SHEET_ID/edit#gid=0"];
const HOURS = ["hours", "Mon–Fri 9:00 AM – 6:00 PM, Sat 9:00 AM – 3:00 PM (sample hours)"];

// The tab is found by the link's gid (the "#gid=…" part), not by its name: a renamed tab, or a stray space in the
// name, then can't break the workflow (both happened in the first live test).
const SHEET = (workflow) => ({
  documentId: { __rl: true, mode: "url", value: "={{ $('Settings').first().json.sheetUrl }}" },
  sheetName: { __rl: true, mode: "url", value: "={{ $('Settings').first().json.sheetUrl }}" },
});

const gmail = (workflow, name, position, to, subject, html) =>
  node(workflow, name, "n8n-nodes-base.gmail", 2.2, position, {
    resource: "message",
    operation: "send",
    sendTo: to,
    subject,
    emailType: "html",
    message: html,
    options: { appendAttribution: false, senderName: "Lunti Dental Studio (demo)" },
  });

const COLUMNS = ["ID", "Received", "Name", "Email", "Phone", "Service", "Preferred day", "Message", "Status"];

// Lunti's colours on n8n's form (variables from the Form Trigger's default stylesheet).
const FORM_CSS = `:root {
  --font-family: Arial, Helvetica, sans-serif;
  --color-background: #faf7f2;
  --color-card-border: #dfe5e1;
  --color-card-shadow: rgba(47, 93, 80, 0.08);
  --color-header: #1f2a27;
  --color-header-subtext: #5b6662;
  --color-label: #1f2a27;
  --color-focus-border: #2f5d50;
  --color-submit-btn-bg: #2f5d50;
  --color-submit-btn-text: #ffffff;
  --color-required: #8a6a43;
  --color-link: #2f5d50;
  --border-radius-card: 20px;
  --border-radius-input: 12px;
}
textarea, input, select { font-family: var(--font-family); }`;

const SERVICES = ["Check-up & cleaning", "Fillings", "Braces & aligners", "Teeth whitening", "Dental implants", "Kids' dentistry", "Something else"];

// ---------- A. New inquiry (steps 1–6)
const INQ = "new-inquiry";
const newInquiry = {
  id: "luntiNewInquiry0",
  name: "Lunti — New inquiry",
  active: false,
  settings: { executionOrder: "v1", timezone: "Asia/Manila", errorWorkflow: ERROR_WORKFLOW_ID, saveManualExecutions: true },
  nodes: [
    node(INQ, "Inquiry form", "n8n-nodes-base.formTrigger", 2.6, [0, 0], {
      formTitle: "Lunti Dental Studio",
      formDescription:
        "Send us an inquiry. We reply within clinic hours. We use your details only to answer this inquiry. (Demo: a fictional clinic; please use made-up details.)",
      formFields: {
        values: [
          { fieldLabel: "Name", fieldName: "name", fieldType: "text", placeholder: "Your full name", requiredField: true },
          { fieldLabel: "Email", fieldName: "email", fieldType: "email", placeholder: "you@example.com", requiredField: true },
          { fieldLabel: "Phone (optional)", fieldName: "phone", fieldType: "text", placeholder: "0917 000 0000" },
          { fieldLabel: "Service", fieldName: "service", fieldType: "dropdown", requiredField: true, fieldOptions: { values: SERVICES.map((option) => ({ option })) } },
          { fieldLabel: "Preferred day", fieldName: "preferredDay", fieldType: "radio", requiredField: true, fieldOptions: { values: ["Weekday morning", "Weekday afternoon", "Saturday"].map((option) => ({ option })) } },
          { fieldLabel: "Message", fieldName: "message", fieldType: "textarea", placeholder: "How can we help?", requiredField: true },
          // Consent before collecting personal details (PH Data Privacy Act); the form can't be sent without it.
          {
            fieldLabel: "Consent",
            fieldName: "consent",
            fieldType: "checkbox",
            requiredField: true,
            fieldOptions: { values: [{ option: "I agree that Lunti Dental Studio may use these details to reply to my inquiry." }] },
          },
        ],
      },
      responseMode: "onReceived",
      options: {
        appendAttribution: false,
        buttonLabel: "Send inquiry",
        path: "lunti-inquiry",
        respondWithOptions: { values: { respondWith: "text", formSubmittedText: "Thank you! Check your email for your reference number. We reply within clinic hours." } },
        customCss: FORM_CSS,
      },
    }, {
      // The editor gives every webhook-based node an id; without it n8n registers no form URL when the workflow is published.
      webhookId: uuid(`${INQ}/Inquiry form/webhook`),
    }),
    SETTINGS(INQ, [220, 0], [CLINIC_EMAIL, SHEET_URL, HOURS]),
    node(INQ, "Read existing rows", "n8n-nodes-base.googleSheets", 4.7, [440, 0], { resource: "sheet", operation: "read", ...SHEET(INQ), filtersUI: {}, options: {} }, {
      alwaysOutputData: true,
      notes: "Only to find the highest reference number. Always outputs, so an empty sheet still works.",
    }),
    node(INQ, "Tidy inquiry", "n8n-nodes-base.code", 2, [660, 0], {
      mode: "runOnceForAllItems",
      language: "javaScript",
      jsCode: `${header("code/tidy-inquiry.js")}${TIDY_SRC}

// ---- n8n glue
const form = $('Inquiry form').first().json;
const settings = $('Settings').first().json;
const ids = $('Read existing rows').all().map((i) => i.json.ID).filter(Boolean);
return [{ json: tidyInquiry(form, ids, new Date(), settings) }];`,
    }),
    node(INQ, "Log to sheet", "n8n-nodes-base.googleSheets", 4.7, [880, 0], {
      resource: "sheet",
      operation: "append",
      ...SHEET(INQ),
      columns: {
        mappingMode: "defineBelow",
        value: Object.fromEntries(COLUMNS.map((c) => [c, `={{ $json.row[${JSON.stringify(c)}] }}`])),
        matchingColumns: [],
        schema: COLUMNS.map((c) => ({ id: c, displayName: c, required: false, defaultMatch: false, display: true, type: "string", canBeUsedToMatch: true })),
      },
      options: {},
    }),
    gmail(INQ, "Reply to patient", [1100, -100], "={{ $('Tidy inquiry').first().json.reply.to }}", "={{ $('Tidy inquiry').first().json.reply.subject }}", "={{ $('Tidy inquiry').first().json.reply.html }}"),
    gmail(INQ, "Alert the clinic", [1100, 100], "={{ $('Tidy inquiry').first().json.alert.to }}", "={{ $('Tidy inquiry').first().json.alert.subject }}", "={{ $('Tidy inquiry').first().json.alert.html }}"),
  ],
  connections: connect([
    ["Inquiry form", "Settings"],
    ["Settings", "Read existing rows"],
    ["Read existing rows", "Tidy inquiry"],
    ["Tidy inquiry", "Log to sheet"],
    ["Log to sheet", ["Reply to patient", "Alert the clinic"]],
  ]),
  pinData: {},
  tags: [],
};

// ---------- B. Daily summary (steps 7–9)
const SUM = "daily-summary";
const dailySummary = {
  id: "luntiDailySumm00",
  name: "Lunti — Daily summary",
  active: false,
  settings: { executionOrder: "v1", timezone: "Asia/Manila", errorWorkflow: ERROR_WORKFLOW_ID, saveManualExecutions: true },
  nodes: [
    node(SUM, "6 PM, Mon–Sat", "n8n-nodes-base.scheduleTrigger", 1.2, [0, 0], {
      rule: { interval: [{ field: "cronExpression", expression: "0 18 * * 1-6" }] },
    }),
    SETTINGS(SUM, [220, 0], [OWNER_EMAIL, SHEET_URL]),
    node(SUM, "Read all rows", "n8n-nodes-base.googleSheets", 4.7, [440, 0], { resource: "sheet", operation: "read", ...SHEET(SUM), filtersUI: {}, options: {} }, { alwaysOutputData: true }),
    node(SUM, "Build summary", "n8n-nodes-base.code", 2, [660, 0], {
      mode: "runOnceForAllItems",
      language: "javaScript",
      jsCode: `${header("code/tidy-inquiry.js + code/daily-summary.js")}${TIDY_SRC}

${SUMMARY_SRC}

// ---- n8n glue: no rows today → no output, so no email
const rows = $input.all().map((i) => i.json);
const summary = dailySummary(rows, new Date(), $('Settings').first().json);
return summary ? [{ json: summary }] : [];`,
    }),
    gmail(SUM, "Email the owner", [880, 0], "={{ $json.to }}", "={{ $json.subject }}", "={{ $json.html }}"),
  ],
  connections: connect([
    ["6 PM, Mon–Sat", "Settings"],
    ["Settings", "Read all rows"],
    ["Read all rows", "Build summary"],
    ["Build summary", "Email the owner"],
  ]),
  pinData: {},
  tags: [],
};

// ---------- Step 6: the error workflow both use
const ERR = "error-alert";
const errorAlert = {
  id: ERROR_WORKFLOW_ID,
  name: "Lunti — Error alert",
  active: false,
  settings: { executionOrder: "v1", timezone: "Asia/Manila" },
  nodes: [
    node(ERR, "When a Lunti workflow fails", "n8n-nodes-base.errorTrigger", 1, [0, 0], {}),
    SETTINGS(ERR, [220, 0], [OWNER_EMAIL]),
    gmail(
      ERR,
      "Email the owner",
      [440, 0],
      "={{ $('Settings').first().json.ownerEmail }}",
      "={{ 'Automation failed: ' + $('When a Lunti workflow fails').first().json.workflow.name }}",
      `=<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#1f2a27">
<p><strong>{{ $('When a Lunti workflow fails').first().json.workflow.name }}</strong> stopped at <strong>{{ $('When a Lunti workflow fails').first().json.execution.lastNodeExecuted }}</strong>.</p>
<p>Error: {{ $('When a Lunti workflow fails').first().json.execution.error.message }}</p>
<p><a href="{{ $('When a Lunti workflow fails').first().json.execution.url }}">Open the failed run in n8n</a></p>
<p style="color:#5b6662;font-size:13px">If it mentions Google sign-in, reconnect the Google credentials in n8n (demo logins expire every 7 days).</p>
</div>`,
    ),
  ],
  connections: connect([
    ["When a Lunti workflow fails", "Settings"],
    ["Settings", "Email the owner"],
  ]),
  pinData: {},
  tags: [],
};

mkdirSync(new URL("workflows/", root), { recursive: true });
for (const [file, wf] of [
  ["lunti-error-alert.json", errorAlert],
  ["lunti-new-inquiry.json", newInquiry],
  ["lunti-daily-summary.json", dailySummary],
]) {
  writeFileSync(new URL(`workflows/${file}`, root), `${JSON.stringify(wf, null, 2)}\n`);
  console.log(`built workflows/${file} (${wf.nodes.length} nodes)`);
}
