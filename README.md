# Twin Waitlist

Static waitlist site for **Twin** — connects people abroad (not in the same country).

**Live:** https://manas-kmcdu.github.io/twin-waitlist/

**Signup sheet:** [Twin waitlist Google Sheet](https://docs.google.com/spreadsheets/d/1hKyXYhnQ1bP43Ut2kLjAW7ZAH8q2BD5EH1Y5LIjVzfU/edit)

## What's here

- `index.html` — waitlist landing page (queue position + referral link after signup)
- `world.json` — world map data
- `signup-endpoint.js` — Apps Script web-app URL
- `google-apps-script/Code.gs` — server code that appends rows and computes queue/referrals

## Queue + referrals

### Formula

```
BASELINE = 87   # Instagram signups already counted (not sheet rows)

web_join_index   = 1-based index among sheet data rows (header excluded)
base_position    = BASELINE + web_join_index
                 # first web signup → 88; second → 89; …
display_position = max(1, base_position - referral_count)
```

Each successful signup through `?ref=<their_code>` increments that person's `referral_count` by 1 (moves them up 1 spot). Floor at 1. Positions are derived per row — no re-sort, no ties table.

### Sheet columns

`name`, `email`, `country`, `joined`, `received_at`, `referral_code`, `referred_by`, `referral_count`, `base_position`

Older 5-column rows are backfilled with a code, `referral_count=0`, and `base_position = 87 + web_join_index` on the next request.

### Frontend

- Reads `ref` from the URL and POSTs it with the signup payload
- After signup shows queue #, referral link, copy button, and “moved up X from referrals” when `moved_up > 0`
- Duplicate email returns the existing row’s position/code without double-counting a referral

## Turn on / update the Apps Script (Manas, in Google)

GitHub Pages is static. The browser POSTs to a Google Apps Script web app, which appends a row to the sheet.

### First-time deploy

1. Open the sheet: https://docs.google.com/spreadsheets/d/1hKyXYhnQ1bP43Ut2kLjAW7ZAH8q2BD5EH1Y5LIjVzfU/edit
2. **Extensions → Apps Script**
3. Delete any stub editor code; paste everything from [`google-apps-script/Code.gs`](./google-apps-script/Code.gs); **Save**
4. **Deploy → New deployment**
   - Gear / type: **Web app**
   - Description: `Twin waitlist`
   - **Execute as:** Me
   - **Who has access:** Anyone
5. **Deploy** → review permissions → Allow
6. Copy the **Web app URL** (looks like `https://script.google.com/macros/s/…/exec`) into [`signup-endpoint.js`](./signup-endpoint.js), commit, push `main`

### After this queue/referrals update (required)

The live `/exec` URL still runs the **old** script until Manas pastes the new `Code.gs` and publishes a new version:

1. Extensions → Apps Script → replace editor contents with the repo’s `google-apps-script/Code.gs` → **Save**
2. **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**
3. Keep the same `/exec` URL (already in `signup-endpoint.js`) — no site change needed for the endpoint

Optional check: open the `/exec` URL — you should see `{"ok":true,"service":"twin-waitlist","baseline":87}`.

Until that redeploy, the site may show the thank-you state without a real queue # / referral link (old script only returns `{ok:true}`).

## Local preview

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000`.

## Notes

Near-term goal is this waitlist. The main Twin app is out of scope for this repository for now.
