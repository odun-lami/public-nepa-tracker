/**
 * Up NEPA? — spend/top-up backend (Google Apps Script)
 * ----------------------------------------------------
 * A tiny PIN-gated web app the dashboard talks to for the private
 * "Electricity Spend" section:
 *
 *   GET  ?pin=XXXX              -> { ok:true, purchases:[...], tariff:N }
 *                                  (or { ok:false, error:'bad_pin' })
 *   POST { pin, date, amount }  -> appends a top-up row, { ok:true }
 *
 * Top-ups are stored on a separate tab (default "Purchases") so they
 * never touch your public power log.
 *
 * SETUP
 * 1. Open your Google Sheet → Extensions → Apps Script.
 * 2. Paste this in, edit the CONFIG below.
 * 3. Deploy → New deployment → type "Web app".
 *      Execute as: Me   |   Who has access: Anyone
 * 4. Copy the /exec URL into the dashboard's CONFIG.EXEC_URL.
 */

const CONFIG = {
  PIN: '0000',            // CHANGE THIS — the code that unlocks the spend view
  TARIFF: 67.5,           // price per electricity unit (used to compute units)
  SPREADSHEET_ID: '',     // leave '' if this script is bound to the sheet;
                          // otherwise paste the Sheet id from its URL
  SHEET_NAME: 'Purchases' // tab used to store top-ups (created if missing)
};

function ss_() {
  return CONFIG.SPREADSHEET_ID
    ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
}

function sheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(CONFIG.SHEET_NAME);
    sh.appendRow(['date', 'amount', 'units']);
  }
  return sh;
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function fmtDate_(v) {
  if (v instanceof Date && !isNaN(v)) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;   // ISO yyyy-mm-dd (dashboard parses this)
  }
  return String(v);
}

function readPurchases_() {
  const values = sheet_().getDataRange().getValues();
  return values.slice(1)                       // drop header row
    .filter(function (r) { return r[0] !== '' && r[1] !== ''; })
    .map(function (r) {
      const amount = Number(r[1]) || 0;
      const units = (r[2] !== '' && r[2] != null)
        ? Number(r[2])
        : amount / CONFIG.TARIFF;
      return { date: fmtDate_(r[0]), amount: amount, units: units };
    });
}

function doGet(e) {
  const pin = (e && e.parameter && e.parameter.pin) || '';
  if (String(pin) !== String(CONFIG.PIN)) {
    return json_({ ok: false, error: 'bad_pin' });
  }
  return json_({ ok: true, purchases: readPurchases_(), tariff: CONFIG.TARIFF });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (String(body.pin) !== String(CONFIG.PIN)) {
      return json_({ ok: false, error: 'bad_pin' });
    }
    const amount = Number(body.amount) || 0;
    if (amount <= 0) return json_({ ok: false, error: 'bad_amount' });
    const date = body.date || fmtDate_(new Date());
    sheet_().appendRow([date, amount, amount / CONFIG.TARIFF]);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}
