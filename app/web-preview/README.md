# Web preview

Draws the real app screens (`app/src`) in a browser with react-dom stand-ins for NitroUI, adapted from Ferro's web
preview. Use it to check layout, copy and colours without the phone. It is not a native renderer: the map is a flat
projection with the real pins (no tiles, no gestures), and native sheets and keyboards are approximations.

```sh
cd app/web-preview && bun install                       # once
bun app/web-preview/serve.ts                            # http://127.0.0.1:4778/?route=map
bun app/web-preview/capture.ts --route station --params '{"id":"1"}' --theme dark --out /tmp/station.png
```

| Parameter | Use |
| --- | --- |
| `route` | `map`, `favourites`, `account`, `station` (with `params={"id":"1"}`), or a route name (`Login`, `Rides`) |
| `theme` | `light` or `dark` |
| `fav` | favourite station ids, comma separated |
| `at` | `lat,lon`: location permission granted at that position |
| `acct=demo` | a signed-in session whose account calls answer with preview stand-ins in `shim/net.ts` (never sent anywhere) |
| `ride=1` | with `acct=demo`: an open ride, for the banner (the map switches to docks) |
| `reserve` | with `acct=demo`: what the mocked reservation call answers: `ok` (default), `aborted` (HTTP 200, status ABORTED), `http` (503), `network`, `timeout` |
| `resv` | with `acct=demo`: a station id where a reservation is already held (`cat=mech` for a mechanical bike) |
| `strikes`, `noted=1` | the strike count from the last answer; the "can't be cancelled" note already seen |
| `view`, `type`, `walk` | settings: `bestbet`/`nearest` (sheet open at launch), `ebike`/`mechanical`, `5`/`15` |
| `canReserve=0`, `canRentElectrical=0` | with `acct=demo`: the profile flags that gate Reserve |
| `qr` | on `route=Unlock`: the text the fake camera reads, 0.8 s after it starts (`qr=bf49a57dd6`) |
| `cam` | `denied` or `unavailable`: what the fake camera reports |
| `unlock` | with `acct=demo`: what the mocked unlock call answers: `ok` (default, as captured), `refused` (HTTP 200, another code), `http` (503), `network`, `timeout` |
| `unlockRide=1` | with `acct=demo`: after an unlock, the open-trips poll finds a ride (the screen closes) |

The public feeds (GBFS, the SMOU map feed, predictions) are live through the server's `/__proxy`, limited to those
hosts. Every other request fails as if offline. The reservation and unlock calls are never sent anywhere: `shim/net.ts` answers them.

`capture.ts` also takes `--tap "Label"` (repeatable) to tap a text before the shot, `--drag "Label,dy"` to drag a text
by `dy` points (`"Best bet,-400"` pulls the sheet to full height) and `--scrollto "Label"` to scroll a text into view.
