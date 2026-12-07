// Unit tests for the code that runs inside n8n's Code nodes. Run: npm test
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { tidyInquiry, formatPhone, manilaTimestamp, nextId, escapeHtml } = require("../code/tidy-inquiry.js");
const { dailySummary } = require("../code/daily-summary.js");

const settings = { clinicEmail: "clinic@example.com", ownerEmail: "owner@example.com", sheetUrl: "https://docs.google.com/spreadsheets/d/x", hours: "Mon–Fri 9–6" };
// 2026-10-24 02:12 UTC = 10:12 in Manila (UTC+8)
const NOW = new Date("2026-10-24T02:12:00Z");

const form = {
  Name: "  Sample   Ana Reyes ",
  Email: " Sample.Ana@Example.COM ",
  "Phone (optional)": "+63 917-123-4567",
  Service: "Braces & aligners",
  "Preferred day": "Saturday",
  Message: "Do you do <b>braces</b> for adults?\nThanks",
  submittedAt: "2026-10-24T10:12:00+08:00",
};

test("tidies the row: trimmed, lowercase email, PH phone format, Manila time, status New", () => {
  const { row } = tidyInquiry(form, [], NOW, settings);
  assert.deepEqual(row, {
    ID: "LUN-0001",
    Received: "2026-10-24 10:12",
    Name: "Sample Ana Reyes",
    Email: "sample.ana@example.com",
    Phone: "0917 123 4567",
    Service: "Braces & aligners",
    "Preferred day": "Saturday",
    Message: "Do you do <b>braces</b> for adults?\nThanks",
    Status: "New",
  });
});

test("accepts answers keyed by field name (n8n Form Trigger 2.5+) as well as by label", () => {
  const byName = { name: "Sample Ben", email: "BEN@example.com", phone: "09170000002", service: "Fillings", preferredDay: "Saturday", message: "Hi" };
  const { row } = tidyInquiry(byName, ["LUN-0001"], NOW, settings);
  assert.equal(row.ID, "LUN-0002");
  assert.equal(row.Email, "ben@example.com");
  assert.equal(row.Phone, "0917 000 0002");
  assert.equal(row["Preferred day"], "Saturday");
});

test("phone formats", () => {
  assert.equal(formatPhone("09171234567"), "0917 123 4567");
  assert.equal(formatPhone("639171234567"), "0917 123 4567");
  assert.equal(formatPhone("(0917) 123 4567"), "0917 123 4567");
  assert.equal(formatPhone(" 8123 4567 "), "8123 4567"); // landline: kept as typed
  assert.equal(formatPhone(undefined), "");
});

test("IDs continue after the highest existing one, ignoring blanks and junk", () => {
  assert.equal(nextId([]), "LUN-0001");
  assert.equal(nextId(["LUN-0001", "LUN-0007", "LUN-0003"]), "LUN-0008");
  assert.equal(nextId(["", undefined, "abc", "LUN-0002"]), "LUN-0003");
});

test("Manila timestamps cross midnight correctly", () => {
  assert.equal(manilaTimestamp(new Date("2026-10-24T16:30:00Z")), "2026-10-25 00:30");
});

test("reply and alert: names, service, reference; patient text is escaped", () => {
  const { reply, alert } = tidyInquiry(form, ["LUN-0006"], NOW, settings);
  assert.equal(reply.to, "sample.ana@example.com");
  assert.match(reply.subject, /LUN-0007/);
  assert.match(reply.html, /Hi Sample,/);
  assert.match(reply.html, /Braces &amp; aligners/);
  assert.equal(alert.to, "clinic@example.com");
  assert.equal(alert.subject, "New inquiry: Braces & aligners — Sample Ana Reyes (LUN-0007)");
  assert.match(alert.html, /&lt;b&gt;braces&lt;\/b&gt;/);
  assert.doesNotMatch(alert.html, /<b>braces/);
  assert.match(alert.html, /<br>Thanks/);
  assert.match(alert.html, /fictional clinic/);
});

test("escapeHtml", () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
});

const rows = [
  { ID: "LUN-0001", Received: "2026-10-23 17:00", Name: "Sample B", Service: "Fillings", Status: "Replied" },
  { ID: "LUN-0002", Received: "2026-10-24 09:00", Name: "Sample C", Service: "Whitening", Status: "New" },
  { ID: "LUN-0003", Received: "2026-10-24 11:30", Name: "Sample D", Service: "Kids' dentistry", Status: "Replied" },
  { ID: "LUN-0004", Received: "2026-10-24 15:45", Name: "Sample E", Service: "Braces & aligners", Status: "new" },
  { Received: "", Name: "" },
];

test("summary: only today's rows, counts the ones still new", () => {
  const s = dailySummary(rows, NOW, settings);
  assert.ok(s);
  assert.equal(s.count, 3);
  assert.equal(s.stillNew, 2);
  assert.equal(s.to, "owner@example.com");
  assert.equal(s.subject, "Today: 3 inquiries (2 still new)");
  assert.match(s.html, /LUN-0004/);
  assert.doesNotMatch(s.html, /LUN-0001/);
});

test("summary: nothing on a quiet day", () => {
  assert.equal(dailySummary(rows, new Date("2026-10-26T10:00:00Z"), settings), null);
  assert.equal(dailySummary([], NOW, settings), null);
});

test("summary: singular wording", () => {
  const s = dailySummary([{ ID: "LUN-0009", Received: "2026-10-24 08:00", Name: "Sample F", Service: "Fillings", Status: "Replied" }], NOW, settings);
  assert.equal(s?.subject, "Today: 1 inquiry");
});
