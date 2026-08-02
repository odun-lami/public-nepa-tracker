# Build your own power tracker

*(Everything you need to build your own tracker, compiled by Claude)*

An always-on tracker that watches your grid power (NEPA), logs every time it
comes on and goes off, and shows it all on a live dashboard — plus an iPhone
home-screen widget and a private, PIN-locked electricity-spend tracker.

This folder is everything you need to build your own. It pairs with the full
write-up here → **[read the Substack](https://open.substack.com/pub/davidodunlami/p/building-a-tracker-for-my-homes-electricity?r=pj1nt&utm_campaign=post&utm_medium=web&showWelcomeOnShare=true)**. The article
covers the *why* and the story; this README is the hands-on *how*.

> Prefer to skip the setup? There's a **"do it for me"** option at the bottom.

---

## What you're building

Four small pieces working together:

1. **A smart plug** on a grid-only socket — it's "online" when NEPA is on, "offline" when it's off.
2. **A worker script** (Python) that checks the plug every 60 seconds and logs each change to a Google Sheet.
3. **A dashboard** (one HTML file) that reads the sheet and draws the charts, hourly patterns, and spend view.
4. **An iPhone widget** that shows the current state at a glance.

```
 Smart plug ──> Tuya Cloud ──> Worker (Railway) ──> Google Sheet ──> Dashboard (Netlify)
                                                          ^                 └─> iPhone widget
                                            Apps Script (spend/PIN) ────────┘
```

Everything runs on **free tiers** except the plug itself.

---



## What you need

- **A Tuya-compatible Wi-Fi smart plug** that reports online/offline status. These are widely
available from electronics shops and online marketplaces — any of the common Tuya / Smart Life
plugs work. (Pick one rated for the load on that socket.)
- A **Google account** (for Sheets).
- A free **[Railway](https://railway.app)** account (runs the worker 24/7).
- A free **[Netlify](https://netlify.com)** account (hosts the dashboard).
- An **iPhone** with the free **Scriptable** app (optional — only for the widget).
- About **an hour**, and a little comfort with copy-paste setup.

---



## What's in this folder

```
up-nepa-kit/
├── README.md                 ← you are here
├── .env.example              ← the settings the worker needs
├── requirements.txt
├── Procfile                  ← tells Railway how to run the worker
├── tracker/
│   └── nepa_tracker.py       ← the 60-second poller
├── dashboard/
│   └── index.html            ← the whole dashboard (edit CONFIG at the top)
├── apps-script/
│   └── Code.gs               ← the private spend/PIN backend
└── widget/
    └── nepa-widget.js        ← the iPhone widget
```

---



## Step 1 — Wire up the plug

You want the plug to see **only grid power** — not your generator or inverter — so that
"plug online" genuinely means "NEPA is on."

1. Pick a socket that's fed **directly from the grid** and is *not* backed up by your gen/inverter changeover.
2. Plug the smart plug into that socket. (You can leave a light or charger plugged into it — it just needs power.)
3. Set the plug up in the **Smart Life** app and confirm it shows online when NEPA is on.

> ⚠️ **Mains electricity is dangerous.** If isolating a grid-only socket means touching your
> wiring or changeover setup, get a qualified electrician to do it. Don't improvise around a
> live board.

---



## Step 2 — Tuya Cloud (get your API keys)

1. Go to **[iot.tuya.com](https://iot.tuya.com)** and create a free account.
2. **Cloud → Development → Create Cloud Project.** Pick the data-center region closest to you
  (e.g. *Central Europe* → `openapi.tuyaeu.com`). Note the region — you'll need the matching endpoint.
3. In the project, open the **Devices** tab → **Link App Account** → scan the QR with your Smart Life
  app. Your plug now appears here.
4. From **Overview**, copy your **Access ID** and **Access Secret**.
5. From the **Devices** list, copy your plug's **Device ID**.

You now have: `TUYA_ACCESS_ID`, `TUYA_ACCESS_SECRET`, `TUYA_DEVICE_ID`, and your endpoint.

> Under **Service API**, make sure your project is subscribed to **IoT Core** (the free plan is fine).
> Keep this in mind — see [Keeping it alive](#keeping-it-alive).

---



## Step 3 — Google Sheet + service account

**3a. The sheet**

1. Create a new Google Sheet. Name the first tab's columns: `timestamp | event | prev | duration`.
2. Copy the **Sheet ID** from its URL: `docs.google.com/spreadsheets/d/THIS_PART/edit`.

**3b. Let the worker write to it**

1. Go to **[console.cloud.google.com](https://console.cloud.google.com)** → create a project.
2. Enable the **Google Sheets API** and **Google Drive API**.
3. **Create a service account** → add a **JSON key** → download it (`credentials.json`).
4. Open `credentials.json`, copy the `client_email`, and **share your Sheet** with that email (Editor).
5. Base64-encode the file for the worker:
  ```bash
   base64 -i credentials.json
  ```
   Copy the single-line output — that's your `GOOGLE_CREDENTIALS_B64`.

**3c. Publish the sheet for the dashboard**

- **File → Share → Publish to web → (first tab) → CSV → Publish.** Copy that CSV link — it's your dashboard's `CSV_URL`.

---



## Step 4 — The spend backend (Apps Script)

This powers the private, PIN-locked "Electricity Spend" section. Skip it if you don't want spend tracking.

1. In your Sheet: **Extensions → Apps Script.**
2. Delete the sample code, paste in `apps-script/Code.gs`.
3. Edit the `CONFIG` at the top — set your **PIN** and your **tariff** (price per unit).
4. **Deploy → New deployment → Web app.** Set **Execute as: Me** and **Who has access: Anyone.**
5. Copy the **/exec URL** — it's your dashboard's `EXEC_URL`.

Top-ups are stored on a separate `Purchases` tab, so they never show up in your public power log.

---



## Step 5 — Run the worker (Railway)

1. Push this folder to a **GitHub** repo (see [Before you publish](#before-you-publish) first).
2. On **[Railway](https://railway.app)**: **New Project → Deploy from GitHub repo** → pick it.
3. Open the service → **Variables** → add everything from `.env.example` with your real values.
4. Railway reads the `Procfile` and starts the worker. Check **Logs** — you should see
  `NEPA Tracker running...` and a state line every 60 seconds.

That's your always-on tracker. It keeps running whether your laptop is on or not.

---



## Step 6 — Put the dashboard online (Netlify)

1. Open `dashboard/index.html` and edit the `CONFIG` block at the top:
  - `CSV_URL` → your published CSV (Step 3c)
  - `EXEC_URL` → your Apps Script /exec URL (Step 4)
  - `BRAND`, `LOCATION`, `CURRENCY`, `TARIFF` → make it yours
2. On **[Netlify](https://netlify.com)**: drag the `dashboard` folder onto the deploy area
  (or connect the repo). It goes live at a `*.netlify.app` URL.
3. Open it — you should see live data within a few minutes. It auto-refreshes every 5 minutes.

---



## Step 7 — The iPhone widget (optional)

1. Install **Scriptable** from the App Store.
2. New script → paste in `widget/nepa-widget.js` → set `CSV_URL` and `DASHBOARD_URL` in its CONFIG.
3. Run once to test. Then long-press your home screen → add a **Scriptable** widget → **Edit Widget** → pick this script.
4. Tap the widget any time to jump to the full dashboard.

---



## Make it yours

Everything you'd want to change lives in a clearly-marked `CONFIG` block:


| Want to change…            | Where                                                            |
| -------------------------- | ---------------------------------------------------------------- |
| Name / location / currency | `dashboard/index.html` → `CONFIG`                                |
| Price per unit (tariff)    | `apps-script/Code.gs` → `CONFIG.TARIFF` (and dashboard fallback) |
| The unlock PIN             | `apps-script/Code.gs` → `CONFIG.PIN`                             |
| How often it checks        | `.env` → `POLL_INTERVAL`                                         |
| Your timezone              | `.env` → `TZ_OFFSET_HOURS`                                       |
| Your region                | `.env` → `TUYA_ENDPOINT`                                         |
| Widget look / link         | `widget/nepa-widget.js` → `CONFIG`                               |


Don't want the spend tracker at all? Skip Step 4 and ignore the spend section — the rest works fine.

---



## Keeping it alive

The honest part — this is a small always-on system, and always-on systems need a little care:

- **Tuya's IoT Core subscription renews periodically.** When it lapses, the API quietly stops
returning data and the worker logs errors *without* obviously breaking. **Set a calendar reminder
to renew it** before it expires — this is the single most common way these setups silently die.
- **If the plug loses power or Wi-Fi**, it reads as "offline" — which is exactly what you want during
an outage, but means the tracker depends on your router staying up on backup power.
- **Re-pairing the plug** keeps the same Device ID, so you usually don't need to touch the worker.
- **Google's published-CSV link** can take a minute to reflect new rows — the dashboard already retries.

None of this is hard. It's just real. Budget a few minutes a month.

---



## Troubleshooting

- **Worker logs** `KeyError: 'result'` → your Tuya IoT Core subscription has lapsed, or the endpoint
region is wrong. Renew the subscription / check `TUYA_ENDPOINT`.
- **Dashboard stuck on "Checking the light situation…"** → the `CSV_URL` is wrong or the sheet isn't
published to the web.
- **Spend view says "Could not reach the server"** → the `EXEC_URL` is wrong, or the Apps Script wasn't
deployed with access set to **Anyone**.
- **Dates look wrong** → make sure your sheet's timestamps are written by the worker (it uses
`YYYY-MM-DD HH:MM:SS`).

---



## Before you publish

If you're putting your own copy on GitHub: **never commit real keys.** This kit keeps every secret in
environment variables and `.env` (which is gitignored) for exactly that reason. Set your real values in
Railway's Variables, not in the code.

---



## Don't want to set this up yourself?

Totally fair — it's a fair bit of wiring, accounts, and upkeep. If you'd rather just *have* it, I set
the whole thing up end-to-end: the plug, the provisioning, the dashboard, the widget — done for you.

**→ [Join the waitlist](https://forms.gle/nPy3pyBKeVFfgmvm9)** and I'll reach out.

---

*Built in Lagos out of pure frustration with the light. If you build your own, tag me — I'd love to see it.*