// Direction 4 — Arrival: a card answers "is there a bike, and will it still be there when I get there?"
(function () {
  const K = Kit, I = K.I
  const SEL = K.byId['53']
  const FAVS = ['63', '53', '58', '380', '66'].map((id) => K.byId[id])
  const RIDE_FROM = K.byId['395']
  // best bet: walking time plus a penalty for a low chance of a bike on arrival
  const score = (s, n) => s.walk + (1 - (K.atArrival(s) ?? 0.5)) * 15 + (n <= 1 ? 5 : 0)
  const bets = K.stations.filter((s) => s.open && s.bikes > 0).sort((a, b) => score(a, a.bikes) - score(b, b.bikes))
  const dockBets = K.stations.filter((s) => s.open && s.d > 2).sort((a, b) => a.dist - b.dist)
  const LC = { plenty: 'var(--plentyBg)', few: 'var(--fewBg)', none: 'var(--none)', closed: 'var(--none)' }

  // battery pin: empty / one third / full, plus a blue bolt notch when e-bikes are there
  function battery(lvl, e, scale = 1) {
    const w = 26 * scale, h = 14 * scale
    const fill = lvl === 'plenty' ? 1 : lvl === 'few' ? 0.34 : 0
    const inner = (w - 6 * scale) * fill
    return `<svg width="${w + 4 * scale}" height="${h}" viewBox="0 0 ${w + 4 * scale} ${h}"><rect x="${0.75 * scale}" y="${0.75 * scale}" width="${w - 1.5 * scale}" height="${h - 1.5 * scale}" rx="${4 * scale}" fill="var(--card)" stroke="${lvl === 'none' || lvl === 'closed' ? 'var(--none)' : 'var(--ink)'}" stroke-width="${1.5 * scale}" ${lvl === 'closed' ? `stroke-dasharray="${2 * scale} ${2 * scale}"` : ''}/>${fill ? `<rect x="${3 * scale}" y="${3 * scale}" width="${inner}" height="${h - 6 * scale}" rx="${2 * scale}" fill="${LC[lvl]}"/>` : ''}<rect x="${w + 0.5 * scale}" y="${h / 2 - 2.5 * scale}" width="${2.5 * scale}" height="${5 * scale}" rx="${1 * scale}" fill="${lvl === 'none' || lvl === 'closed' ? 'var(--none)' : 'var(--ink)'}"/>${e ? `<g transform="translate(${w - 9 * scale} ${1.5 * scale}) scale(${0.95 * scale})"><path d="M6.9 .6 2 6.9h3.3L4.6 11.4 9.9 4.9H6.5z" fill="var(--ebikeBg)" stroke="var(--card)" stroke-width="1.2"/></g>` : ''}</svg>`
  }
  function pins(v, mode, hi = []) {
    return K.layout(K.stations, v, 15, (s) => (hi.includes(s) ? 1e6 - hi.indexOf(s) : -s.dist))
      .map(({ s, xy, full }) => {
        const n = mode === 'docks' ? s.d : s.bikes, lvl = K.level(n, s.open)
        const h = hi.indexOf(s)
        if (h >= 0) return `<div class="a4-pin hi${h === 0 ? ' first' : ''}" style="left:${xy[0].toFixed(1)}px;top:${xy[1].toFixed(1)}px"><b>${n}</b>${battery(lvl, mode === 'docks' ? 0 : s.e, h === 0 ? 1.15 : 1)}</div>`
        return `<div class="a4-pin" style="left:${xy[0].toFixed(1)}px;top:${xy[1].toFixed(1)}px">${full ? battery(lvl, mode === 'docks' ? 0 : s.e) : `<i class="a4-dot ${lvl}"></i>`}</div>`
      })
      .join('')
  }
  function mapScreen(theme, o = {}) {
    const v = K.view(o.view || { ay: 0.36 })
    return `${K.mapSVG(theme, v)}<div class="a4-pins">${pins(v, o.mode || 'bikes', o.hi || [])}</div><div class="you" style="left:${v.you[0]}px;top:${v.you[1]}px"></div>${K.statusBar()}`
  }
  const chips = (mode) => `<div class="a4-chips"><div class="${mode === 'bikes' ? 'on' : ''}">${I.bike('currentColor', 16)}Bikes</div><div class="${mode === 'docks' ? 'on' : ''}">${I.dock('currentColor', 16)}Docks</div><div>${I.bolt('var(--ebike)', 12)}E-bikes</div><span class="live"><i></i>${K.S.at}</span></div>`
  const verdict = (p) => {
    const b = K.bucket(p)
    return b === 'high' ? ['high', '✓', 'Very likely still there when you arrive'] : b === 'medium' ? ['medium', '~', 'Might be taken before you arrive'] : ['low', '!', 'Probably gone before you arrive']
  }
  function card(s, i) {
    const p = K.atArrival(s), [cls, mark, text] = verdict(p)
    const lvl = K.level(s.bikes)
    return `<div class="a4-card">
<div class="kick">${i === 0 ? 'Best bet' : `Option ${i + 1}`} · ${s.walk} min walk</div>
<div class="hl"><b>${s.bikes}</b><span>${s.bikes === 1 ? 'bike' : 'bikes'}${s.e ? ` <em>${I.bolt('var(--ebike)', 13)}${s.e} e-bike</em>` : ''}</span><div style="margin-left:auto">${battery(lvl, 0, 1.7)}</div></div>
<div class="st">${s.name}</div>
<div class="vd ${cls}"><i>${mark}</i>${text}<span>${Math.round(p * 100)}%</span></div>
</div>`
  }
  const stack = (cards, n) => `<div class="a4-stack"><div class="ghost g2"></div><div class="ghost g1"></div>${cards}<div class="a4-dots">${Array.from({ length: n }, (_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div></div>`

  const css = `
.a4-pins{position:absolute;inset:0;z-index:5}
.a4-pin{position:absolute;transform:translate(-50%,-50%);line-height:0;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.3))}
.a4-pin.hi{display:flex;align-items:center;gap:4px;background:var(--card);padding:4px 7px 4px 8px;border-radius:14px;box-shadow:0 2px 8px rgba(0,0,0,.2);filter:none}
.a4-pin.hi b{font-size:15px;font-weight:700;line-height:1}
.a4-pin.hi.first{outline:2.5px solid var(--ink);z-index:2}
.a4-dot{display:block;width:8px;height:8px;border-radius:2.5px;border:1.5px solid var(--ink);background:var(--card)}
.a4-dot.plenty{background:var(--plentyBg)}.a4-dot.few{background:linear-gradient(90deg,var(--fewBg) 45%,var(--card) 45%)}
.a4-dot.none,.a4-dot.closed{border-color:var(--none);width:6px;height:6px}
.a4-chips{position:absolute;top:58px;left:12px;right:12px;z-index:20;display:flex;gap:6px;align-items:center}
.a4-chips>div{height:36px;padding:0 12px;border-radius:18px;background:var(--glass);box-shadow:0 1px 8px rgba(0,0,0,.14);display:flex;align-items:center;gap:5px;font-size:14px;font-weight:600}
.a4-chips>div.on{background:var(--ink);color:var(--card)}
.a4-chips .live{margin-left:auto;background:var(--glass);padding:5px 9px;border-radius:14px;font-size:12.5px}
.a4-stack{position:absolute;left:14px;right:14px;bottom:104px;z-index:21}
.a4-stack .ghost{position:absolute;left:14px;right:14px;top:-10px;height:60px;border-radius:26px;background:var(--card);opacity:.6;box-shadow:0 2px 10px rgba(0,0,0,.12)}
.a4-stack .ghost.g2{left:28px;right:28px;top:-19px;opacity:.35}
.a4-card{position:relative;border-radius:28px;background:var(--card);box-shadow:0 10px 30px rgba(0,0,0,.2),0 0 0 .5px var(--sep);padding:16px 18px 16px}
.a4-card .kick{font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--ink2)}
.a4-card .hl{display:flex;align-items:baseline;gap:8px;margin-top:4px}
.a4-card .hl b{font-size:56px;font-weight:700;letter-spacing:-.03em;line-height:.95}
.a4-card .hl span{font-size:20px;font-weight:600}
.a4-card .hl em{font-style:normal;color:var(--ebike);font-size:16px;display:inline-flex;align-items:center;gap:1px;margin-left:4px}
.a4-card .st{font-size:17px;color:var(--ink);margin-top:4px;font-weight:500}
.a4-card .vd{display:flex;align-items:center;gap:8px;margin-top:12px;padding:10px 12px;border-radius:14px;font-size:15px;font-weight:600;background:var(--fill)}
.a4-card .vd i{width:22px;height:22px;border-radius:11px;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:13px;font-weight:800;color:#fff;flex:none}
.a4-card .vd.high i{background:var(--plenty)}.a4-card .vd.medium i{background:var(--fewBg)}.a4-card .vd.low i{background:var(--none)}
.a4-card .vd span{margin-left:auto;color:var(--ink2);font-weight:500}
.a4-dots{display:flex;justify-content:center;gap:6px;margin-top:9px}
.a4-dots i{width:7px;height:7px;border-radius:4px;background:var(--ink3);display:block}.a4-dots i.on{background:var(--ink)}
.a4-sh{padding:6px 20px 0}
.a4-sh h2{font-size:24px;font-weight:700;margin:10px 0 2px;letter-spacing:-.01em}
.a4-sh .sub{font-size:15px;color:var(--ink2);display:flex;gap:6px;align-items:center}
.a4-q{font-size:20px;font-weight:700;margin:18px 0 30px;letter-spacing:-.01em}
.a4-tl{position:relative;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;align-items:end}
.a4-tl .c{display:flex;flex-direction:column;align-items:center;gap:6px}
.a4-tl .bar{width:100%;height:86px;border-radius:14px;background:var(--fill);position:relative;overflow:hidden;border:1.5px solid var(--sep)}
.a4-tl .bar i{position:absolute;left:0;right:0;bottom:0;background:var(--plentyBg);display:block}
.a4-tl .bar i.medium{background:var(--fewBg)}.a4-tl .bar i.low{background:var(--none)}
.a4-tl .bar b{position:absolute;left:0;right:0;top:8px;text-align:center;font-size:17px;font-weight:700}
.a4-tl .t{font-size:13px;font-weight:600;color:var(--ink2)}
.a4-tl .w{font-size:14px;font-weight:700;margin-top:-4px}
.a4-arr{position:absolute;top:-22px;left:calc(12.5% + 4px);font-size:12px;font-weight:700;color:var(--ebike);display:flex;align-items:center;gap:4px;white-space:nowrap}
.a4-counts{display:flex;gap:8px;margin-top:18px;flex-wrap:wrap}
.a4-counts div{height:34px;padding:0 12px;border-radius:17px;background:var(--fill);display:flex;align-items:center;gap:6px;font-size:15px;font-weight:600}
.a4-counts b{font-size:17px}
.a4-fav{position:absolute;inset:0;background:var(--bg);padding-top:54px}
.a4-fav .lg-title{padding:10px 20px 12px}
.a4-fl{display:flex;flex-direction:column;gap:10px;padding:0 16px}
.a4-fc{background:var(--card);border-radius:22px;padding:14px 16px;display:flex;align-items:center;gap:14px}
.a4-fc .n{font-size:40px;font-weight:700;letter-spacing:-.03em;width:52px;text-align:center;line-height:1}
.a4-fc .n.none{color:var(--none)}
.a4-fc .m{flex:1;min-width:0}
.a4-fc .m b{display:block;font-size:16.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.a4-fc .m span{font-size:13.5px;color:var(--ink2);display:flex;align-items:center;gap:5px;margin-top:2px}
.a4-fc .lvw{font-size:13px;font-weight:700;text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.a4-ride{display:flex;align-items:center;gap:10px;margin-bottom:10px;padding:10px 14px;border-radius:22px;background:var(--accent);color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.2)}
.a4-ride .t{font-size:24px;font-weight:700;letter-spacing:-.02em}
.a4-ride .s{font-size:13px;opacity:.9;margin-left:auto;text-align:right;line-height:1.25}
`
  const screens = {
    map(theme) {
      const top = bets.slice(0, 3)
      return `${mapScreen(theme, { hi: top })}${chips('bikes')}<div class="mapbtn" style="right:14px;top:110px;width:44px;height:44px">${I.locate('var(--ebikeBg)', 18)}</div>${stack(card(top[0], 0), 5)}${K.tabBar('Map', 'var(--accent)')}${K.home()}`
    },
    sheet(theme) {
      const s = SEL
      const pNow = s.bikes > 0 ? 1 : 0
      const cols = [['Now', pNow], ['+15', s.p[0]], ['+30', s.p[1]], ['+60', s.p[2]]]
      return `${mapScreen(theme, { view: { center: s, ay: 0.2 }, hi: [s] })}
<div class="sheet" style="height:588px"><div class="grab"></div><div class="a4-sh">
<div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:-36px"><div class="circ">${I.star('var(--fewBg)', 18, true)}</div><div class="circ">${I.x('currentColor', 12)}</div></div>
<h2>${s.name}</h2><div class="sub">${I.walk('currentColor', 16)}${s.walk} min · ${K.fmtDist(s.dist)} · <span class="live"><i></i>${K.S.at}</span></div>
<div class="a4-q">Will there be a bike?</div>
<div class="a4-tl"><div class="a4-arr">▼ you arrive in ${s.walk} min</div>${cols.map(([t, p]) => { const b = K.bucket(p); return `<div class="c"><div class="bar"><i class="${b}" style="height:${Math.round(p * 100)}%"></i><b>${Math.round(p * 100)}%</b></div><div class="t">${t}</div><div class="w">${t === 'Now' ? (s.bikes ? `${s.bikes} bikes` : 'None') : K.BUCKET_WORD[b]}</div></div>` }).join('')}</div>
<div class="a4-counts"><div>${I.bike('currentColor', 16)}<b>${s.m}</b>mechanical</div><div style="color:var(--ebike)">${I.bolt('var(--ebike)', 12)}<b>${s.e}</b>e-bike</div><div>${I.dock('currentColor', 16)}<b>${s.d}</b>docks</div><div style="color:var(--ink2)">${I.wrench('currentColor', 14)}<b>${s.x}</b>out of use</div></div>
<div style="display:flex;gap:10px;margin-top:18px"><div class="btn primary" style="flex:1">${I.lock('#fff', 18)}Unlock<span class="soon">soon</span></div><div class="btn tint" style="flex:1">${I.walk('currentColor', 18)}Directions</div></div>
</div></div>${K.home()}`
    },
    favs(theme) {
      return `<div class="a4-fav">${K.statusBar()}<div class="lg-title">Favourites</div><div class="a4-fl">${FAVS.map((s) => {
        const lvl = K.level(s.bikes, s.open), p = K.atArrival(s), b = K.bucket(p)
        return `<div class="a4-fc"><div class="n ${lvl === 'none' ? 'none' : ''}">${s.bikes}</div><div class="m"><b>${s.name}</b><span>${s.walk} min${s.e ? ` · <span style="color:var(--ebike);display:inline-flex;align-items:center">${I.bolt('var(--ebike)', 11)}${s.e} e-bike</span>` : ''} · ${s.d} docks</span></div><div class="lvw">${battery(lvl, 0, 1.3)}<span style="color:${lvl === 'none' ? 'var(--none)' : 'var(--ink2)'}">${lvl === 'none' ? (b === 'low' ? 'None' : `None · ${K.BUCKET_WORD[b].toLowerCase()} later`) : K.LEVEL_WORD[lvl]}</span></div></div>`
      }).join('')}</div></div>${K.tabBar('Favourites', 'var(--accent)')}${K.home()}`
    },
    ride(theme) {
      const top = dockBets.slice(0, 1), s = top[0]
      const c = `<div class="a4-card"><div class="kick">Nearest dock · ${s.walk} min by bike</div><div class="hl"><b>${s.d}</b><span>free docks</span><div style="margin-left:auto">${battery(K.level(s.d), 0, 1.7)}</div></div><div class="st">${s.name}</div><div class="vd high"><i>✓</i>Room to dock now<span>${s.cap} total</span></div></div>`
      return `${mapScreen(theme, { mode: 'docks', hi: top })}<div class="a4-stack"><div class="a4-ride">${I.bike('#fff', 22)}<span class="t">12:47</span><span class="s">Mechanical · from<br>${RIDE_FROM.name}</span></div>${c}<div class="a4-dots">${[1, 0, 0, 0].map((x) => `<i class="${x ? 'on' : ''}"></i>`).join('')}</div></div>${K.tabBar('Map', 'var(--accent)')}${K.home()}`
    },
  }

  K.directions.push({
    n: 4, id: 'arrival', file: '4-arrival.html', name: 'Arrival',
    line: 'A swipeable card answers the question in a sentence (“3 bikes, 3 min walk, very likely still there”); the map shows battery-style pins.',
    idea: 'The app already knows your walking time and the chance of a bike at +15/+30/+60, so it can do the sum for you. The bottom card is the best bet, ranked by walking time and by how likely a bike still is when you get there, written as a sentence; swipe for the next one. The map stays quiet: each station is a tiny battery that is empty, a third full or full (few/plenty), with a blue bolt when e-bikes are there. The three cards’ stations are labelled with their count. The station sheet leads with “Will there be a bike?” as a four-step timeline marked with when you arrive.',
    rules: [
      ['Pin', 'Battery glyph: empty outline = none, one-third fill = few, full = plenty; bolt notch = e-bikes. Cards’ stations get a count label; the best bet is outlined.'],
      ['Sheet', 'Timeline Now / +15 / +30 / +60 as filled bars with %, an arrow at your arrival time, then the four counts as chips.'],
      ['Ride', 'The card stack switches to docks, with the timer stacked on top of the card.'],
    ],
    notes: {
      map: 'Bikes mode. The best bet is the nearest station likely to still have a bike when you arrive.',
      sheet: 'Opened from a card. The question is the heading; the timeline answers it.',
      favs: 'Cards with the count, the battery and the level as a word.',
      ride: 'Riding: the nearest station with room, plus the timer.',
    },
    css, screens,
  })
})()
