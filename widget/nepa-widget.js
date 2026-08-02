// Up NEPA? — iOS home-screen widget (Scriptable)
// -----------------------------------------------
// Reads your published Google Sheet CSV and shows whether grid power
// is on right now and for how long. Tap it to open the full dashboard.
//
// SETUP
// 1. Install "Scriptable" from the App Store.
// 2. New script → paste this in → edit the CONFIG below.
// 3. Run once to test. Then add a Scriptable widget to your home screen,
//    long-press it → Edit Widget → pick this script.

const CONFIG = {
  CSV_URL: "PASTE_YOUR_PUBLISHED_CSV_URL_HERE",       // same CSV the dashboard uses
  DASHBOARD_URL: "https://your-dashboard.netlify.app", // opens on tap
  BRAND: "Up NEPA?",
  LOCATION: "Lagos",
};

// ── colours (match the dashboard) ─────────────────────────────
const ON_BG   = new Color("#F9F3E7");
const ON_TEXT = new Color("#1A1714");
const ON_DIM  = new Color("#8A7B63");
const OFF_BG   = new Color("#2A3A6B");
const OFF_TEXT = new Color("#F9F3E7");
const OFF_DIM  = new Color("#8EDDF9");

function parseCSVLine(line) {
  const out = []; let cur = "", inQ = false;
  for (const ch of line) {
    if (ch === '"') inQ = !inQ;
    else if (ch === "," && !inQ) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function fmtDur(mins) {
  const h = Math.floor(mins / 60), m = Math.round(mins % 60);
  if (h === 0) return m + "m";
  if (m === 0) return h + "h";
  return h + "h " + m + "m";
}

async function getState() {
  const req = new Request(CONFIG.CSV_URL + "&t=" + Date.now());
  const csv = await req.loadString();
  const lines = csv.trim().split("\n").slice(1); // drop header
  const rows = [];
  for (const line of lines) {
    const c = parseCSVLine(line);
    const ts = (c[0] || "").replace(/"/g, "").trim();
    const ev = (c[1] || "").replace(/"/g, "").trim();
    if (!ts || !ev) continue;
    const d = new Date(ts.replace(" ", "T"));
    if (isNaN(d.getTime())) continue;
    rows.push({ event: ev, date: d });
  }
  rows.sort((a, b) => a.date - b.date);
  const last = rows[rows.length - 1];
  if (!last) return { isOn: false, since: 0, unknown: true };
  const isOn = last.event === "ON";
  const since = (Date.now() - last.date.getTime()) / 60000;
  return { isOn, since, unknown: false };
}

async function build() {
  const s = await getState();
  const w = new ListWidget();
  w.url = CONFIG.DASHBOARD_URL;
  w.setPadding(16, 16, 16, 16);

  const bg   = s.isOn ? ON_BG   : OFF_BG;
  const text = s.isOn ? ON_TEXT : OFF_TEXT;
  const dim  = s.isOn ? ON_DIM  : OFF_DIM;
  w.backgroundColor = bg;

  const top = w.addText(CONFIG.BRAND.toUpperCase());
  top.font = Font.semiboldSystemFont(10);
  top.textColor = dim;

  w.addSpacer(6);

  const headline = w.addText(s.unknown ? "No data yet" : (s.isOn ? "Light is on" : "No light"));
  headline.font = Font.boldSystemFont(24);
  headline.textColor = text;

  w.addSpacer(2);

  const sub = w.addText(
    s.unknown ? "Check the dashboard"
              : (s.isOn ? "On for " : "Off for ") + fmtDur(s.since)
  );
  sub.font = Font.mediumSystemFont(13);
  sub.textColor = dim;

  w.addSpacer();

  const foot = w.addText(CONFIG.LOCATION + " · updated " +
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
  foot.font = Font.systemFont(9);
  foot.textColor = dim;

  return w;
}

const widget = await build();
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentSmall();
}
Script.complete();
