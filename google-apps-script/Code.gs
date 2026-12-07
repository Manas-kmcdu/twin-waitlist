/**
 * Twin waitlist → Google Sheet appender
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
 * Optional: after editing this script later, Deploy → Manage deployments → Edit (pencil)
 * → New version → Deploy, so the same URL keeps working.
 */

var SHEET_ID = '1hKyXYhnQ1bP43Ut2kLjAW7ZAH8q2BD5EH1Y5LIjVzfU';
var HEADER = ['name', 'email', 'country', 'joined', 'received_at'];

function doGet() {
  return json_({ ok: true, service: 'twin-waitlist' });
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) || '{}';
    var data = JSON.parse(raw);
    var sheet = SpreadsheetApp.openById(SHEET_ID).getSheets()[0];
    ensureHeader_(sheet);
    sheet.appendRow([
      String(data.name || ''),
      String(data.email || ''),
      String(data.country || ''),
      String(data.joined || ''),
      new Date().toISOString()
    ]);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function ensureHeader_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADER);
    return;
  }
  var first = sheet.getRange(1, 1, 1, HEADER.length).getValues()[0];
  var blank = first.every(function (c) { return c === '' || c === null; });
  if (blank) sheet.getRange(1, 1, 1, HEADER.length).setValues([HEADER]);
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
