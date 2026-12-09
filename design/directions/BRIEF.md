# Bicing redesign: four directions

Open `compare.html` first. It shows all four side by side, with a light/dark toggle and a screen switcher, and clicking a phone steps through its screens. Each `<n>-<name>.html` shows one direction's four screens in light, then dark. `<n>-<name>.png` is that direction's map screen (light, 390×844 @2x).

The current app is built on Ferro's design system (cream paper, serif numerals, nutrition-app tiles). These directions move it to plain native iOS: SF type, MapKit-style maps, sheets with detents, the iOS 26 floating tab bar, and Bicing red as the one accent.

## Who uses it, and when

- **One person, on the street, one-handed.** Often walking, holding a bag or coffee, sometimes already late. Glancing in bright Barcelona sunlight, sometimes in the dark at 23:30.
- **Main question:** "Is there a bike (or an e-bike) near me right now, and will there still be one when I get there?" **Second question:** "Is there a free dock where I'm going?"
- **Readable in under a second:** the count at the nearest stations, whether it is none, few or plenty, whether any are e-bikes, and that the data is live (the timestamp).
- **Readable in a few seconds:** walking time, the +15/+30/+60 forecast, mechanical vs e-bike split, docks, out of use.
- Everything else (account, plan, keys, rides) is one tab away and not part of this review.

## Shared rules (all four)

- **Data:** live snapshot from Wed 9 Dec 2026, 23:28, for 85 stations around Plaça Catalunya. The sources are `get-stations` for counts, GBFS for out-of-use bikes and capacity, and `bicing-dispo/probability-predictions` for +15/+30/+60. The snapshot is embedded in `data.js`. You are standing at the Pg. de Gràcia corner of the plaza. At that hour the plaza's five stations are nearly empty, which is a useful stress test for "none".
- **Levels:** none = 0, few = 1–4, plenty = 5+. Colour is never the only signal. Every direction also encodes the level by shape or fill (solid / outlined / hollow, ring length, battery fill), and always by the number or a word. Grey = none, amber = few, green = plenty. Blue is reserved for e-bikes. Red is the accent (Unlock, active tab, ride banner).
- **Forecast:** Smou's buckets: low < 39 % ≤ medium < 74 % ≤ high.
- **Unlock:** has the primary button slot on every station sheet (marked "soon"). Its flow is not designed here.
- **Ride:** the banner shows a running timer and where the ride started. During a ride, the map switches to **Docks** by itself, because that is the question you have while riding.
- **Performance:**
  - Pins are static views: no blur per pin, no per-pin animation, and no live shadows beyond one cheap drop shadow.
  - Collisions use MapKit display priority (nearer and fuller stations win; the rest collapse to small dots).
  - There is one material layer (the tab bar and floating controls), never a blur over the pin layer.
  - Each pin's look depends only on (count, level, e-count, mode), so a native build can cache one rendered image per key and reuse it across 500 stations.
- **The map background** is a hand-drawn SVG of the Eixample grid, with its chamfered blocks at the real 44° angle, Ciutat Vella's lanes, the Rondas, Gran Via, Pg. de Gràcia, La Rambla and Via Laietana. Stations are placed by their real coordinates.

## The four directions

| | Idea | Pin | Station sheet | Strength | Risk |
|---|---|---|---|---|---|
| **1 · Numerals** | The number is the pin | Count tag in 16 pt bold. Solid = plenty, outlined = few, small hollow "0" = none. Blue ⚡n badge for e-bikes | 76 pt total, four count tiles, forecast with 1–3 bars | Answers without a tap. Closest to Apple Maps | Busy when zoomed out (handled by collapsing to dots) |
| **2 · Rings** | Each pin is a ring showing the dock rack | 34 pt ring: arc = bikes ÷ docks; mechanical arc in the level colour, e-bike arc blue, grey track = free docks, count in the middle | The same ring at 156 pt with the counts as its legend; three probability rings | Shows the e-bike split and how full the station is in one shape | Thin arcs for 1–3 bikes in a 27-dock rack; needs a legend |
| **3 · Nearest** | List first, small map | No numbers on the map. Filled / ringed / hollow dots, plus numbered badges for the five listed stations | Pushed inside the same sheet: four counts in a table row, forecast as a native table | Best one-handed (thumb-height list), plain words ("may be gone when you arrive") | Loses the overview; you scroll instead of glance |
| **4 · Arrival** | A card answers in a sentence | Battery glyph: empty / ⅓ / full, bolt notch for e-bikes. The best bet is outlined | "Will there be a bike?" as a Now/+15/+30/+60 timeline marked with your arrival time | Answers the second question as well ("very likely still there, 100 %") | Hides the choice behind a ranking; the battery pins need learning |

## Recommendation: 1 · Numerals, plus the arrival line from 4

1. **The main question is answered without a tap.** You read "3" or "0" straight off the map. Rings and batteries need a legend or a second look, and the list needs a scroll and loses the "where".
2. **It holds up in sunlight and for colour-blind users.** The level is carried three ways: the digit, the fill and the colour. The rings' short arcs (3 bikes in a 27-dock rack) go thin and pale outdoors, and amber vs green arcs are the hardest case for deuteranopia.
3. **It is the cheapest to render.** Each pin is a rounded rect, a label and an optional badge, so the whole map is one image cache keyed by (count, level, e-count) plus MapKit's own collision handling. Nothing animates.
4. **It is the most native.** It reads like Apple Maps' own tags, so there is nothing new to learn.
5. **Take one thing from 4:** put the arrival verdict at the top of the Numerals sheet, e.g. "✓ Very likely still there when you arrive · 7 min walk · 97 %". It answers the second question in plain words, using the walk time and the +15/+30/+60 prediction the app already fetches. A best-bet card on the map can follow later if pins alone turn out slow to scan.

## Files

- `compare.html`: all four, side by side, light/dark, clickable.
- `1-numerals.html`, `2-rings.html`, `3-nearest.html`, `4-arrival.html`: each direction, four screens × light/dark. Their JS files hold the pins, sheet, favourites and ride banner.
- `1-numerals.png`, `2-rings.png`, `3-nearest.png`, `4-arrival.png`: map screen, light, 390×844 @2x.
- `kit.js`: the street map, projection, pin collision layout, phone chrome and icons. `data.js`: the live snapshot. `page.js`: the page shell.
- `shoot.ts`: re-renders the PNGs with headless Chromium (`bun design/directions/shoot.ts`). For one phone: `bun design/directions/shoot.ts 2 sheet dark /tmp/x.png`. Any page also takes `?solo=map|sheet|favs|ride&theme=light|dark`.
