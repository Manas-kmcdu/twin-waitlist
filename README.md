# Twin Waitlist

Static waitlist site for **Twin** — connects people abroad (not in the same country).

**Live:** https://manas-kmcdu.github.io/twin-waitlist/

**Signup sheet:** [Twin waitlist Google Sheet](https://docs.google.com/spreadsheets/d/1hKyXYhnQ1bP43Ut2kLjAW7ZAH8q2BD5EH1Y5LIjVzfU/edit)

## What's here

- `index.html` — waitlist landing page
- `world.json` — world map data
- `signup-endpoint.js` — paste the Apps Script web-app URL here (signups stay off until set)
- `google-apps-script/Code.gs` — server code that appends rows to the sheet

## Turn on real signups (one-time, ~2 minutes)

GitHub Pages is static. The browser POSTs to a Google Apps Script web app, which appends a row to the sheet.

### A. Deploy the Apps Script (Manas, in Google)

1. Open the sheet: https://docs.google.com/spreadsheets/d/1hKyXYhnQ1bP43Ut2kLjAW7ZAH8q2BD5EH1Y5LIjVzfU/edit
2. **Extensions → Apps Script**
3. Delete any stub editor code; paste everything from [`google-apps-script/Code.gs`](./google-apps-script/Code.gs); **Save**
4. **Deploy → New deployment**
   - Gear / type: **Web app**
   - Description: `Twin waitlist`
   - **Execute as:** Me
   - **Who has access:** Anyone
5. **Deploy** → review permissions → Allow
6. Copy the **Web app URL** (looks like `https://script.google.com/macros/s/…/exec`)
7. Optional check: open that URL in a browser — you should see `{"ok":true,"service":"twin-waitlist"}`

### B. Paste the URL into the site

Edit [`signup-endpoint.js`](./signup-endpoint.js):

```js
window.TWIN_WAITLIST_ENDPOINT = "https://script.google.com/macros/s/PASTE_HERE/exec";
```

Commit and push to `main` (Pages serves `/` from `main`). Or send the URL back and we can push it.

### Rows written

Columns on the first sheet tab: `name`, `email`, `country`, `joined`, `received_at`

Until the URL is set, submit shows: *Signups aren’t switched on for this copy of the page yet.*

### Later script edits

**Deploy → Manage deployments → Edit (pencil) → New version → Deploy** so the same `/exec` URL keeps working.

## Local preview

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000`.

## Notes

Near-term goal is this waitlist. The main Twin app is out of scope for this repository for now.
