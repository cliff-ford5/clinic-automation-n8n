# Setup: Lunti inquiry automation

Run the demo on your own PC with your own Google account. About 20 minutes the first time. Nothing here costs money.

## 1. Start n8n

n8n 2.x needs Node 22.16+ (the current release needs Node 24). To keep your system Node as it is, run n8n with its own Node 24:

In Git Bash:

```text
GENERIC_TIMEZONE=Asia/Manila npx -y -p node@24 -p n8n@2.44.6 n8n start
```

The first start takes a few minutes (it downloads n8n and sets up its database). Then open http://localhost:5678 and create the local owner account; it stays on your PC. The workflows also set Manila time themselves.

## 2. Google: a project, two APIs, a login screen (one time)

Use a **separate Gmail just for demos**, so test emails and permissions stay out of your personal inbox.

1. **Project:** https://console.cloud.google.com → project picker → **New project** → name it `lunti-demo` → **Create**. Make sure it's selected at the top.
2. **APIs:** **APIs & Services → Library** → enable **Google Sheets API**, **Google Drive API** (Sheets needs it) and **Gmail API**.
3. **Consent screen:** **APIs & Services → OAuth consent screen → Get started**: app name `Lunti demo automation`, your demo email as support email, audience **External**, your email as contact → **Create**. Then **Audience → Test users → Add users** → your demo Gmail. (It stays in Testing mode: only you can sign in, which is what we want.)
4. **Client:** **APIs & Services → Credentials → Create credentials → OAuth client ID** → **Web application**, name `n8n local`. Under **Authorized redirect URIs** add:
   `http://localhost:5678/rest/oauth2-credential/callback`
   → **Create**. Keep the window with the **Client ID** and **Client secret** open.

## 3. Connect Google in n8n

In n8n: **Overview → Create → Credential**. Create two (same Client ID and secret in both):

| Credential type | Name it |
| --- | --- |
| **Google Sheets OAuth2 API** | `Google Sheets (demo)` |
| **Gmail OAuth2 API** | `Gmail (demo)` |

Paste the Client ID and Client secret → **Sign in with Google** → pick your demo Gmail → you'll see "Google hasn't verified this app": **Continue** (it's your own app) → allow access → **Save**.

**Every 7 days** Google expires the login of apps in Testing mode. Before a demo, open each credential and click **Reconnect**.

## 4. The sheet

1. In Google Sheets (same demo account): **Blank spreadsheet**, name it `Lunti — Inquiries`.
2. **File → Import → Upload** `docs/sheet-template.csv` → **Replace current sheet**. (For a clean start, keep only the header row.)
3. Name the tab `Inquiries` if you like; the workflows don't depend on the name.
4. **With that tab open, copy the sheet's URL.** It must end in `#gid=…` (that number identifies the tab; the workflows find the tab by it, so renaming the tab later is safe).

## 5. Import the workflows

In n8n: **Overview → Create → Workflow → ⋯ → Import from file**, once for each file in `workflows/`, **error alert first**:

1. `lunti-error-alert.json`
2. `lunti-new-inquiry.json`
3. `lunti-daily-summary.json`

In each one:
- Open the **Settings** node and fill in your demo addresses and the sheet URL (`clinicEmail`, `ownerEmail`, `sheetUrl`; for the demo, all can be your demo Gmail).
- Open each **Google Sheets** and **Gmail** node and pick the credential you created (n8n shows a red warning on nodes without one).
- Workflow **⋯ → Settings → Error workflow** → `Lunti — Error alert` (in the inquiry and summary workflows).
- **Save**, then **Publish** (top right) so the form and the 6 PM schedule work without opening the editor.
- **Publish `Lunti — Error alert` too.** In n8n 2.x an unpublished error workflow is skipped ("is not active and cannot be executed"), so failures would go unnoticed.

Shortcut: `node scripts/personalize.mjs --email … --sheet … --sheets-cred … --gmail-cred …` fills in the Settings nodes and credentials for you (copies in `.local/`, never committed); see the top of that script.

## 6. Try it

- **Form:** open the **Inquiry form** node → **Production URL** → fill it in with a made-up name and *your demo email*. Within seconds: a new row in the sheet, the reply in your inbox, and the clinic alert.
- **Summary:** open `Lunti — Daily summary` → **Execute workflow** to send today's summary now instead of waiting for 6 PM.
- **Error alert:** rename the `Inquiries` tab for a moment and submit the form: you get an error email. Rename it back.

## Keeping it safe

- The client secret and Google tokens stay inside n8n (`~/.n8n`), never in this folder.
- Exports for this repo: workflow **⋯ → Download** (credentials aren't included), save to `workflows/`, then run `npm run check:secrets` before committing.
- Demo data only: made-up names and your own demo inbox. A real clinic needs n8n hosted in its own name, a privacy notice and consent on the form (PH Data Privacy Act).
