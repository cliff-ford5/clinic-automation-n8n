// Runs the Code nodes exactly as they appear in the built workflow files, with n8n's $ and $input stubbed,
// so a mistake in how scripts/build-workflows.mjs inlines code/ is caught here. Run: npm run build && npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = (file) => JSON.parse(readFileSync(new URL(`../workflows/${file}`, import.meta.url), "utf8"));
const codeOf = (wf, name) => wf.nodes.find((n) => n.name === name).parameters.jsCode;

/** Runs a Code node body: `nodes` answers $('Node name'), `input` is $input. */
function runCodeNode(jsCode, nodes, input = []) {
  const item = (json) => ({ json });
  const $ = (name) => {
    const items = (nodes[name] ?? []).map(item);
    return { first: () => items[0], all: () => items };
  };
  const $input = { all: () => input.map(item) };
  return new Function("$", "$input", jsCode)($, $input);
}

const settings = { clinicEmail: "clinic@example.com", ownerEmail: "owner@example.com", sheetUrl: "https://docs.google.com/spreadsheets/d/x/edit", hours: "Mon–Fri" };

test("New inquiry → Tidy inquiry node produces row, reply and alert", () => {
  const wf = workflow("lunti-new-inquiry.json");
  const out = runCodeNode(codeOf(wf, "Tidy inquiry"), {
    "Inquiry form": [{ name: "Sample Ana", email: "ANA@example.com", phone: "09170000001", service: "Fillings", preferredDay: "Saturday", message: "Hello", submittedAt: "x" }],
    Settings: [settings],
    "Read existing rows": [{ ID: "LUN-0003", Name: "x" }, {}],
  });
  assert.equal(out.length, 1);
  const { row, reply, alert } = out[0].json;
  assert.equal(row.ID, "LUN-0004");
  assert.equal(row.Status, "New");
  assert.equal(reply.to, "ana@example.com");
  assert.equal(alert.to, "clinic@example.com");
});

test("New inquiry → a real n8n 2.44 form submission (captured 2026-10-23) tidies correctly", () => {
  // Exactly what the Form Trigger output when the form was submitted in a local n8n 2.44.6.
  const captured = {
    name: "Sample Test",
    email: "sample.test@example.com",
    phone: "09170000009",
    service: "Fillings",
    preferredDay: "Saturday",
    message: "Testing the form",
    submittedAt: "2026-10-23T13:42:52.479+08:00",
    formMode: "production",
  };
  const wf = workflow("lunti-new-inquiry.json");
  const [{ json }] = runCodeNode(codeOf(wf, "Tidy inquiry"), { "Inquiry form": [captured], Settings: [settings], "Read existing rows": [{}] });
  assert.deepEqual(
    { ...json.row, Received: "x" },
    { ID: "LUN-0001", Received: "x", Name: "Sample Test", Email: "sample.test@example.com", Phone: "0917 000 0009", Service: "Fillings", "Preferred day": "Saturday", Message: "Testing the form", Status: "New" },
  );
});

test("New inquiry → empty sheet (Read existing rows outputs one empty item) starts at LUN-0001", () => {
  const wf = workflow("lunti-new-inquiry.json");
  const out = runCodeNode(codeOf(wf, "Tidy inquiry"), {
    "Inquiry form": [{ name: "Sample", email: "s@example.com", service: "Fillings", preferredDay: "Saturday", message: "Hi" }],
    Settings: [settings],
    "Read existing rows": [{}],
  });
  assert.equal(out[0].json.row.ID, "LUN-0001");
});

test("Daily summary → Build summary node: email on a busy day, nothing on a quiet one", () => {
  const wf = workflow("lunti-daily-summary.json");
  const code = codeOf(wf, "Build summary");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
  const busy = runCodeNode(code, { Settings: [settings] }, [
    { ID: "LUN-0001", Received: `${today} 09:00`, Name: "Sample A", Service: "Fillings", Status: "New" },
    { ID: "LUN-0002", Received: "2000-01-01 09:00", Name: "Old", Service: "Fillings", Status: "New" },
  ]);
  assert.equal(busy.length, 1);
  assert.equal(busy[0].json.subject, "Today: 1 inquiry (1 still new)");
  assert.equal(busy[0].json.to, "owner@example.com");
  const quiet = runCodeNode(code, { Settings: [settings] }, [{}]);
  assert.deepEqual(quiet, []);
});

test("Every node uses a node type and version available in n8n 2.44", () => {
  const AVAILABLE = {
    "n8n-nodes-base.formTrigger": [2.6],
    "n8n-nodes-base.set": [3.4],
    "n8n-nodes-base.googleSheets": [4.7],
    "n8n-nodes-base.code": [2],
    "n8n-nodes-base.gmail": [2.2],
    "n8n-nodes-base.scheduleTrigger": [1.2],
    "n8n-nodes-base.errorTrigger": [1],
  };
  for (const file of ["lunti-new-inquiry.json", "lunti-daily-summary.json", "lunti-error-alert.json"]) {
    for (const n of workflow(file).nodes) assert.ok(AVAILABLE[n.type]?.includes(n.typeVersion), `${file}: ${n.name} ${n.type}@${n.typeVersion}`);
  }
});

test("Workflows point failures at the error workflow", () => {
  const errorId = workflow("lunti-error-alert.json").id;
  for (const file of ["lunti-new-inquiry.json", "lunti-daily-summary.json"]) assert.equal(workflow(file).settings.errorWorkflow, errorId);
});
