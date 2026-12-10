# Bicing (app)

A personal client for Barcelona's Bicing, built with NitroUI 0.4.0 like Ferro. API reference: `../docs/API.md`.

- `src/config.ts`: endpoints and the static SMOU/PBSC app constants.
- `src/api/`: `public` (GBFS, live counts, predictions), `session` (two-step login, Keychain, refresh on 401,
  `authedRequest`), `pbsc` (`pbscRequest` for `customer/v3`, keys, subscriptions, trips, profile, and `reserveBike`
  with its typed result), `account` (Bicing plan). Unlock is not captured yet; it goes in `api/pbsc.ts` too.
- `src/data/`: local-first stores (stations with a 24 h info cache and 30 s live refresh while on screen,
  favourites, predictions, ride watch every 15 s while logged in and in the foreground, account cache), `prefs`
  (map mode, bike type, launch view, walking limit), `ranking` (pure: walking time, Best bet, Nearest, what Reserve
  asks for), `reservation` (the held bike, kept in MMKV because Bicing cannot return it; strikes).
- `src/features/`: map (native rings, the Best bet / Nearest sheet), station sheet (Reserve), favourites, account
  (login, rides, settings), ride and reservation banners.
- `src/ui/`, `src/theme.ts`, `src/lib/storage.ts`, `src/lib/textScale.ts`: copied from Ferro, Bicing palette.
- `Modules/BicingKit`: MapKit view with station rings drawn natively (tap, region events, user location), a native text field
  (secure entry, AutoFill), CoreLocation, Keychain, foreground events, haptics. iOS only.

`bun run typecheck` and `bun run test` before every commit. Swift builds on the Mac only.

**Reservations are real.** `reserveBike` makes a reservation that cannot be cancelled, and one that runs out unused
adds a strike to the account. Tests replace `fetch`; the web preview answers the call itself (`reserve=ok|aborted|
network|timeout|http`, see `web-preview/README.md`). Never point either at the real endpoint.
