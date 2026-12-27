// node test_math.js   (about 1 second)
const assert = require('assert'), K = require('./kelly-math.js')
const near = (a, b, t = 1e-9) => assert(Math.abs(a - b) <= t, `${a} != ${b}`)
const run = o => K.calc({ ...K.DEFAULTS, ...o })
let n = 0
const t = (name, f) => { f(); n++; console.log('PASS', name) }

t('the $5,000 / 30% / 3:1 example', () => {
  const r = run({})
  near(r.b, 3); near(r.f, 0.3 - 0.7 / 3); near(r.levels[0].budget, 1000 / 3, 1e-6)
  assert.deepStrictEqual(r.levels.map(l => l.contracts), [3, 1, 0])
  near(r.edge, 0.2); near(r.breakeven, 0.25); near(r.one.kelly, 0.3)
})
t('all three odds modes agree', () => {
  const a = run({}), b = run({ mode: 'odds' }), c = run({ mode: 'avg' })
  near(a.f, b.f); near(a.f, c.f)
  assert.deepStrictEqual(b.levels.map(l => l.contracts), c.levels.map(l => l.contracts))
})
t('textbook coin: 60% at even money = 20%', () => near(run({ mode: 'odds', odds: 1, winPct: 60 }).f, 0.2))
t('no edge and exact breakeven = zero size', () => {
  for (const w of [20, 25]) {
    const r = run({ winPct: w })
    near(r.f, 0); near(r.zero, 0); assert(r.levels.every(l => l.contracts === 0))
  }
})
t('stop: risk is entry - stop, cost is the full premium', () => {
  const r = run({ entry: 2, stop: 1, target: 4, winPct: 50 })
  near(r.b, 2); near(r.f, 0.25); near(r.lossPer, 100)
  assert.strictEqual(r.levels[0].contracts, 12); near(r.levels[0].cost, 2400)
})
t('tight stop: contracts capped by the cash to buy them', () => {
  const r = run({ entry: 5, stop: 4.5, target: 7, winPct: 60 })
  assert.strictEqual(r.levels[0].contracts, 10); assert(r.levels[0].cashCapped)
})
t('whole contracts survive float error', () => {
  assert.strictEqual(run({ mode: 'odds', odds: 1, winPct: 60, price: 0.1 }).levels[0].contracts, 100)
})
t('Kelly is the peak of the growth curve; zero growth lies past it', () => {
  const p = 0.3, b = 3, k = K.kelly(p, b), z = K.zeroGrowth(p, b)
  let best = 0
  for (let f = 0; f < 0.5; f += 1e-5) if (K.growth(p, b, f) > K.growth(p, b, best)) best = f
  near(best, k, 2e-5); assert(z > k); near(K.growth(p, b, z), 0)
})
t('growth formula matches a seeded simulation', () => {
  let s = 12345, sum = 0
  const N = 2e6, f = 0.0667
  for (let i = 0; i < N; i++) { s = (s * 48271) % 2147483647; sum += Math.log(s / 2147483647 < 0.3 ? 1 + 3 * f : 1 - f) }
  near(sum / N, K.growth(0.3, 3, f), 3e-4)
})
t('bad inputs are refused, never sized', () => {
  const bad = [{ capital: 0 }, { winPct: 0 }, { winPct: 100 }, { target: 1 }, { stop: 1 }, { entry: NaN }, { mode: 'odds', odds: 0 },
    { mode: 'avg', avgLoss: 0 }, { level: 'custom', customPct: 0 }, { multiplier: 0 }]
  for (const o of bad) assert(run(o).errors.length, JSON.stringify(o))
})
const rev = o => K.reverse({ ...K.DEFAULTS, ...o })
t('reverse: $500 at 40% and 2 to 1 needs $5,000 / $10,000 / $20,000', () => {
  const r = rev({})
  near(r.risk, 500); near(r.b, 2); near(r.f, 0.1)
  assert.deepStrictEqual(r.levels.map(l => l.capital), [5000, 10000, 20000])
  assert.deepStrictEqual(r.have.rows.map(x => x.fits), [true, false, false])
  near(r.have.x, 1); near(r.have.rows[1].win, 1.4 / 3); near(r.have.rows[1].short, 5000)
})
t('reverse and Calculator agree both ways', () => {
  for (const rPrem of [0.35, 1.1, 2.5, 7.3]) for (const rWin of [35, 48, 62]) for (const rQty of [1, 3, 7]) for (const s of [0, 0.5]) {
    const rTarget = rPrem * 3.2, rStop = rPrem * s, r = rev({ rPrem, rWin, rQty, rTarget, rStop })
    r.levels.forEach((l, k) => {
      const c = run({ capital: l.capital, winPct: rWin, entry: rPrem, target: rTarget, stop: rStop })
      assert(c.levels[k].contracts >= rQty, `${rPrem} ${rWin} ${rQty} ${s} ${l.key}`)
      const less = run({ capital: l.capital - 0.02, winPct: rWin, entry: rPrem, target: rTarget, stop: rStop })
      assert(less.levels[k].contracts < rQty, 'a smaller account must not fit')
    })
  }
})
t('reverse: the win chance shown really makes the trade fit that level', () => {
  const r = rev({ rHave: 5000 })
  r.have.rows.forEach((x, k) => near(rev({ rWin: x.win * 100 }).levels[k].capital, 5000, 0.011))
})
t('reverse: no edge gives no capital figure', () => {
  for (const rWin of [20, 100 / 3]) { const r = rev({ rWin }); assert(r.levels.every(l => l.capital === null)); assert(r.have.rows.every(x => !x.fits)) }
})
t('reverse: capital never below the cost to buy; blank capital is allowed', () => {
  const r = rev({ rPrem: 5, rStop: 4.5, rTarget: 7, rWin: 60, rQty: 1, rHave: NaN })
  near(r.risk, 50); near(r.levels[0].capital, 500); assert.strictEqual(r.have, null)
  assert(!rev({ rPrem: 5, rStop: 4.5, rTarget: 7, rWin: 60, rQty: 1, rHave: 400 }).have.rows.some(x => x.fits || x.win != null))
})
t('reverse: impossible win chances and bad inputs are refused', () => {
  assert.strictEqual(rev({ rHave: 400 }).have.rows[0].win, null)
  for (const o of [{ rPrem: 0 }, { rTarget: 2.5 }, { rStop: 2.5 }, { rQty: 1.5 }, { rQty: 0 }, { rWin: 100 }, { rWin: NaN }, { rHave: 0 }]) assert(rev(o).errors.length, JSON.stringify(o))
})
t('capital first: $1,000 at 40% and 2 to 1 allows $100 / $50 / $25 of premium', () => {
  const one = rev({ rHave: 1000, rQty: 1 }).have.rows, two = rev({ rHave: 1000 }).have.rows
  assert.deepStrictEqual(one.map(x => x.prem.prem), [1, 0.5, 0.25]); assert.deepStrictEqual(one.map(x => x.prem.total), [100, 50, 25])
  assert.deepStrictEqual([one[0].prem.target, one[0].prem.stop], [3, 0])
  assert.deepStrictEqual(two.map(x => x.prem.prem), [0.5, 0.25, 0.12])
  assert.deepStrictEqual(two.map(x => x.useWin), [66.7, null, null])
})
t('Use this: every suggested premium and win chance really fits its level', () => {
  let checked = 0
  for (const rHave of [700, 1000, 5000, 33333]) for (const rPrem of [0.35, 2.5, 7.3]) for (const rWin of [35, 48, 62]) for (const rQty of [1, 3]) for (const s of [0, 0.5, 0.9]) {
    const base = { rHave, rPrem, rWin, rQty, rTarget: rPrem * 3.2, rStop: rPrem * s }
    rev(base).have.rows.forEach((x, k) => {
      if (x.prem) {
        const a = rev({ ...base, rPrem: x.prem.prem, rTarget: x.prem.target, rStop: x.prem.stop })
        assert(!a.errors.length && a.have.rows[k].fits, 'premium ' + JSON.stringify([base, x.prem])); checked++
      }
      if (x.useWin != null) { const a = rev({ ...base, rWin: x.useWin }); assert(!a.errors.length && a.have.rows[k].fits, 'win ' + JSON.stringify([base, x.useWin])); checked++ }
    })
  }
  assert(checked > 500, 'checked ' + checked)
})
t('suggested premium: none without an edge or under one cent', () => {
  assert(rev({ rWin: 30 }).have.rows.every(x => x.prem === null))
  assert.strictEqual(rev({ rHave: 20, rQty: 10 }).have.rows[2].prem, null)
})
const st = (k, o) => K.study({ ...K.DEFAULTS, sType: k, ...K.TYPES.find(x => x.key === k).ex, ...o })
t('study: the four worked examples', () => {
  const l = st('long'), d = st('itm'), c = st('spread'), s = st('short')
  near(l.f, 0.2 / 3); near(l.b, 3)
  near(d.lossPer, 600); near(d.winPer, 900); near(d.b, 1.5); near(d.f, 1 / 6); near(d.costPer, 2000)
  assert.deepStrictEqual(d.levels.map(x => x.contracts), [2, 1, 0])
  near(c.lossPer, 350); near(c.breakeven, 0.7); near(c.f, 1 / 6); near(st('spread', { sWin: 72 }).f, 0.2 / 3); near(st('spread', { sWin: 70 }).f, 0)
  near(s.b, 0.5); near(s.f, 0.1)
  assert.strictEqual(st('itm', { sCap: 7200 }).levels[1].contracts, 1); assert.strictEqual(st('itm', { sCap: 7199 }).levels[1].contracts, 0)
})
t('study agrees with the Calculator for long options', () => {
  for (const sPrem of [0.4, 2.5, 20]) for (const sWin of [35, 50, 62]) for (const m of [0, 0.7]) {
    const a = st('itm', { sPrem, sTarget: sPrem * 2.4, sStop: sPrem * m, sWin }), b = run({ capital: 10000, winPct: sWin, entry: sPrem, target: sPrem * 2.4, stop: sPrem * m })
    near(a.f, b.f); assert.deepStrictEqual(a.levels.map(x => x.contracts), b.levels.map(x => x.contracts))
  }
})
t('study: related trades share one Kelly size', () => {
  const one = st('long'), three = st('long', { sOpen: 3 })
  three.levels.forEach((x, k) => { near(x.f * 3, one.levels[k].f); assert(x.risk <= one.levels[k].budget + 1e-6) })
})
t('simulation: same seed repeats, sizes never go negative, no edge or no size stays flat', () => {
  const s = st('long'), a = K.simulate(s, 30, 7)
  assert.deepStrictEqual(a, K.simulate(s, 30, 7)); assert(a[0].median !== K.simulate(s, 30, 8)[0].median)
  a.forEach(x => { assert(x.low > 0 && x.low <= x.median && x.median <= x.high); near(x.at[x.at.length - 1], 100); near(x.typical[x.at.length - 1], x.median) })
  K.simulate(st('long', { sWin: 25 }), 25, 7).forEach(x => { near(x.median, 10000); near(x.below, 0); near(x.sat, 100) })
})
t('simulation: typical account matches the growth formula when contracts are tiny', () => {
  const s = st('long', { sPrem: 0.01, sTarget: 0.04, sCap: 1e6 })
  K.simulate(s, 30, 7).forEach((x, k) => near(Math.log(x.median / 1e6), 100 * K.growth(0.3, 3, s.levels[k].f), 0.12))
  const w = K.simulate(s, 20, 7); assert(w[0].median < w[1].median && w[1].median < w[2].median && w[2].median < 1e6)
})
t('study: bad inputs are refused, blank true win chance is allowed', () => {
  for (const [k, o] of [['long', { sPrem: 0 }], ['long', { sTarget: 1 }], ['itm', { sStop: 20 }], ['spread', { sCredit: 5 }], ['spread', { sCredit: 0 }], ['short', { sLoss: 0 }],
    ['long', { sCap: NaN }], ['long', { sWin: 100 }], ['long', { sTrue: 0 }], ['long', { sOpen: 1.5 }], ['long', { sOpen: 0 }], ['long', { sTrades: 5 }], ['long', { sTrades: 501 }]]) assert(st(k, o).errors.length, k + JSON.stringify(o))
  near(st('long', { sTrue: NaN }).truth, 30); near(st('long', { sTrue: 22 }).truth, 22)
})
// ---------- real option study ----------
const O = require('./option-math.js'), DAY = '2026-12-27'
const op = o => O.setup({ ...K.DEFAULTS, ...o }, DAY), free = { oBid: 3.35, oAsk: 3.35, oFee: 0, oTgt: 6.7, oStp: 1.675 }
const SPR = { oSide: 'pspread', oK: 135, oBid: 2.6, oAsk: 2.65, oK2: 130, oBid2: 1.5, oAsk2: 1.55, oTgt: 0.5, oStp: 2.1, oView: 145 }
t('option price: put-call parity, textbook value, IV round trip', () => {
  near(O.price(true, 100, 100, 0.04, Math.exp(-0.05)), 10.4506, 1e-3); near(O.price(false, 100, 100, 0.04, Math.exp(-0.05)), 5.5735, 1e-3)
  near(O.price(true, 90, 100, 0.03, 0.97) - O.price(false, 90, 100, 0.03, 0.97), 90 - 97, 1e-4)
  for (const iv of [0.12, 0.45, 1.6]) near(O.solveIv(true, [{ K: 105, sign: 1 }], 100, O.price(true, 100, 105, iv * iv * 0.2, 0.99), 0.2, 0.99, 0.4), iv, 1e-4)
})
t('option setup: quotes, days, break-even and max loss of the NVDA example', () => {
  const q = op({}); assert(!q.errors.length); near(q.entry, 3.4); near(q.be, 153.4); near(q.maxLoss, 341.3, 1e-9); near(q.spreadCost, 10, 1e-9)
  assert.strictEqual(q.N, 15); assert.strictEqual(q.X, 10); assert.strictEqual(q.expDate, '2027-01-15'); assert.strictEqual(q.exitDate, '2027-01-08'); assert.strictEqual(op({ oDte: 5, oDays: 1 }).exitDate, '2026-12-28'); near(q.midAt(141.83, 0), 3.35, 1e-6)
  const s = op(SPR); near(s.entry, 1.05, 1e-9); near(s.maxLoss, 397.6, 1e-9); near(s.be, 133.95, 1e-9); near(s.midAt(141.83, 0), 1.1, 1e-6)
})
t('market odds are fair: no view and no costs gives about zero, for calls, puts, spreads and an earnings jump', () => {
  const put = { oSide: 'put', oBid: 11.125, oAsk: 11.125, oFee: 0, oTgt: 22, oStp: 5.5 }
  for (const o of [free, { ...free, oTgt: NaN, oStp: NaN, oDays: NaN }, put, { ...SPR, oAsk: 2.6, oAsk2: 1.5, oFee: 0, oStp: 2.2 }, { ...free, oEarnDate: '2027-01-06', oEarn: 6 }, { ...free, oBy: 'stock', oTgt: 155, oStp: 136 }]) {
    const q = op(o); assert(!q.errors.length, q.errors.join()); let ev = 0, v = 0; const n = 12
    for (let s = 1; s <= n; s++) { const r = O.simulate([{ q, view: null }], s * 7919)[0]; ev += r.ev / n; v += r.se * r.se / n / n }
    assert(Math.abs(ev - q.mid * 100 * 0.001) < 4 * Math.sqrt(v), `ev ${ev} se ${Math.sqrt(v)} ${JSON.stringify(o)}`)
  }
})
t('costs make the market odds a losing bet, so Kelly is zero with no view', () => {
  for (const o of [{}, SPR]) { const r = O.simulate([{ q: op(o), view: null }], 1)[0]; assert(r.ev < 0); near(r.f, 0) }
})
t('a view helps its own side only; same seed repeats; losses stay inside the maximum', () => {
  const q = op({}), m = op(O.mirror(K.DEFAULTS)); assert(!m.errors.length, m.errors.join())
  const [a, b, c] = O.simulate([{ q, view: null }, { q, view: 152 }, { q: m, view: 152 }], 5)
  assert(b.p > a.p && b.f > 0 && c.f === 0 && c.ev < a.ev); near(b.target + b.stop + b.time, 1); assert(b.worst <= q.maxLoss + 1e-9 && c.worst <= m.maxLoss + 1e-9)
  assert.deepStrictEqual(O.simulate([{ q, view: 152 }], 5)[0].ev, O.simulate([{ q, view: 152 }], 5)[0].ev); near(O.simulate([{ q, view: 152 }], 5)[0].ev, b.ev)
})
t('Kelly over all results equals the formula for a plain win / loss, and is the growth peak', () => {
  near(O.kellyOver(Float64Array.from([300, 300, 300, -100, -100, -100, -100, -100, -100, -100]), 100) * 100, K.kelly(0.3, 3), 1e-6)
  const q = op({}), r = O.simulate([{ q, view: 152 }], 3)[0], k = r.f / r.avgLoss, g = u => r.x.reduce((s, v) => s + Math.log(1 + u * v), 0)
  assert(g(k) >= g(k * 1.05) && g(k) >= g(k * 0.95))
})
t('option study: zero or missing quotes and bad plans are refused, never replaced by a mid', () => {
  for (const o of [{ oBid: 0 }, { oAsk: NaN }, { oAsk: 3 }, { oTgt: 3 }, { oStp: 3.3 }, { oDays: 20 }, { oDte: 0 }, { oDte: 1.5 }, { oK: NaN }, { oView: 0 }, { oEarn: 5 }, { oEarnDate: '2027-01-06', oEarn: 30 },
    { ...SPR, oK2: 140 }, { ...SPR, oBid2: 0 }, { ...SPR, oAsk2: 2.6 }, { ...SPR, oTgt: 1.2 }, { ...SPR, oStp: 1 }, { oBy: 'stock', oTgt: 140, oStp: 130 }, { oBy: 'stock', oTgt: 150, oStp: 145 }]) assert(op(o).errors.length, JSON.stringify(o))
})
t('typed IV / EM: changes only your view, never the market odds or the option prices', () => {
  near(O.em(141.83, 0.478, 33), 20.385, 1e-3); near(O.ivFromEm(141.83, O.em(141.83, 0.478, 33), 33), 0.478, 1e-12)
  const a = op({}), b = op({ oIv: 70 }), c = op({ oIv: 30 }); near(a.iv, b.iv); near(a.ivOwn, a.iv); near(b.ivOwn, 0.7); near(a.midAt(150, 4), b.midAt(150, 4))
  const [m, m2, hi, lo, same] = O.simulate([{ q: a, view: null }, { q: b, view: null }, { q: b, view: null, own: true }, { q: c, view: null, own: true }, { q: a, view: null, own: true }], 5)
  near(m.ev, m2.ev); near(m.ev, same.ev); assert(hi.ev > m.ev + 10 && lo.ev < m.ev - 10, `${lo.ev} ${m.ev} ${hi.ev}`)
  const s = [{ ...SPR, oIv: 25 }, { ...SPR, oIv: 60 }].map(o => O.simulate([{ q: op(o), view: null, own: true }], 5)[0].ev); assert(s[0] > s[1], 'a calmer stock helps the credit spread')
  for (const o of [{ oIv: 0 }, { oIv: 501 }, { oIvr: -1 }, { oIvr: 101 }, { oIvChg: 300 }, { oIv: 10, oEarnDate: '2027-01-06', oEarn: 6 }]) assert(op(o).errors.length, JSON.stringify(o))
})
t('1-year IV range: rank and suggested change', () => {
  const y = O.ivYear(0.493, 35, 55); near(y.mid, 45); near(y.rank, 71.5, 1e-9); assert.strictEqual(y.chg, -2.1)
  assert.strictEqual(O.ivYear(0.2, 30, 60).rank, 0); assert(O.ivYear(0.2, 30, 60).chg > 0); assert.strictEqual(O.ivYear(0.9, 30, 60).rank, 100)
  for (const a of [[0.4, NaN, 50], [0.4, 50, 50], [0.4, 60, 50], [0.4, 0, 50], [undefined, 30, 50]]) assert.strictEqual(O.ivYear(...a), null)
  near(op({}).iv, op({ oIvLo: 35, oIvHi: 55 }).iv); assert(!op({ oIvLo: 60, oIvHi: 50 }).errors.length)   // never blocks or moves the simulation
})
t('version matches in every file', () => {
  const read = f => require('fs').readFileSync(__dirname + '/' + f, 'utf8'), h = read('index.html')
  assert(h.includes(`kelly-math.js?v=${K.VERSION}"`) && ['app.js', 'option-math.js', 'option-ui.js'].every(f => h.includes(`${f}?v=${K.VERSION}"`)) && h.includes(`<b>v${K.VERSION}</b>`) && h.includes(`User_Guide.pdf?v=${K.VERSION}"`))
  assert(read('README.md').includes(`v${K.VERSION}`))
})
console.log(`ALL ${n} PASS`)
