# Bicing (Barcelona) — reverse-engineered API map

Explored 2026-12-09 from public web surfaces only (bicing.barcelona, zonausuaris.smou.cat JS bundles, live probing).
Bicing no longer has its own app: rentals happen in the **SMOU** app (`cat.bcn.smoubcn`), run by BSM.
The bike/dock hardware and back office are **PBSC** (`publicbikesystem.net`).

```
            ┌───────────────── public, no auth ─────────────────┐
 client ──► barcelona.publicbikesystem.net/customer/gbfs/v2/...    (PBSC GBFS 2.3)
        ──► www.bicing.barcelona/get-stations                      (website map feed)
        ──► api.bsmsa.eu/.../bicing-api/bicing-dispo/*             (availability predictions)
            ┌───────────────── SMOU account (OAuth2) ───────────┐
        ──► api.bsmsa.eu/ext/srvl/bsm/maas/app/v5/*                (account, Bicing via /pbscproxy)
        ──► api.bsmsa.eu/ext/srvl/bsm/maas/app/{bicing-api,payments-api,endolla-api}/*
                                     │
                                     └── /pbscproxy/* ──► PBSC customer API (needs API key, not exposed)
```

## 1. Public, no auth (verified working)

### PBSC GBFS 2.3 — `https://barcelona.publicbikesystem.net/customer/gbfs/v2/`
`gbfs.json` is the index. Languages: `en`, `fr`, `ca`, `es`. `ttl` is 0; the data refreshes about once a minute.

| feed | notes |
|---|---|
| `{lang}/station_information` | 548 stations. Includes `lat/lon`, `capacity`, `physical_configuration`, `_bluetooth_id`, `_ride_code_support`, `rental_methods` |
| `{lang}/station_status` | `num_bikes_available`, `num_docks_available`, `vehicle_types_available[]`, `is_renting/is_returning` |
| `{lang}/vehicle_types` | Barcelona uses `ICONIC`/`FIT` (mechanical) and `BOOST`/`EFIT` (e-bike) |
| `{lang}/system_pricing_plans` | 20 plans (Tarifa Plana €50, per-minute rates, …) |
| `{lang}/system_information` | Includes `_vehicle_count` (≈3k mechanical / 5k e-bike) |
| `{lang}/system_regions`, `geofencing_zones` | Empty |

### Website map feed — `GET https://www.bicing.barcelona/get-stations`
Same stations as GBFS in a flat shape: `bikes`, `electrical_bikes`, `mechanical_bikes`, `slots`, `status`, and `obcn` (the Open Data BCN id).

### Availability predictions (the Smou "predictive" feature, by Qucit)
`GET https://api.bsmsa.eu/ext/srvl/bsm/maas/app/bicing-api/bicing-dispo/probability-predictions?timestamp=2026-12-09T20:00:00Z`
`GET …/bicing-dispo/occupation-predictions?timestamp=…`

- `timestamp` **must be ISO-8601**. Epoch values return 500.
- Works for any future time I tried (+15 min to +24 h).
- Response: `{"data":[{"station_id":"335","values":[{"value":0.89,"timestamp":"…"}]}]}` for 559 stations.
- `probability` is a 0–1 chance. `occupation` is a predicted count.
- The app buckets results as low <39% ≤ medium <74% ≤ high (from `appInit` config).
- Optional `category=` param: every value I guessed returned 500.

### Other anonymous SMOU endpoints (`…/maas/app/v5`)
`/appInit` (feature flags and config), `/webInit`, `/cities`, `/countries`, `/services`, `/zoneTypes`, `/htmlParams`.

## 2. Auth — SMOU OAuth2 (verified client creds, no real account tested)

```
POST https://api.bsmsa.eu/ext/srvl/bsm/maas/app/v5/oauth/token
Authorization: Basic base64("web:secret")        # public web client, hardcoded in the bundle
x-app-version: zu_smou-6.0.0
Content-Type: application/x-www-form-urlencoded

client_id=web&grant_type=password&username=<email>&password=<pwd>
# refresh: client_id=web&grant_type=refresh_token&refresh_token=<rt>
```
- Wrong user: `404 {"errorCode":"error_201","message":"Invalid user or password"}`. This means the client was accepted.
- Wrong client secret: 401.
- Tokens are JWTs (RSA/HS256). Send `Authorization: Bearer <access_token>` on every call.
- The JWT carries the userId that `/users/{id}/…` paths need.
- 2FA exists: `POST /verificationCode?action=…`.

## 3. Authenticated endpoints (from the JS bundles; paths and methods only, untested without an account)

Base `…/maas/app/v5` unless noted.

**Bicing-specific**
| method | path | what |
|---|---|---|
| GET | `/pbscproxy/keys` | your Bicing cards/keys |
| POST | `/pbscproxy/keys/{id}/activate` · `/assign` · `/deactivate` · `/disable` | card management |
| GET | `/pbscproxy/subscriptions` | Bicing plans |
| PATCH | `/pbscproxy/subscription/{id}/autorenew` (base `bicing-api`) | toggle autorenew |
| POST | `/pbscproxy/purchaseProduct` | buy a plan |
| GET | `/pbscproxy/stats` | ride statistics |
| GET/PUT | `/bicing/info/{userId}` (base `bicing-api`) | Bicing profile info |
| POST | `/users/{id}/bicing` | enrol in Bicing |
| — | `/bicing/minors` | minors' accounts |

**Account / general**
`/oauth/me`, `/oauth/logout`, `/oauth/password`, `/oauth/resetPwd`, `/users/{id}` (`/detailed`, `/services`, `/paymentStatus`, `/terms`, `/legal`, `/avatar`), `/accounts`, `/movements` (`/{id}/detailed`), `/transactions`, `/tickets…`, `/monthlyExtracts/{y}/{m}`, `/creditcards…`, `/payment/creditcard…`, `/incidences` (`/subjects`, `/logs`), `/services/all/status`, `/subscriptions-v2`, `/vehicles…`, `/veCards…`.

## 4. Captured from the SMOU iOS app (v6.16.0, 2026-12-09, via mitmproxy)

There is no certificate pinning; all of this was seen in clear.

### App login (two-step, with a verification code)
Common headers:
```
Authorization: Basic base64("app_P1:<APP_CLIENT_SECRET>")   # app client, static; value in app/src/config.ts
x-deviceId: i-iPhone14,5
Content-Type: application/x-www-form-urlencoded
```
1. `POST …/v5/oauth/verification`
   Form: `client_id=app_P1&username=<email>&password=<pwd>&device=i-iPhone14,5&appMobileId=<uuid>`
   Returns `{"verificationCodeProcess":…, "verificationPass":null, "needsChangePass":false}`. A verification code is sent to the user.
2. `POST …/v5/oauth/token`
   Form: `grant_type=password&client_id=app_P1&username=…&password=…&verificationPass=<code>&appMobileId=<uuid>`
   Returns `access_token` and `refresh_token`. The access token is a JWT from `iss: sso.smou.cat`, `expires_in` 86399 (24 h), and carries the `userId`.

The `web:secret` client (section 2) skips step 1. Whether it can skip it for accounts with 2FA is untested.
`POST /v5/notificationSender/register {pushToken, deviceType:"i", appVersion:"i-6.16.0", locale}` registers the device for push notifications.

### PBSC customer API: the same SMOU token works here
```
GET https://barcelona.publicbikesystem.net/customer/v3/<path>
Authorization: Bearer <SMOU access_token>
x-api-key: <PBSC_API_KEY>     # static, built into the app; value in app/src/config.ts
```
| path | returns |
|---|---|
| `/profile` | PBSC account (id = `cometId`), plan, details |
| `/profile/trips?open=True&period=thismonth` | `{tripCount, trips[]}`. The app polls this about every 15 s to detect an active ride |
| `/profile/keys` | `[{msnbc, msnemb, type, activationStatus}]` (Bicing card or virtual key) |
| `/profile/subscriptions` | `[{id, planId, planName, type, startTime, endTime, maxBikes, status, autoRenew, …}]` |

### SMOU endpoints seen (Bearer token)
- `GET /v5/users/{id}/runapp`: startup bundle (user, active services, unpaid flags, unread count).
- `POST /v5/appInit {appVersion, lastAccess, deviceType}`; `GET /v5/appInit?client_id=app&version=20`.
- `GET /v5/services/all/status`: includes `Bicing: {active, cometId, planId, status, suspended, virtualKey}`.
- `GET /v5/subscriptions?serviceId=4`: Bicing subscription (`subscriptionId`, `planId`, dates, amount).
- `GET /v5/tickets?max=80&sort=startDate`: charge and ticket history across services.
- `GET /v5/users/{id}`, `/v5/users/{id}/services/`, `/v5/users/{id}/legal/bsm`, `/v5/vehicles?userId=`, `/v5/notifications/unreads`.
- `GET /v5/incidences/subjects?serviceId=4&version=4`: incident categories (4 = Bicing).
- `GET bicing-api/bicing/info/{userId}`: `{cometId, planId, planName, startTime, endTime, status, autoRenew, virtualKey, vinculationStatus}`.
- `GET bicing-api/relink/status?userId=`: returns 404 when there's nothing to relink.
- `GET payments-api/creditcards`, `bookmarks-api/bookmarks`, `settings-api/menus/active?version=6.16.0`.
- `GET communications-api/warningMsg`, `communications-api/pop-ups`.

### Map data (no auth needed)
- `GET https://api.bsmsa.eu/ext/srvl/bsm/smou/maps/api-pois/bicing/stations/availability` returns 547 stations: `{stationId, obcn, bikesAvailable, mechanicalBikesAvailable, electricBikesAvailable, bikesDisabled, docksAvailable, docksDisabled, status, lastUpdate}`. The app polls it every 15 s.
- `GET https://api.bsmsa.eu/ext/srvl/bsm/smou/maps/geoserver/maas/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=maas:POI_BICING_V1&outputFormat=application/json` returns GeoJSON. `POI_AMBICI_V1` is the AMBici (metropolitan nextbike) network. This is the GeoServer the `map.layer.*` configs point at.

## 5. Reservation (captured 2026-12-10)

`POST https://barcelona.publicbikesystem.net/customer/v3/profile/reservations`
Headers: the same as the other PBSC calls (`Authorization: Bearer <smou token>`, `x-api-key`, JSON body).
```json
{"stationId": 281, "vehicleCategory": "ELECTRICAL_BIKE"}
```
Response 200:
```json
{"reservationId": 28582530, "stationId": 281, "reservationTimeStamp": "2026-12-10T07:50:22.16Z",
 "reservationTtl": 319, "strikes": 0, "status": null, "tripId": null,
 "systemUid": "<uuid>", "vehicleCategory": "ELECTRICAL_BIKE"}
```
- `reservationTtl` is in seconds (319, about 5 min). The client must count it down; the app polls no status after reserving.
- `vehicleCategory` is `ELECTRICAL_BIKE` or `MECHANICAL_BIKE` (both captured).
- **A failure still returns HTTP 200.** A refused reservation comes back as
  `{"reservationId": 28583427, "stationId": 505, "reservationTtl": null, "strikes": 1, "status": "ABORTED", "systemUid": null, ...}`.
  Success means `status == null` and `reservationTtl != null`. No error code or reason is given.
- `strikes` counts reservations that **expired without an unlock**: it went from 0 to 1 after the first one ran out. The limit and the penalty are unknown.
- **There is no cancel.** The SMOU app has no cancel button, and no cancel call exists.
- `GET /customer/v3/profile` carries `canReserve`, `canRent` and `canRentElectrical`, so gate the Reserve button on them.

## 6. Unlock (captured 2026-12-10)

Scanning the bike's QR code in the SMOU app sends one call. No bike lookup comes before it: the bike id comes straight from the QR code.

```
POST https://barcelona.publicbikesystem.net/customer/v3/bikes/{bikeId}/geofence-unlock
Authorization: Bearer <SMOU token>
x-api-key: <PBSC_API_KEY>
Content-Type: application/json; charset=utf-8

{"latitude": <phone lat>, "longitude": <phone lon>, "bluetoothMacList": []}
```

- `bikeId` is a 10-character lowercase hex string (for example `bf49a57dd6`), read from the QR code.
- `bluetoothMacList` was empty: on this unlock the phone did no BLE scan, and the request still went through.
- The phone's position goes in the body. The name suggests the server checks it against a geofence (the station).
- Response, HTTP 200:
  ```json
  {"code": "QR_CODE_UNLOCK_REQUEST_SENT", "message": "Request sent to unlock using QR code."}
  ```
  This only says the request was sent to the bike. It is asynchronous, and the response doesn't say whether the bike actually unlocked.
- The user had an active e-bike reservation from 8 minutes earlier. The unlock request doesn't mention it.

## 7. Ride: open trip and ride end (captured 2026-12-10)

A second unlock was captured with the whole ride after it. The unlock call and its answer matched section 6 exactly.

**The ride shows up within seconds.** The trip's `startTime` came 3 s after the unlock request, and the SMOU app's next poll 5 s later already listed it. That poll is the only signal that the unlock worked.

```
GET https://barcelona.publicbikesystem.net/customer/v3/profile/trips?open=True&period=thismonth
```
```json
{
  "tripCount": 1,
  "trips": [{
    "tripId": 145000000,
    "bikeId": 3765,
    "startTime": "2026-12-10T19:28:20Z",
    "startStationName": "<STATION NAME IN CAPITALS>",
    "startStationId": <id>,
    "endTime": null, "endStationName": null, "endStationId": null,
    "duration": 0,
    "price": 0.0,
    "open": true,
    "canEndRideNow": false,
    "bikeQrCode": "68f64368b8",
    "bike": {
      "id": 3765, "obcn": "1721", "qrCode": "68f64368b8", "model": "BOOST",
      "propulsionType": "ELECTRIC_ASSIST", "formFactor": "BICYCLE",
      "batteryRsoc": 82.0, "estimatedRange": 0.0, "maxRangeMeter": 0.0,
      "msnbc": "P18698", "latitude": 0.0, "longitude": 0.0,
      "canBeLocked": false, "supportsOverflow": false
    },
    "productId": 1, "productName": "Tarifa Plana",
    "groupRideRole": "HOST",
    "isTripInRemediation": null, "remediationEndTime": null, "unauthorizedParkingReason": null,
    "hasBikeFaultReport": false
  }]
}
```

- `bike.qrCode` (also `bikeQrCode`) is the id the unlock call took. `bike.obcn` is the number painted on the bike.
- `duration` stays `0` while the trip is open: count it from `startTime`.
- `startStationName` is in capitals, like the GBFS names.
- `propulsionType` for a mechanical bike has not been seen yet. GBFS calls it `human`.
- While a trip is open the SMOU app polls `trips?open=True` about every 12 s. It also fetches the trip once by id:

```
GET https://barcelona.publicbikesystem.net/customer/v3/profile/trips/{tripId}
```

This returns the same object, without `hasBikeFaultReport`, plus `discount` and `finalPrice`.

**Ending the ride makes no call.** Docking the bike ends it on Bicing's side. The next time the SMOU app opened, it fetched `trips/{tripId}` and got the trip back closed:

```json
{
  "tripId": 145000000,
  "startTime": "2026-12-10T19:28:20Z",
  "endTime": "2026-12-10T19:49:11Z",
  "endStationName": "<STATION NAME IN CAPITALS>",
  "endStationId": <id>,
  "duration": 1251,
  "price": 0.4,
  "open": false,
  "co2Savings": 0.715217,
  "discount": 0,
  "finalPrice": 0.4,
  "bike": { "batteryRsoc": 59.0, "…": "as above, without latitude and longitude" }
}
```

- `duration` is in seconds and equals `endTime − startTime`.
- `price` and `finalPrice` are in euros. This 21-minute e-bike ride on the flat-rate plan cost 0.40.
- An ended trip drops out of `trips?open=True`, which goes back to `{"tripCount": 0, "trips": []}`.

**Reservations aren't listed.** In everything captured, the SMOU app never asked for the user's reservations: it only creates them (section 5). A reservation made from another app doesn't appear in SMOU.

## 8. Not found yet

- The response to a failed unlock: wrong place, bike unavailable, already riding.
- What happens to an unlock when the trip never starts (bike jammed): presumably `trips?open=True` stays empty.
- `propulsionType` for a mechanical bike.
- The strike limit and its penalty.
