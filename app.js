/* F.O.C.U.S.(c) Kelly Criterion Calculator - page logic, chart and PDF. Math lives in kelly-math.js. */
const { VERSION, DEFAULTS, TYPES, LEVELS, ACCOUNTS, calc, sizeOf, reverse, study, simulate, growth, usd, num, pct } = Kelly
const KEY = 'focus-kelly-v1'
const $ = id => document.getElementById(id)
const all = s => [...document.querySelectorAll(s)]

let inp = { ...DEFAULTS }
try { inp = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { /* unreadable save: start from the example */ }
const OPTIONAL = ['rHave', 'sTrue', 'oView', 'oTgt', 'oStp', 'oDays', 'oIv', 'oIvr', 'oIvLo', 'oIvHi', 'oEarn', 'oK2', 'oBid2', 'oAsk2', 'oKo', 'oBidO', 'oAskO']   // may be left blank on purpose
for (const k in DEFAULTS) if (typeof DEFAULTS[k] === 'number' && typeof inp[k] !== 'number') inp[k] = OPTIONAL.includes(k) ? NaN : DEFAULTS[k]
if (!TYPES.some(t => t.key === inp.sType)) inp.sType = DEFAULTS.sType
let res = null, rres = null, sres = null, tab = 'calc'
const grp = k => (/^r[A-Z]/.test(k) ? 'rev' : /^s[A-Z]/.test(k) ? 'study' : /^o[A-Z]/.test(k) ? 'opt' : 'calc')   // which tab a field belongs to
// each tab saves only its own fields, so a half-typed number on one never blocks or damages the other
let saved = { ...inp }
function save(g) {
  for (const k in DEFAULTS) if (grp(k) === g) saved[k] = inp[k]
  localStorage.setItem(KEY, JSON.stringify(saved))
}
const pdfState = () => { $('pdf').disabled = !(tab === 'rev' ? rres : tab === 'study' ? sres : res) }

const plural = (n, w) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`
const signed = x => (x > 0 ? '+' : '') + pct(x, 1)
const cls = x => (Math.abs(x) < 5e-4 ? '' : x > 0 ? 'pos' : 'neg')
const table = (head, rows) => `<thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody>`

// only called on load and Reset, never while typing, so a field is never overwritten under the cursor
function fillForm() { all('[data-f]').forEach(e => { const v = inp[e.dataset.f]; e.value = Number.isNaN(v) ? '' : v }); $('o-ticker').value = inp.oTicker; $('o-earn').value = inp.oEarnDate }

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
  save('calc')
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
  save('rev')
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

// ---------- Trade Study tab ----------
const SIZE_COLOR = { full: '#d95926', half: '#3987e5', quarter: '#199e70' }   // checked for color-blind readers on the dark panel
let seed = 1, sim = null, simTimer
const TOP = 1e9   // nothing is shown above $1 billion: growth like that only means the typed odds are unrealistic
const whole = v => v >= TOP ? 'over $1 billion' : v >= 1e6 ? `$${num(v / 1e6, 2)} million` : usd(Math.round(v))
const tooGood = s => sim.rows[0].median > 100 * s.capital ? `Growth this large means the odds are too good to be true. No real trade keeps an edge like this. ${s.real ? 'Move your view closer to the current stock price.' : 'Lower the win chance or the target.'}` : ''
const each = (s, l) => s.n > 1 ? `${plural(l.contracts, 'contract')} in each of ${s.n} related trades` : plural(l.contracts, 'contract')

function studyAnswer(s) {
  const h = s.levels[1], buy = s.costPer > s.lossPer + 0.005
  if (!s.f) return { c: 'bad', tag: 'NO EDGE', big: 'No trade at these odds', lines: [
    `Kelly = ${s.fMath} = ${pct(s.raw)}. Zero or below means the payoff does not cover the risk.`,
    `You need to win more than ${pct(s.breakeven)} of the time = ${s.beMath}.`] }
  const lines = [`Risk budget ${h.budgetMath} = ${usd(h.budget)}${s.n > 1 ? ' for each trade' : ''}; ${h.contractsMath}.`]
  if (h.contracts) lines.unshift(`Risk ${h.riskMath}.`)
  if (buy && h.contracts) lines.push(`If the stop fails you can lose up to the full premium: ${h.contracts * s.n} x ${usd(s.costPer)} = ${usd(h.cost)}.`)
  if (s.type.key === 'short') lines.push('Rough guide only: the real loss is not fixed. The cash (strike x 100) or the 100 shares for each contract is not checked here.')
  return h.contracts ? { c: 'ok', tag: 'HALF KELLY', big: `${each(s, h)}, risking ${usd(h.risk)}`, lines }
    : { c: 'warn', tag: 'TOO BIG FOR HALF KELLY', big: '0 contracts at Half Kelly', lines }
}
function studyMathRows(s) {
  const rows = [
    ['Win for 1 contract', usd(s.winPer), s.winMath], ['Loss for 1 contract', usd(s.lossPer), s.lossMath],
    ['Net odds (b)', `${num(s.b)} to 1`, s.bMath], ['Full Kelly (f)', pct(s.raw), s.fMath],
    ['Win chance to break even', pct(s.breakeven), s.beMath], ['Edge per $1 risked', usd(s.edge, 2), s.edgeMath]]
  if (s.costPer > s.lossPer + 0.005) rows.splice(2, 0, ['Full premium for 1 contract', usd(s.costPer), `${usd(inp.sPrem, 2)} x 100, still exposed if the stop fails`])
  return rows
}
function renderStudy() {
  const real = inp.sMode === 'real'
  all('[data-sm]').forEach(e => { const on = e.dataset.sm === inp.sMode; e.classList.toggle('on', on); e.setAttribute('aria-pressed', on) })
  all('[data-only]').forEach(e => { e.hidden = e.dataset.only !== inp.sMode })
  $('oform').hidden = !real
  $('sform').hidden = real
  $('s-senst').textContent = real ? 'If the stock does something else' : 'If your win chance is a few points off'
  $('s-intro').textContent = real ? 'Load a real option, type your plan and where you think the stock is headed. The win chance, average win and average loss come out of the simulation.'
    : 'Pick a position type, then see its Kelly size and how 1,000 pretend accounts would do with it.'
  clearTimeout(optTimer)
  if (real) return renderOpt()
  $('s-sensbox').hidden = false
  all('[data-type]').forEach(e => { const on = e.dataset.type === inp.sType; e.classList.toggle('on', on); e.setAttribute('aria-pressed', on) })
  all('[data-st]').forEach(e => { e.hidden = !e.dataset.st.split(' ').includes(inp.sType) })
  const s = study(inp)
  sres = s.errors.length ? null : s
  sim = null
  clearTimeout(simTimer)
  $('sresults').hidden = !sres
  pdfState()
  if (!sres) {
    $('sanswer').className = 'answer warn'
    $('sanswer').innerHTML = `<div class="tag">CHECK YOUR NUMBERS</div>${s.errors.map(e => `<p>${e}</p>`).join('')}`
    return
  }
  save('study')
  const a = studyAnswer(s)
  $('sanswer').className = `answer ${a.c}`
  $('sanswer').innerHTML = `<div class="tag">${a.tag}</div><div class="big">${a.big}</div>${a.lines.map(l => `<div class="math">${l}</div>`).join('')}`
  $('s-levels').innerHTML = table(['Size', s.n > 1 ? 'Share for each trade' : 'Share of capital', 'Risk budget', s.n > 1 ? 'Contracts in each trade' : 'Contracts', 'Actual risk'], s.levels.map(l =>
    `<tr><td><b>${l.label}</b></td>` + [[pct(l.f), l.fMath], [usd(l.budget), l.budgetMath], [l.contracts.toLocaleString('en-US'), l.contractsMath], [usd(l.risk), l.riskMath]]
      .map(([v, m]) => `<td><span class="v">${v}</span><div class="math">= ${m}</div></td>`).join('') + '</tr>'))
  $('s-math').innerHTML = table(['Value', 'Result', 'Math'], studyMathRows(s).map(([n, v, m]) =>
    `<tr><td><b>${n}</b></td><td><span class="v">${v}</span></td><td class="math">= ${m}</td></tr>`))
  $('s-sens').innerHTML = table(['Win chance', 'Full Kelly', `Contracts at Half Kelly${s.n > 1 ? ', each trade' : ''}`], s.sens.map(x =>
    `<tr class="${x.shift ? '' : 'sel'}"><td><b>${num(x.winPct)}%</b> ${x.shift ? `(${x.shift > 0 ? '+' : ''}${x.shift} points)` : '(your number)'}</td>` +
    `<td><span class="v">${pct(x.f)}</span><div class="math">${x.math}${x.f ? '' : ', so no trade'}</div></td><td><span class="v">${x.half.contracts}</span></td></tr>`))
  $('s-sim').hidden = !s.f
  if (s.f && tab === 'study') simTimer = setTimeout(runSim, 150)   // wait for a pause in typing
}
function runSim() {
  clearTimeout(simTimer)
  if (!sres || !sres.f) { sim = null; return }
  const s = sres, off = s.truth !== inp.sWin
  sim = s.real ? { rows: simulate(s, 0, seed, s.me.x), right: simulate(s, 0, seed, s.mkt.x) }
    : { rows: simulate(s, s.truth, seed), right: off ? simulate(s, inp.sWin, seed) : null }
  $('sim-title').textContent = `${ACCOUNTS.toLocaleString('en-US')} pretend accounts, ${s.trades} trades each`
  $('sim-intro').textContent = simIntro(s)
  $('s-simt').innerHTML = table(simHead(s), sim.rows.map((r, k) => `<tr><td><b>${r.label}</b></td>` + simCells(r, k).map((c, i) =>
    `<td class="${i < 3 ? cls(Math.round(c.raw) / s.capital - 1) : ''}"><span class="${i < 3 ? '' : 'v'}">${i < 3 ? `<b>${c.t}</b>` : c.t}</span></td>`).join('') + '</tr>'))
  $('sim-math').textContent = simMath(s)
  drawSim()
}
const simIntro = s => s.real ? `Everyone starts with ${usd(s.capital)} and takes this same trade again and again, with results drawn from the simulation of your view.` +
    (s.n > 1 ? ` The ${s.n} related trades win or lose together and count as 1 trade here.` : '') : `Everyone starts with ${usd(s.capital)} and sizes for a ${num(inp.sWin)}% win chance. The trades really win ${num(s.truth)}% of the time` +
  (s.truth === inp.sWin ? '.' : s.trueEdge > 1e-9 ? ', so the size is off but there is still an edge.' : ', which is not enough to beat this payoff, so every size should lose over time.') +
  (s.n > 1 ? ` The ${s.n} related trades win or lose together and count as 1 trade here.` : '')
const simHead = s => ['Size', 'Typical result (middle account)', 'Unlucky (1 in 10 did worse)', 'Lucky (1 in 10 did better)', 'Ended below the start', 'Fell by half from its high', 'Trades sat out (average)']
  .concat(sim.right ? [s.real ? "Typical if the market's odds are right" : `Typical if ${num(inp.sWin)}% were right`] : [])
const simCells = (r, k) => [r.median, r.low, r.high].map(v => ({ raw: v, t: whole(v) }))
  .concat([{ t: pct(r.below, 1) }, { t: pct(r.halved, 1) }, { t: num(r.sat, 1) }], sim.right ? [{ t: whole(sim.right[k].median) }] : [])
const simMath = s => `Before every trade: contracts = account x Kelly share / ${usd(s.lossPer)}, rounded down. ` +
  (s.real ? 'Each result is one of the simulated trades, picked at random. ' : `A win adds ${usd(s.winPer)} and a loss takes ${usd(s.lossPer)} for each contract. `) +
  `Example: ${pct(sim.rows[1].below, 1)} below the start at Half Kelly = ${Math.round(sim.rows[1].below * ACCOUNTS)} of ${ACCOUNTS.toLocaleString('en-US')} accounts. All sizes get the same luck (set ${seed}).`

// 3 sizes x typical (solid) and unlucky (dashed) account
function drawSim() {
  const s = sres, box = $('sim-chart'), W = Math.max(320, box.clientWidth - 18 || 800), H = 340, L = 74, R = 74, T = 28, B = 46
  const at = sim.rows[0].at, vals = sim.rows.flatMap(r => [...r.typical, ...r.unlucky]).map(v => Math.min(v, TOP)), hi = Math.max(...vals), lo = Math.min(...vals)
  const log = hi > 10 * s.capital   // big growth would flatten every other line, so switch to equal-percent steps
  let ticks
  if (log) {
    ticks = []
    for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) for (const m of [1, 2, 5]) ticks.push(m * 10 ** e)
    const a = ticks.filter(v => v <= lo).pop() ?? ticks[0], z = ticks.find(v => v >= hi)
    ticks = ticks.filter(v => v >= a && v <= z)
    if (ticks.length > 8) ticks = ticks.filter((v, k) => k === 0 || k === ticks.length - 1 || /^1/.test(String(v)))
    if (ticks.length > 1 && ticks[1] / ticks[0] < 10 && ticks.length > 5) ticks.shift(), ticks.unshift(10 ** Math.floor(Math.log10(lo)))
  } else {
    const raw = hi / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(v => v >= raw)
    ticks = Array.from({ length: Math.ceil(hi / step - 1e-9) + 1 }, (_, k) => k * step)
  }
  const f = log ? v => Math.log(Math.min(v, TOP)) : v => Math.min(v, TOP), y0 = f(ticks[0]), y1 = f(ticks[ticks.length - 1])
  const X = t => L + (W - L - R) * t / s.trades, Y = v => T + (H - T - B) * (y1 - f(v)) / (y1 - y0)
  const short = v => v >= 1e9 ? `$${num(v / 1e9, 1)}B` : v >= 1e6 ? `$${num(v / 1e6, 1)}M` : v >= 1e3 && hi >= 1e4 ? `$${num(v / 1e3, 1)}K` : usd(Math.round(v))
  const line = (v, c, dash) => `<path d="${v.map((y, k) => `${k ? 'L' : 'M'}${X(at[k]).toFixed(1)},${Y(y).toFixed(1)}`).join('')}" fill="none" stroke="${c}" stroke-width="2"${dash ? ' stroke-dasharray="6 5"' : ''} stroke-linejoin="round"/>`
  let g = `<svg viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="Typical and unlucky account over ${s.trades} trades at Full, Half and Quarter Kelly. The table below has the end values.">`
  ticks.forEach(v => { g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#2c3a4f"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${short(v)}</text>` })
  for (let k = 0; k <= 4; k++) g += `<text x="${X(s.trades * k / 4)}" y="${H - B + 18}" text-anchor="middle">${Math.round(s.trades * k / 4)}</text>`
  g += `<text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">Trades taken</text><text x="6" y="16">Account</text>`
  g += `<line x1="${L}" x2="${W - R}" y1="${Y(s.capital)}" y2="${Y(s.capital)}" stroke="#fff" stroke-width="1.5"/>`
  sim.rows.forEach(r => { g += line(r.unlucky, SIZE_COLOR[r.key], true) })
  sim.rows.forEach(r => { g += line(r.typical, SIZE_COLOR[r.key]) })
  // names at the line ends, pushed apart when they would touch
  const ends = sim.rows.map(r => ({ r, y: Y(r.median) })).sort((a, b) => a.y - b.y)
  ends.forEach((e, k) => { e.t = k ? Math.max(e.y, ends[k - 1].t + 16) : e.y })
  for (let k = ends.length - 1, max = H - B; k >= 0; k--, max = ends[k + 1].t - 16) ends[k].t = Math.min(ends[k].t, max)
  ends.forEach(e => { g += `<circle cx="${X(s.trades)}" cy="${e.y}" r="4" fill="${SIZE_COLOR[e.r.key]}" stroke="#1b2433" stroke-width="2"/><text x="${X(s.trades) + 9}" y="${e.t + 4}">${e.r.label.split(' ')[0]}</text>` })
  g += `<g id="shov" visibility="hidden"><line y1="${T}" y2="${H - B}" stroke="#fbbf24"/></g></svg><div class="tip" hidden></div>`
  box.innerHTML = g
  const key = (c, dash) => `<svg viewBox="0 0 30 10" aria-hidden="true"><line x1="0" x2="30" y1="5" y2="5" stroke="${c}" stroke-width="3"${dash ? ' stroke-dasharray="6 5"' : ''}/></svg>`
  $('sim-legend').innerHTML = sim.rows.map(r => `<span>${key(SIZE_COLOR[r.key])}${r.label}</span>`).join('') + `<span>${key('#fff')}Solid = typical account</span><span>${key('#fff', true)}Dashed = unlucky account</span>`
  $('sim-note').textContent = (tooGood(s) ? tooGood(s) + ' ' : '') + `White line = the ${usd(s.capital)} start.` + (log ? ' The scale is in equal-percent steps because the growth is large.' : '') +
    (sim.rows.some(r => r.typical.every(v => v === s.capital)) ? ` A flat line on the start means 1 contract is too big for that size: ${sim.rows.filter(r => r.typical.every(v => v === s.capital)).map(r => r.label).join(', ')}.` : '')

  const svg = box.querySelector('svg'), hov = box.querySelector('#shov'), tip = box.querySelector('.tip')
  let cur = at.length - 1
  const show = k => {
    cur = Math.min(at.length - 1, Math.max(0, k))
    const x = X(at[cur]), z = svg.clientWidth / W
    hov.setAttribute('visibility', 'visible'); hov.firstChild.setAttribute('x1', x); hov.firstChild.setAttribute('x2', x)
    tip.hidden = false
    tip.innerHTML = `After ${plural(at[cur], 'trade')}<br>` + sim.rows.map(r => `${key(SIZE_COLOR[r.key]).replace('<svg', '<svg style="display:inline;width:18px;height:8px"')} ${r.label.split(' ')[0]}: ${whole(r.typical[cur])}, unlucky ${whole(r.unlucky[cur])}`).join('<br>')
    const px = x * z, w = tip.offsetWidth
    tip.style.left = Math.max(6, px + 18 + w > box.clientWidth ? px - w - 6 : px + 18) + 'px'
    tip.style.top = '34px'
  }
  const hide = () => { hov.setAttribute('visibility', 'hidden'); tip.hidden = true }
  svg.addEventListener('pointermove', e => { const b = svg.getBoundingClientRect(); show(Math.round(((e.clientX - b.left) * W / b.width - L) / (W - L - R) * (at.length - 1))) })
  svg.addEventListener('pointerleave', hide)
  svg.addEventListener('blur', hide)
  svg.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show(cur + (e.key === 'ArrowRight' ? 1 : -1)) } })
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

  doc.autoTable({ rowPageBreak: 'avoid',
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

function buildStudyPdf() {
  const s = sres, buy = ['long', 'itm'].includes(inp.sType)
  if (s.f && !sim) runSim()
  const setup = buy ? `premium ${usd(inp.sPrem, 2)}, target ${usd(inp.sTarget, 2)}, stop ${usd(inp.sStop, 2)}`
    : inp.sType === 'spread' ? `width ${usd(inp.sWidth, 2)}, credit ${usd(inp.sCredit, 2)}` : `credit ${usd(inp.sCredit, 2)}, planned loss ${usd(inp.sLoss)}`
  const subtitle = `${s.type.label} - ${setup} - ${usd(s.capital)} risk capital - ${num(inp.sWin)}% win chance` + (s.n > 1 ? ` - ${s.n} related trades` : '')
  const a = studyAnswer(s)
  return pdfSheet('Trade Study', subtitle, a.big + (a.c === 'ok' ? ' (Half Kelly)' : ''), (band, row, body) => {
    band(s.n > 1 ? `Position size for each of ${s.n} related trades` : 'Position size')
    s.levels.forEach(l => row(l.label, plural(l.contracts, 'contract'), `${l.fMath} = ${pct(l.f)}; ${l.budgetMath} = ${usd(l.budget)}; ${l.contractsMath}. Actual risk ${l.riskMath}`))
    band('The numbers behind it')
    studyMathRows(s).forEach(([n, v, m]) => row(n, v, '= ' + m))
    if (s.type.key === 'short') body.push([{ content: L1(a.lines[a.lines.length - 1]), colSpan: 3 }])
    band('If the win chance is a few points off')
    s.sens.forEach(x => row(`${num(x.winPct)}%${x.shift ? '' : ' (your number)'}`, `Full Kelly ${pct(x.f)}`, `${x.math}; ${plural(x.half.contracts, 'contract')} at Half Kelly`))
    if (!sim) return
    band(`Simulation: ${ACCOUNTS.toLocaleString('en-US')} pretend accounts, ${s.trades} trades each, true win chance ${num(s.truth)}%`)
    sim.rows.forEach((r, k) => row(r.label, `Typical ${whole(r.median)}`, `Unlucky 1 in 10 below ${whole(r.low)}; lucky 1 in 10 above ${whole(r.high)}; ${pct(r.below, 1)} ended below the start; ${pct(r.halved, 1)} fell by half from their high; sat out ${num(r.sat, 1)} trades on average` +
      (sim.right ? `; typical if ${num(inp.sWin)}% were right: ${whole(sim.right[k].median)}` : '')))
    body.push([{ content: L1(`${tooGood(s) ? tooGood(s) + ' ' : ''}${simIntro(s)} ${simMath(s)} Not a forecast and not a test on real market prices.`), colSpan: 3 }])
  })
}

function tick() {
  const f = o => new Date().toLocaleString('en-US', { timeZone: 'America/New_York', ...o })
  $('hdr-time').textContent = f({ hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
  $('hdr-date').textContent = `${f({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} | ET`
}

const RENDER = { calc: render, rev: renderRev, study: renderStudy, opt: renderStudy }
all('.ver').forEach(e => { e.textContent = 'v' + VERSION })
all('[data-f]').forEach(e => e.addEventListener('input', () => { inp[e.dataset.f] = e.value.trim() === '' ? NaN : +e.value; RENDER[grp(e.dataset.f)]() }))
all('[data-mode]').forEach(e => e.addEventListener('click', () => { inp.mode = e.dataset.mode; render() }))
all('[data-level]').forEach(e => e.addEventListener('click', () => { inp.level = e.dataset.level; render() }))
all('.tab').forEach(e => e.addEventListener('click', () => {
  all('.tab').forEach(t => t.classList.toggle('on', t === e))
  all('.pane').forEach(p => p.classList.toggle('on', p.id === 'pane-' + e.dataset.tab))
  tab = e.dataset.tab
  pdfState()
  if (res) drawChart(res)
  if (tab === 'study') { if (inp.sMode === 'real') { if (!sres) renderStudy() } else runSim() }
}))
for (const id of ['form', 'rform', 'sform']) $(id).addEventListener('submit', e => e.preventDefault())
function resetTab(g) { for (const k in DEFAULTS) if (grp(k) === g && k !== 'sMode') inp[k] = DEFAULTS[k]; fillForm(); render(); renderRev(); renderStudy() }
$('reset').addEventListener('click', () => resetTab('calc'))
$('rreset').addEventListener('click', () => resetTab('rev'))
$('sreset').addEventListener('click', () => resetTab('study'))
$('sluck').addEventListener('click', () => { seed++; if (sres && sres.real) computeOpt(); else runSim() })
all('[data-sm]').forEach(e => e.addEventListener('click', () => { if (inp.sMode === e.dataset.sm) return; inp.sMode = e.dataset.sm; save('study'); renderStudy() }))
$('s-types').innerHTML = TYPES.map(t => `<button type="button" class="chip" data-type="${t.key}">${t.label}</button>`).join('')
all('[data-type]').forEach(e => e.addEventListener('click', () => {
  if (e.dataset.type === inp.sType) return
  const t = TYPES.find(x => x.key === e.dataset.type)
  Object.assign(inp, { sType: t.key, sTrue: NaN }, t.ex)
  fillForm(); renderStudy()
}))
// Reset, "Use this" and picking a position type are the only things that write into the boxes, and only on a click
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
  else if (tab === 'study') { if (sres) (sres.real ? buildOptPdf().save(`FOCUS_Kelly_Option_Study_${inp.oTicker}_${stamp()}.pdf`) : buildStudyPdf().save(`FOCUS_Kelly_Trade_Study_${stamp()}.pdf`)) }
  else if (res) buildPdf().save(`FOCUS_Kelly_Criterion_${stamp()}.pdf`)
})
let rz
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (res) drawChart(res); if (tab === 'study' && sim) drawSim() }, 100) })
initOpt(); fillForm(); render(); renderRev(); renderStudy(); tick(); setInterval(tick, 1000)
