"""Minimal Bicing (Barcelona) client, built from reverse-engineered endpoints.

Public (no auth):   GBFS feeds, website map feed, availability predictions.
Authenticated:      SMOU account API (OAuth2 password grant, public client web:secret).

Usage:
    python3 bicing.py                      # nearest stations to Pl. Catalunya + 30-min prediction
    python3 bicing.py 41.4036 2.1744       # nearest stations to a lat/lon
    SMOU_USER=.. SMOU_PASS=.. python3 bicing.py --me
"""
from __future__ import annotations

import base64
import json
import math
import os
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

GBFS = "https://barcelona.publicbikesystem.net/customer/gbfs/v2/{lang}/{feed}"
WEB_STATIONS = "https://www.bicing.barcelona/get-stations"
MAAS = "https://api.bsmsa.eu/ext/srvl/bsm/maas/app"
APP_VERSION = "zu_smou-6.0.0"  # x-app-version sent by zonausuaris.smou.cat
CLIENT_BASIC = "Basic " + base64.b64encode(b"web:secret").decode()


def _req(url: str, *, method="GET", headers=None, data: dict | None = None):
    h = {"Accept": "application/json", "User-Agent": "bicing-client/0.1", "x-app-version": APP_VERSION}
    h.update(headers or {})
    body = urllib.parse.urlencode(data).encode() if data is not None else None
    with urllib.request.urlopen(urllib.request.Request(url, body, h, method=method), timeout=20) as r:
        return json.load(r)


# ---------- public ----------

def gbfs(feed: str, lang: str = "en") -> dict:
    """feed: station_information | station_status | vehicle_types | system_pricing_plans | system_information"""
    return _req(GBFS.format(lang=lang, feed=feed))["data"]


def stations() -> list[dict]:
    """Merged station_information + station_status, one dict per station."""
    info = {s["station_id"]: s for s in gbfs("station_information")["stations"]}
    out = []
    for st in gbfs("station_status")["stations"]:
        s = {**info.get(st["station_id"], {}), **st}
        by_type = {v["vehicle_type_id"]: v["count"] for v in st.get("vehicle_types_available", [])}
        s["ebikes"] = by_type.get("BOOST", 0) + by_type.get("EFIT", 0)
        s["mechanical"] = by_type.get("ICONIC", 0) + by_type.get("FIT", 0)
        out.append(s)
    return out


def predictions(when: datetime, kind: str = "probability") -> dict[str, float]:
    """kind: 'probability' (0..1) or 'occupation' (predicted count). Returns {station_id: value}.
    The timestamp must be ISO-8601; epoch values give HTTP 500."""
    ts = when.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:00Z")
    url = f"{MAAS}/bicing-api/bicing-dispo/{kind}-predictions?" + urllib.parse.urlencode({"timestamp": ts})
    return {d["station_id"]: d["values"][0]["value"] for d in _req(url)["data"] if d["values"]}


# ---------- authenticated (SMOU account) ----------

class Smou:
    def __init__(self, access_token: str, refresh_token: str | None = None):
        self.access_token, self.refresh_token = access_token, refresh_token

    @classmethod
    def login(cls, username: str, password: str) -> "Smou":
        t = _req(f"{MAAS}/v5/oauth/token", method="POST", headers={"Authorization": CLIENT_BASIC},
                 data={"client_id": "web", "grant_type": "password", "username": username, "password": password})
        return cls(t["access_token"], t.get("refresh_token"))

    def refresh(self) -> None:
        t = _req(f"{MAAS}/v5/oauth/token", method="POST", headers={"Authorization": CLIENT_BASIC},
                 data={"client_id": "web", "grant_type": "refresh_token", "refresh_token": self.refresh_token})
        self.access_token, self.refresh_token = t["access_token"], t["refresh_token"]

    def get(self, path: str, base: str = "v5"):
        return _req(f"{MAAS}/{base}{path}", headers={"Authorization": f"Bearer {self.access_token}"})

    # convenience wrappers (paths from the zonausuaris.smou.cat bundle)
    def me(self):            return self.get("/oauth/me")
    def services(self):      return self.get("/services/all/status")
    def bicing_keys(self):   return self.get("/pbscproxy/keys")           # Bicing cards/keys
    def bicing_subs(self):   return self.get("/pbscproxy/subscriptions")  # Bicing plans
    def bicing_stats(self):  return self.get("/pbscproxy/stats")          # ride stats
    def movements(self):     return self.get("/movements")                # charges/history


def _dist(lat1, lon1, lat2, lon2) -> float:
    p = math.pi / 180
    a = 0.5 - math.cos((lat2 - lat1) * p) / 2 + math.cos(lat1 * p) * math.cos(lat2 * p) * (1 - math.cos((lon2 - lon1) * p)) / 2
    return 12742000 * math.asin(math.sqrt(a))


if __name__ == "__main__":
    if "--me" in sys.argv:
        s = Smou.login(os.environ["SMOU_USER"], os.environ["SMOU_PASS"])
        print(json.dumps({"me": s.me(), "keys": s.bicing_keys(), "subs": s.bicing_subs()}, indent=2, ensure_ascii=False))
        sys.exit()
    lat, lon = (float(sys.argv[1]), float(sys.argv[2])) if len(sys.argv) > 2 else (41.3870, 2.1700)
    pred = predictions(datetime.now(timezone.utc) + timedelta(minutes=30))
    near = sorted(stations(), key=lambda s: _dist(lat, lon, s["lat"], s["lon"]))[:8]
    print(f"{'id':>4}  {'dist':>5}  {'ebike':>5} {'mech':>4} {'docks':>5}  {'P(bike) +30m':>12}  name")
    for s in near:
        p = pred.get(s["station_id"])
        print(f"{s['station_id']:>4}  {_dist(lat, lon, s['lat'], s['lon']):>4.0f}m  {s['ebikes']:>5} {s['mechanical']:>4} "
              f"{s['num_docks_available']:>5}  {'' if p is None else f'{p:.0%}':>12}  {s['name']}")
