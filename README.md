# Clinic inquiry automation (n8n)

An automation for small clinics, built with n8n, for **Lunti Dental Studio**, a fictional clinic I use for demos (website: https://lunti-dental.vercel.app).

**The problem:** clinics lose patients when inquiries sit unanswered. **The fix:** every inquiry gets an instant reply, the clinic gets an alert, and the owner gets a daily summary, without anyone checking a spreadsheet.

## What it does

| Workflow | What happens |
| --- | --- |
| **New inquiry** (`workflows/lunti-new-inquiry.json`) | Web form → cleaned-up row in Google Sheets (ID, tidy phone and name, status "New") → instant reply email to the patient → alert email to the clinic |
| **Daily summary** (`workflows/lunti-daily-summary.json`) | Every day at 6 PM: today's inquiries in one email to the owner, or nothing on a quiet day |
| **Error alert** (`workflows/lunti-error-alert.json`) | If any workflow fails, the owner gets an email with what broke |

The write-up with results is in `docs/case-study.md`. To run it yourself (about 20 minutes, free: n8n on your PC plus your own Google account), follow `docs/setup.md`.

## How it's built

- The logic inside the n8n Code nodes lives in `code/` as plain JavaScript **with unit tests**, instead of being edited inside n8n.
- `scripts/build-workflows.mjs` assembles the importable workflow files from that tested code.
- `scripts/check-secrets.mjs` fails if an exported workflow carries credentials, tokens or real email addresses. It runs before every commit.

```bash
npm test                # 16 tests: the logic and the Code nodes exactly as built
npm run build           # regenerate workflows/*.json from code/
npm run check:secrets   # no credentials or real emails in workflows/
```

Tested for real on n8n 2.44: a form submission becomes a new row in about 6 seconds, with both emails sent.
