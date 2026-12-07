/**
 * Twin waitlist → Google Sheet appender (queue + referrals)
 *
 * One-time setup (in Manas's Google account):
 * 1. Open the waitlist sheet:
 *    https://docs.google.com/spreadsheets/d/1hKyXYhnQ1bP43Ut2kLjAW7ZAH8q2BD5EH1Y5LIjVzfU/edit
 * 2. Extensions → Apps Script
 * 3. Delete any stub code; paste this entire file; Save
 * 4. Deploy → New deployment → Type: Web app
 *      - Description: Twin waitlist
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 5. Deploy → Authorize → copy the Web app URL (.../macros/s/.../exec)
 * 6. Paste that URL into signup-endpoint.js as TWIN_WAITLIST_ENDPOINT, commit, push main
 *
 * After editing this script later: Deploy → Manage deployments → Edit (pencil)
 * → New version → Deploy, so the same URL keeps working.
 *
 * Queue formula
 * -------------
 * BASELINE = 87  (Instagram signups already counted; not stored as sheet rows)
 * web_join_index = 1-based index among sheet data rows (header excluded)
 * base_position  = BASELINE + web_join_index
 *                = 87 + sheet_data_row_count  for a newly appended row
 * First web signup → base_position 88.
 * display_position = max(1, base_position - referral_count)
 * Each successful signup via ?ref=<their_code> increments their referral_count by 1
 * (and thus moves them up 1 spot). Floor at 1. No reordering / no ties table —
 * positions are derived per-row from base_position and referral_count.
 */

var SHEET_ID = '1hKyXYhnQ1bP43Ut2kLjAW7ZAH8q2BD5EH1Y5LIjVzfU';
var BASELINE = 87;
var HEADER = [
  'name',
  'email',
  'country',
  'joined',
  'received_at',
  'referral_code',
  'referred_by',
  'referral_count',
  'base_position'
];

var COL = {
  name: 1,
  email: 2,
  country: 3,
  joined: 4,
  received_at: 5,
  referral_code: 6,
  referred_by: 7,
  referral_count: 8,
  base_position: 9
};

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.code) {
    var sheet = SpreadsheetApp.openById(SHEET_ID).getSheets()[0];
    ensureHeader_(sheet);
    backfillMissing_(sheet);
    var row = findByCode_(sheet, String(p.code).trim());
    if (!row) return json_({ ok: false, error: 'unknown code' });
    return json_({
      ok: true,
      base_position: row.base_position,
      referral_count: row.referral_count,
      position: displayPosition_(row.base_position, row.referral_count),
      referral_code: row.referral_code,
      moved_up: row.referral_count
    });
  }
  return json_({ ok: true, service: 'twin-waitlist', baseline: BASELINE });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (lockErr) {
    return json_({ ok: false, error: 'busy, retry' });
  }
  try {
    var raw = (e && e.postData && e.postData.contents) || '{}';
    var data = JSON.parse(raw);
    var sheet = SpreadsheetApp.openById(SHEET_ID).getSheets()[0];
    ensureHeader_(sheet);
    backfillMissing_(sheet);

    var email = String(data.email || '').trim().toLowerCase();
    var name = String(data.name || '').trim();
    if (!email) return json_({ ok: false, error: 'email required' });

    var existing = findByEmail_(sheet, email);
    if (existing) {
      return json_(payloadFor_(existing, true));
    }

    var dataRows = Math.max(0, sheet.getLastRow() - 1);
    var basePosition = BASELINE + dataRows + 1;
    var referralCode = makeCode_(sheet);
    var referredBy = String(data.ref || data.referred_by || '').trim();
    var referralCount = 0;

    if (referredBy) {
      var referrer = findByCode_(sheet, referredBy);
      if (referrer && referrer.email !== email) {
        incrementReferral_(sheet, referrer.row);
      } else {
        referredBy = '';
      }
    }

    sheet.appendRow([
      name,
      email,
      String(data.country || ''),
      String(data.joined || ''),
      new Date().toISOString(),
      referralCode,
      referredBy,
      referralCount,
      basePosition
    ]);

    return json_({
      ok: true,
      already: false,
      base_position: basePosition,
      referral_count: referralCount,
      position: displayPosition_(basePosition, referralCount),
      referral_code: referralCode,
      moved_up: referralCount
    });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function displayPosition_(basePosition, referralCount) {
  return Math.max(1, Number(basePosition) - Number(referralCount || 0));
}

function payloadFor_(row, already) {
  return {
    ok: true,
    already: !!already,
    base_position: row.base_position,
    referral_count: row.referral_count,
    position: displayPosition_(row.base_position, row.referral_count),
    referral_code: row.referral_code,
    moved_up: row.referral_count
  };
}

function ensureHeader_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADER);
    return;
  }
  var cols = Math.max(HEADER.length, sheet.getLastColumn() || 1);
  var first = sheet.getRange(1, 1, 1, cols).getValues()[0];
  var blank = first.every(function (c) { return c === '' || c === null; });
  if (blank || String(first[0]).toLowerCase() === 'name') {
    sheet.getRange(1, 1, 1, HEADER.length).setValues([HEADER]);
  }
}

/** Backfill referral_code / base_position / referral_count for older 5-column rows. */
function backfillMissing_(sheet) {
  var last = sheet.getLastRow();
  if (last < 2) return;
  var width = Math.max(HEADER.length, sheet.getLastColumn());
  var values = sheet.getRange(2, 1, last - 1, width).getValues();
  var used = {};
  var i;
  for (i = 0; i < values.length; i++) {
    var code = String(values[i][COL.referral_code - 1] || '').trim();
    if (code) used[code] = true;
  }
  var writes = [];
  for (i = 0; i < values.length; i++) {
    var row = values[i];
    var webIndex = i + 1;
    var changed = false;
    var code2 = String(row[COL.referral_code - 1] || '').trim();
    if (!code2) {
      code2 = makeCodeFromUsed_(used);
      used[code2] = true;
      row[COL.referral_code - 1] = code2;
      changed = true;
    }
    var count = row[COL.referral_count - 1];
    if (count === '' || count === null || typeof count === 'undefined') {
      row[COL.referral_count - 1] = 0;
      changed = true;
    }
    var base = row[COL.base_position - 1];
    if (base === '' || base === null || typeof base === 'undefined') {
      row[COL.base_position - 1] = BASELINE + webIndex;
      changed = true;
    }
    if (changed) writes.push({ index: i, row: row });
  }
  for (i = 0; i < writes.length; i++) {
    var w = writes[i];
    sheet.getRange(w.index + 2, 1, 1, HEADER.length).setValues([w.row.slice(0, HEADER.length)]);
  }
}

function readRows_(sheet) {
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var width = Math.max(HEADER.length, sheet.getLastColumn());
  var values = sheet.getRange(2, 1, last - 1, width).getValues();
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    out.push({
      row: i + 2,
      name: String(r[COL.name - 1] || ''),
      email: String(r[COL.email - 1] || '').trim().toLowerCase(),
      referral_code: String(r[COL.referral_code - 1] || '').trim(),
      referred_by: String(r[COL.referred_by - 1] || '').trim(),
      referral_count: Number(r[COL.referral_count - 1] || 0),
      base_position: Number(r[COL.base_position - 1] || (BASELINE + i + 1))
    });
  }
  return out;
}

function findByEmail_(sheet, email) {
  var rows = readRows_(sheet);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].email === email) return rows[i];
  }
  return null;
}

function findByCode_(sheet, code) {
  if (!code) return null;
  var rows = readRows_(sheet);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].referral_code === code) return rows[i];
  }
  return null;
}

function incrementReferral_(sheet, rowNumber) {
  var cell = sheet.getRange(rowNumber, COL.referral_count);
  var current = Number(cell.getValue() || 0);
  cell.setValue(current + 1);
}

function makeCode_(sheet) {
  var used = {};
  var rows = readRows_(sheet);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].referral_code) used[rows[i].referral_code] = true;
  }
  return makeCodeFromUsed_(used);
}

function makeCodeFromUsed_(used) {
  var alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  for (var attempt = 0; attempt < 40; attempt++) {
    var code = '';
    for (var i = 0; i < 8; i++) {
      code += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    }
    if (!used[code]) return code;
  }
  return 'r' + String(Date.now()).slice(-7);
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
