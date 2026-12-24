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
console.log(`ALL ${n} PASS`)
