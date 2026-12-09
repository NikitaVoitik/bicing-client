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
| `ride=1` | with `acct=demo`: an open ride, for the banner |

The public feeds (GBFS, the SMOU map feed, predictions) are live through the server's `/__proxy`, limited to those
hosts. Every other request fails as if offline.
