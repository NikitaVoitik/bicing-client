// Direction 2 — Rings: each pin is a small donut of the dock rack.
(function () {
  const K = Kit, I = K.I
  const SEL = K.byId['53']
  const FAVS = ['63', '53', '58', '380', '66', '51'].map((id) => K.byId[id])
  const RIDE_FROM = K.byId['395']
  const prio = (s) => -s.dist + Math.min(s.bikes, 10) * 12
  const LC = { plenty: 'var(--plentyBg)', few: 'var(--fewBg)', none: 'var(--none)', closed: 'var(--none)' }

  const pt = (cx, cy, r, f) => { const a = f * 2 * Math.PI - Math.PI / 2; return [(cx + r * Math.cos(a)).toFixed(2), (cy + r * Math.sin(a)).toFixed(2)] }
  function arc(cx, cy, r, f0, f1, color, w, extra = '') {
    if (f1 - f0 <= 0) return ''
    if (f1 - f0 >= 0.999) return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" ${extra}/>`
    const [x0, y0] = pt(cx, cy, r, f0), [x1, y1] = pt(cx, cy, r, f1)
    return `<path d="M${x0} ${y0}A${r} ${r} 0 ${f1 - f0 > 0.5 ? 1 : 0} 1 ${x1} ${y1}" fill="none" stroke="${color}" stroke-width="${w}" ${extra}/>`
  }
  // segments: [[count, colour]...] out of cap, drawn clockwise from 12 o'clock with 1.5% gaps
  function ring(size, w, segs, cap, track, center, opts = {}) {
    const c = size / 2, r = c - w / 2 - (opts.pad || 0)
    let f = 0, out = `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${track}" stroke-width="${w}" ${opts.dashed ? `stroke-dasharray="${(2 * Math.PI * r) / 12 * 0.55} ${(2 * Math.PI * r) / 12 * 0.45}"` : ''}/>`
    for (const [n, col, extra] of segs) {
      if (!n) continue
      const len = Math.max(n / cap, opts.min || 0.07)
      out += arc(c, c, r, f + 0.008, Math.min(1, f + len) - 0.008, col, w, extra || '')
      f += len
    }
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${opts.disc ? `<circle cx="${c}" cy="${c}" r="${c - 0.5}" fill="var(--card)"/>` : ''}${out}${center || ''}</svg>`
  }
  const bikeSegs = (s, ebOnly) => {
    const lvl = K.level(ebOnly ? s.e : s.bikes, s.open)
    return ebOnly ? [[s.e, 'var(--ebikeBg)']] : [[s.m, LC[lvl]], [s.e, 'var(--ebikeBg)']]
  }
  function pin(s, mode, size = 34) {
    const n = mode === 'docks' ? s.d : s.bikes
    const lvl = K.level(n, s.open)
    const txt = (t, col, fs) => `<text x="${size / 2}" y="${size / 2 + 0.5}" text-anchor="middle" dominant-baseline="central" font-size="${fs}" font-weight="700" fill="${col}">${t}</text>`
    if (lvl === 'closed') return ring(24, 3, [], 1, 'var(--none)', `<text x="12" y="12.5" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="var(--none)">✕</text>`, { disc: true })
    if (lvl === 'none') {
      const z = 24
      return ring(z, 2.5, [], 1, 'var(--none)', `<text x="12" y="12.5" text-anchor="middle" dominant-baseline="central" font-size="11" font-weight="600" fill="var(--none)">0</text>`, { disc: true, dashed: true })
    }
    const segs = mode === 'docks' ? [[s.d, LC[lvl]]] : bikeSegs(s)
    return ring(size, size > 40 ? 6 : 4.5, segs, s.cap, 'var(--fill2)', txt(n, 'var(--ink)', size > 40 ? 20 : n > 9 ? 12.5 : 14), { disc: true, pad: 1 })
  }
  function mini(s, mode) {
    const n = mode === 'docks' ? s.d : s.bikes, lvl = K.level(n, s.open)
    if (lvl === 'none' || lvl === 'closed') return `<div class="r2-mini none"></div>`
    return ring(14, 3.5, mode === 'docks' ? [[s.d, LC[lvl]]] : bikeSegs(s), s.cap, 'var(--fill2)', '', { disc: true, min: 0.15 })
  }
  function pins(v, mode, sel) {
    return K.layout(K.stations, v, 18, (s) => (s === sel ? 1e6 : prio(s)))
      .map(({ s, xy, full }) => `<div class="r2-pin${s === sel ? ' sel' : ''}" style="left:${xy[0].toFixed(1)}px;top:${xy[1].toFixed(1)}px">${s === sel ? pin(s, mode, 54) : full ? pin(s, mode) : mini(s, mode)}</div>`)
      .join('')
  }
  function mapScreen(theme, o = {}) {
    const v = K.view(o.view || {})
    return `${K.mapSVG(theme, v)}<div class="r2-pins">${pins(v, o.mode || 'bikes', o.sel)}</div><div class="you" style="left:${v.you[0]}px;top:${v.you[1]}px"></div>${K.statusBar()}`
  }
  // Apple-Maps-style control stack on the right: mode, e-bike filter, locate
  const controls = (mode, top = 62) => `<div class="r2-ctl" style="top:${top}px"><div class="${mode === 'bikes' ? 'on' : ''}">${I.bike('currentColor', 21)}</div><div class="${mode === 'docks' ? 'on' : ''}">${I.dock('currentColor', 21)}</div><div>${I.bolt('var(--ebikeBg)', 17)}</div><div>${I.locate('var(--ebikeBg)', 19)}</div></div>`
  const legend = () => `<div class="r2-legend"><span><i style="background:var(--plentyBg)"></i>mechanical</span><span><i style="background:var(--ebikeBg)"></i>e-bike</span><span><i class="tr"></i>free dock</span><span class="live"><i></i>${K.S.at}</span></div>`

  const css = `
.r2-pins{position:absolute;inset:0;z-index:5}
.r2-pin{position:absolute;transform:translate(-50%,-50%);line-height:0;filter:drop-shadow(0 1px 2px rgba(0,0,0,.25))}
.r2-mini.none{width:8px;height:8px;border-radius:4px;border:1.5px solid var(--none);background:var(--card)}
.r2-ctl{position:absolute;right:12px;z-index:20;width:50px;border-radius:25px;background:var(--glass);box-shadow:0 2px 12px rgba(0,0,0,.16),0 0 0 .5px var(--sep);display:flex;flex-direction:column;padding:4px;gap:2px;color:var(--ink)}
.r2-ctl>div{height:42px;border-radius:21px;display:flex;align-items:center;justify-content:center}
.r2-ctl>div.on{background:var(--ink);color:var(--card)}
.r2-ctl>div:nth-child(3){border-top:.5px solid var(--sep);border-radius:0 0 21px 21px;margin-top:2px}
.r2-legend{position:absolute;left:12px;top:60px;z-index:20;display:flex;gap:10px;align-items:center;padding:7px 12px;border-radius:16px;background:var(--glass);box-shadow:0 1px 8px rgba(0,0,0,.12);font-size:12.5px;font-weight:600;color:var(--ink2)}
.r2-legend span{display:flex;align-items:center;gap:4px}
.r2-legend i{width:9px;height:9px;border-radius:5px;display:block}
.r2-legend i.tr{background:var(--fill2)}
.r2-legend .live{font-size:12.5px}
.r2-sheet{padding:10px 20px 0}
.r2-head{display:flex;align-items:center;gap:10px}
.r2-head h2{font-size:22px;font-weight:700;margin:0;flex:1;letter-spacing:-.01em}
.r2-sub{color:var(--ink2);font-size:15px;margin:3px 0 0;display:flex;gap:5px;align-items:center}
.r2-main{display:flex;gap:22px;align-items:center;margin:18px 0 6px}
.r2-main .rg{position:relative;line-height:0}
.r2-main .rg .c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1}
.r2-main .rg .c b{font-size:54px;font-weight:700;letter-spacing:-.03em}
.r2-main .rg .c span{font-size:14px;color:var(--ink2);font-weight:600;margin-top:2px}
.r2-keys{flex:1;display:flex;flex-direction:column;gap:11px}
.r2-keys div{display:flex;align-items:center;gap:9px;font-size:16px}
.r2-keys i{width:14px;height:14px;border-radius:7px;flex:none;display:block}
.r2-keys b{font-size:22px;font-weight:700;min-width:30px;text-align:right;letter-spacing:-.02em}
.r2-keys .k{color:var(--ink2)}
.r2-fc{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:16px;background:var(--fill);border-radius:18px;padding:12px 8px}
.r2-fc>div{display:flex;align-items:center;gap:8px;justify-content:center}
.r2-fc .t{font-size:12.5px;color:var(--ink2);line-height:1.2}
.r2-fc .w{font-size:15px;font-weight:700;line-height:1.2}
.r2-fav{position:absolute;inset:0;background:var(--bg);padding-top:54px}
.r2-fav .lg-title{padding:10px 20px 14px}
.r2-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:0 16px}
.r2-card{background:var(--card);border-radius:22px;padding:14px;display:flex;flex-direction:column;gap:10px;height:176px}
.r2-card .top{display:flex;justify-content:space-between;align-items:flex-start}
.r2-card .top .rg{position:relative;line-height:0}
.r2-card .top .rg b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:700;line-height:1}
.r2-card .e{font-size:13px;font-weight:700;color:var(--ebike);display:flex;align-items:center;gap:2px;margin-top:4px}
.r2-card .nm{font-size:15px;font-weight:600;line-height:1.2;margin-top:auto;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.r2-card .ds{font-size:13px;color:var(--ink2)}
.r2-ride{position:absolute;left:12px;right:12px;bottom:100px;z-index:21;border-radius:28px;background:var(--card);box-shadow:0 8px 28px rgba(0,0,0,.22),0 0 0 .5px var(--sep);padding:12px 14px;display:flex;align-items:center;gap:14px}
.r2-ride .rg{position:relative;line-height:0}
.r2-ride .rg div{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.r2-ride .t{font-size:32px;font-weight:700;letter-spacing:-.02em;line-height:1}
.r2-ride .s{font-size:13.5px;color:var(--ink2);margin-top:3px}
.r2-ride .end{margin-left:auto;font-size:13px;font-weight:700;color:var(--accent);display:flex;align-items:center;gap:4px;flex:none;padding:6px 10px;border-radius:14px;background:var(--fill)}
`
  const screens = {
    map(theme) {
      return `${mapScreen(theme)}${legend()}${controls('bikes', 112)}${K.tabBar('Map', 'var(--accent)')}${K.home()}`
    },
    sheet(theme) {
      const s = SEL, lvl = K.level(s.bikes)
      const big = ring(156, 14, [[s.m, LC[lvl]], [s.e, 'var(--ebikeBg)'], [s.x, 'var(--ink3)', 'stroke-dasharray="3 3"']], s.cap, 'var(--fill2)', '', { min: 0.02 })
      const mins = [15, 30, 60]
      return `${mapScreen(theme, { view: { center: s, ay: 0.21 }, sel: s })}
<div class="sheet" style="height:604px"><div class="grab"></div><div class="r2-sheet">
<div class="r2-head"><h2>${s.name}</h2><div class="circ">${I.star('var(--fewBg)', 18, true)}</div><div class="circ">${I.x('currentColor', 12)}</div></div>
<div class="r2-sub">${I.walk('currentColor', 16)}${s.walk} min · ${K.fmtDist(s.dist)} · ${s.cap} docks · <span class="live"><i></i>${K.S.at}</span></div>
<div class="r2-main"><div class="rg">${big}<div class="c"><b>${s.bikes}</b><span>bikes</span></div></div>
<div class="r2-keys">
<div><i style="background:${LC[lvl]}"></i><b>${s.m}</b><span class="k">mechanical</span></div>
<div><i style="background:var(--ebikeBg)"></i><b style="color:var(--ebike)">${s.e}</b><span class="k">e-bike</span></div>
<div><i style="border:2px dashed var(--ink3)"></i><b style="color:var(--ink2)">${s.x}</b><span class="k">out of use</span></div>
<div><i style="background:var(--fill2)"></i><b>${s.d}</b><span class="k">free docks</span></div>
</div></div>
<div class="r2-fc">${s.p.map((p, i) => `<div>${ring(38, 5, [[Math.round(p * 100), 'var(--ink)']], 100, 'var(--fill2)', '', { min: 0.03 })}<div><div class="t">+${mins[i]} min</div><div class="w">${K.BUCKET_WORD[K.bucket(p)]}</div></div></div>`).join('')}</div>
<div class="btn primary" style="margin-top:16px">${I.lock('#fff', 18)}Unlock a bike<span class="soon">soon</span></div>
<div class="btn tint" style="margin-top:10px;height:46px">${I.walk('currentColor', 18)}Walking directions</div>
</div></div>${K.home()}`
    },
    favs(theme) {
      return `<div class="r2-fav">${K.statusBar()}<div class="lg-title">Favourites</div><div class="r2-grid">${FAVS.map((s) => {
        const lvl = K.level(s.bikes, s.open)
        const r = lvl === 'none' ? ring(64, 6, [], 1, 'var(--none)', '', { dashed: true }) : ring(64, 7, bikeSegs(s), s.cap, 'var(--fill2)', '')
        return `<div class="r2-card"><div class="top"><div class="rg">${r}<b style="${lvl === 'none' ? 'color:var(--none)' : ''}">${s.bikes}</b></div><div style="text-align:right"><div class="ds">${s.walk} min</div>${s.e ? `<div class="e">${I.bolt('var(--ebike)', 11)}${s.e}</div>` : ''}</div></div><div class="nm">${s.name}</div><div class="ds">${s.d} free docks</div></div>`
      }).join('')}</div></div>${K.tabBar('Favourites', 'var(--accent)')}${K.home()}`
    },
    ride(theme) {
      const t = ring(52, 5, [[12.8, 'var(--accent)']], 30, 'var(--fill2)', '')
      return `${mapScreen(theme, { mode: 'docks' })}${controls('docks', 62)}
<div class="r2-ride"><div class="rg">${t}<div>${I.bike('var(--ink)', 22)}</div></div><div><div class="t">12:47</div><div class="s">Mechanical · from ${RIDE_FROM.name}</div></div><div class="end">${I.dock('var(--accent)', 15)}Docks</div></div>
${K.tabBar('Map', 'var(--accent)')}${K.home()}`
    },
  }

  K.directions.push({
    n: 2, id: 'rings', file: '2-rings.html', name: 'Rings',
    line: 'Each pin is a donut of the dock rack: green or amber arc for mechanical, blue for e-bikes, grey for empty docks, count in the middle.',
    idea: 'A station is a rack of docks, so draw it as one. Each pin is a small ring: the coloured arc is the bikes (mechanical in the level colour, e-bikes in blue, always after the mechanical ones), the grey track is free docks, and the count sits in the middle. You see the mechanical/e-bike split and how full the rack is in one shape. Empty stations collapse to a dashed grey ring with a 0. The sheet repeats the same ring large, so nothing has to be relearnt.',
    rules: [
      ['Pin', '34 pt ring. Arc length = bikes ÷ docks. Mechanical arc green (5+) or amber (1–4); e-bike arc blue; none = dashed grey ring. Dots for collisions are tiny rings.'],
      ['Sheet', 'A 156 pt ring with the four counts as its legend (out of use is a dashed arc). Forecast as three small probability rings.'],
      ['Ride', 'Floating card above the tab bar with a timer ring; pins switch to docks (arc = free docks).'],
    ],
    notes: {
      map: 'Bikes mode. The legend chip explains the arcs once; the control stack on the right holds mode, e-bike filter and locate.',
      sheet: 'The pin ring, enlarged, with its legend as the counts. Probability rings for +15/+30/+60.',
      favs: 'Two-column cards, each a ring you can read across the room.',
      ride: 'Timer ring fills over 30 min; rings on the map switch to free docks.',
    },
    css, screens,
  })
})()
