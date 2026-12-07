# Case study: never miss a patient inquiry

**Client (demo):** Lunti Dental Studio, a fictional small dental clinic in Metro Manila. Website: https://lunti-dental.vercel.app
**Built with:** n8n, Google Sheets, Gmail. No paid software.

## The problem

Small clinics get inquiries through forms, Messenger and phone calls, and someone copies them into a notebook or a spreadsheet by hand when they have a moment. Replies go out hours later, inquiries get lost, and nobody can say at the end of the day how many came in or which are still waiting. A patient who doesn't hear back quickly usually books somewhere else.

## What I built

1. **An inquiry form** in the clinic's colours: name, email, phone, the service they need, a preferred day, a message.
2. **Every inquiry lands in one Google Sheet**, tidied automatically (consistent phone format, Manila time, a reference number like `LUN-0007`, status "New"). The staff work from the sheet they already know.
3. **The patient gets an instant reply** with their reference number and the clinic hours, so they know they've been heard.
4. **The clinic gets an alert email** with every detail and a link to the sheet.
5. **At 6 PM (Mon–Sat) the owner gets a one-glance summary:** how many inquiries came in today and how many are still waiting. Nothing on quiet days.
6. **If anything breaks** (an expired Google login, a renamed sheet), the owner gets an email straight away instead of inquiries silently disappearing.

## Time saved (estimate)

About **2–3 minutes per inquiry** of copying details and writing a first reply, plus the end-of-day tally. At 15 inquiries a day, that's **roughly 30–45 minutes a day**, and patients get an answer in seconds instead of hours. *These are estimates for a typical small clinic, not measured results from a real client.*

## What a real clinic needs to run it

- n8n hosted in the clinic's own name (n8n Cloud, or a small server for a few dollars a month), so it runs 24/7.
- The clinic's Google account (Workspace if they send many emails a day).
- A privacy notice and a consent checkbox on the form (PH Data Privacy Act), because inquiries contain personal details.

## Demo video

_Recording: fill in the form → the row appears in the sheet → the reply and the clinic alert arrive → the 6 PM summary, triggered by hand._ (Link here once recorded.)
