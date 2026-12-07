/**
 * turns a raw form submission into a clean sheet row, the patient's
 * reply and the clinic's alert. Pure (no n8n globals), so it's unit-tested in tests/; the build script wraps it
 * for n8n's Code node.
 */

const TIME_ZONE = "Asia/Manila";

/**
 * The form's fields: [field name, label]. n8n's Form Trigger (2.5+) keys answers by field name when one is set,
 * by label otherwise; both are accepted.
 */
const FIELD = {
  name: ["name", "Name"],
  email: ["email", "Email"],
  phone: ["phone", "Phone (optional)"],
  service: ["service", "Service"],
  day: ["preferredDay", "Preferred day"],
  message: ["message", "Message"],
};

const pick = (form, keys) => keys.map((k) => form[k]).find((v) => v !== undefined && v !== null);

const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

/** Philippine mobile numbers in one format, "0917 123 4567"; anything else is kept as typed (trimmed). */
function formatPhone(raw) {
  const text = clean(raw);
  const digits = text.replace(/\D/g, "");
  const local = digits.startsWith("63") && digits.length === 12 ? `0${digits.slice(2)}` : digits;
  if (/^09\d{9}$/.test(local)) return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
  return text;
}

/** "2026-10-24 10:12" in Manila time. */
function manilaTimestamp(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

/** Next reference after the highest existing one ("LUN-0007" → "LUN-0008"), so deleted rows never cause duplicates. */
function nextId(existingIds) {
  const highest = existingIds.reduce((max, id) => {
    const match = /^LUN-(\d+)$/.exec(clean(id));
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `LUN-${String(highest + 1).padStart(4, "0")}`;
}

/** Patient input goes into HTML emails: escape it. */
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

const PINE = "#2f5d50";

function emailLayout(bodyHtml) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1f2a27;max-width:560px">
<p style="font-family:Georgia,serif;font-size:20px;color:${PINE};margin:0 0 16px">Lunti Dental Studio</p>
${bodyHtml}
<p style="margin-top:28px;font-size:12px;color:#5b6662">Demo: Lunti Dental Studio is a fictional clinic, and this message was sent by a portfolio automation.</p>
</div>`;
}

/**
 * @param {Record<string, unknown>} form  the n8n Form Trigger's output
 * @param {string[]} existingIds          IDs already in the sheet
 * @param {Date} now
 * @param {{ clinicEmail: string, sheetUrl: string, hours: string }} settings
 */
function tidyInquiry(form, existingIds, now, settings) {
  const row = {
    ID: nextId(existingIds),
    Received: manilaTimestamp(now),
    Name: clean(pick(form, FIELD.name)),
    Email: clean(pick(form, FIELD.email)).toLowerCase(),
    Phone: formatPhone(pick(form, FIELD.phone)),
    Service: clean(pick(form, FIELD.service)),
    "Preferred day": clean(pick(form, FIELD.day)),
    Message: String(pick(form, FIELD.message) ?? "").trim(),
    Status: "New",
  };
  const firstName = row.Name.split(" ")[0] || "there";
  const message = escapeHtml(row.Message).replace(/\n/g, "<br>");

  const reply = {
    to: row.Email,
    subject: `We've received your inquiry (${row.ID})`,
    html: emailLayout(`<p>Hi ${escapeHtml(firstName)},</p>
<p>Thank you for contacting Lunti Dental Studio. We've received your inquiry about <strong>${escapeHtml(row.Service)}</strong> and will get back to you within clinic hours.</p>
<p>Your reference: <strong>${row.ID}</strong></p>
<p style="color:#5b6662">Clinic hours: ${escapeHtml(settings.hours)}</p>`),
  };

  const details = [
    ["Reference", row.ID],
    ["Received", row.Received],
    ["Name", row.Name],
    ["Email", row.Email],
    ["Phone", row.Phone || "—"],
    ["Service", row.Service],
    ["Preferred day", row["Preferred day"]],
  ]
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#5b6662">${k}</td><td style="padding:4px 0">${escapeHtml(v)}</td></tr>`)
    .join("");
  const alert = {
    to: settings.clinicEmail,
    subject: `New inquiry: ${row.Service} — ${row.Name} (${row.ID})`,
    html: emailLayout(`<p><strong>New inquiry</strong></p>
<table style="border-collapse:collapse">${details}</table>
<p style="margin-top:12px"><strong>Message</strong><br>${message || "—"}</p>
<p><a href="${escapeHtml(settings.sheetUrl)}" style="color:${PINE}">Open the inquiries sheet</a></p>`),
  };

  return { row, reply, alert };
}

module.exports = { tidyInquiry, formatPhone, manilaTimestamp, nextId, escapeHtml, FIELD };
