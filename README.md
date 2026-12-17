# bicing-client

An unofficial iOS client for [Bicing](https://www.bicing.barcelona), Barcelona's public bike system. It shows every
station as a ring of mechanical bikes, e-bikes and free docks, picks the bike you are most likely to still find when you
get there, and lets you reserve or unlock a bike and follow your ride, signed in with your own SMOU account.

<p>
  <img src="design/build-shots/1-map-rings-light.png" width="200" alt="Map with station rings">
  <img src="design/build-shots/2-sheet-bestbet-light.png" width="200" alt="Best bet list">
  <img src="design/build-shots/4-station-reserve-light.png" width="200" alt="Station sheet with Reserve">
  <img src="design/build-shots/8-ride-docks-dark.png" width="200" alt="During a ride: nearest free docks">
</p>

> **Not affiliated with Bicing, SMOU, BSM, Ajuntament de Barcelona or PBSC.** It talks to their APIs the way the
> official SMOU app does (see [`docs/API.md`](docs/API.md)). They can change those APIs at any time, and using them
> this way may be against their terms. Use it at your own risk.

## What it does

- **Map**: native MapKit rings per station, live counts refreshed every 30 s, bikes or docks mode.
- **Best bet / Nearest**: walking time to each station plus Bicing's own availability predictions, so you go where a
  bike will still be there.
- **Favourites**, light and dark themes, text scaling.
- **Account** (SMOU login with the email verification code): plan, keys, ride history.
- **Reserve** a bike, **unlock** one by scanning its QR code or typing its code, and a ride banner while you ride.

**Reservations are real.** A reservation can't be cancelled, and one that runs out unused adds a strike to your Bicing
account.

## Build and run

iOS only (16+). You need a Mac with Xcode and [Bun](https://bun.sh).

```sh
cd app
bun install          # also runs `nitro-ui prepare`
bun run ios          # builds and runs on a simulator or connected iPhone
```

To put it on your own iPhone, open `app/ios/NitroUI.xcodeproj` in Xcode, pick your team under Signing, and run.

Checks:

```sh
bun run typecheck
bun run test
```

There is also a web preview of the UI with mocked native parts and account calls; see
[`app/web-preview/README.md`](app/web-preview/README.md).

## Layout

- `app/`: the app, built with [NitroUI](https://www.npmjs.com/package/nitro-ui-cli). See [`app/README.md`](app/README.md).
- `app/Modules/BicingKit`: Swift module for the map, location, Keychain, QR scanner and haptics.
- `docs/API.md`: the reverse-engineered Bicing / SMOU / PBSC API map. `docs/bicing.py` is a small Python client for
  the public feeds.
- `design/`: design directions and screenshots.

## License

[MIT](LICENSE)
