/* F.O.C.U.S.(c) Kelly Criterion Calculator - math engine (no DOM, tested by test_math.js).
   Kelly: f = p - q / b, f = share of the risk capital to LOSE if the trade fails.
   A trade with a stop risks (entry - stop), so the premium paid can be larger than the amount at risk. */
(function (root) {
  const VERSION = '1.2.1'
  const LEVELS = [
    { key: 'full', label: 'Full Kelly', mult: 1 },
    { key: 'half', label: 'Half Kelly', mult: 0.5 },
    { key: 'quarter', label: 'Quarter Kelly', mult: 0.25 },
  ]
  const DEFAULTS = { capital: 5000, winPct: 30, mode: 'option', entry: 1, target: 4, stop: 0, odds: 3, price: 1,
    avgWin: 300, avgLoss: 100, multiplier: 100, level: 'half', customPct: 33,
    // Capital Needed tab (reverse Kelly); rHave is optional
    rPrem: 2.5, rQty: 2, rWin: 40, rTarget: 7.5, rStop: 0, rHave: 5000 }

  const usd = (n, d) => {
    const dp = d == null ? (Math.abs(n - Math.round(n)) < 0.005 ? 0 : 2) : d
    return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })
  }
  const num = (n, d = 2) => (+n.toFixed(d)).toLocaleString('en-US', { maximumFractionDigits: d })
  const pct = (x, d = 2) => num(x * 100, d) + '%'
  const kelly = (p, b) => p - (1 - p) / b
  const growth = (p, b, f) => (f >= 1 ? -Infinity : p * Math.log(1 + b * f) + (1 - p) * Math.log(1 - f))

  // f where growth falls back to zero: any size above it loses money over time even with an edge
  function zeroGrowth(p, b) {
    const k = kelly(p, b)
    if (k <= 1e-12) return 0
    let lo = k, hi = 1 - 1e-12
    for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (growth(p, b, m) > 0) lo = m; else hi = m }
    return lo
  }

  function validate(i) {
    const e = [], ok = v => Number.isFinite(v)
    if (!(ok(i.capital) && i.capital > 0)) e.push('Risk capital must be more than $0.')
    if (!(ok(i.winPct) && i.winPct > 0 && i.winPct < 100)) e.push('Win chance must be between 0% and 100%.')
    if (i.mode !== 'avg' && !(ok(i.multiplier) && i.multiplier > 0)) e.push('Multiplier must be more than 0 (100 for a standard option).')
    if (i.mode === 'option') {
      if (!(ok(i.entry) && i.entry > 0)) e.push('Entry price must be more than $0.')
      else {
        if (!(ok(i.target) && i.target > i.entry)) e.push('Target price must be above the entry price.')
        if (!(ok(i.stop) && i.stop >= 0 && i.stop < i.entry)) e.push('Stop price must be $0 or more and below the entry price.')
      }
    } else if (i.mode === 'odds') {
      if (!(ok(i.odds) && i.odds > 0)) e.push('Net odds must be more than 0.')
      if (!(ok(i.price) && i.price > 0)) e.push('Option price must be more than $0.')
    } else {
      if (!(ok(i.avgWin) && i.avgWin > 0)) e.push('Average win must be more than $0.')
      if (!(ok(i.avgLoss) && i.avgLoss > 0)) e.push('Average loss must be more than $0.')
    }
    if (i.level === 'custom' && !(ok(i.customPct) && i.customPct > 0 && i.customPct <= 100)) e.push('Custom share must be between 0% and 100% of Kelly.')
    return e
  }

  function calc(i) {
    const errors = validate(i)
    if (errors.length) return { errors }
    const p = i.winPct / 100, q = 1 - p
    let b, bMath, lossPer, lossMath, winPer, costPer
    if (i.mode === 'option') {
      winPer = (i.target - i.entry) * i.multiplier
      lossPer = (i.entry - i.stop) * i.multiplier
      costPer = i.entry * i.multiplier
      b = winPer / lossPer
      bMath = `(target ${usd(i.target, 2)} - entry ${usd(i.entry, 2)}) / (entry ${usd(i.entry, 2)} - stop ${usd(i.stop, 2)}) = ${num(i.target - i.entry, 4)} / ${num(i.entry - i.stop, 4)}`
      lossMath = `(entry ${usd(i.entry, 2)} - stop ${usd(i.stop, 2)}) x ${num(i.multiplier)}`
    } else if (i.mode === 'odds') {
      b = i.odds
      lossPer = costPer = i.price * i.multiplier
      winPer = b * lossPer
      bMath = `typed in: win $${num(b)} for every $1 lost`
      lossMath = `option price ${usd(i.price, 2)} x ${num(i.multiplier)} (the whole premium)`
    } else {
      winPer = i.avgWin; lossPer = i.avgLoss; costPer = null
      b = winPer / lossPer
      bMath = `average win ${usd(winPer)} / average loss ${usd(lossPer)}`
      lossMath = 'your average loss for 1 contract'
    }
    const raw = kelly(p, b), f = raw > 1e-12 ? raw : 0, edge = p * b - q, breakeven = 1 / (1 + b)

    const size = l => {
      const fl = f * l.mult, budget = i.capital * fl
      const byRisk = Math.floor(budget / lossPer + 1e-9)
      const byCash = costPer == null ? Infinity : Math.floor(i.capital / costPer + 1e-9)
      const contracts = Math.min(byRisk, byCash)
      const risk = contracts * lossPer, fReal = risk / i.capital
      return { ...l, f: fl, budget, contracts, risk, fReal, cost: costPer == null ? null : contracts * costPer,
        kellyReal: f > 0 ? fReal / f : 0, cashCapped: byCash < byRisk,
        fMath: `${pct(f)} x ${num(l.mult, 4)}`,
        budgetMath: `${usd(i.capital)} x ${pct(fl)}`,
        contractsMath: `${usd(budget, 2)} / ${usd(lossPer, 2)} = ${num(budget / lossPer)}, rounded down to ${byRisk}` +
          (byCash < byRisk ? `; ${usd(i.capital)} only buys ${byCash} at ${usd(costPer, 2)} each` : ''),
        riskMath: `${contracts} x ${usd(lossPer, 2)} = ${usd(risk)}, ${pct(fReal)} of ${usd(i.capital)}` }
    }
    const levels = LEVELS.map(size)
    const pick = i.level === 'custom'
      ? size({ key: 'custom', label: `Custom (${num(i.customPct)}% of Kelly)`, mult: i.customPct / 100 })
      : levels.find(l => l.key === i.level) || levels[1]
    // "what if my win chance is wrong": the picked size stays, only the true chance changes
    const wrong = [-10, -5, 0, 5, 10].map(d => i.winPct + d).filter(w => w > 0 && w < 100).map(w => {
      const g = growth(w / 100, b, pick.f)
      return { winPct: w, shift: w - i.winPct, kelly: Math.max(0, kelly(w / 100, b)), edge: (w / 100) * b - (1 - w / 100), growth100: Math.exp(100 * g) - 1 }
    })
    const streak = [3, 5, 10].map(n => ({ n, chance: Math.pow(q, n), left: i.capital * Math.pow(1 - pick.f, n), down: 1 - Math.pow(1 - pick.f, n) }))
    return { errors, p, q, b, bMath, lossPer, lossMath, winPer, costPer, raw, f, edge, breakeven, levels, pick, wrong, streak,
      zero: zeroGrowth(p, b),
      fMath: `p - q / b = ${num(p, 4)} - ${num(q, 4)} / ${num(b, 4)} = ${num(p, 4)} - ${num(q / b, 4)}`,
      edgeMath: `${num(p, 4)} x $${num(b, 4)} - ${num(q, 4)} x $1`,
      beMath: `1 / (1 + ${num(b, 4)})`,
      one: { f: lossPer / i.capital, kelly: f > 0 ? lossPer / i.capital / f : null } }
  }

  // Largest premium that keeps the amount at risk inside capital x f, for the typed number of contracts.
  // The payoff stays the same: target and stop move with the premium. Premium rounds down, target and stop up, so it still fits.
  function premiumFor(i, f) {
    const keep = 1 - i.rStop / i.rPrem, budget = i.rHave * f, shares = 100 * i.rQty
    const byRisk = budget / keep, total = Math.min(byRisk, i.rHave)
    const prem = Math.floor(total / shares * 100 + 1e-6) / 100
    if (prem < 0.01) return null
    const up = v => Math.max(0, Math.ceil(v * 100 - 1e-6) / 100), scale = prem / i.rPrem
    let stop = up(i.rStop * scale)
    if (stop >= prem) stop = Math.round(prem * 100 - 1) / 100
    return { prem, target: up(i.rTarget * scale), stop, total: prem * shares,
      math: `${usd(i.rHave)} x ${pct(f)} = ${usd(budget)} at risk` + (i.rStop > 0 ? ` / ${pct(keep)} of the premium at risk = ${usd(byRisk)}` : '') +
        (byRisk > i.rHave ? `, limited to your ${usd(i.rHave)}` : '') + ` / (${i.rQty} x 100) = ${usd(prem, 2)}, rounded down` }
  }

  // Reverse Kelly: the amount at risk is known, find the risk capital that makes it Full / Half / Quarter Kelly.
  // capital = amount at risk / (f x level), and never less than the cash the contracts cost.
  function reverse(i) {
    const e = [], ok = v => Number.isFinite(v)
    if (!(ok(i.rPrem) && i.rPrem > 0)) e.push('Premium must be more than $0.')
    else {
      if (!(ok(i.rTarget) && i.rTarget > i.rPrem)) e.push('Target price must be above the premium you pay.')
      if (!(ok(i.rStop) && i.rStop >= 0 && i.rStop < i.rPrem)) e.push('Stop price must be $0 or more and below the premium.')
    }
    if (!(Number.isInteger(i.rQty) && i.rQty > 0)) e.push('Contracts must be a whole number, 1 or more.')
    if (!(ok(i.rWin) && i.rWin > 0 && i.rWin < 100)) e.push('Win chance must be between 0% and 100%.')
    if (ok(i.rHave) && i.rHave <= 0) e.push('Capital I have must be more than $0, or leave it blank.')
    if (e.length) return { errors: e }

    const p = i.rWin / 100, q = 1 - p, b = (i.rTarget - i.rPrem) / (i.rPrem - i.rStop)
    const risk = (i.rPrem - i.rStop) * 100 * i.rQty, cost = i.rPrem * 100 * i.rQty
    const raw = kelly(p, b), f = raw > 1e-12 ? raw : 0, breakeven = 1 / (1 + b)
    const upCent = v => Math.ceil(v * 100 - 1e-6) / 100
    const levels = LEVELS.map(l => {
      if (!f) return { ...l, f: 0, capital: null }
      const fl = f * l.mult, byRisk = upCent(risk / fl), capital = Math.max(byRisk, cost)
      return { ...l, f: fl, capital, fMath: `${pct(f)} x ${num(l.mult, 4)}`,
        math: `${usd(risk)} / ${pct(fl)} = ${usd(byRisk)}` + (cost > byRisk + 0.005 ? `; raised to the ${usd(cost)} it costs to buy` : '') }
    })
    let have = null
    if (ok(i.rHave)) {
      const used = risk / i.rHave, canBuy = i.rHave >= cost - 1e-9
      have = { capital: i.rHave, used, x: f ? used / f : null, canBuy, usedMath: `${usd(risk)} / ${usd(i.rHave)}`,
        rows: levels.map(l => {
          const need = used / l.mult, w = (need * b + 1) / (b + 1)   // win chance where f x level = share used
          const useWin = Math.ceil(w * 1000 - 1e-6) / 10            // rounded up to 0.1% so the trade really fits
          const pr = f ? premiumFor(i, l.f) : null
          return { key: l.key, label: l.label, prem: pr, useWin: canBuy && need < 1 && useWin < 100 ? useWin : null, fits: f > 0 && canBuy && used <= l.f + 1e-9, short: l.capital == null ? null : Math.max(0, upCent(l.capital - i.rHave)),
            win: canBuy && need < 1 ? w : null, winMath: `(${pct(need)} x ${num(b, 4)} + 1) / (${num(b, 4)} + 1), where ${pct(need)} = ${pct(used)} / ${num(l.mult, 4)}` }
        }) }
      const fit = have.rows.filter(r => r.fits)
      have.best = fit.length ? fit[fit.length - 1] : null
    }
    return { errors: e, p, q, b, f, raw, breakeven, risk, cost, levels, have,
      riskMath: `${i.rQty} x (premium ${usd(i.rPrem, 2)} - stop ${usd(i.rStop, 2)}) x 100`,
      costMath: `${i.rQty} x ${usd(i.rPrem, 2)} x 100`,
      bMath: `(target ${usd(i.rTarget, 2)} - premium ${usd(i.rPrem, 2)}) / (premium ${usd(i.rPrem, 2)} - stop ${usd(i.rStop, 2)}) = ${num(i.rTarget - i.rPrem, 4)} / ${num(i.rPrem - i.rStop, 4)}`,
      fMath: `p - q / b = ${num(p, 4)} - ${num(q, 4)} / ${num(b, 4)} = ${num(p, 4)} - ${num(q / b, 4)}`,
      beMath: `1 / (1 + ${num(b, 4)})` }
  }

  const api = { VERSION, DEFAULTS, LEVELS, calc, reverse, kelly, growth, zeroGrowth, usd, num, pct }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.Kelly = api
})(typeof window !== 'undefined' ? window : globalThis)
