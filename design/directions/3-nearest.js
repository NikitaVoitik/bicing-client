// Direction 3 — Nearest: the list is the answer, the map is context.
(function () {
  const K = Kit, I = K.I
  const SEL = K.byId['53']
  const FAVS = ['63', '53', '58', '380', '66', '51'].map((id) => K.byId[id])
  const RIDE_FROM = K.byId['395']
  const MAP_H = 322
  const byDist = K.stations.slice().sort((a, b) => a.dist - b.dist)
  const nearest = (mode) => byDist.filter((s) => s.open && (mode === 'docks' ? s.d : mode === 'ebikes' ? s.e : s.bikes) > 0).slice(0, 5)
  const val = (s, mode) => (mode === 'docks' ? s.d : mode === 'ebikes' ? s.e : s.bikes)

  function badge(n, lvl, size = 22) {
    return `<div class="n3-badge ${lvl}" style="width:${size}px;height:${size}px;font-size:${size * 0.55}px">${n}</div>`
  }
  function mapPart(theme, mode, o = {}) {
    const h = o.h || MAP_H
    const v = K.view({ center: o.center || { lat: 41.3858, lon: 2.1712 }, mpp: o.mpp || 3.3, ay: 0.5 })
    // keep the projection centred inside the shorter map: shift by half the difference
    const off = (844 - h) / 2
    const near = o.ranked || nearest(mode)
    const dots = K.stations.map((s) => {
      const [x, y0] = v.at(s), y = y0 - off
      if (x < -10 || x > 400 || y < -10 || y > h + 10) return ''
      const r = near.indexOf(s)
      if (r >= 0 || s === o.sel) return ''
      return `<div class="n3-dot ${K.level(val(s, mode), s.open)}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px"></div>`
    }).join('')
    const ranks = near.map((s, i) => {
      const [x, y0] = v.at(s)
      return `<div class="n3-rk" style="left:${x.toFixed(1)}px;top:${(y0 - off).toFixed(1)}px">${badge(i + 1, K.level(val(s, mode)))}</div>`
    }).join('')
    const sel = o.sel ? (() => { const [x, y0] = v.at(o.sel); return `<div class="n3-rk" style="left:${x}px;top:${y0 - off}px">${badge(val(o.sel, mode), K.level(val(o.sel, mode)), 34)}</div>` })() : ''
    const [yx, yy] = v.you
    return `<div class="n3-map" style="height:${h + 40}px"><div style="position:absolute;left:0;top:${-off}px">${K.mapSVG(theme, v, { labels: true })}</div>${dots}${ranks}${sel}<div class="you" style="left:${yx}px;top:${yy - off}px"></div></div>`
  }
  const seg = (mode) => `<div class="seg n3-seg"><div class="${mode === 'bikes' ? 'on' : ''}">Bikes</div><div class="${mode === 'ebikes' ? 'on' : ''}">${I.bolt('var(--ebike)', 12)}E-bikes</div><div class="${mode === 'docks' ? 'on' : ''}">Docks</div></div>`
  function row(s, i, mode) {
    const n = val(s, mode), lvl = K.level(n)
    const p = K.atArrival(s), b = K.bucket(p)
    const sub = mode === 'docks' ? `${s.walk} min · ${K.fmtDist(s.dist)}` : `${s.walk} min · ${b === 'high' ? 'likely still there' : b === 'medium' ? 'may be gone' : 'probably gone'} when you arrive`
    const split = mode === 'bikes' ? (s.e ? `<small>${s.m}${s.e ? ` + <span style="color:var(--ebike)">${I.bolt('var(--ebike)', 9)}${s.e}</span>` : ''}</small>` : `<small>bikes</small>`) : mode === 'ebikes' ? `<small>e-bikes</small>` : `<small>docks</small>`
    return `<div class="n3-row">${badge(i + 1, lvl, 26)}<div class="nm"><b>${s.name}</b><span class="${b}">${sub}</span></div><div class="ct"><b>${n}</b>${split}</div></div>`
  }

  const css = `
.n3-map{position:absolute;left:0;right:0;top:0;overflow:hidden}
.n3-dot{position:absolute;width:11px;height:11px;margin:-5.5px 0 0 -5.5px;border-radius:6px;box-shadow:0 0 0 1.5px var(--card)}
.n3-dot.plenty{background:var(--plenty)}
.n3-dot.few{background:var(--card);box-shadow:inset 0 0 0 3px var(--fewBg),0 0 0 1px var(--card)}
.n3-dot.none,.n3-dot.closed{width:7px;height:7px;margin:-3.5px 0 0 -3.5px;background:var(--card);box-shadow:inset 0 0 0 1.5px var(--none)}
.n3-rk{position:absolute;transform:translate(-50%,-50%);z-index:3}
.n3-badge{border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;flex:none;box-shadow:0 1px 4px rgba(0,0,0,.25)}
.n3-badge.plenty{background:var(--plenty);color:#fff}
.phone[data-theme=dark] .n3-badge.plenty{color:#002a0c}
.n3-badge.few{background:var(--card);color:var(--few);box-shadow:inset 0 0 0 2.5px var(--fewBg),0 1px 4px rgba(0,0,0,.25)}
.n3-badge.none{background:var(--card);color:var(--none);box-shadow:inset 0 0 0 1.5px var(--none)}
.n3-sheet{position:absolute;left:0;right:0;bottom:0;background:var(--card);border-radius:30px 30px 0 0;box-shadow:0 -4px 20px rgba(0,0,0,.12);z-index:10;padding:0 0 110px}
.n3-hd{display:flex;align-items:center;justify-content:space-between;padding:12px 20px 0}
.n3-hd h2{font-size:24px;font-weight:700;margin:0;letter-spacing:-.01em}
.n3-seg{margin:10px 16px 8px;height:36px;font-size:14px}
.n3-row{display:flex;align-items:center;gap:12px;padding:8px 20px;border-bottom:.5px solid var(--sep)}
.n3-row .nm{flex:1;min-width:0}
.n3-row .nm b{display:block;font-size:16.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.n3-row .nm span{font-size:13.5px;color:var(--ink2)}
.n3-row .nm span.medium{color:var(--few)}.n3-row .nm span.low{color:var(--accent)}
.n3-row .ct{text-align:right;min-width:48px}
.n3-row .ct b{display:block;font-size:26px;font-weight:700;letter-spacing:-.02em;line-height:1}
.n3-row .ct small{font-size:12.5px;color:var(--ink2);font-weight:600;display:inline-flex;align-items:center;gap:1px}
.n3-skip{padding:2px 20px 6px;font-size:13.5px;color:var(--ink2);display:flex;align-items:center;gap:8px}
.n3-det{padding:12px 20px 0}
.n3-back{display:flex;align-items:center;gap:4px;color:var(--accent);font-size:16px;font-weight:500}
.n3-det h2{font-size:26px;font-weight:700;margin:8px 0 2px;letter-spacing:-.01em}
.n3-det .sub{font-size:15px;color:var(--ink2);display:flex;align-items:center;gap:6px}
.n3-tbl{display:grid;grid-template-columns:repeat(4,1fr);margin:18px 0 0;border-top:.5px solid var(--sep);border-bottom:.5px solid var(--sep)}
.n3-tbl>div{padding:12px 0;text-align:center;border-right:.5px solid var(--sep)}
.n3-tbl>div:last-child{border:0}
.n3-tbl b{display:block;font-size:34px;font-weight:700;letter-spacing:-.02em;line-height:1.05}
.n3-tbl span{font-size:12.5px;color:var(--ink2);font-weight:500;display:inline-flex;align-items:center;gap:3px}
.n3-grp{margin-top:18px}
.n3-grp h3{font-size:13px;color:var(--ink2);text-transform:uppercase;letter-spacing:.04em;margin:0 0 4px;font-weight:600}
.n3-fr{display:flex;align-items:center;padding:9px 0;border-bottom:.5px solid var(--sep);font-size:16px}
.n3-fr .t{width:80px;font-weight:600}.n3-fr .c{color:var(--ink2);flex:1}
.n3-fr .w{font-weight:700;display:flex;align-items:center;gap:8px}
.n3-btns{display:flex;gap:10px;margin-top:18px}
.n3-btns .btn{flex:1}
.n3-fav{position:absolute;inset:0;background:var(--bg);padding-top:54px}
.n3-fav .lg-title{padding:10px 20px 10px}
.n3-th{display:grid;grid-template-columns:1fr 50px 44px 54px;padding:0 32px 6px;font-size:12px;font-weight:600;color:var(--ink2);text-transform:uppercase;letter-spacing:.04em;text-align:right}
.n3-th span:first-child{text-align:left}
.n3-tb{margin:0 16px;background:var(--card);border-radius:20px;overflow:hidden}
.n3-tr{display:grid;grid-template-columns:1fr 50px 44px 54px;align-items:center;padding:11px 16px;border-bottom:.5px solid var(--sep);text-align:right}
.n3-tr:last-child{border:0}
.n3-tr .nm{text-align:left;min-width:0}
.n3-tr .nm b{display:block;font-size:16px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.n3-tr .nm span{font-size:13px;color:var(--ink2)}
.n3-tr .v{font-size:22px;font-weight:700;letter-spacing:-.02em}
.n3-tr .v.none{color:var(--none);font-weight:500}
.n3-tr .v.e{color:var(--ebike)}
.n3-tr .v.d{font-size:17px;font-weight:600;color:var(--ink2)}
.n3-tr .lvbar{display:inline-block;width:4px;height:22px;border-radius:2px;margin-left:6px;vertical-align:-3px}
.n3-ride{margin:12px 16px 2px;border-radius:18px;background:var(--accent);color:#fff;display:flex;align-items:center;gap:12px;padding:10px 14px}
.n3-ride .t{font-size:26px;font-weight:700;letter-spacing:-.02em;line-height:1}
.n3-ride .s{font-size:13px;opacity:.9}
`
  const tabs = (a) => K.tabBar(a, 'var(--accent)')
  const screens = {
    map(theme) {
      const list = nearest('bikes')
      const nearer = byDist.filter((s) => s.dist < list[list.length - 1].dist && s.bikes === 0).length
      return `${mapPart(theme, 'bikes')}${K.statusBar()}<div class="mapbtn" style="right:14px;top:${MAP_H - 120}px;width:44px;height:44px">${I.locate('var(--ebikeBg)', 18)}</div>
<div class="n3-sheet" style="top:${MAP_H - 24}px"><div class="grab"></div><div class="n3-hd"><h2>Nearest bikes</h2><span class="live"><i></i>${K.S.at}</span></div>${seg('bikes')}
<div class="n3-skip">${badge('0', 'none', 18)}${nearer} nearer stations have no bikes right now</div>
${list.map((s, i) => row(s, i, 'bikes')).join('')}</div>${tabs('Map')}${K.home()}`
    },
    sheet(theme) {
      const s = SEL, mins = [15, 30, 60], times = ['23:43', '23:58', '00:28']
      return `${mapPart(theme, 'bikes', { h: 230, center: { lat: 41.3862, lon: 2.1722 }, mpp: 2.6, ranked: [], sel: s })}${K.statusBar()}
<div class="n3-sheet" style="top:206px;padding:0"><div class="grab"></div><div class="n3-det">
<div style="display:flex;justify-content:space-between;align-items:center"><div class="n3-back">${I.chevron('var(--accent)', 13).replace('m4.5 2 4 4-4 4', 'm7.5 2-4 4 4 4')}Nearest</div><div style="display:flex;gap:8px"><div class="circ">${I.star('var(--fewBg)', 18, true)}</div><div class="circ">${I.x('currentColor', 12)}</div></div></div>
<h2>${s.name}</h2><div class="sub">${I.walk('currentColor', 16)}${s.walk} min · ${K.fmtDist(s.dist)} · <span class="live"><i></i>${K.S.at}</span></div>
<div class="n3-tbl"><div><b>${s.m}</b><span>${I.bike('currentColor', 13)}Mech.</span></div><div><b style="color:var(--ebike)">${s.e}</b><span>${I.bolt('var(--ebike)', 11)}E-bike</span></div><div><b>${s.d}</b><span>Docks</span></div><div><b style="color:var(--ink2)">${s.x}</b><span>Out of use</span></div></div>
<div class="n3-grp"><h3>Chance of a bike</h3>${s.p.map((p, i) => `<div class="n3-fr"><span class="t">+${mins[i]} min</span><span class="c">${times[i]}</span><span class="w">${K.BUCKET_WORD[K.bucket(p)]}<span style="color:var(--ink2);font-weight:500">${Math.round(p * 100)}%</span></span></div>`).join('')}</div>
<div class="n3-btns"><div class="btn primary">${I.lock('#fff', 18)}Unlock<span class="soon">soon</span></div><div class="btn tint">${I.walk('currentColor', 18)}Directions</div></div>
</div></div>${K.home()}`
    },
    favs(theme) {
      return `<div class="n3-fav">${K.statusBar()}<div class="lg-title">Favourites</div>
<div class="n3-th"><span>Station</span><span>Bikes</span><span>⚡</span><span>Docks</span></div>
<div class="n3-tb">${FAVS.map((s) => { const l = K.level(s.bikes); return `<div class="n3-tr"><div class="nm"><b>${s.name}</b><span>${s.walk} min · ${K.fmtDist(s.dist)}</span></div><div class="v ${l === 'none' ? 'none' : ''}">${s.bikes}</div><div class="v e ${s.e ? '' : 'none'}" style="${s.e ? '' : 'color:var(--none)'}">${s.e}</div><div class="v d">${s.d}</div></div>` }).join('')}</div>
<div style="padding:12px 32px;font-size:13px;color:var(--ink2)">Sorted by walking time · ${K.S.at}</div></div>${tabs('Favourites')}${K.home()}`
    },
    ride(theme) {
      const list = nearest('docks')
      return `${mapPart(theme, 'docks', { ranked: list })}${K.statusBar()}
<div class="n3-sheet" style="top:${MAP_H - 24}px"><div class="grab"></div>
<div class="n3-ride">${I.bike('#fff', 24)}<div style="flex:1"><div class="t">12:47</div><div class="s">Mechanical · from ${RIDE_FROM.name}</div></div></div>
<div class="n3-hd" style="padding-top:8px"><h2 style="font-size:20px">Nearest free docks</h2><span class="live"><i></i>${K.S.at}</span></div>
${list.slice(0, 4).map((s, i) => row(s, i, 'docks')).join('')}</div>${tabs('Map')}${K.home()}`
    },
  }

  K.directions.push({
    n: 3, id: 'nearest', file: '3-nearest.html', name: 'Nearest',
    line: 'List first: the five nearest stations that have a bike, with walking time and whether it’ll still be there, over a small map of dots.',
    idea: 'The question is “where is the nearest bike?”, and a list ranked by walking time answers it more directly than a map. The sheet starts at the medium detent with the five nearest stations that actually have a bike, each with its count, the e-bike share and a plain-words forecast for when you arrive. The map above is context only: small dots (filled, ringed, hollow) and numbered badges matching the list. Empty stations are not listed; one line says how many nearer ones were skipped.',
    rules: [
      ['Pin', 'No numbers on the map. 11 pt dots: filled = plenty, ringed = few, small hollow = none. The five listed stations get numbered badges with the same fill.'],
      ['Sheet', 'The list row opens into the same sheet: four counts in a table row, the forecast as a native table with times and %.'],
      ['Ride', 'The list turns into “Nearest free docks”, with the timer as the sheet’s first row.'],
    ],
    notes: {
      map: 'Bikes mode. Pl. Catalunya’s empty stations are skipped; the list starts at the nearest one with a bike.',
      sheet: 'Tapping row 2 pushes the station into the same sheet (large detent), with a back button to the list.',
      favs: 'A plain table: bikes, e-bikes, docks per row. The densest of the four.',
      ride: 'Riding: the timer leads the sheet and the list ranks free docks.',
    },
    css, screens,
  })
})()
