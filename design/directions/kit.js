// Shared kit for the Bicing design directions: station data, a simplified street map of the
// Eixample and Ciutat Vella around Plaça Catalunya, phone chrome, icons and small helpers.
// Every direction file draws its own pins, sheet, favourites and ride banner on top of this.
(function () {
  const S = window.SNAPSHOT
  const LAT0 = 41.387, LON0 = 2.1698, MLAT = 111320, MLON = 111320 * Math.cos((LAT0 * Math.PI) / 180)
  const A = (44 * Math.PI) / 180, SA = Math.sin(A), CA = Math.cos(A) // Eixample grid: streets run at 44° / 134°
  const en = (lat, lon) => [(lon - LON0) * MLON, (lat - LAT0) * MLAT]
  const uv2en = (u, v) => [u * SA - v * CA, u * CA + v * SA]
  const en2uv = (E, N) => [E * SA + N * CA, -E * CA + N * SA]

  const YOU = { lat: 41.3879, lon: 2.1703, label: 'Pl. Catalunya, by Pg. de Gràcia' }
  const [YE, YN] = en(YOU.lat, YOU.lon)

  const stations = S.rows.map((r) => {
    const [E, N] = en(r[2], r[3])
    const dist = Math.hypot(E - YE, N - YN) * 1.25 // street distance, not straight line
    return {
      id: r[0], name: r[1], lat: r[2], lon: r[3], m: r[4], e: r[5], d: r[6], x: r[7], cap: r[8], open: r[9] === 1,
      p: [r[10], r[11], r[12]], bikes: r[4] + r[5], E, N, dist, walk: Math.max(1, Math.round(dist / 80)),
    }
  })
  const byId = Object.fromEntries(stations.map((s) => [s.id, s]))

  // none / few / plenty, the one colour semantic every direction keeps
  const level = (n, open = true) => (!open ? 'closed' : n === 0 ? 'none' : n <= 4 ? 'few' : 'plenty')
  const LEVEL_WORD = { none: 'None', few: 'Few', plenty: 'Plenty', closed: 'Closed' }
  // Smou buckets the prediction as low < 39% ≤ medium < 74% ≤ high
  const bucket = (p) => (p == null ? 'unknown' : p < 0.39 ? 'low' : p < 0.74 ? 'medium' : 'high')
  const BUCKET_WORD = { low: 'Low', medium: 'Medium', high: 'High', unknown: '–' }
  const fmtDist = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`)
  // the prediction slot that matches the walk: ≤ 15 min → +15, ≤ 30 → +30, else +60
  const atArrival = (s) => s.p[s.walk <= 15 ? 0 : s.walk <= 30 ? 1 : 2]

  // ---------- view & projection ----------
  function view(o = {}) {
    const c = o.center || YOU
    const [cE, cN] = en(c.lat, c.lon)
    const v = { w: 390, h: 844, mpp: o.mpp || 2.6, ay: o.ay ?? 0.5, cE, cN }
    v.pt = (E, N) => [v.w / 2 + (E - v.cE) / v.mpp, v.h * v.ay - (N - v.cN) / v.mpp]
    v.at = (s) => v.pt(s.E, s.N)
    v.you = v.pt(YE, YN)
    v.uv = (u, v2) => v.pt(...uv2en(u, v2))
    v.inside = (x, y, pad = 0) => x > -pad && x < v.w + pad && y > -pad && y < v.h + pad
    return v
  }

  // ---------- map palette ----------
  const MAP = {
    light: { land: '#F2EFE9', block: '#EAE6DE', road: '#FFFFFF', major: '#FFFFFF', casing: '#DDD8CF', park: '#CDE6C0', parkPath: '#E4F1DC', water: '#A9D3EE', label: '#7B7770', labelHalo: '#F2EFE9', parkLabel: '#4E7B44' },
    dark: { land: '#1D1D1F', block: '#242427', road: '#36363A', major: '#46464B', casing: '#2C2C30', park: '#1F3324', parkPath: '#284030', water: '#13283A', label: '#8E8E93', labelHalo: '#1D1D1F', parkLabel: '#76A57C' },
  }

  // seeded PRNG so the old-town lanes are the same in every phone
  function rng(seed) {
    let t = seed >>> 0
    return () => {
      t += 0x6d2b79f5
      let r = Math.imul(t ^ (t >>> 15), 1 | t)
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296
    }
  }

  // Eixample's lower edge (Ronda Sant Antoni → Pl. Universitat → Pl. Catalunya → Urquinaona → Ronda Sant Pere), in grid metres
  const EDGE = [[-1800, 420], [-480, 255], [-118, 92], [118, 92], [356, 8], [1800, -160]]
  const edgeAt = (u) => {
    for (let i = 0; i < EDGE.length - 1; i++) {
      const [u0, v0] = EDGE[i], [u1, v1] = EDGE[i + 1]
      if (u >= u0 && u <= u1) return v0 + ((v1 - v0) * (u - u0)) / (u1 - u0)
    }
    return u < EDGE[0][0] ? EDGE[0][1] : EDGE[EDGE.length - 1][1]
  }
  const PITCH = 133.3
  const ROWS = { 290: 'Gran Via de les Corts Catalanes', 423: 'C. de la Diputació', 556: 'C. del Consell de Cent', 689: 'C. d’Aragó', 822: 'C. de València', 955: 'C. de Mallorca', 1088: 'C. de Provença' }
  const COLS = { 150: 'Passeig de Gràcia', 17: 'Rambla de Catalunya', [-116]: 'C. de Balmes', [-249]: 'C. d’Enric Granados', [-382]: 'C. d’Aribau', 283: 'C. de Pau Claris', 416: 'C. de Roger de Llúria', 549: 'C. del Bruc', 682: 'C. de Girona' }
  const MAJOR_U = new Set([150, 17]), MAJOR_V = new Set([290])

  const mapCache = {}
  function mapSVG(theme, v, opts = {}) {
    const key = [theme, v.cE.toFixed(1), v.cN.toFixed(1), v.mpp, v.ay, opts.labels !== false, opts.h || v.h].join('|')
    if (mapCache[key]) return mapCache[key]
    const P = MAP[theme]
    const k = 1 / v.mpp
    const f = (n) => n.toFixed(1)
    const pts = (arr) => arr.map(([u, vv]) => v.uv(u, vv).map(f).join(',')).join(' ')
    const line = (arr) => 'M' + arr.map(([u, vv]) => v.uv(u, vv).map(f).join(',')).join('L')
    let out = `<svg class="map" viewBox="0 0 ${v.w} ${opts.h || v.h}" width="${v.w}" height="${opts.h || v.h}" xmlns="http://www.w3.org/2000/svg">`
    out += `<rect width="100%" height="100%" fill="${P.land}"/>`
    // Eixample area: road-coloured underlay clipped to the district, then chamfered blocks on top
    const eix = [[-1800, 2000], [1800, 2000], ...EDGE.slice().reverse()]
    out += `<defs><clipPath id="eix-${theme}"><polygon points="${pts(eix)}"/></clipPath></defs>`
    out += `<g clip-path="url(#eix-${theme})"><polygon points="${pts(eix)}" fill="${P.road}"/>`
    const half = (line, major) => (major.has(line) ? (line === 290 ? 25 : 22) : 10)
    const us = [], vs = []
    for (let u = 150 - PITCH * 12; u <= 150 + PITCH * 12; u += PITCH) us.push(Math.round(u))
    for (let vv = 290 - PITCH * 4; vv <= 290 + PITCH * 14; vv += PITCH) vs.push(Math.round(vv))
    let blocks = ''
    for (let i = 0; i < us.length - 1; i++) {
      for (let j = 0; j < vs.length - 1; j++) {
        const u0 = us[i] + half(us[i], MAJOR_U), u1 = us[i + 1] - half(us[i + 1], MAJOR_U)
        const v0 = vs[j] + half(vs[j], MAJOR_V), v1 = vs[j + 1] - half(vs[j + 1], MAJOR_V)
        const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2
        if (cv + 70 < edgeAt(cu)) continue
        const [x, y] = v.uv(cu, cv)
        if (!v.inside(x, y, 80)) continue
        const c = 16 // the xamfrà: Cerdà's cut corners
        blocks += `<polygon points="${pts([[u0 + c, v0], [u1 - c, v0], [u1, v0 + c], [u1, v1 - c], [u1 - c, v1], [u0 + c, v1], [u0, v1 - c], [u0, v0 + c]])}"/>`
      }
    }
    out += `<g fill="${P.block}">${blocks}</g></g>`
    // Ciutat Vella: a mesh of narrow lanes
    const R = rng(7)
    const grid = {}
    const step = 62
    for (let u = -1500; u <= 1500; u += step) for (let vv = -1700; vv <= 300; vv += step) {
      grid[u + ',' + vv] = [u + (R() - 0.5) * 34, vv + (R() - 0.5) * 34]
    }
    let lanes = ''
    for (const key2 in grid) {
      const [u, vv] = key2.split(',').map(Number)
      const a = grid[key2]
      if (a[1] > edgeAt(a[0]) - 14) continue
      for (const [du, dv] of [[step, 0], [0, step], [step, step]]) {
        const b = grid[u + du + ',' + (vv + dv)]
        if (!b || b[1] > edgeAt(b[0]) - 14) continue
        if (du && dv && R() > 0.18) continue
        if (R() < 0.22) continue
        const [x1, y1] = v.uv(...a), [x2, y2] = v.uv(...b)
        if (!v.inside(x1, y1, 60) && !v.inside(x2, y2, 60)) continue
        lanes += `M${f(x1)},${f(y1)}L${f(x2)},${f(y2)}`
      }
    }
    out += `<path d="${lanes}" stroke="${P.road}" stroke-width="${f(7 * k)}" stroke-linecap="round" fill="none"/>`
    // named old-town streets
    const OLD = [
      { n: 'La Rambla', w: 30, p: [[-104, -112], [-150, -300], [-172, -478], [-190, -680], [-180, -840], [-230, -1100], [-262, -1320]] },
      { n: 'Via Laietana', w: 26, p: [[356, 8], [372, -250], [388, -520], [405, -900], [420, -1300]] },
      { n: 'Portal de l’Àngel', w: 14, p: [[100, -112], [170, -230], [232, -360], [262, -470]] },
      { n: 'C. de Pelai', w: 16, p: [[-118, 0], [-300, 120], [-470, 230]] },
      { n: 'C. del Carme', w: 10, p: [[-178, -560], [-360, -540], [-560, -520]] },
      { n: 'C. de l’Hospital', w: 10, p: [[-186, -700], [-400, -700], [-600, -690]] },
      { n: 'C. de Ferran', w: 10, p: [[-186, -760], [10, -780], [200, -800]] },
      { n: 'Rambla del Raval', w: 34, p: [[-580, -600], [-600, -700], [-620, -800]] },
      { n: 'C. Fontanella', w: 14, p: [[118, 60], [240, 30], [356, 8]] },
    ]
    for (const s of OLD) out += `<path d="${line(s.p)}" stroke="${P.road}" stroke-width="${f(s.w * k)}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
    // Rondas along the edge
    out += `<path d="${line(EDGE)}" stroke="${P.casing}" stroke-width="${f(32 * k + 1.2)}" fill="none" stroke-linejoin="round"/>`
    out += `<path d="${line(EDGE)}" stroke="${P.major}" stroke-width="${f(32 * k)}" fill="none" stroke-linejoin="round"/>`
    // Gran Via and Passeig de Gràcia get a casing so they read as the big roads
    for (const u of MAJOR_U) {
      const a = [[u, edgeAt(u) - 4], [u, 2000]]
      out += `<path d="${line(a)}" stroke="${P.casing}" stroke-width="${f((u === 150 ? 50 : 40) * k + 1.2)}" fill="none"/><path d="${line(a)}" stroke="${P.major}" stroke-width="${f((u === 150 ? 50 : 40) * k)}" fill="none"/>`
    }
    {
      const a = [[-1800, 290], [1800, 290]]
      out += `<path d="${line(a)}" stroke="${P.casing}" stroke-width="${f(52 * k + 1.2)}" fill="none"/><path d="${line(a)}" stroke="${P.major}" stroke-width="${f(52 * k)}" fill="none"/>`
    }
    // Plaça de Catalunya
    out += `<polygon points="${pts([[-112, 86], [112, 86], [112, -108], [-112, -108]])}" fill="${P.park}"/>`
    out += `<path d="${line([[-112, 86], [112, -108]])}${line([[112, 86], [-112, -108]])}" stroke="${P.parkPath}" stroke-width="${f(9 * k)}" fill="none"/>`
    const [pcx, pcy] = v.uv(0, -11)
    out += `<circle cx="${f(pcx)}" cy="${f(pcy)}" r="${f(34 * k)}" fill="${P.parkPath}"/>`
    // labels
    if (opts.labels !== false) {
      const label = (text, u, vv, ang, size = 10.5, col = P.label, weight = 500) => {
        const [x, y] = v.uv(u, vv)
        if (!v.inside(x, y, -14)) return ''
        return `<text x="${f(x)}" y="${f(y)}" transform="rotate(${ang} ${f(x)} ${f(y)})" text-anchor="middle" dominant-baseline="central" font-size="${size}" font-weight="${weight}" fill="${col}" stroke="${P.labelHalo}" stroke-width="3" paint-order="stroke" letter-spacing=".1">${text}</text>`
      }
      const ROW_ANG = -46, COL_ANG = 44
      let l = ''
      // street names sit mid-block, never on a crossing, staggered so neighbours don't stack
      const mid = en2uv(v.cE, v.cN)
      const ku = Math.round((mid[0] - 150) / PITCH), kv = Math.round((mid[1] - 290) / PITCH)
      const STAG = [0, 2, -1, 1, -2, 3, -3]
      const sparse = v.mpp > 3 // zoomed out: only the big streets get names
      Object.keys(ROWS).map(Number).filter((vv) => !sparse || MAJOR_V.has(vv)).sort((a, b) => a - b).forEach((vv, i) => {
        const long = vv === 290
        l += label(ROWS[vv], 150 + PITCH * (ku + STAG[i % 7] - (long ? 1 : 0)) + (long ? PITCH : PITCH / 2), vv, ROW_ANG, long ? 11 : 10)
      })
      Object.keys(COLS).map(Number).filter((u) => !sparse || MAJOR_U.has(u)).sort((a, b) => a - b).forEach((u, i) => {
        let at = 290 + PITCH * (kv + STAG[(i + 3) % 7]) + PITCH / 2
        while (at < edgeAt(u) + 40) at += PITCH // grid streets end at the Rondas
        l += label(COLS[u], u, at, COL_ANG, MAJOR_U.has(u) ? 11 : 10)
      })
      l += label('La Rambla', -165, -420, 82, 11)
      l += label('Via Laietana', 382, -420, 86, 11)
      l += label('Plaça de', -20, -50, ROW_ANG, 10.5, P.parkLabel, 600) + label('Catalunya', -20, -78, ROW_ANG, 10.5, P.parkLabel, 600)
      l += label('Ronda de Sant Pere', 760, -64, -55, 10)
      l += label('Ronda Universitat', -300, 170, -42, 10)
      l += label('Portal de l’Àngel', 190, -300, 59, 9.5)
      l += label('EL RAVAL', -520, -420, 0, 11, P.label, 700)
      l += label('BARRI GÒTIC', 140, -700, 0, 11, P.label, 700)
      l += label('EIXAMPLE', -350, 750, 0, 11, P.label, 700)
      out += `<g font-family="-apple-system,'SF Pro Text',Inter,system-ui,sans-serif">${l}</g>`
    }
    out += `</svg>`
    mapCache[key] = out
    return out
  }

  // ---------- pin layout: MapKit-style display priority, lower-priority pins that collide become dots ----------
  function layout(list, v, radius, priority) {
    const placed = []
    const items = list
      .map((s) => ({ s, xy: v.at(s) }))
      .filter((o) => v.inside(o.xy[0], o.xy[1], 30))
      .sort((a, b) => priority(b.s) - priority(a.s))
    for (const o of items) {
      const hit = placed.some((p) => p.full && Math.hypot(p.xy[0] - o.xy[0], p.xy[1] - o.xy[1]) < radius * 2 - 2)
      o.full = !hit
      placed.push(o)
    }
    return placed.reverse() // draw low priority first so high priority sits on top
  }

  // ---------- icons (SF Symbols-like, stroked) ----------
  const I = {
    bolt: (c = 'currentColor', s = 12) => `<svg width="${s}" height="${s}" viewBox="0 0 12 12"><path d="M6.9 .6 2 6.9h3.3L4.6 11.4 9.9 4.9H6.5z" fill="${c}"/></svg>`,
    bike: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="16.5" r="3.8"/><circle cx="18.5" cy="16.5" r="3.8"/><path d="M5.5 16.5 9.5 8h6l3 8.5M9.5 8 12.5 16.5h-7M8 5.5h3.5M15 8l-.9-2.6H16"/></svg>`,
    dock: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3.5" width="16" height="17" rx="4"/><path d="M9.5 16.5v-9h3.2a2.7 2.7 0 0 1 0 5.4H9.5"/></svg>`,
    star: (c = 'currentColor', s = 20, fill = false) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24"><path d="m12 3.2 2.7 5.5 6 .9-4.35 4.25 1 6L12 17l-5.35 2.85 1-6L3.3 9.6l6-.9z" fill="${fill ? c : 'none'}" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
    walk: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4.3" r="1.8" fill="${c}" stroke="none"/><path d="m9.5 21 2.2-6.2L14 17v4M8 12.5l1.6-4.6 3.6-.7 2.2 3.5 2.6 1.3M11.7 14.8 13.2 8"/></svg>`,
    locate: (c = 'currentColor', s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24"><path d="M20.5 3.5 3.6 10.9l7.2 1.9 2 7.2z" fill="${c}"/></svg>`,
    lock: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0"/></svg>`,
    x: (c = 'currentColor', s = 14) => `<svg width="${s}" height="${s}" viewBox="0 0 14 14" stroke="${c}" stroke-width="2.2" stroke-linecap="round"><path d="m3 3 8 8M11 3l-8 8"/></svg>`,
    wrench: (c = 'currentColor', s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5a4 4 0 0 1-2-2zM14.5 6.5 17 4"/></svg>`,
    map: (c = 'currentColor', s = 24) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.9" stroke-linejoin="round"><path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/></svg>`,
    person: (c = 'currentColor', s = 24) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.9"><circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" stroke-linecap="round"/></svg>`,
    chevron: (c = 'currentColor', s = 12) => `<svg width="${s}" height="${s}" viewBox="0 0 12 12" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 2 4 4-4 4"/></svg>`,
    search: (c = 'currentColor', s = 17) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.3" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>`,
  }

  // ---------- phone chrome ----------
  const statusBar = (dark) => `<div class="sb${dark ? ' on-dark' : ''}"><span>${S.at}</span><span class="sb-r"><svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 11.5 5.6 9a3.4 3.4 0 0 1 4.8 0zM3.4 6.8a6.5 6.5 0 0 1 9.2 0l1.5-1.5a8.6 8.6 0 0 0-12.2 0zM.6 4a10.5 10.5 0 0 1 14.8 0L16 3.4A11.5 11.5 0 0 0 0 3.4z"/></svg><svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="16" height="9" rx="2.4"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2" opacity=".4"/></svg></span></div>`
  const home = () => `<div class="home"></div>`
  // iOS 26 floating tab bar: one material layer, no blur stack
  const tabBar = (active, accent) => {
    const t = [['Map', I.map], ['Favourites', (c) => I.star(c, 24)], ['Account', I.person]]
    return `<nav class="tabs">${t.map(([n, ic]) => `<div class="tab${n === active ? ' on' : ''}" ${n === active ? `style="color:${accent}"` : ''}>${ic(n === active ? accent : 'currentColor')}<span>${n}</span></div>`).join('')}</nav>`
  }

  const css = `
.phone{width:390px;height:844px;border-radius:54px;overflow:hidden;position:relative;background:var(--bg);color:var(--ink);
  font-family:-apple-system,"SF Pro Text",Inter,system-ui,sans-serif;font-feature-settings:"tnum","cv11";-webkit-font-smoothing:antialiased;
  box-shadow:0 0 0 11px #111,0 0 0 12px #3a3a3c,0 40px 80px -24px rgba(0,0,0,.5);flex:none;isolation:isolate}
.phone *{box-sizing:border-box}
.phone[data-theme=light]{--bg:#F2F2F7;--card:#FFFFFF;--ink:#000;--ink2:rgba(60,60,67,.62);--ink3:rgba(60,60,67,.32);--sep:rgba(60,60,67,.14);--fill:rgba(120,120,128,.12);--fill2:rgba(120,120,128,.2);--glass:rgba(255,255,255,.9);
  --plenty:#1F8A3B;--plentyBg:#34C759;--few:#B35A00;--fewBg:#FF9F0A;--none:#8E8E93;--ebike:#0068D6;--ebikeBg:#0A84FF;--accent:#D21F2B;--you:#0A84FF;--shadow:0 2px 6px rgba(0,0,0,.18)}
.phone[data-theme=dark]{--bg:#000;--card:#1C1C1E;--ink:#fff;--ink2:rgba(235,235,245,.62);--ink3:rgba(235,235,245,.3);--sep:rgba(84,84,88,.6);--fill:rgba(118,118,128,.24);--fill2:rgba(118,118,128,.36);--glass:rgba(36,36,38,.92);
  --plenty:#30D158;--plentyBg:#30D158;--few:#FFB340;--fewBg:#FF9F0A;--none:#98989D;--ebike:#64B1FF;--ebikeBg:#0A84FF;--accent:#FF453A;--you:#0A84FF;--shadow:0 2px 8px rgba(0,0,0,.6)}
.phone .map{position:absolute;left:0;top:0}
.phone .sb{position:absolute;left:0;right:0;top:0;height:54px;padding:18px 34px 0 50px;display:flex;justify-content:space-between;font-weight:600;font-size:17px;z-index:30;color:var(--ink);pointer-events:none}
.phone .sb svg{fill:currentColor;display:block}.phone .sb-r{display:flex;gap:6px;align-items:center}
.phone .home{position:absolute;left:50%;bottom:8px;width:140px;height:5px;margin-left:-70px;border-radius:3px;background:var(--ink);z-index:40}
.phone .tabs{position:absolute;left:24px;right:24px;bottom:26px;height:62px;border-radius:31px;background:var(--glass);box-shadow:0 6px 24px rgba(0,0,0,.14),0 0 0 .5px var(--sep);display:flex;justify-content:space-around;align-items:center;z-index:25;color:var(--ink2)}
.phone .tab{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10.5px;font-weight:600;width:96px;padding:6px 0;border-radius:24px}
.phone .tab.on{background:var(--fill)}
.phone .you{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:var(--you);border:3.5px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.35),0 0 0 18px rgba(10,132,255,.12);z-index:6}
.phone .mapbtn{position:absolute;width:48px;height:48px;border-radius:24px;background:var(--glass);box-shadow:0 2px 10px rgba(0,0,0,.16),0 0 0 .5px var(--sep);display:flex;align-items:center;justify-content:center;color:var(--ebikeBg);z-index:20}
.phone .seg{display:flex;background:var(--fill2);border-radius:20px;padding:3px;height:40px;font-size:15px;font-weight:600}
.phone .seg>div{flex:1;display:flex;align-items:center;justify-content:center;gap:5px;border-radius:17px;color:var(--ink)}
.phone .seg>div.on{background:var(--card);box-shadow:0 2px 6px rgba(0,0,0,.12)}
.phone[data-theme=dark] .seg>div.on{background:#636366}
.phone .grab{width:36px;height:5px;border-radius:3px;background:var(--ink3);margin:6px auto 0}
.phone .sheet{position:absolute;left:0;right:0;bottom:0;background:var(--card);border-radius:38px 38px 0 0;box-shadow:0 -2px 24px rgba(0,0,0,.16);z-index:22}
.phone[data-theme=dark] .sheet{background:#1C1C1E}
.phone .btn{height:52px;border-radius:26px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:17px;font-weight:600}
.phone .btn.primary{background:var(--accent);color:#fff}
.phone .btn.tint{background:var(--fill);color:var(--ink)}
.phone .circ{width:34px;height:34px;border-radius:17px;background:var(--fill);display:flex;align-items:center;justify-content:center;color:var(--ink2);flex:none}
.phone .live{display:inline-flex;align-items:center;gap:5px;font-size:13px;font-weight:500;color:var(--ink2)}
.phone .live i{width:7px;height:7px;border-radius:4px;background:var(--plentyBg);display:block}
.phone .big{font-weight:700;letter-spacing:-.02em;line-height:1}
.phone .lg-title{font-size:34px;font-weight:700;letter-spacing:-.02em}
.phone .lv{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:12px;font-size:13px;font-weight:700;margin-top:6px}
.phone .lv.plenty{background:var(--plenty);color:#fff}.phone[data-theme=dark] .lv.plenty{color:#002a0c}
.phone .lv.few{box-shadow:inset 0 0 0 2px var(--fewBg);color:var(--few)}
.phone .lv.none,.phone .lv.closed{box-shadow:inset 0 0 0 1.5px var(--none);color:var(--none);border:0}
.phone .soon{font-size:11px;font-weight:600;opacity:.75;margin-left:2px}
`
  // a word chip for the level, coded by fill as well as colour
  const lvChip = (lvl, word) => `<span class="lv ${lvl}">${word || LEVEL_WORD[lvl]}</span>`
  window.Kit = { lvChip, S, YOU, stations, byId, level, LEVEL_WORD, bucket, BUCKET_WORD, fmtDist, atArrival, view, mapSVG, layout, I, statusBar, home, tabBar, css, uv2en, en2uv, directions: [] }
})()
