# Build screenshots

The built app in the web preview (`app/web-preview`), light and dark, 390 × 844 pt @2x, with live public data from
10 Dec 2026, standing at Pl. Catalunya (`at=41.3870,2.1700`). Account screens use the preview's demo account; the
reservation answers are the preview's mock, never the real endpoint.

| File | What | Capture |
| --- | --- | --- |
| `1-map-rings-*` | Map with rings, sheet collapsed (default view Map) | `--route map --query at=…&view=map` |
| `2-sheet-bestbet-*` | Sheet half open on Best bet | `view=bestbet` |
| `3-sheet-nearest-*` | Sheet half open on Nearest | `view=nearest` |
| `4-station-reserve-*` | Station sheet with Reserve and the first-time note | `--route station --params '{"id":"63"}' --query …&acct=demo&strikes=1` |
| `5-reservation-banner-*` | Reservation banner with the countdown | `acct=demo&resv=63` |
| `6-reserve-refused-*` | Refusal (HTTP 200, status ABORTED) and its actions | `acct=demo&reserve=aborted --tap "Reserve an e-bike"` |
| `7-settings-*` | Settings in the Account tab | `--route account --query acct=demo&strikes=1 --scrollto "Bike type"` |
| `8-ride-docks-*` | During a ride: map in docks, Nearest free docks | `acct=demo&ride=1&view=nearest` |
| `9-sheet-full-*` | Sheet at full height on Best bet (no locate button over the controls) | `view=bestbet --drag "Best bet,-400"` |
| `10-sheet-nearest-full-*` | Sheet at full height on Nearest (tidied names) | `view=nearest --drag "Nearest,-400"` |
