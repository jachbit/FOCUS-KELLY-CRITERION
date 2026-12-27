/* F.O.C.U.S.(c) Kelly Criterion Calculator - Trade Study with a real option: chain loading, form, results, PDF.
   Loaded before app.js and shares its page helpers ($, all, inp, table, plural ...). Math lives in option-math.js.
   Data: the user's own Cloudflare worker (FOCUS-MMM-WEB/cf-worker-mmm.js) = Yahoo price, Nasdaq option chain and earnings date. No key, no account. */
const OPT_PROXY = 'https://mmm-proxy.jachcomm.workers.dev'
const { SIDES } = OptMath
let chain = null, optTimer = null, loadNo = 0, optNote = null

const etToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const niceDate = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })
const cents = v => Math.round(v * 100) / 100
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const isBuy = () => SIDES[inp.oSide].buy
const legName = () => { const s = SIDES[inp.oSide], k = v => usd(v, v % 1 ? 2 : 0), w = s.call ? 'call' : 'put'; return s.buy ? `${k(inp.oK)} ${w}` : `${k(inp.oK)} / ${k(inp.oK2)} ${w} spread` }

// ---------- loading a chain ----------
async function getJson(path) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 9000)
  try { const r = await fetch(OPT_PROXY + path, { cache: 'no-store', signal: c.signal }); return r.ok ? await r.json() : null } catch { return null } finally { clearTimeout(t) }
}
const quoteNum = v => { const x = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(x) ? x : 0 }   // "--" = no quote = 0, never a mid
async function getChain(sym, date, etf) {
  const j = await getJson(`/options/${encodeURIComponent(sym)}?date=${date}${etf ? '&class=etf' : ''}`), d = j && j.data
  const rows = ((d && d.table && d.table.rows) || []).filter(r => r.strike).map(r => ({ k: quoteNum(r.strike),
    call: { bid: quoteNum(r.c_Bid), ask: quoteNum(r.c_Ask), vol: quoteNum(r.c_Volume), oi: quoteNum(r.c_Openinterest) },
    put: { bid: quoteNum(r.p_Bid), ask: quoteNum(r.p_Ask), vol: quoteNum(r.p_Volume), oi: quoteNum(r.p_Openinterest) } }))
  return rows.length ? { rows, date, asOf: d.lastTrade || '' } : null
}
// the target date itself, then the Fridays around it (Thursday when that Friday is a market holiday), nearest first
function expiryDates(today, dte) {
  const want = OptMath.addDays(today, dte), out = new Set([want])
  for (let k = -70; k <= 70; k++) {
    const d = OptMath.addDays(want, k)
    if (new Date(d + 'T00:00:00Z').getUTCDay() !== 5) continue
    out.add(/-(01-01|06-19|07-03|07-04|12-24|12-25)$/.test(d) ? OptMath.addDays(d, -1) : d)
  }
  return [...out].filter(d => d > today && OptMath.weekday(d)).sort((a, b) => Math.abs(OptMath.daysTo(want, a)) - Math.abs(OptMath.daysTo(want, b)))
}
async function findChain(sym, today, dte, etf) {
  const dates = expiryDates(today, dte)
  for (let k = 0; k < dates.length; k += 4) {
    const hit = (await Promise.all(dates.slice(k, k + 4).map(d => getChain(sym, d, etf)))).find(Boolean)
    if (hit) return hit
  }
  return null
}
const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 }
async function getEarnings(sym) {
  const j = await getJson('/earnings/' + encodeURIComponent(sym)), d = j && j.data
  const m = d && /([A-Z][a-z]{2})\w*\s+(\d{1,2}),\s*(\d{4})/.exec(d.announcement || '')
  if (!m || !MON[m[1]]) return null
  return { date: `${m[3]}-${String(MON[m[1]]).padStart(2, '0')}-${m[2].padStart(2, '0')}`, time: /before market open/i.test(d.reportText || '') ? 'bmo' : '' }
}
function status(text, bad) { optNote = { text, bad }; $('o-status').textContent = text; $('o-status').className = bad ? 'hint neg' : 'hint' }

async function loadChain() {
  const sym = $('o-ticker').value.trim().toUpperCase(), dte = inp.oDte, today = etToday(), me = ++loadNo
  if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(sym)) return status('Type a US stock or ETF ticker, like NVDA or SPY.', true)
  if (!(Number.isInteger(dte) && dte >= 1 && dte <= 1100)) return status('Days to expiration must be a whole number from 1 to 1100.', true)
  $('o-load').disabled = true
  status(`Loading ${sym}...`)
  try {
    const j = await getJson(`/chart/${encodeURIComponent(sym)}?interval=1d&range=5d`), meta = j && j.chart && j.chart.result && j.chart.result[0] && j.chart.result[0].meta
    const got = meta && meta.regularMarketPrice > 0 ? await Promise.all([findChain(sym, today, dte, meta.instrumentType === 'ETF'), getEarnings(sym)]) : [null, null]
    if (me !== loadNo) return
    const fresh = sym !== inp.oTicker
    inp.oTicker = $('o-ticker').value = sym
    if (!got[0]) {
      chain = null
      if (fresh) for (const k of ['oSpot', 'oK', 'oBid', 'oAsk', 'oK2', 'oBid2', 'oAsk2', 'oKo', 'oBidO', 'oAskO', 'oTgt', 'oStp', 'oDays', 'oView', 'oEarn', 'oIv', 'oIvr', 'oIvLo', 'oIvHi']) inp[k] = NaN
      if (fresh) { inp.oExp = inp.oEarnDate = ''; if (meta && meta.regularMarketPrice > 0) inp.oSpot = cents(meta.regularMarketPrice) }
      status(meta ? `No option chain found for ${sym} near ${dte} days. Index options (SPX, NDX) are not in this source. Type the numbers yourself.` : `No price came back for ${sym}. Check the ticker or try again. Index options (SPX, NDX) are not in this source. You can also type the numbers yourself.`, true)
    } else {
      const c = got[0], spot = cents(meta.regularMarketPrice), exp = OptMath.daysTo(today, c.date)
      chain = { ...c, sym, spot }
      Object.assign(inp, { oSpot: spot, oDte: exp, oExp: c.date, oEarnDate: got[1] ? got[1].date : '', oEarnTime: got[1] ? got[1].time : '' })
      if (fresh) Object.assign(inp, { oView: NaN, oEarn: NaN, oIv: NaN, oIvr: NaN, oIvLo: NaN, oIvHi: NaN, oIvChg: 0 })
      if (fresh || inp.oDays > exp) inp.oDays = Math.max(1, Math.round(exp * 2 / 3))
      const same = !fresh && chain.rows.find(r => Math.abs(r.k - inp.oK) < 0.001 && live(r[leg()]))
      if (isBuy() && same) { takeStrike('oK', same.k); otherStrike(inp.oKo) } else pickStrikes('atm')
      setPlan()
      const at = new Date(meta.regularMarketTime * 1000).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
      status(`${sym} ${usd(spot, 2)} (${at} ET). Nearest expiration to ${dte} days: ${niceDate(c.date)}, ${plural(exp, 'day')}. Quotes can be delayed, and after hours they are from the last session.`)
    }
    fillForm(); renderStudy()
  } finally { if (me === loadNo) $('o-load').disabled = false }
}

// ---------- strikes ----------
const live = q => q.bid > 0 && q.ask >= q.bid
const leg = () => (SIDES[inp.oSide].call ? 'call' : 'put')
const rowsFor = w => (chain ? chain.rows.filter(r => live(r[w])) : [])
const nearest = (rows, k) => rows.reduce((a, r) => (!a || Math.abs(r.k - k) < Math.abs(a.k - k) ? r : a), null)
function takeStrike(field, k) {
  const w = field === 'oKo' ? (inp.oSide === 'call' ? 'put' : 'call') : leg(), r = chain.rows.find(x => x.k === k)
  const [b, a] = { oK: ['oBid', 'oAsk'], oK2: ['oBid2', 'oAsk2'], oKo: ['oBidO', 'oAskO'] }[field]
  Object.assign(inp, { [field]: r ? k : NaN, [b]: r ? r[w].bid : NaN, [a]: r ? r[w].ask : NaN })
}
const otherStrike = k => { const r = nearest(rowsFor(inp.oSide === 'call' ? 'put' : 'call'), k); takeStrike('oKo', r ? r.k : NaN) }
const atmIv = () => { const r = nearest(rowsFor('call'), inp.oSpot); return (r && OptMath.solveIv(true, [{ K: r.k, sign: 1 }], inp.oSpot, (r.call.bid + r.call.ask) / 2, inp.oDte / 365, Math.exp(-inp.oRate / 100 * inp.oDte / 365), 0.4)) || 0.4 }
const deltaOf = k => Math.abs(OptMath.delta(SIDES[inp.oSide].call, inp.oSpot, k, atmIv(), inp.oDte / 365, inp.oRate / 100))
function pickStrikes(kind) {
  const rows = rowsFor(leg()), iv = atmIv(), s = SIDES[inp.oSide]
  const want = s.buy ? { deep: 0.8, atm: 0.5, otm: 0.3 }[kind] : 0.3
  const best = kind === 'atm' && s.buy ? { r: nearest(rows, inp.oSpot) } : rows.reduce((a, r) => { const d = Math.abs(Math.abs(OptMath.delta(s.call, inp.oSpot, r.k, iv, inp.oDte / 365, inp.oRate / 100)) - want); return !a || d < a.d ? { r, d } : a }, null)
  takeStrike('oK', best && best.r ? best.r.k : NaN)
  if (s.buy) otherStrike(inp.oK)
  else takeBought()
}
function takeBought() {   // about 2.5% of the stock price away from the sold strike
  const s = SIDES[inp.oSide], far = rowsFor(leg()).filter(r => (s.call ? r.k > inp.oK : r.k < inp.oK)), r = nearest(far, inp.oK + (s.call ? 1 : -1) * inp.oSpot * 0.025)
  takeStrike('oK2', r ? r.k : NaN)
}
// a starting plan for the strike just picked; every box stays editable
function setPlan() {
  const s = SIDES[inp.oSide]
  if (inp.oBy === 'stock') { inp.oTgt = cents(inp.oSpot * (1 + s.dir * 0.05)); inp.oStp = cents(inp.oSpot * (1 - s.dir * 0.03)); return }
  if (s.buy) {
    const deep = inp.oAsk > 0 && deltaOf(inp.oK) >= 0.7
    inp.oTgt = cents(inp.oAsk * (deep ? 1.5 : 2)); inp.oStp = cents(Math.min(inp.oAsk * (deep ? 0.7 : 0.5), inp.oBid * 0.9))
  } else {
    const cr = inp.oBid - inp.oAsk2, now = inp.oAsk - inp.oBid2, w = Math.abs(inp.oK - inp.oK2)
    inp.oTgt = cents(cr / 2); inp.oStp = cents(Math.min(Math.max(cr * 2, now * 1.3), w * 0.95))
  }
}
function setSide(k) {
  if (k === inp.oSide) return
  const swap = isBuy() && SIDES[k].buy
  inp.oSide = k
  if (swap) { [inp.oK, inp.oKo] = [inp.oKo, inp.oK]; [inp.oBid, inp.oBidO] = [inp.oBidO, inp.oBid]; [inp.oAsk, inp.oAskO] = [inp.oAskO, inp.oAsk] }
  else if (chain) pickStrikes('atm')
  else for (const f of ['oK', 'oBid', 'oAsk', 'oK2', 'oBid2', 'oAsk2', 'oKo', 'oBidO', 'oAskO']) inp[f] = NaN
  setPlan(); fillForm(); renderStudy()
}

// ---------- form state ----------
function optForm() {
  const s = SIDES[inp.oSide], st = inp.oBy === 'stock', press = (sel, key, v) => all(sel).forEach(e => { const on = e.dataset[key] === v; e.classList.toggle('on', on); e.setAttribute('aria-pressed', on) })
  press('[data-side]', 'side', inp.oSide); press('[data-by]', 'by', inp.oBy)
  all('[data-ob]').forEach(e => { e.hidden = e.dataset.ob !== (s.buy ? 'buy' : 'spread') })
  all('[data-chain]').forEach(e => { e.hidden = !chain || (e.dataset.chain && e.dataset.chain !== (s.buy ? 'buy' : 'spread')) })
  $('o-tl').textContent = st ? 'Target stock price ($)' : s.buy ? 'Target option price ($)' : 'Target buy-back price ($)'
  $('o-sl').textContent = st ? 'Stop stock price ($)' : s.buy ? 'Stop option price ($)' : 'Stop buy-back price ($)'
  $('o-kl').textContent = s.buy ? 'Strike ($)' : 'Sold strike ($)'
  $('o-other').textContent = `Other side for the comparison: ${inp.oSide === 'call' ? 'Buy Put' : 'Buy Call'}`
  if (!chain) return
  const fill = (id, w, now, keep) => {
    $(id).innerHTML = (Number.isFinite(now) ? '' : '<option value="">Pick a strike</option>') + rowsFor(w).filter(keep || (() => true)).map(r => {
      const off = (r.k / inp.oSpot - 1) * 100, itm = w === 'call' ? r.k < inp.oSpot : r.k > inp.oSpot
      return `<option value="${r.k}"${r.k === now ? ' selected' : ''}>${num(r.k)}  |  ${num(r[w].bid)} / ${num(r[w].ask)}  |  ${off > 0 ? '+' : ''}${num(off, 1)}% ${itm ? 'ITM' : 'OTM'}</option>`
    }).join('')
  }
  fill('o-pick', leg(), inp.oK)
  if (s.buy) fill('o-picko', leg() === 'call' ? 'put' : 'call', inp.oKo)
  else fill('o-pick2', leg(), inp.oK2, r => (s.call ? r.k > inp.oK : r.k < inp.oK))
}

// ---------- volatility: IV and EM are one number shown two ways; inp.oIv is NaN while the market's own IV is used ----------
const emMath = (iv, S = inp.oSpot, d = inp.oDte) => `${usd(S, 2)} x ${pct(iv, 1)} x sqrt(${d} / 365) = +/- ${usd(OptMath.em(S, iv, d), 2)}`
const ivrNote = v => !Number.isFinite(v) || v < 0 || v > 100 ? 'IV Rank is a guide only and changes no number.'
  : v >= 50 ? `IV Rank ${num(v)} is high: options cost more than usual. This tends to suit credit spreads, and a drop in IV hurts calls and puts you bought.`
    : v < 25 ? `IV Rank ${num(v)} is low: options cost less than usual. This tends to suit buying calls and puts.` : `IV Rank ${num(v)} is in the middle: no strong lean to buying or selling.`
const ivYear = q => OptMath.ivYear(q.iv, inp.oIvLo, inp.oIvHi)
const ivRank = q => { const y = ivYear(q); return Number.isFinite(inp.oIvr) ? inp.oIvr : y ? +y.rank.toFixed(0) : NaN }   // a typed rank wins over the worked-out one
const rankMath = y => `(${num(y.now, 1)} - ${num(inp.oIvLo)}) / (${num(inp.oIvHi)} - ${num(inp.oIvLo)}) = ${num(y.raw, 0)}${y.raw > 100 ? ', above the high you typed, shown as 100' : y.raw < 0 ? ', below the low you typed, shown as 0' : ''}`
const points = v => `${v > 0 ? '+' : ''}${num(v, 1)}`
const chgMath = y => `middle = (${num(inp.oIvLo)} + ${num(inp.oIvHi)}) / 2 = ${num(y.mid, 1)}; (${num(y.mid, 1)} - ${num(y.now, 1)}) / 2 = ${points(y.chg)} points`
function fillChg(q) {
  const lo = inp.oIvLo, hi = inp.oIvHi, y = ivYear(q), b = $('o-usechg'), typed = Number.isFinite(lo) || Number.isFinite(hi), n = $('o-chgnote')
  b.hidden = !y || !!q.J
  if (q.J) { n.textContent = 'Earnings move typed: it already takes the extra value out after the report, so leave IV change at 0.'; return }
  if (!y) { n.textContent = !typed ? '' : Number.isFinite(lo) && Number.isFinite(hi) && !(lo > 0 && hi > lo) ? 'The 1-year low must be above 0 and below the high.' : 'Type both the low and the high to see a suggestion.'; return }
  n.textContent = `Suggested: ${chgMath(y)}. A rule of thumb: IV gets halfway back to its middle by your exit day.${q.eDay ? ' Earnings are near, so IV may stay high until the report and drop after it. An earnings move under Fine-tuning fits better.' : ''}`
  const on = inp.oIvChg === y.chg
  b.disabled = on; b.textContent = on ? `\u2713 Using ${points(y.chg)}` : `Use ${points(y.chg)}`
}
function fillVol(q) {
  const mine = Number.isFinite(inp.oIv), iv = mine ? inp.oIv / 100 : q.iv, put = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v }   // never write into the box being typed in
  const em = iv > 0 && inp.oSpot > 0 && inp.oDte > 0 ? OptMath.em(inp.oSpot, iv, inp.oDte) : null
  put('o-iv', iv ? +(iv * 100).toFixed(1) : ''); put('o-em', em ? em.toFixed(2) : '')
  $('o-mktiv').disabled = !mine; $('o-mktiv').textContent = mine ? 'Use market IV' : '\u2713 Using market IV'
  const rank = ivRank(q), y = ivYear(q)
  put('o-ivr', Number.isFinite(rank) ? rank : '')
  $('o-ivrnote').textContent = ivrNote(rank) + (y && !Number.isFinite(inp.oIvr) ? ` Math: ${rankMath(y)}.` : '')
  fillChg(q)
  $('o-volnote').textContent = !q.iv ? 'Filled in from the bid and ask when the numbers above are complete.' : q.noMarketIv ? 'No IV fits these quotes, so yours is used for everything.'
    : `Market: IV ${pct(q.iv, 1)}, EM ${emMath(q.iv)} by expiration.${mine ? ' Yours is used for your view only.' : ' Type over either box to use your own.'}`
}

// ---------- results ----------
function renderOpt() {
  optForm()
  sres = null; sim = null
  clearTimeout(optTimer); clearTimeout(simTimer)
  const q = OptMath.setup(inp, etToday())
  fillVol(q)
  pdfState()
  $('sresults').hidden = true
  if (q.errors.length) {
    $('sanswer').className = 'answer warn'
    $('sanswer').innerHTML = `<div class="tag">CHECK YOUR NUMBERS</div>${q.errors.map(e => `<p>${e}</p>`).join('')}`
    return
  }
  save('opt')
  $('sanswer').className = 'answer'
  $('sanswer').innerHTML = `<div class="tag">Simulating ${OptMath.PATHS.toLocaleString('en-US')} price paths...</div>`
  if (tab === 'study') optTimer = setTimeout(computeOpt, 250)   // wait for a pause in typing
}
function computeOpt() {
  clearTimeout(optTimer)
  const q = OptMath.setup(inp, etToday())
  if (q.errors.length) return
  const hasV = Number.isFinite(inp.oView), V = hasV ? inp.oView : null, S = q.S0, own = hasV || (q.typedIv && !q.noMarketIv)
  const o = q.buy ? OptMath.setup(OptMath.mirror(inp), etToday()) : null, pair = o && !o.errors.length ? o : null
  const views = hasV ? [S - (V - S) / 2, S, S + (V - S) / 2] : []
  const jobs = [{ q, view: null }, ...(own ? [{ q, view: V, own: true }] : []), ...views.map(view => ({ q, view, own: true })), ...(pair ? [{ q: pair, view: null }, ...(own ? [{ q: pair, view: V, own: true }] : [])] : [])]
  const r = OptMath.simulate(jobs, seed), mkt = r[0], me = own ? r[1] : r[0], rest = r.slice(own ? 2 + views.length : 1)
  const size = x => LEVELS.map(l => sizeOf(inp.oCap, inp.oOpen, x.unit, q.maxLoss, x.f, l))
  sres = { real: true, q, own, hasV, V, mkt, me, f: me.f, n: inp.oOpen, capital: inp.oCap, trades: inp.oTrades, lossPer: me.unit, winPer: me.avgWin, costPer: q.maxLoss, trueEdge: 1,
    levels: size(me), sens: hasV ? [[V, me], ...views.map((v, k) => [v, r[2 + k]]).reverse()].map(([v, x]) => ({ v, x, half: size(x)[1] })) : [],
    pair: pair ? { q: pair, mkt: rest[0], me: own ? rest[1] : rest[0], half: sizeOf(inp.oCap, inp.oOpen, (own ? rest[1] : rest[0]).unit, pair.maxLoss, (own ? rest[1] : rest[0]).f, LEVELS[1]) } : null, pairErr: o && !pair ? o.errors[0] : '' }
  showOpt(sres)
  pdfState()
}
const optWarnings = s => {
  const q = s.q, out = [], wide = q.half * 2 / q.mid
  if (wide > 0.1) out.push(`Wide quotes: the bid/ask gap is ${pct(wide, 0)} of the price. Getting out can cost more than shown.`)
  if (chain && chain.sym === inp.oTicker) { const r = chain.rows.find(x => x.k === inp.oK); if (r && r[leg()].oi < 100) out.push(`Thin option: open interest is reported as ${num(r[leg()].oi)}.`) }
  if (q.eDay && !q.J && inp.oEarnDate <= q.exitDate) out.push(`Earnings on ${niceDate(inp.oEarnDate)} fall inside this trade. Type an expected earnings move under Fine-tuning.`)
  if (q.J && inp.oIvChg < 0 && inp.oEarnDate <= q.exitDate) out.push('The earnings drop may be counted twice: your earnings move already takes it out after the report. Set IV change to 0, or clear the earnings move.')
  if (q.noMarketIv) out.push(`No IV fits these quotes, so the market column uses the IV you typed. It is not the market's own odds.`)
  if (!q.buy) out.push('Early assignment and shares after expiration are not simulated.')
  return out
}
const ownVol = s => s.q.typedIv && !s.q.noMarketIv
const viewText = s => [s.hasV ? `${inp.oTicker} averages ${usd(s.V, 2)} on ${niceDate(s.q.exitDate)} (${signed(s.V / s.q.S0 - 1)})` : '',
  ownVol(s) ? `${s.hasV ? '' : inp.oTicker + ' '}moves with your IV of ${pct(s.q.ivOwn, 1)}, not the market's ${pct(s.q.iv, 1)}` : ''].filter(Boolean).join(' and ')
const viewName = s => [s.hasV ? usd(s.V, 2) : '', ownVol(s) ? `IV ${pct(s.q.ivOwn, 1)}` : ''].filter(Boolean).join(', ')
function optAnswer(s) {
  const q = s.q, h = s.levels[1], name = `${inp.oTicker} ${niceDate(q.expDate)} ${legName()}`, lines = []
  if (!s.own) return { c: 'warn', tag: `${q.side.label.toUpperCase()} - NO VIEW YET`, big: 'Type where you expect the stock to be', lines: [
    `${name}. At the market's own odds this trade makes ${usd(s.mkt.ev, 2)} for 1 contract on average.`,
    `That is normal: the option price already holds the market's odds, and you pay ${usd(q.spreadCost, 2)} of bid/ask gap plus commission. Your view is what can add an edge.`] }
  if (!s.f) return { c: 'bad', tag: `${q.side.label.toUpperCase()} - NO EDGE`, big: 'No trade, even if your view is right', lines: [
    `${name}, if ${viewText(s)}: ${evMath(s.me)}.`, s.me.ev > 0 ? 'That is too close to zero to call an edge.' : s.hasV ? 'The move is too small, too slow or the wrong way for this option and plan.' : 'A different IV alone does not pay for this option and plan. Add the stock price you expect.'] }
  lines.push(`${name}, if ${viewText(s)}.`)
  if (h.contracts) lines.push(`Average loss ${h.riskMath}. The most you can lose is ${h.contracts * s.n} x ${usd(q.maxLoss, 2)} = ${usd(h.cost)}.`)
  lines.push(`Risk budget ${h.budgetMath} = ${usd(h.budget)}${s.n > 1 ? ' for each trade' : ''}; ${h.contractsMath}.`)
  if (s.mkt.ev <= 0) lines.push(`Without your view the same trade makes ${usd(s.mkt.ev, 2)} for 1 contract, so all of the edge is your opinion.`)
  return h.contracts ? { c: 'ok', tag: `${q.side.label.toUpperCase()} - HALF KELLY`, big: each(s, h), lines } : { c: 'warn', tag: `${q.side.label.toUpperCase()} - TOO BIG FOR HALF KELLY`, big: '0 contracts at Half Kelly', lines }
}
const evMath = r => `${pct(r.p, 1)} x ${usd(r.avgWin, 2)} - ${pct(1 - r.p, 1)} x ${usd(r.avgLoss, 2)} = ${usd(r.ev, 2)}`
const oddsRows = (a, b) => [
  ['Win chance', x => pct(x.p, 1)], ['Average win, 1 contract', x => usd(x.avgWin)], ['Average loss, 1 contract', x => usd(x.avgLoss)],
  ['Average result, 1 contract', x => usd(x.ev, 2)], ['Hit the target', x => pct(x.target, 1)], ['Hit the stop', x => pct(x.stop, 1)], ['Closed on the exit day', x => pct(x.time, 1)],
  ['Trading days held, average', x => num(x.days, 1)], ['Full Kelly', x => pct(x.f)]].map(([n, f]) => [n, f(a), f(b), n])
const atPrice = (q, y) => (Number.isFinite(y) ? `${usd(q.S0 * Math.exp(q.dir * y), 2)} (${signed(Math.exp(q.dir * y) - 1)})` : 'out of reach')
function optMathRows(s) {
  const q = s.q, i = inp, a = q.steps[0], z = q.steps[q.steps.length - 1], sd = Math.sqrt(q.varToExit), rows = []
  const legs = q.buy ? 1 : 2, fee = `2 x ${legs > 1 ? '2 legs x ' : ''}${usd(i.oFee, 2)} commission`
  rows.push(q.buy ? ['You pay, 1 contract', usd(q.entry * 100), `ask ${usd(i.oAsk, 2)} x 100`] : ['You receive, 1 contract', usd(q.entry * 100), `(sell at bid ${usd(i.oBid, 2)} - buy at ask ${usd(i.oAsk2, 2)}) x 100`])
  rows.push(['Most you can lose', usd(q.maxLoss, 2), q.buy ? `${usd(q.entry * 100)} + ${fee}` : `(width ${usd(q.width, 2)} - credit ${usd(q.entry, 2)}) x 100 + ${fee}`])
  rows.push(['Bid/ask gap, in and out', usd(q.spreadCost, 2), q.buy ? `(ask ${usd(i.oAsk, 2)} - bid ${usd(i.oBid, 2)}) x 100` : `(${usd(i.oAsk - i.oBid, 2)} + ${usd(i.oAsk2 - i.oBid2, 2)}) x 100`])
  rows.push(['Break-even at expiration', usd(q.be, 2), `${usd(i.oK, 2)} ${q.call ? '+' : '-'} ${usd(q.entry, 2)}, ${signed(q.be / q.S0 - 1)} from ${usd(q.S0, 2)}, before commission`])
  rows.push(['Market IV', pct(q.iv, 1), q.noMarketIv ? 'typed in, no IV fits the quotes' : `the volatility that gives today's middle price of ${usd(q.mid, 2)}`])
  rows.push(['Market EM by expiration', `+/- ${usd(OptMath.em(q.S0, q.iv, i.oDte), 2)}`, `${emMath(q.iv, q.S0)}, so ${usd(q.S0 - OptMath.em(q.S0, q.iv, i.oDte), 2)} to ${usd(q.S0 + OptMath.em(q.S0, q.iv, i.oDte), 2)}`])
  if (ownVol(s)) rows.push(['Your IV and EM', `${pct(q.ivOwn, 1)}, +/- ${usd(OptMath.em(q.S0, q.ivOwn, i.oDte), 2)}`, `${emMath(q.ivOwn, q.S0)}; moves the stock in your view, option prices keep the market IV`])
  if (i.oIvChg) rows.push(['IV change', `${i.oIvChg > 0 ? '+' : ''}${num(i.oIvChg)} points`, `option prices go from IV ${pct(q.iv, 1)} to ${pct(Math.max(0, q.iv + i.oIvChg / 100), 1)} by ${niceDate(q.exitDate)}, in both columns`])
  const y = ivYear(q), rank = ivRank(q)
  if (y && !q.J) rows.push(['Suggested IV change', `${points(y.chg)} points`, `${chgMath(y)}; ${i.oIvChg === y.chg ? 'used' : 'not used'}`])
  if (Number.isFinite(rank)) rows.push(['IV Rank', num(rank), `${Number.isFinite(i.oIvr) ? 'typed in' : rankMath(y)}; ${ivrNote(rank).replace(/^IV Rank \S+ is /, '')} Changes no number`])
  if (q.J) rows.push(['Earnings night', pct(i.oEarn / 100, 1), `typical move typed in, taken out of the other nights so the total still fits the option price`])
  rows.push([`Usual range by ${niceDate(q.exitDate)}`, `+/- ${pct(sd, 1)}`, `about 2 out of 3 paths, ${usd(q.S0 * Math.exp(-sd), 2)} to ${usd(q.S0 * Math.exp(sd), 2)}, over ${plural(q.X, 'trading day')}`])
  if (ownVol(s)) rows.push(['Usual range, your IV', `+/- ${pct(Math.sqrt(q.ownToExit), 1)}`, `${usd(q.S0 * Math.exp(-Math.sqrt(q.ownToExit)), 2)} to ${usd(q.S0 * Math.exp(Math.sqrt(q.ownToExit)), 2)} by the same day`])
  if (s.hasV) rows.push(["Market's chance of your price", pct(OptMath.reach(q, s.V), 1), `chance of ${usd(s.V, 2)} or ${s.V >= q.S0 ? 'higher' : 'lower'} on ${niceDate(q.exitDate)}`])
  const word = q.buy ? 'option at' : 'buy back at'
  if (q.byStock) {
    if (q.hasT) rows.push(['Target', usd(i.oTgt, 2), `stock price; ${word} about ${usd(q.closeAt(i.oTgt, q.X / 2), 2)} if hit halfway through`])
    if (q.hasS) rows.push(['Stop', usd(i.oStp, 2), `stock price; ${word} about ${usd(q.closeAt(i.oStp, q.X / 2), 2)} if hit halfway through`])
  } else {
    if (q.hasT) rows.push(['Target', usd(i.oTgt, 2), `${word}; needs the stock at ${atPrice(q, a.hi)} at first, ${atPrice(q, z.hi)} on the last day`])
    if (q.hasS) rows.push(['Stop', usd(i.oStp, 2), `${word}; set off by the stock at ${atPrice(q, a.lo)} at first, ${atPrice(q, z.lo)} on the last day`])
  }
  const m = s.me
  if (m.b) rows.push(['Kelly from the averages', pct(m.simple), `${num(m.p, 4)} - ${num(1 - m.p, 4)} / ${num(m.b, 4)}, with odds ${usd(m.avgWin, 2)} / ${usd(m.avgLoss, 2)}`])
  rows.push(['Full Kelly (used)', pct(m.f), m.f ? `the share with the fastest growth over all ${OptMath.PATHS.toLocaleString('en-US')} results, because some losses are bigger than the average` : 'the average result is not clearly above zero'])
  return rows
}
const sideName = q => `${q.side.label} ${usd(q.i.oK, q.i.oK % 1 ? 2 : 0)}`
function pairRows(s) {
  const L = { q: s.q, mkt: s.mkt, me: s.me, half: s.levels[1] }, R = s.pair, [c, p] = s.q.call ? [L, R] : [R, L], v = s.own
  const row = (n, f) => [n, f(c), f(p)]
  return { heads: [sideName(c.q), sideName(p.q)], mine: s.q.call ? 0 : 1, rows: [
    row('You pay, 1 contract', x => usd(x.q.entry * 100)), row('Break-even at expiration', x => `${usd(x.q.be, 2)} (${signed(x.q.be / x.q.S0 - 1)})`), row('IV', x => pct(x.q.iv, 1)), row('Bid/ask gap', x => usd(x.q.spreadCost, 2)),
    row('Target / stop', x => `${x.q.hasT ? usd(x.q.i.oTgt, 2) : 'none'} / ${x.q.hasS ? usd(x.q.i.oStp, 2) : 'none'}`),
    row("Win chance, market's odds", x => pct(x.mkt.p, 1)), row("Average result, market's odds", x => usd(x.mkt.ev, 2)),
    ...(v ? [row('Win chance, your view', x => pct(x.me.p, 1)), row('Average result, your view', x => usd(x.me.ev, 2)), row('Full Kelly, your view', x => pct(x.me.f)), row('Contracts at Half Kelly', x => String(x.half.contracts))] : [])] }
}
const pairNote = s => inp.oBy === 'stock' ? 'The other side uses the same two stock prices, with target and stop swapped.'
  : `The other side uses the same plan in percent: target ${signed(inp.oTgt / inp.oAsk - 1)}, stop ${signed(inp.oStp / inp.oAsk - 1)} of the price paid.`
function showOpt(s) {
  const a = optAnswer(s), q = s.q, warn = optWarnings(s)
  $('sresults').hidden = false
  $('sanswer').className = `answer ${a.c}`
  $('sanswer').innerHTML = `<div class="tag">${esc(a.tag)}</div><div class="big">${a.big}</div>${a.lines.map(l => `<div class="math">${l}</div>`).join('')}${warn.map(w => `<p class="note">${w}</p>`).join('')}`
  $('o-odds').innerHTML = table(['Result', "Market's odds", s.own ? `Your view: ${viewName(s)}` : 'Your view: none yet'], oddsRows(s.mkt, s.me).map(([n, m, v]) => `<tr><td><b>${n}</b></td><td><span class="v">${m}</span></td><td><span class="v">${s.own ? v : '-'}</span></td></tr>`))
  $('o-oddsm').innerHTML = `Average result = win chance x average win - loss chance x average loss.<br>Market: ${evMath(s.mkt)}${s.own ? `<br>Your view: ${evMath(s.me)}` : ''}`
  $('o-pairbox').hidden = !q.buy
  if (s.pair) {
    const p = pairRows(s)
    $('o-pair').innerHTML = table(['', ...p.heads.map((h, k) => h + (k === p.mine ? ' (picked)' : ''))], p.rows.map(r => `<tr><td><b>${r[0]}</b></td>${[r[1], r[2]].map(v => `<td><span class="v">${v}</span></td>`).join('')}</tr>`))
    $('o-pairn').textContent = pairNote(s)
  } else if (q.buy) { $('o-pair').innerHTML = ''; $('o-pairn').textContent = `The other side cannot be compared yet: ${s.pairErr}` }
  $('s-levels').innerHTML = table(['Size', s.n > 1 ? 'Share for each trade' : 'Share of capital', 'Risk budget', s.n > 1 ? 'Contracts in each trade' : 'Contracts', 'Average loss', 'Most you can lose'], s.levels.map(l =>
    `<tr><td><b>${l.label}</b></td>` + [[pct(l.f), l.fMath], [usd(l.budget), l.budgetMath], [l.contracts.toLocaleString('en-US'), l.contractsMath], [usd(l.risk), l.riskMath], [usd(l.cost), `${l.contracts * s.n} x ${usd(q.maxLoss, 2)}, ${pct(l.cost / s.capital, 1)} of capital`]]
      .map(([v, m]) => `<td><span class="v">${v}</span><div class="math">= ${m}</div></td>`).join('') + '</tr>'))
  $('s-math').innerHTML = table(['Value', 'Result', 'Math'], optMathRows(s).map(([n, v, m]) => `<tr><td><b>${n}</b></td><td><span class="v">${v}</span></td><td class="math">= ${m}</td></tr>`))
  $('s-sensbox').hidden = !s.hasV
  $('s-sens').innerHTML = table(['Stock averages', 'Win chance', 'Average result, 1 contract', 'Full Kelly', 'Contracts at Half Kelly'], s.sens.map((x, k) =>
    `<tr class="${k ? '' : 'sel'}"><td><b>${usd(x.v, 2)}</b> ${sensName[k]}</td><td><span class="v">${pct(x.x.p, 1)}</span></td><td class="${cls(x.x.ev / 100)}">${usd(x.x.ev, 2)}</td><td><span class="v">${pct(x.x.f)}</span></td><td><span class="v">${x.half.contracts}</span></td></tr>`))
  $('s-sim').hidden = !s.f
  if (s.f) runSim()
}
const sensName = ['(your view)', '(half of your move)', '(no move)', '(half as far the other way)']

function buildOptPdf() {
  const s = sres, q = s.q, a = optAnswer(s), i = inp
  if (s.f && !sim) runSim()
  const plan = `${q.buy ? 'pay' : 'credit'} ${usd(q.entry, 2)}, ${q.byStock ? 'stock ' : ''}target ${q.hasT ? usd(i.oTgt, 2) : 'none'}, stop ${q.hasS ? usd(i.oStp, 2) : 'none'}, out by ${niceDate(q.exitDate)}`
  const subtitle = `${i.oTicker} ${usd(q.S0, 2)} - ${q.side.label} ${legName()} ${niceDate(q.expDate)} - ${plan} - view ${s.own ? viewName(s) : 'none'} - ${usd(s.capital)} risk capital${s.n > 1 ? ` - ${s.n} related trades` : ''}`
  return pdfSheet(`Option Study ${i.oTicker}`, subtitle, a.big + (a.c === 'ok' ? ' (Half Kelly)' : ''), (band, row, body) => {
    const note = t => body.push([{ content: L1(t), colSpan: 3 }])
    band('Market odds and your view')
    oddsRows(s.mkt, s.me).forEach(([n, m, v]) => row(n, s.own ? `View ${v}` : `Market ${m}`, s.own ? `Market's odds: ${m}` : ''))
    note(`Average result, market: ${evMath(s.mkt)}.${s.own ? ` Your view: ${evMath(s.me)}.` : ''}`)
    if (s.pair) {
      const p = pairRows(s)
      band(`Side by side: ${p.heads[0]} and ${p.heads[1]}`)
      p.rows.forEach(r => row(r[0], r[1], r[2]))
      note(`Middle column ${p.heads[0]}, right column ${p.heads[1]}. ${pairNote(s)}`)
    }
    band(s.n > 1 ? `Position size for each of ${s.n} related trades` : 'Position size')
    s.levels.forEach(l => row(l.label, plural(l.contracts, 'contract'), `${l.fMath} = ${pct(l.f)}; ${l.budgetMath} = ${usd(l.budget)}; ${l.contractsMath}. Average loss ${l.riskMath}. Most you can lose ${usd(l.cost)}`))
    band('The numbers behind it')
    optMathRows(s).forEach(([n, v, m]) => row(n, v, '= ' + m))
    if (s.hasV) { band('If the stock does something else'); s.sens.forEach((x, k) => row(`${usd(x.v, 2)} ${sensName[k]}`, `${usd(x.x.ev, 2)} average`, `win chance ${pct(x.x.p, 1)}; Full Kelly ${pct(x.x.f)}; ${plural(x.half.contracts, 'contract')} at Half Kelly`)) }
    if (sim) {
      band(`${ACCOUNTS.toLocaleString('en-US')} pretend accounts, ${s.trades} trades like this one`)
      sim.rows.forEach((r, k) => row(r.label, `Typical ${whole(r.median)}`, `Unlucky 1 in 10 below ${whole(r.low)}; lucky 1 in 10 above ${whole(r.high)}; ${pct(r.below, 1)} ended below the start; ${pct(r.halved, 1)} fell by half; typical if the market's odds are right: ${whole(sim.right[k].median)}`))
    }
    note([...optWarnings(s), optLimits].join(' '))
  })
}
const optLimits = `${OptMath.PATHS.toLocaleString('en-US')} simulated price paths with Black-Scholes option prices, 30% of each day's movement overnight. Not a forecast and not a test on real market prices. Real markets have bigger surprise moves, quotes can be delayed, and dividends and early exercise are not included.`

function initOpt() {
  // days move on while the browser is closed: count again from the saved expiration
  if (inp.oExp) { const d = OptMath.daysTo(etToday(), inp.oExp); if (d >= 1) { inp.oDte = d; if (inp.oDays > d) inp.oDays = d } else for (const k in DEFAULTS) if (grp(k) === 'opt') inp[k] = DEFAULTS[k] }
  if (!SIDES[inp.oSide]) inp.oSide = 'call'
  $('o-limits').textContent = optLimits
  $('o-sides').innerHTML = Object.entries(SIDES).map(([k, s]) => `<button type="button" class="chip" data-side="${k}">${s.label}</button>`).join('')
  all('[data-side]').forEach(e => e.addEventListener('click', () => setSide(e.dataset.side)))
  all('[data-by]').forEach(e => e.addEventListener('click', () => { if (inp.oBy === e.dataset.by) return; inp.oBy = e.dataset.by; setPlan(); fillForm(); renderStudy() }))
  all('[data-pick]').forEach(e => e.addEventListener('click', () => { if (!chain) return; pickStrikes(e.dataset.pick); setPlan(); fillForm(); renderStudy() }))
  const pick = (id, f) => $(id).addEventListener('change', e => { if (!e.target.value) return; takeStrike(f, +e.target.value); if (f === 'oK' && isBuy()) otherStrike(inp.oK); if (f === 'oK' && !isBuy()) takeBought(); if (f !== 'oKo') setPlan(); fillForm(); renderStudy() })
  pick('o-pick', 'oK'); pick('o-pick2', 'oK2'); pick('o-picko', 'oKo')
  $('oform').addEventListener('submit', e => { e.preventDefault(); if (document.activeElement === $('o-ticker') || document.activeElement === $('o-dte')) loadChain() })
  $('o-load').addEventListener('click', loadChain)
  $('o-iv').addEventListener('input', e => { inp.oIv = e.target.value.trim() === '' ? NaN : +e.target.value; renderStudy() })
  $('o-em').addEventListener('input', e => { inp.oIv = e.target.value.trim() === '' ? NaN : +(OptMath.ivFromEm(inp.oSpot, +e.target.value, inp.oDte) * 100).toFixed(6); renderStudy() })
  $('o-ivr').addEventListener('input', e => { inp.oIvr = e.target.value.trim() === '' ? NaN : +e.target.value; renderStudy() })
  $('o-usechg').addEventListener('click', () => { const y = ivYear(OptMath.setup(inp, etToday())); if (y) { inp.oIvChg = y.chg; fillForm(); renderStudy() } })
  for (const id of ['o-iv', 'o-em', 'o-ivr']) $(id).addEventListener('blur', () => fillVol(OptMath.setup(inp, etToday())))   // an emptied box goes back to the market's number
  $('o-mktiv').addEventListener('click', () => { inp.oIv = NaN; renderStudy() })
  $('o-dte').addEventListener('input', () => { inp.oExp = '' })
  $('o-earn').addEventListener('input', e => { inp.oEarnDate = e.target.value; inp.oEarnTime = ''; renderStudy() })
  $('oreset').addEventListener('click', () => { chain = null; loadNo++; $('o-load').disabled = false; resetTab('opt'); status(OPT_HELLO) })
  status(inp.oExp ? `Saved numbers for ${inp.oTicker}, ${niceDate(inp.oExp)}. Press Load chain for current quotes.` : OPT_HELLO)
}
const OPT_HELLO = 'Example: NVDA at the Dec 24, 2026 close. Type a ticker and press Load chain for current quotes.'
