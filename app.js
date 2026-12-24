/* F.O.C.U.S.(c) Kelly Criterion Calculator - page logic, chart and PDF. Math lives in kelly-math.js. */
const { VERSION, DEFAULTS, calc, reverse, growth, usd, num, pct } = Kelly
const KEY = 'focus-kelly-v1'
const $ = id => document.getElementById(id)
const all = s => [...document.querySelectorAll(s)]

let inp = { ...DEFAULTS }
try { inp = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { /* unreadable save: start from the example */ }
for (const k in DEFAULTS) if (k !== 'rHave' && typeof DEFAULTS[k] === 'number' && typeof inp[k] !== 'number') inp[k] = DEFAULTS[k]
if (typeof inp.rHave !== 'number') inp.rHave = NaN   // left blank on purpose
let res = null, rres = null, tab = 'calc'
const isRev = k => /^r[A-Z]/.test(k)
// each tab saves only its own fields, so a half-typed number on one never blocks or damages the other
let saved = { ...inp }
function save(rev) {
  for (const k in DEFAULTS) if (isRev(k) === rev) saved[k] = inp[k]
  localStorage.setItem(KEY, JSON.stringify(saved))
}
const pdfState = () => { $('pdf').disabled = !(tab === 'rev' ? rres : res) }

const plural = (n, w) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`
const signed = x => (x > 0 ? '+' : '') + pct(x, 1)
const cls = x => (Math.abs(x) < 5e-4 ? '' : x > 0 ? 'pos' : 'neg')
const table = (head, rows) => `<thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody>`

// only called on load and Reset, never while typing, so a field is never overwritten under the cursor
function fillForm() { all('[data-f]').forEach(e => { const v = inp[e.dataset.f]; e.value = Number.isNaN(v) ? '' : v }) }

function answer(r) {
  const k = r.pick
  if (!r.f) return { c: 'bad', tag: 'NO EDGE', big: 'No trade at these odds', lines: [
    `Kelly = ${r.fMath} = ${pct(r.raw)}. Zero or below means the payoff does not cover the risk.`,
    `You need to win more than ${pct(r.breakeven)} of the time at ${num(r.b)} to 1 (${r.beMath}).`] }
  if (!k.contracts) return { c: 'warn', tag: 'TOO BIG FOR THIS SIZE', big: `0 contracts at ${k.label}`, lines: [
    `Risk budget ${k.budgetMath} = ${usd(k.budget)}, but 1 contract risks ${usd(r.lossPer)}.`,
    `Taking 1 anyway risks ${pct(r.one.f)} of capital = ${num(r.one.kelly)} x Full Kelly.` + (r.one.kelly > 1 ? ' That is more than Full Kelly.' : '')] }
  const lines = [`Risk ${k.riskMath}.`, `Risk budget ${k.budgetMath} = ${usd(k.budget)}; ${k.contractsMath}.`]
  if (k.cost != null && k.cost - k.risk > 0.005) lines.push(`Cost to buy: ${k.contracts} x ${usd(r.costPer)} = ${usd(k.cost)}. If the stop fails you can lose up to that.`)
  return { c: 'ok', tag: k.label.toUpperCase(), big: `${plural(k.contracts, 'contract')}, risking ${usd(k.risk)}`, lines }
}

function mathRows(r) {
  return [
    ['Net odds (b)', `${num(r.b)} to 1`, r.bMath],
    ['Full Kelly (f)', pct(r.raw), r.fMath],
    ['Edge per $1 risked', usd(r.edge, 2), r.edgeMath],
    ['Win chance to break even', pct(r.breakeven), r.beMath],
    ['Risk for 1 contract', usd(r.lossPer), r.lossMath],
    ['Win for 1 contract', usd(r.winPer), `${num(r.b, 4)} x ${usd(r.lossPer)}`],
    ['Size where growth hits zero', r.f ? pct(r.zero) : 'none', r.f ? `${num(r.zero / r.f)} x Full Kelly; above it the account shrinks over time even with this edge` : 'no edge, so every size shrinks the account'],
  ]
}

function exitCards(r) {
  const k = r.pick, n = Math.max(1, k.contracts), px = inp.mode === 'option' ? inp.entry : inp.mode === 'odds' ? inp.price : null
  const m = inp.multiplier, tgt = px == null ? null : inp.mode === 'option' ? inp.target : px * (1 + r.b)
  return [
    ['Winner', 'When the trade has done what you planned, sell some or all of it. There is no prize for holding to expiration.',
      px == null ? `Win: ${n} x ${usd(r.winPer)} = ${usd(n * r.winPer)}` : `Target ${usd(tgt, 2)}: ${n} x (${usd(tgt, 2)} - ${usd(px, 2)}) x ${num(m)} = ${usd(n * r.winPer)}`],
    ['Loser', 'If the reason for the trade is gone, close it and keep what is left. One common rule is to cut or reduce at a 50% loss.',
      px == null ? `Half of the planned loss: ${n} x ${usd(r.lossPer)} / 2 = ${usd(n * r.lossPer / 2)}`
        : `50% loss: option at ${usd(px, 2)} / 2 = ${usd(px / 2, px / 2 * 100 % 1 ? 3 : 2)}; lost ${n} x ${usd(px / 2 * m)} = ${usd(n * px / 2 * m)}`],
    ['Scratch', 'Going nowhere, but the idea still stands? Ask if the time and premium left are worth holding. Getting out even is fine.',
      px == null ? 'Break even = $0 before commissions' : `Break even at ${usd(px, 2)}, plus commissions both ways`],
    ['Rolling', 'Close this option and open another one only when the idea is still right but the strike or date is wrong. Never roll just to dodge a loss.',
      'Treat the new option as a new trade: put its entry, target and stop through the Calculator again'],
    ['Expiration', 'Know what happens if the option finishes in the money. Close or roll before expiration if you do not want the shares. Do not count on your broker to do it.',
      `Exercise = ${n} x 100 = ${(n * 100).toLocaleString('en-US')} shares (standard options); cash needed = strike x ${(n * 100).toLocaleString('en-US')}`],
    ['Turn it into a spread', 'Advanced: sell another option against your long one to lock in gains or cut what is still at risk. The trade then has a new risk and reward.',
      px == null ? 'Money still at risk = premium paid - credit received'
        : `Money still at risk = ${usd(n * px * m)} paid - credit received (${n} contract${n === 1 ? '' : 's'}, long and short in the same expiration, short strike further out of the money)`],
  ]
}

function render() {
  all('[data-mode]').forEach(e => { const on = e.dataset.mode === inp.mode; e.classList.toggle('on', on); e.setAttribute('aria-pressed', on) })
  all('[data-level]').forEach(e => { const on = e.dataset.level === inp.level; e.classList.toggle('on', on); e.setAttribute('aria-pressed', on) })
  all('[data-for]').forEach(e => { e.hidden = !e.dataset.for.split(' ').includes(inp.mode) })
  $('custom-row').hidden = inp.level !== 'custom'

  const r = calc(inp)
  res = r.errors.length ? null : r
  $('results').hidden = $('exit-cards').hidden = !res
  pdfState()
  if (!res) {
    $('answer').className = 'answer warn'
    $('answer').innerHTML = `<div class="tag">CHECK YOUR NUMBERS</div>${r.errors.map(e => `<p>${e}</p>`).join('')}`
    $('exit-size').textContent = 'Fix the numbers in the Calculator tab first.'
    return
  }
  save(false)
  const a = answer(r), k = r.pick
  $('answer').className = `answer ${a.c}`
  $('answer').innerHTML = `<div class="tag">${a.tag}</div><div class="big">${a.big}</div>${a.lines.map(l => `<div class="math">${l}</div>`).join('')}`

  const rows = r.levels.concat(k.key === 'custom' ? [k] : [])
  $('t-levels').innerHTML = table(['Size', 'Share of capital', 'Risk budget', 'Contracts', 'Actual risk'], rows.map(l =>
    `<tr class="${l.key === k.key ? 'sel' : ''}"><td><b>${l.label}</b>${l.key === k.key ? '<br>(picked)' : ''}</td>` +
    [[pct(l.f), l.fMath], [usd(l.budget), l.budgetMath], [l.contracts.toLocaleString('en-US'), l.contractsMath], [usd(l.risk), l.riskMath]]
      .map(([v, m]) => `<td><span class="v">${v}</span><div class="math">= ${m}</div></td>`).join('') + '</tr>'))
  $('t-math').innerHTML = table(['Value', 'Result', 'Math'], mathRows(r).map(([n, v, m]) =>
    `<tr><td><b>${n}</b></td><td><span class="v">${v}</span></td><td class="math">= ${m}</td></tr>`))

  drawChart(r)

  $('wrong-intro').textContent = `You size for ${num(inp.winPct)}% (${pct(k.f)} of capital per trade, ${k.label}). If the true win chance is different, the typical account after 100 such trades changes by:`
  $('t-wrong').innerHTML = table(['True win chance', 'True Full Kelly', 'Edge per $1', 'After 100 trades'], r.wrong.map(w =>
    `<tr class="${w.shift ? '' : 'sel'}"><td><b>${num(w.winPct)}%</b> ${w.shift ? `(${w.shift > 0 ? '+' : ''}${w.shift} points)` : '(your number)'}</td><td>${pct(w.kelly)}</td>` +
    `<td class="${cls(w.edge)}">${usd(w.edge, 2)}</td><td class="${cls(w.growth100)}">${signed(w.growth100)}</td></tr>`)) +
    `<tfoot><tr><td colspan="4" class="math">After 100 trades = (1 + b x f)^(100 x p) x (1 - f)^(100 x q) - 1, with b = ${num(r.b, 4)} and f = ${pct(k.f)}</td></tr></tfoot>`
  $('t-streak').innerHTML = table(['Losses in a row', 'Chance on the next trades', 'Account left', 'Drawdown'], r.streak.map(s =>
    `<tr><td><b>${s.n}</b></td><td><b>${pct(s.chance, 1)}</b><div class="math">= ${num(r.q, 4)}^${s.n}</div></td>` +
    `<td><b>${usd(s.left)}</b><div class="math">= ${usd(inp.capital)} x (1 - ${pct(k.f)})^${s.n}</div></td><td><b>${pct(s.down, 1)}</b></td></tr>`))

  $('exit-size').textContent = k.contracts ? `Size: ${plural(k.contracts, 'contract')} (${k.label})` : 'The picked size is 0 contracts, so the figures below are for 1 contract as an example.'
  $('exit-cards').innerHTML = exitCards(r).map(([t, x, m]) => `<div class="card"><h3>${t}</h3><p>${x}</p><div class="math">${m}</div></div>`).join('')
}

// ---------- Capital Needed tab (reverse Kelly) ----------
function revAnswer(r) {
  const h = r.have
  if (!r.f) return { c: 'bad', tag: 'NO EDGE', big: 'No amount of capital makes this a Kelly bet', lines: [
    `Kelly = ${r.fMath} = ${pct(r.raw)}. Zero or below means the payoff does not cover the risk.`,
    `You need to win more than ${pct(r.breakeven)} of the time at ${num(r.b)} to 1 (${r.beMath}).`] }
  const lines = [`Amount at risk ${usd(r.risk)} = ${r.riskMath}.`, `Full Kelly = ${r.fMath} = ${pct(r.f)} of capital.`]
  const a = { c: 'ok', tag: 'RISK CAPITAL NEEDED', big: r.levels.map(l => `${usd(l.capital)} at ${l.label.split(' ')[0]}`).join(', ') + ' Kelly', lines }
  if (!h) return a
  if (!h.canBuy) lines.push(`Your ${usd(h.capital)} does not cover the ${usd(r.cost)} it costs to buy.`)
  else lines.push(`With your ${usd(h.capital)} you risk ${h.usedMath} = ${pct(h.used)} = ${num(h.x)} x Full Kelly.`)
  if (h.best) { a.tag = `FITS ${h.best.label.toUpperCase()}`; if (h.best.key === 'full') a.c = 'warn' }
  else { a.c = 'bad'; a.tag = h.canBuy ? 'TOO BIG FOR YOUR CAPITAL' : 'NOT ENOUGH TO BUY IT' }
  return a
}
function revMathRows(r) {
  const rows = [['Amount at risk', usd(r.risk), r.riskMath]]
  if (r.cost - r.risk > 0.005) rows.push(['Cost to buy', usd(r.cost), `${r.costMath}. If the stop fails you can lose up to this.`])
  rows.push(['Net odds (b)', `${num(r.b)} to 1`, r.bMath], ['Full Kelly (f)', pct(r.raw), r.fMath], ['Win chance to break even', pct(r.breakeven), r.beMath])
  if (r.have) rows.push(['Share of your capital at risk', pct(r.have.used), r.have.usedMath])
  return rows
}
const fitText = x => x.fits ? 'Fits' : x.short == null ? 'No edge' : x.short > 0 ? `Short ${usd(x.short)}` : 'Does not fit'
const winText = x => x.useWin == null ? 'Not possible' : num(x.useWin, 1) + '%'
const premText = x => x.prem ? `${usd(x.prem.prem, 2)} each, ${usd(x.prem.total)} total` : 'None'
const premMathText = x => x.prem ? x.prem.math : rres.f ? `less than $0.01 each for ${plural(inp.rQty, 'contract')}` : 'no edge at this win chance'
const useBtn = (what, x) => `<button type="button" class="use" data-use="${what}" data-key="${x.key}" aria-label="Use this ${what === 'prem' ? 'premium' : 'win chance'} for ${x.label}">Use this</button>`
const winMathText = x => x.useWin != null ? x.winMath : rres.have.canBuy ? 'the share at risk is too large for any win chance' : 'your capital does not cover the cost to buy'

function renderRev() {
  const r = reverse(inp)
  rres = r.errors.length ? null : r
  $('rresults').hidden = !rres
  pdfState()
  if (!rres) {
    $('ranswer').className = 'answer warn'
    $('ranswer').innerHTML = `<div class="tag">CHECK YOUR NUMBERS</div>${r.errors.map(e => `<p>${e}</p>`).join('')}`
    return
  }
  save(true)
  const a = revAnswer(r)
  $('ranswer').className = `answer ${a.c}`
  $('ranswer').innerHTML = `<div class="tag">${a.tag}</div><div class="big">${a.big}</div>${a.lines.map(l => `<div class="math">${l}</div>`).join('')}`
  $('r-levels').innerHTML = table(['Size', 'Share of capital', 'Risk capital needed'], r.levels.map(l => `<tr><td><b>${l.label}</b></td>` + (l.capital == null
    ? '<td><span class="v">0%</span></td><td><span class="v">None</span><div class="math">no edge at these odds</div></td>'
    : `<td><span class="v">${pct(l.f)}</span><div class="math">= ${l.fMath}</div></td><td><span class="v">${usd(l.capital)}</span><div class="math">= ${l.math}</div></td>`) + '</tr>'))
  $('rhave').hidden = !r.have
  if (r.have) {
    $('rhave-title').textContent = `What fits your ${usd(r.have.capital)}?`
    $('r-have').innerHTML = table(['Size', 'Your trade now', `Most premium to pay (at ${num(inp.rWin)}% and ${num(r.b)} to 1)`, `Win chance needed (at ${usd(inp.rPrem, 2)} x ${inp.rQty})`], r.have.rows.map(x =>
      `<tr><td><b>${x.label}</b></td><td class="${x.fits ? 'pos' : 'neg'}">${fitText(x)}</td><td><span class="v">${premText(x)}</span><div class="math">${premMathText(x)}</div>${x.prem ? useBtn('prem', x) : ''}</td>` +
      `<td><span class="v">${winText(x)}</span><div class="math">${x.useWin == null ? '' : '= '}${winMathText(x)}</div>${x.useWin == null ? '' : useBtn('win', x)}</td></tr>`))
  }
  $('r-math').innerHTML = table(['Value', 'Result', 'Math'], revMathRows(r).map(([n, v, m]) =>
    `<tr><td><b>${n}</b></td><td><span class="v">${v}</span></td><td class="math">= ${m}</td></tr>`))
}

// ---------- growth curve: one line, x = share of capital risked, y = typical growth per trade ----------
function drawChart(r) {
  const box = $('chart'), W = Math.max(320, box.clientWidth - 18 || 800), H = 320, L = 66, R = 18, T = 56, B = 46
  const xMax = r.f ? Math.min(0.98, Math.max(r.zero * 1.15, r.f * 2.4)) : 0.2
  const g = f => growth(r.p, r.b, f), N = 240
  const pts = Array.from({ length: N + 1 }, (_, i) => [xMax * i / N, g(xMax * i / N)])
  const top = Math.max(0, g(r.f)), lowEnd = Math.min(...pts.map(p => p[1]))
  const yHi = top > 0 ? top * 1.15 : -lowEnd * 0.15, yLo = top > 0 ? Math.max(lowEnd, -top * 0.9) * 1.05 : lowEnd * 1.05
  const X = f => L + (W - L - R) * f / xMax, Y = v => T + (H - T - B) * (yHi - v) / (yHi - yLo)
  const dp = yHi - yLo < 0.002 ? 3 : 2
  const path = pts.filter(p => p[1] >= yLo).map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('')
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="Growth per trade by share of capital risked. Peak at Full Kelly, ${pct(r.f)}.">`
  for (let i = 0; i <= 4; i++) {
    const v = yLo + (yHi - yLo) * i / 4, x = xMax * i / 4
    s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#2c3a4f"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${pct(v, dp)}</text>` +
      `<text x="${X(x)}" y="${H - B + 18}" text-anchor="${i === 4 ? 'end' : 'middle'}">${pct(x, 1)}</text>`
  }
  s += `<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="#fff" stroke-width="1.5"/>`
  s += `<text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">Share of capital risked on each trade</text><text x="6" y="16">Growth per trade</text>`
  if (r.f && r.zero < xMax) s += `<rect x="${X(r.zero)}" y="${T}" width="${W - R - X(r.zero)}" height="${H - T - B}" fill="#f87171" opacity=".16"/>`
  s += `<path d="${path}" fill="none" stroke="#3b82f6" stroke-width="2.5" stroke-linejoin="round"/>`
  if (r.f) {
    const marks = r.levels.map(l => [l.f, l.label.split(' ')[0]])
    if (r.pick.key === 'custom') marks.push([r.pick.f, ''])
    marks.forEach(([f, t]) => {
      const on = f === r.pick.f
      s += `<line x1="${X(f)}" x2="${X(f)}" y1="${T - 6}" y2="${Y(g(f))}" stroke="#fff" stroke-dasharray="3 3"/>` +
        `<circle cx="${X(f)}" cy="${Y(g(f))}" r="${on ? 7 : 5}" fill="${on ? '#ff7a1f' : '#fff'}" stroke="#1b2433" stroke-width="2"/>` +
        (t ? `<text x="${X(f)}" y="${T - (t === 'Half' ? 26 : 10)}" text-anchor="middle">${t}</text>` : '')
    })
  }
  s += `<g id="hov" visibility="hidden"><line y1="${T}" y2="${H - B}" stroke="#fbbf24"/><circle r="5" fill="#fbbf24" stroke="#1b2433" stroke-width="2"/></g></svg><div class="tip" hidden></div>`
  box.innerHTML = s
  $('chart-note').textContent = r.f
    ? `Orange dot = your pick. Growth peaks at Full Kelly (${pct(r.f)}). Past ${pct(r.zero)} (red area) the account shrinks over time, even though each trade has an edge.`
    : 'With no edge, every size loses over time. The line never rises above zero.'

  const svg = box.querySelector('svg'), hov = box.querySelector('#hov'), tip = box.querySelector('.tip')
  let cur = r.pick.f || xMax / 4
  const show = f => {
    cur = Math.min(xMax, Math.max(0, f))
    const v = g(cur), y = Math.min(H - B, Y(v)), k = svg.clientWidth / W
    hov.setAttribute('visibility', 'visible')
    hov.firstChild.setAttribute('x1', X(cur)); hov.firstChild.setAttribute('x2', X(cur))
    hov.lastChild.setAttribute('cx', X(cur)); hov.lastChild.setAttribute('cy', y)
    tip.hidden = false
    tip.innerHTML = `Risk ${pct(cur)} = ${usd(inp.capital * cur)}<br>${r.f ? num(cur / r.f) + ' x Full Kelly<br>' : ''}Growth ${pct(v, 3)} per trade`
    tip.style.left = Math.min(box.clientWidth - tip.offsetWidth - 6, Math.max(6, X(cur) * k + 18)) + 'px'
    tip.style.top = Math.max(6, Math.min(y * k - 20, box.clientHeight - tip.offsetHeight - 6)) + 'px'
  }
  const hide = () => { hov.setAttribute('visibility', 'hidden'); tip.hidden = true }
  svg.addEventListener('pointermove', e => { const b = svg.getBoundingClientRect(); show(((e.clientX - b.left) * W / b.width - L) / (W - L - R) * xMax) })
  svg.addEventListener('pointerleave', hide)
  svg.addEventListener('blur', hide)
  svg.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show(cur + (e.key === 'ArrowRight' ? 1 : -1) * xMax / 60) }
  })
}

// ---------- PDF: white page, light-grey bands with navy text, 3-line footer (jsPDF fonts are Latin-1 only) ----------
const L1 = s => String(s).replace(/[–—−]/g, '-').replace(/[^\x00-\xff]/g, '')
function stamp(d = new Date()) {
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}
// shared page frame: fill(band, row, body) adds the table rows
function pdfSheet(title, subtitle, headline, fill) {
  const NAVY = [0, 43, 92], GREY = [68, 68, 68], LIGHT = [240, 240, 240], MID = [190, 190, 190], BLACK = [0, 0, 0]
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'letter' })
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight()
  const now = new Date().toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'short', timeStyle: 'short' }) + ' ET'
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(...NAVY)
  doc.text(L1(`F.O.C.U.S.© Kelly Criterion - ${title}`), 12, 16)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GREY)
  const by = doc.splitTextToSize(L1(`Jachbit 2026 · ${now} · v${VERSION} · ${subtitle}`), W - 24)
  doc.text(by, 12, 22)
  let y = 22 + by.length * 4
  doc.setDrawColor(...MID); doc.setLineWidth(0.4); doc.line(12, y, W - 12, y)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...BLACK); 
  const big = doc.splitTextToSize(L1(headline), W - 24)
  doc.text(big, 12, y + 8)
  y += 6 + big.length * 6

  const body = [], bands = new Set()
  const band = t => { bands.add(body.length); body.push([{ content: L1(t), colSpan: 3, styles: { fillColor: LIGHT, textColor: NAVY, fontStyle: 'bold', fontSize: 9.5, cellPadding: { top: 1.1, bottom: 1.1, right: 1.1, left: 3 } } }]) }
  const row = (n, v, m) => body.push([{ content: L1(n), styles: { fontStyle: 'bold' } }, { content: L1(v), styles: { fontStyle: 'bold' } }, L1(m)])
  fill(band, row, body)

  doc.autoTable({
    startY: y, body, theme: 'grid', margin: { left: 12, right: 12, top: 14, bottom: 24 },
    styles: { font: 'helvetica', fontSize: 7.5, textColor: [34, 34, 34], cellPadding: 1.1, lineColor: [215, 215, 215], lineWidth: 0.1, overflow: 'linebreak' },
    alternateRowStyles: { fillColor: [252, 252, 252] },
    columnStyles: { 0: { cellWidth: 42 }, 1: { cellWidth: 34 }, 2: { cellWidth: 'auto' } },
    didDrawCell: d => {
      if (d.section !== 'body' || !bands.has(d.row.index) || d.column.index !== 0) return
      doc.setFillColor(...NAVY); doc.rect(d.cell.x, d.cell.y, 1.2, d.cell.height, 'F')
      doc.setDrawColor(...NAVY); doc.setLineWidth(0.4); doc.line(d.cell.x, d.cell.y + d.cell.height, W - 12, d.cell.y + d.cell.height)
    },
    didDrawPage: () => {
      doc.setDrawColor(...MID); doc.setLineWidth(0.3); doc.line(12, H - 20, W - 12, H - 20)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...GREY)
      doc.text(`F.O.C.U.S.©  |  Jachbit 2026  |  Kelly Criterion Calculator v${VERSION}`, W / 2, H - 15.5, { align: 'center' })
      doc.setTextColor(...NAVY); doc.text(`Page ${doc.getCurrentPageInfo().pageNumber}`, W - 12, H - 15.5, { align: 'right' })
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.5); doc.setTextColor(...BLACK)
      doc.text('John 3:16   |   1 John 3:16   |   Matt 6:33   |   Jer 33:3   |   Prov 3:5-6   |   Prov 27:17', W / 2, H - 11, { align: 'center' })
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor(...GREY)
      doc.text('© 2026 Jachbit. All rights reserved. May not be copied or shared without express written consent of the publisher.  linktr.ee/jachbit  ·  Trading is risky: personal research, not financial advice.', W / 2, H - 7, { align: 'center', maxWidth: W - 24 })
    },
  })
  return doc
}

function buildPdf() {
  const r = res, k = r.pick
  const setup = inp.mode === 'option' ? `entry ${usd(inp.entry, 2)}, target ${usd(inp.target, 2)}, stop ${usd(inp.stop, 2)}`
    : inp.mode === 'odds' ? `option ${usd(inp.price, 2)}` : `average win ${usd(inp.avgWin)}, average loss ${usd(inp.avgLoss)}`
  const subtitle = `${usd(inp.capital)} risk capital - ${num(inp.winPct)}% win chance - ${num(r.b)} to 1 - ${setup} - ${k.label}`
  return pdfSheet('Position Size', subtitle, answer(r).big, (band, row, body) => {
    band('Position size')
    r.levels.concat(k.key === 'custom' ? [k] : []).forEach(l => row(l.label + (l.key === k.key ? ' (picked)' : ''), plural(l.contracts, 'contract'),
      `${l.fMath} = ${pct(l.f)}; ${l.budgetMath} = ${usd(l.budget)}; ${l.contractsMath}. Actual risk ${l.riskMath}`))
    band('The numbers behind it')
    mathRows(r).forEach(([n, v, m]) => row(n, v, '= ' + m))
    band(`If the win chance is wrong (still risking ${pct(k.f)} per trade)`)
    r.wrong.forEach(w => row(`True chance ${num(w.winPct)}%`, `${signed(w.growth100)} after 100`, `true Full Kelly ${pct(w.kelly)}; edge ${usd(w.edge, 2)} per $1 risked`))
    band('Losing streaks')
    r.streak.forEach(s => row(`${s.n} losses in a row`, `${usd(s.left)} left`, `chance ${num(r.q, 4)}^${s.n} = ${pct(s.chance, 1)}; drawdown 1 - (1 - ${pct(k.f)})^${s.n} = ${pct(s.down, 1)}`))
    band('Exit plan' + (k.contracts ? '' : ' (1 contract as an example)'))
    exitCards(r).forEach(([t, x, m]) => body.push([{ content: L1(t), styles: { fontStyle: 'bold' } }, { content: L1(`${x} ${m}.`), colSpan: 2 }]))
  })
}
function buildRevPdf() {
  const r = rres, h = r.have, a = revAnswer(r)
  const subtitle = `Buy ${plural(inp.rQty, 'contract')} at ${usd(inp.rPrem, 2)} - target ${usd(inp.rTarget, 2)}, stop ${usd(inp.rStop, 2)} - ${num(inp.rWin)}% win chance - ${num(r.b)} to 1` + (h ? ` - capital ${usd(h.capital)}` : '')
  return pdfSheet('Capital Needed', subtitle, a.big, (band, row) => {
    band('Risk capital needed')
    r.levels.forEach(l => row(l.label, l.capital == null ? 'None' : usd(l.capital), l.capital == null ? 'no edge at these odds' : `${l.fMath} = ${pct(l.f)}; ${l.math}`))
    if (h) {
      band(`What fits ${usd(h.capital)}? (win chance needed = what the trade requires, not a forecast)`)
      h.rows.forEach(x => row(x.label, fitText(x), `Most premium: ${premText(x)} (${premMathText(x)}). Win chance needed at ${usd(inp.rPrem, 2)}: ${winText(x)}${x.useWin == null ? '; ' : ' = '}${winMathText(x)}`))
    }
    band('The numbers behind it')
    revMathRows(r).forEach(([n, v, m]) => row(n, v, '= ' + m))
  })
}

function tick() {
  const f = o => new Date().toLocaleString('en-US', { timeZone: 'America/New_York', ...o })
  $('hdr-time').textContent = f({ hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
  $('hdr-date').textContent = `${f({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} | ET`
}

all('.ver').forEach(e => { e.textContent = 'v' + VERSION })
all('[data-f]').forEach(e => e.addEventListener('input', () => { inp[e.dataset.f] = e.value.trim() === '' ? NaN : +e.value; if (isRev(e.dataset.f)) renderRev(); else render() }))
all('[data-mode]').forEach(e => e.addEventListener('click', () => { inp.mode = e.dataset.mode; render() }))
all('[data-level]').forEach(e => e.addEventListener('click', () => { inp.level = e.dataset.level; render() }))
all('.tab').forEach(e => e.addEventListener('click', () => {
  all('.tab').forEach(t => t.classList.toggle('on', t === e))
  all('.pane').forEach(p => p.classList.toggle('on', p.id === 'pane-' + e.dataset.tab))
  tab = e.dataset.tab
  pdfState()
  if (res) drawChart(res)
}))
for (const id of ['form', 'rform']) $(id).addEventListener('submit', e => e.preventDefault())
function resetTab(rev) { for (const k in DEFAULTS) if (isRev(k) === rev) inp[k] = DEFAULTS[k]; fillForm(); render(); renderRev() }
$('reset').addEventListener('click', () => resetTab(false))
$('rreset').addEventListener('click', () => resetTab(true))
// "Use this" is the only thing besides Reset that writes into the boxes, and only on a click
$('r-have').addEventListener('click', e => {
  const btn = e.target.closest('[data-use]')
  if (!btn || !rres) return
  const { use, key } = btn.dataset, x = rres.have.rows.find(r => r.key === key)
  if (use === 'win') inp.rWin = x.useWin
  else { inp.rPrem = x.prem.prem; inp.rTarget = x.prem.target; inp.rStop = x.prem.stop }
  fillForm(); renderRev()
  const again = document.querySelector(`[data-use="${use}"][data-key="${key}"]`)
  if (again) again.focus({ preventScroll: true })
})
$('pdf').addEventListener('click', () => {
  if (tab === 'rev') { if (rres) buildRevPdf().save(`FOCUS_Kelly_Capital_Needed_${stamp()}.pdf`) }
  else if (res) buildPdf().save(`FOCUS_Kelly_Criterion_${stamp()}.pdf`)
})
let rz
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (res) drawChart(res) }, 100) })
fillForm(); render(); renderRev(); tick(); setInterval(tick, 1000)
