/**
 * today's rows → the owner's summary email, or nothing on a quiet day.
 * Pure (no n8n globals), unit-tested in tests/; the build script wraps it for n8n's Code node.
 */

const { manilaTimestamp, escapeHtml } = require("./tidy-inquiry.js");

/**
 * @param {Array<Record<string, unknown>>} rows  every row of the Inquiries tab
 * @param {Date} now
 * @param {{ ownerEmail: string, sheetUrl: string }} settings
 * @returns {null | { to: string, subject: string, html: string, count: number, stillNew: number }}
 */
function dailySummary(rows, now, settings) {
  const today = manilaTimestamp(now).slice(0, 10);
  const todays = rows.filter((r) => String(r.Received ?? "").startsWith(today) && r.ID);
  if (todays.length === 0) return null;

  const stillNew = todays.filter((r) => String(r.Status ?? "").trim().toLowerCase() === "new").length;
  const lines = todays
    .map(
      (r) =>
        `<tr><td style="padding:4px 12px 4px 0">${escapeHtml(r.ID)}</td><td style="padding:4px 12px 4px 0">${escapeHtml(r.Service)}</td><td style="padding:4px 12px 4px 0">${escapeHtml(r.Name)}</td><td style="padding:4px 0">${escapeHtml(r.Status)}</td></tr>`,
    )
    .join("");
  const n = todays.length;
  return {
    to: settings.ownerEmail,
    subject: `Today: ${n} ${n === 1 ? "inquiry" : "inquiries"}${stillNew ? ` (${stillNew} still new)` : ""}`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1f2a27;max-width:560px">
<p style="font-family:Georgia,serif;font-size:20px;color:#2f5d50;margin:0 0 16px">Lunti Dental Studio · ${today}</p>
<p><strong>Today: ${n} ${n === 1 ? "inquiry" : "inquiries"}</strong>${stillNew ? `, ${stillNew} still waiting for a reply` : ", all handled"}.</p>
<table style="border-collapse:collapse"><tr style="color:#5b6662"><td style="padding:4px 12px 4px 0">Ref</td><td style="padding:4px 12px 4px 0">Service</td><td style="padding:4px 12px 4px 0">Name</td><td>Status</td></tr>${lines}</table>
<p><a href="${escapeHtml(settings.sheetUrl)}" style="color:#2f5d50">Open the inquiries sheet</a></p>
<p style="margin-top:28px;font-size:12px;color:#5b6662">Demo: Lunti Dental Studio is a fictional clinic.</p>
</div>`,
    count: n,
    stillNew,
  };
}

module.exports = { dailySummary };
