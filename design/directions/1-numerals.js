// Direction 1 — Numerals: the number is the pin.
(function () {
  const K = Kit, I = K.I
  const SEL = K.byId['53']
  const FAVS = ['63', '53', '58', '380', '66', '51'].map((id) => K.byId[id])
  const RIDE_FROM = K.byId['395']
  const prio = (s) => -s.dist + Math.min(s.bikes, 10) * 12

  // one pin: a number tag. plenty = solid, few = outlined, none = small hollow, closed = struck
  function tag(n, lvl, e, opts = {}) {
    const big = opts.big ? ' big' : ''
    if (lvl === 'closed') return `<div class="n1-tag closed${big}">${I.x('currentColor', 10)}</div>`
    if (lvl === 'none') return `<div class="n1-tag none${big}">0</div>`
    const eb = e > 0 && opts.ebadge !== false ? `<span class="eb">${I.bolt('currentColor', 9)}${e}</span>` : ''
    return `<div class="n1-tag ${lvl}${big}"><b>${n}</b>${eb}</div>`
  }
  function dot(lvl) {
    return `<div class="n1-dot ${lvl}"></div>`
  }
  function pins(v, mode, sel) {
    const val = (s) => (mode === 'docks' ? s.d : s.bikes)
    return K.layout(K.stations, v, 20, (s) => (s === sel ? 1e6 : prio(s)))
      .map(({ s, xy, full }) => {
        const n = val(s), lvl = K.level(n, s.open)
        const isSel = s === sel
        const html = full || isSel ? tag(n, lvl, mode === 'docks' ? 0 : s.e, { big: isSel }) : dot(lvl)
        return `<div class="n1-pin${full || isSel ? ' full' : ''}${isSel ? ' sel' : ''}" style="left:${xy[0].toFixed(1)}px;top:${xy[1].toFixed(1)}px">${html}</div>`
      })
      .join('')
  }
  function topBar(mode, riding) {
    return `<div class="n1-top"><div class="seg" style="flex:1"><div class="${mode === 'bikes' ? 'on' : ''}">${I.bike('currentColor', 17)}Bikes</div><div class="${mode === 'docks' ? 'on' : ''}">${I.dock('currentColor', 17)}Docks</div></div><div class="n1-chip">${I.bolt('var(--ebike)', 13)}E-bikes</div></div>${riding ? '' : `<div class="n1-live"><span class="live"><i></i>Live · ${K.S.at}</span></div>`}`
  }
  function mapScreen(theme, o = {}) {
    const v = K.view(o.view || {})
    const [yx, yy] = v.you
    return `${K.mapSVG(theme, v)}<div class="n1-pins">${pins(v, o.mode || 'bikes', o.sel)}</div><div class="you" style="left:${yx}px;top:${yy}px"></div>${K.statusBar()}`
  }

  const css = `
.n1-pins{position:absolute;inset:0;z-index:5}
.n1-pin{position:absolute;transform:translate(-50%,-100%)}
.n1-pin:not(.full){transform:translate(-50%,-50%)}
.n1-tag{position:relative;height:28px;min-width:30px;padding:0 7px;border-radius:9px;display:flex;align-items:center;justify-content:center;gap:4px;font-size:16px;font-weight:700;box-shadow:var(--shadow);margin-bottom:6px;letter-spacing:-.01em}
.n1-tag:after{content:"";position:absolute;left:50%;bottom:-5px;margin-left:-5px;border:5px solid transparent;border-bottom:0;border-top-color:inherit}
.n1-tag.plenty{background:var(--plenty);color:#fff;border-top-color:var(--plenty)}
.phone[data-theme=dark] .n1-tag.plenty{color:#002a0c}
.n1-tag.few{background:var(--card);color:var(--few);box-shadow:inset 0 0 0 2.5px var(--fewBg),var(--shadow);border-top-color:var(--fewBg)}
.n1-tag.none{height:20px;min-width:20px;padding:0 5px;font-size:12px;font-weight:600;background:var(--card);color:var(--none);box-shadow:inset 0 0 0 1.5px var(--none);border-top-color:var(--none);border-radius:7px}
.n1-tag.closed{height:20px;min-width:20px;padding:0;background:var(--none);color:var(--card);border-top-color:var(--none);border-radius:7px}
.n1-tag .eb{display:inline-flex;align-items:center;gap:1px;font-size:12px;font-weight:700;padding:1px 4px 1px 2px;border-radius:6px;background:rgba(255,255,255,.95);color:var(--ebike)}
.n1-tag.few .eb{background:var(--fill);}
.phone[data-theme=dark] .n1-tag .eb{background:rgba(0,0,0,.55);color:#9CCBFF}
.n1-tag.big{height:40px;min-width:46px;font-size:24px;border-radius:12px;padding:0 10px}
.n1-tag.big .eb{font-size:15px}
.n1-dot{width:10px;height:10px;border-radius:5px;box-shadow:0 0 0 1.5px var(--card)}
.n1-dot.plenty{background:var(--plenty)}
.n1-dot.few{background:var(--card);box-shadow:inset 0 0 0 2.5px var(--fewBg),0 0 0 1px var(--card)}
.n1-dot.none,.n1-dot.closed{width:7px;height:7px;background:var(--none);opacity:.7}
.n1-top{position:absolute;top:58px;left:14px;right:14px;display:flex;gap:8px;z-index:20;padding:4px;border-radius:24px;background:var(--glass);box-shadow:0 2px 12px rgba(0,0,0,.14)}
.n1-top .seg{background:var(--fill)}
.n1-chip{height:40px;padding:0 14px;border-radius:20px;display:flex;align-items:center;gap:5px;font-weight:600;font-size:15px;background:var(--fill);color:var(--ink)}
.n1-live{position:absolute;top:114px;left:20px;z-index:20;padding:5px 10px;border-radius:14px;background:var(--glass);box-shadow:0 1px 6px rgba(0,0,0,.1)}
.n1-sheet{padding:0 20px}
.n1-head{display:flex;align-items:flex-start;gap:10px;padding-top:14px}
.n1-head h2{font-size:22px;font-weight:700;margin:0;letter-spacing:-.01em;flex:1;line-height:1.15}
.n1-sub{display:flex;align-items:center;gap:5px;color:var(--ink2);font-size:15px;margin-top:4px}
.n1-hero{display:flex;align-items:flex-end;gap:16px;margin:20px 0 14px}
.n1-hero .num{font-size:76px;font-weight:700;letter-spacing:-.04em;line-height:.8}
.n1-hero .lab{font-size:17px;font-weight:600;color:var(--ink2);margin-bottom:2px}
.n1-split{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.n1-split>div{background:var(--fill);border-radius:16px;padding:12px 14px}
.n1-split .k{font-size:13.5px;color:var(--ink2);display:flex;align-items:center;gap:5px;font-weight:500}
.n1-split .v{font-size:30px;font-weight:700;margin-top:4px;letter-spacing:-.02em}
.n1-split .v.eb{color:var(--ebike)}
.n1-fc{margin-top:18px}
.n1-fc h3{font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:var(--ink2);margin:0 0 8px;font-weight:600}
.n1-fc .r{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.n1-fc .c{border-radius:14px;padding:10px 12px;background:var(--fill)}
.n1-fc .t{font-size:13px;color:var(--ink2)}
.n1-fc .w{font-size:17px;font-weight:700;display:flex;align-items:center;gap:7px;margin-top:3px}
.bars{display:inline-flex;align-items:flex-end;gap:2px;height:14px}
.bars i{width:4px;border-radius:1.5px;background:var(--ink3);display:block}
.bars i:nth-child(1){height:6px}.bars i:nth-child(2){height:10px}.bars i:nth-child(3){height:14px}
.bars.low i:nth-child(1){background:var(--ink)}
.bars.medium i:nth-child(-n+2){background:var(--ink)}
.bars.high i{background:var(--ink)}
.n1-btns{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:20px}
.n1-fav{position:absolute;inset:0;background:var(--bg);padding:54px 0 0}
.n1-fav .lg-title{padding:10px 20px 4px}
.n1-fav .hint{padding:0 20px 14px;font-size:15px;color:var(--ink2)}
.n1-list{margin:0 16px;background:var(--card);border-radius:22px;overflow:hidden}
.n1-li{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:.5px solid var(--sep)}
.n1-li:last-child{border:0}
.n1-li .nm{flex:1;min-width:0}
.n1-li .nm b{display:block;font-size:17px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.n1-li .nm span{font-size:14px;color:var(--ink2)}
.n1-li .ct{text-align:right}
.n1-li .ct .n1-tag{margin:0 0 3px auto;display:inline-flex}
.n1-li .ct .n1-tag:after{display:none}
.n1-li .ct small{display:block;font-size:13px;color:var(--ink2)}
.n1-ride{position:absolute;top:56px;left:12px;right:12px;z-index:21;border-radius:26px;background:var(--accent);color:#fff;padding:12px 16px 12px 14px;display:flex;align-items:center;gap:12px;box-shadow:0 6px 20px rgba(0,0,0,.22)}
.n1-ride .ic{width:40px;height:40px;border-radius:20px;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center}
.n1-ride .t{font-size:30px;font-weight:700;letter-spacing:-.02em;line-height:1}
.n1-ride .s{font-size:13.5px;opacity:.9;margin-top:3px}
.n1-ride .dk{margin-left:auto;font-size:13px;font-weight:600;background:rgba(255,255,255,.22);padding:6px 10px;border-radius:14px;display:flex;align-items:center;gap:5px}
`
  const fmtSplit = (s) => `${s.m} mechanical${s.e ? ` · ${s.e} e-bike` : ''}`

  const screens = {
    map(theme) {
      return `${mapScreen(theme)}${topBar('bikes')}<div class="mapbtn" style="right:16px;bottom:104px">${I.locate('var(--ebikeBg)')}</div>${K.tabBar('Map', 'var(--accent)')}${K.home()}`
    },
    sheet(theme) {
      const s = SEL
      const mins = [15, 30, 60]
      return `${mapScreen(theme, { view: { center: s, ay: 0.2 }, sel: s })}
<div class="sheet" style="height:612px"><div class="grab"></div><div class="n1-sheet">
<div class="n1-head"><div style="flex:1"><h2>${s.name}</h2><div class="n1-sub">${I.walk('currentColor', 16)}${s.walk} min · ${K.fmtDist(s.dist)}<span style="margin-left:6px"><span class="live"><i></i>${K.S.at}</span></span></div></div><div class="circ">${I.star('var(--fewBg)', 18, true)}</div><div class="circ">${I.x('currentColor', 12)}</div></div>
<div class="n1-hero"><div class="num">${s.bikes}</div><div class="lab">bikes now<br>${K.lvChip(K.level(s.bikes))}</div></div>
<div class="n1-split">
<div><div class="k">${I.bike('currentColor', 16)}Mechanical</div><div class="v">${s.m}</div></div>
<div><div class="k">${I.bolt('var(--ebike)', 14)}E-bike</div><div class="v eb">${s.e}</div></div>
<div><div class="k">${I.dock('currentColor', 16)}Free docks</div><div class="v">${s.d}</div></div>
<div><div class="k">${I.wrench('currentColor', 15)}Out of use</div><div class="v" style="color:var(--ink2)">${s.x}</div></div>
</div>
<div class="n1-fc"><h3>Chance of a bike</h3><div class="r">${s.p.map((p, i) => { const b = K.bucket(p); return `<div class="c"><div class="t">+${mins[i]} min</div><div class="w"><span class="bars ${b}"><i></i><i></i><i></i></span>${K.BUCKET_WORD[b]}</div></div>` }).join('')}</div></div>
<div class="n1-btns"><div class="btn primary">${I.lock('#fff', 18)}Unlock<span class="soon">soon</span></div><div class="btn tint">${I.walk('currentColor', 18)}Directions</div></div>
</div></div>${K.home()}`
    },
    favs(theme) {
      return `<div class="n1-fav">${K.statusBar()}<div class="lg-title">Favourites</div><div class="hint">${FAVS.length} stations · live · ${K.S.at}</div>
<div class="n1-list">${FAVS.map((s) => `<div class="n1-li"><div class="nm"><b>${s.name}</b><span>${s.walk} min · ${K.fmtDist(s.dist)} · ${s.d} docks</span></div><div class="ct">${tag(s.bikes, K.level(s.bikes, s.open), s.e)}<small>${s.bikes === 0 ? 'no bikes' : fmtSplit(s)}</small></div></div>`).join('')}</div>
</div>${K.tabBar('Favourites', 'var(--accent)')}${K.home()}`
    },
    ride(theme) {
      return `${mapScreen(theme, { mode: 'docks' })}<div class="n1-ride"><div class="ic">${I.bike('#fff', 22)}</div><div><div class="t">12:47</div><div class="s">Mechanical · from ${RIDE_FROM.name}</div></div><div class="dk">${I.dock('#fff', 15)}Docks</div></div><div class="mapbtn" style="right:16px;bottom:104px">${I.locate('var(--ebikeBg)')}</div>${K.tabBar('Map', 'var(--accent)')}${K.home()}`
    },
  }

  K.directions.push({
    n: 1, id: 'numerals', file: '1-numerals.html', name: 'Numerals',
    line: 'The number is the pin: Apple-Maps-style count tags, solid / outlined / hollow by level, with an e-bike badge.',
    idea: 'The closest thing to Apple Maps’ own price-tag pins. Every station near you is a tag with the count in bold, so the answer is read straight off the map without opening anything. The tag’s fill says how much: solid for plenty, outlined for a few, a small hollow 0 for none. E-bikes ride along as a blue ⚡ badge on the same tag. Pins that would collide drop to dots (MapKit display priority), so the nearest and fullest stations keep their numbers.',
    rules: [
      ['Pin', 'Count in 16 pt bold. Plenty (5+) = solid tag. Few (1–4) = outlined tag. None = small hollow “0”. Closed = grey ✕. E-bikes = ⚡n badge.'],
      ['Sheet', 'One 76 pt number, then the four counts as tiles. Forecast as Low / Medium / High with 1–3 bars. Unlock is the primary button.'],
      ['Ride', 'Red banner with the timer at 30 pt; the map flips to Docks so the numbers become free docks.'],
    ],
    notes: {
      map: 'Bikes mode, 23:28. Plaça Catalunya is empty (hollow 0s); the solid tags to the south-east are where bikes are.',
      sheet: 'Pl. Carles Pi i Sunyer, the nearest station with plenty. Medium detent; the selected tag grows.',
      favs: 'Inset list; the same tag as the pin sits on the right, so favourites read like the map.',
      ride: 'Riding: banner on top, pins switch to free docks.',
    },
    css, screens,
  })
})()
