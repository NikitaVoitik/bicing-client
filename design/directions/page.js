// Renders one direction's page: four screens in light, then the same four in dark.
// ?solo=map|sheet|favs|ride&theme=light|dark renders a single bare phone (used for the PNGs and compare.html).
(function () {
  const SCREENS = [['map', 'Map'], ['sheet', 'Station sheet'], ['favs', 'Favourites'], ['ride', 'Ride banner']]
  Kit.SCREENS = SCREENS
  const pageCss = `
body{margin:0;background:#D4D4D8;color:#111;font-family:-apple-system,"SF Pro Text",Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
body.solo{background:transparent}
body.solo .phone{border-radius:0;box-shadow:none}
.pg{max-width:1760px;margin:0 auto;padding:36px 40px 70px}
.pg .kick{font-size:13px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#555}
.pg h1{font-size:40px;letter-spacing:-.02em;margin:6px 0 10px}
.pg .lede{font-size:18px;line-height:1.45;max-width:900px;margin:0 0 8px}
.pg .rules{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin:22px 0 30px;max-width:1300px}
.pg .rules div{font-size:14.5px;line-height:1.45;background:rgba(255,255,255,.55);border-radius:14px;padding:14px 16px}
.pg .rules b{display:block;font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#555;margin-bottom:4px}
.pg .row{display:flex;gap:44px;justify-content:space-between;margin:14px 0 50px}
.pg .row.dark{background:#1b1b1d;border-radius:28px;padding:34px 32px;margin:0 -32px}
.pg .cap{font-size:15px;font-weight:700;margin:0 0 6px 4px}
.pg .row.dark .cap{color:#eee}.pg .row.dark .cap span{color:#aaa}
.pg .cap span{display:block;font-weight:400;font-size:13.5px;color:#444;margin-top:3px;max-width:390px;line-height:1.35}
.pg .col{width:390px;display:flex;flex-direction:column;gap:14px}
.pg .nav{font-size:14px;margin-bottom:18px}.pg .nav a{color:#0a58ca;margin-right:14px}
`
  function phone(dir, screen, theme) {
    return `<div class="phone" data-theme="${theme}">${dir.screens[screen](theme)}</div>`
  }
  Kit.phone = phone
  Kit.injectCss = (dir) => {
    if (document.getElementById('kit-css')) return
    const st = document.createElement('style')
    st.id = 'kit-css'
    st.textContent = Kit.css + pageCss + Kit.directions.map((d) => d.css || '').join('\n')
    document.head.appendChild(st)
  }
  Kit.renderPage = function (dir) {
    Kit.injectCss()
    const q = new URLSearchParams(location.search)
    if (q.get('solo')) {
      document.body.className = 'solo'
      document.body.innerHTML = phone(dir, q.get('solo'), q.get('theme') || 'light')
      window.__ready = true
      return
    }
    document.title = `Bicing direction ${dir.n}: ${dir.name}`
    const row = (theme) => `<div class="row ${theme}">${SCREENS.map(([k, label]) => `<div class="col"><div class="cap">${label}<span>${dir.notes[k]}</span></div>${phone(dir, k, theme)}</div>`).join('')}</div>`
    document.body.innerHTML = `<div class="pg"><div class="nav"><a href="compare.html">← All directions</a><a href="BRIEF.md">BRIEF.md</a></div>
<div class="kick">Bicing · direction ${dir.n} of 4 · live data from ${Kit.S.date}, ${Kit.S.at}</div>
<h1>${dir.name}</h1><p class="lede">${dir.idea}</p>
<div class="rules">${dir.rules.map(([h, t]) => `<div><b>${h}</b>${t}</div>`).join('')}</div>
${row('light')}${row('dark')}</div>`
    window.__ready = true
  }
})()
