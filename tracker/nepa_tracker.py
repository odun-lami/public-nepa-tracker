"""
Up NEPA? — power tracker (worker)
---------------------------------
Polls a Tuya smart plug every POLL_INTERVAL seconds and logs each ON/OFF
change to a Google Sheet. Runs 24/7 on Railway (or any always-on host).

Nothing secret lives in this file. All credentials come from environment
variables — set them in your host's dashboard (see README + .env.example).
"""

from datetime import datetime, timezone, timedelta
from tuya_connector import TuyaOpenAPI
import gspread
import base64
import json
import time
import os

# Load a local .env if one exists (for running on your own machine).
# Harmless on Railway, where variables are injected by the host.
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# ── CONFIG (from environment — never hardcode secrets here) ──────────────
def env(key, default=None, required=False):
    val = os.environ.get(key, default)
    if required and not val:
        raise SystemExit(f"Missing required environment variable: {key}")
    return val

ACCESS_ID     = env("TUYA_ACCESS_ID", required=True)      # Tuya Cloud project Access ID
ACCESS_SECRET = env("TUYA_ACCESS_SECRET", required=True)  # Tuya Cloud project Access Secret
DEVICE_ID     = env("TUYA_DEVICE_ID", required=True)      # your smart plug's device id
ENDPOINT      = env("TUYA_ENDPOINT", "https://openapi.tuyaeu.com")  # data-center region
SHEET_ID      = env("GOOGLE_SHEET_ID", required=True)     # the Google Sheet id (from its URL)
POLL_INTERVAL = int(env("POLL_INTERVAL", "60"))          # seconds between checks

# Google service-account JSON, base64-encoded, stored in one env var.
# (encode with:  base64 -i credentials.json  and paste the result)
CREDS_B64     = env("GOOGLE_CREDENTIALS_B64", required=True)

# Local timezone offset in hours (Lagos = +1). Change for your region.
TZ_OFFSET     = float(env("TZ_OFFSET_HOURS", "1"))
# ─────────────────────────────────────────────────────────────────────────

# Connect to Tuya
openapi = TuyaOpenAPI(ENDPOINT, ACCESS_ID, ACCESS_SECRET)
openapi.connect()

# Connect to Google Sheets
creds_dict = json.loads(base64.b64decode(CREDS_B64).decode("utf-8"))
gc = gspread.service_account_from_dict(creds_dict)
sheet = gc.open_by_key(SHEET_ID).sheet1


def get_device_online():
    """True if the plug reports as online (i.e. grid power is present)."""
    response = openapi.get(f"/v1.0/devices/{DEVICE_ID}")
    # NOTE: if your Tuya IoT Core subscription lapses, 'result' goes missing
    # and this raises KeyError — that's the #1 silent failure. See README.
    return response["result"]["online"]


def log_to_sheet(timestamp, event, prev_state, duration_mins):
    sheet.append_row([timestamp, event, prev_state, duration_mins])
    print(f"Logged: {timestamp} | {event} | prev: {prev_state} | {duration_mins} mins")


def recover_state():
    """Read the last row so state survives a restart/redeploy."""
    try:
        records = sheet.get_all_values()
        if len(records) > 1:
            last_row = records[-1]
            last_event = last_row[1].strip()
            last_time_str = last_row[0].strip()
            last_time = datetime.strptime(last_time_str, "%Y-%m-%d %H:%M:%S")
            is_on = last_event == "ON"
            print(f"Recovered state: {last_event} since {last_time_str}")
            return is_on, last_time
    except Exception as e:
        print(f"Could not recover state, starting fresh: {e}")
    return None, datetime.now()


def main():
    print("NEPA Tracker running...")
    last_state, last_change_time = recover_state()
    local_tz = timezone(timedelta(hours=TZ_OFFSET))

    while True:
        try:
            is_online = get_device_online()
            now = datetime.now(local_tz).replace(tzinfo=None)
            timestamp = now.strftime("%Y-%m-%d %H:%M:%S")

            if last_state is None:
                last_state = is_online
                last_change_time = now
                label = "ONLINE (NEPA ON)" if is_online else "OFFLINE (NEPA OFF)"
                print(f"[{timestamp}] Initial state: {label}")

            elif is_online != last_state:
                duration_mins = round((now - last_change_time).total_seconds() / 60, 1)
                event = "ON" if is_online else "OFF"
                prev = "OFF" if is_online else "ON"
                print(f"\n[{timestamp}] NEPA {event} — previous {prev} phase: {duration_mins} mins\n")
                log_to_sheet(timestamp, event, prev, duration_mins)
                last_state = is_online
                last_change_time = now

            else:
                print(f"[{timestamp}] {'ONLINE' if is_online else 'OFFLINE'} — no change")

        except Exception as e:
            print(f"[ERROR] {e}")

        time.sleep(POLL_INTERVAL)


if __name__ == "__main__":
    main()
