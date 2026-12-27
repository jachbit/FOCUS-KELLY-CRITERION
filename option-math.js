/* F.O.C.U.S.(c) Kelly Criterion Calculator - real option study (no DOM, tested by test_math.js).
   Simulates the stock from today to the exit day, reprices the option with Black-Scholes and closes at the target, the stop or the exit day.
   With no view of your own the stock drifts only by interest, so the market's odds give about zero edge before costs. That is on purpose. */
(function (root) {
  const K = typeof module !== 'undefined' && module.exports ? require('./kelly-math.js') : root.Kelly
  const { usd, num, pct } = K
  const PATHS = 10000, NIGHT = 0.3   // 30% of a day's movement happens between the close and the next open
  const SIDES = {
    call: { label: 'Buy Call', dir: 1, call: true, buy: true },
    put: { label: 'Buy Put', dir: -1, call: false, buy: true },
    pspread: { label: 'Sell Put Spread', dir: 1, call: false, buy: false },
    cspread: { label: 'Sell Call Spread', dir: -1, call: true, buy: false },
  }

  // normal distribution: Zelen & Severo, error under 1e-7
  function cdf(x) {
    const t = 1 / (1 + 0.2316419 * Math.abs(x))
    const y = 0.3989422804014327 * Math.exp(-x * x / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
    return x >= 0 ? 1 - y : y
  }
  // v = variance left until expiration, df = discount factor until expiration
  function price(call, S, X, v, df) {
    if (v < 1e-12) return Math.max(0, call ? S - X * df : X * df - S)
    const s = Math.sqrt(v), d1 = Math.log(S / (X * df)) / s + s / 2, d2 = d1 - s
    return call ? S * cdf(d1) - X * df * cdf(d2) : X * df * cdf(-d2) - S * cdf(-d1)
  }

  // ---------- dates: 'YYYY-MM-DD' strings, trading days = weekdays ----------
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
  const daysTo = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5)
  const weekday = d => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return w > 0 && w < 6 }
  function lastWeekday(d, today) { let x = d; while (!weekday(x) && x > today) x = addDays(x, -1); while (x <= today || !weekday(x)) x = addDays(x, 1); return x }   // a weekend exit means the Friday before
  function tradingDays(from, n) { let c = 0; for (let k = 1; k <= n; k++) if (weekday(addDays(from, k))) c++; return c }

  const legsOf = i => {
    const s = SIDES[i.oSide], a = { K: i.oK, bid: i.oBid, ask: i.oAsk, sign: 1 }
    return s.buy ? [a] : [a, { K: i.oK2, bid: i.oBid2, ask: i.oAsk2, sign: -1 }]
  }
  const net = (call, legs, S, v, df) => legs.reduce((t, l) => t + l.sign * price(call, S, l.K, v, df), 0)

  // one volatility that reproduces today's mid price of the option (or of the whole spread)
  function solveIv(call, legs, S, mid, T, df, guess) {
    const g = s => net(call, legs, S, s * s * T, df) - mid
    let best = null, a = 0.02, ga = g(a)
    for (let k = 1; k <= 160; k++) {
      const b = 0.02 * Math.pow(250, k / 160), gb = g(b)
      if (ga === 0 || ga * gb < 0) {
        let lo = a, hi = b, gl = ga
        for (let j = 0; j < 60; j++) { const m = (lo + hi) / 2, gm = g(m); if (gl * gm <= 0) hi = m; else { lo = m; gl = gm } }
        const r = (lo + hi) / 2
        if (best == null || Math.abs(Math.log(r / guess)) < Math.abs(Math.log(best / guess))) best = r
      }
      a = b; ga = gb
    }
    return best
  }

  function validate(i, today) {
    const e = [], ok = v => Number.isFinite(v), s = SIDES[i.oSide]
    if (!(ok(i.oSpot) && i.oSpot > 0)) e.push('Stock price must be more than $0.')
    if (!(Number.isInteger(i.oDte) && i.oDte >= 1 && i.oDte <= 1100)) e.push('Days to expiration must be a whole number from 1 to 1100.')
    else if (!tradingDays(today, i.oDte)) e.push('There is no trading day before this expiration.')
    const quote = (k, b, a, name) => {
      if (!(ok(k) && k > 0)) e.push(`Pick or type the ${name} strike.`)
      else if (!(ok(b) && b > 0 && ok(a) && a > 0)) e.push(`The ${name} ${num(k)} strike needs a real bid and ask, both more than $0.`)
      else if (a < b) e.push(`The ${name} ask must not be below its bid.`)
    }
    quote(i.oK, i.oBid, i.oAsk, s.buy ? 'option' : 'sold')
    if (!s.buy) {
      quote(i.oK2, i.oBid2, i.oAsk2, 'bought')
      if (ok(i.oK) && ok(i.oK2) && !(s.call ? i.oK2 > i.oK : i.oK2 < i.oK)) e.push(`The bought strike must be ${s.call ? 'above' : 'below'} the sold strike.`)
    }
    if (ok(i.oDays) && !(Number.isInteger(i.oDays) && i.oDays >= 1)) e.push('Get out after must be a whole number of days, or blank to hold to expiration.')
    if (ok(i.oDays) && i.oDays > i.oDte) e.push('Get out after must not be later than the expiration.')
    if (ok(i.oView) && !(i.oView > 0)) e.push('Your stock price view must be more than $0, or leave it blank.')
    if (!(ok(i.oCap) && i.oCap > 0)) e.push('Risk capital must be more than $0.')
    if (!(Number.isInteger(i.oOpen) && i.oOpen >= 1 && i.oOpen <= 20)) e.push('Related trades must be a whole number from 1 to 20.')
    if (!(Number.isInteger(i.oTrades) && i.oTrades >= 10 && i.oTrades <= 500)) e.push('Trades to simulate must be a whole number from 10 to 500.')
    if (!(ok(i.oFee) && i.oFee >= 0)) e.push('Commission must be $0 or more.')
    if (!(ok(i.oRate) && i.oRate >= 0 && i.oRate < 30)) e.push('Interest rate must be from 0% to 30%.')
    if (ok(i.oIv) && !(i.oIv > 0 && i.oIv <= 500)) e.push('IV must be between 0% and 500%, or blank.')
    if (ok(i.oIvr) && !(i.oIvr >= 0 && i.oIvr <= 100)) e.push('IV Rank must be from 0 to 100, or blank.')
    if (ok(i.oIvChg) && Math.abs(i.oIvChg) > 200) e.push('IV change must be between -200 and 200 points.')
    if (ok(i.oEarn) && !(i.oEarn > 0)) e.push('Earnings move must be more than 0%, or blank.')
    if (ok(i.oEarn) && !i.oEarnDate) e.push('Type the earnings date for the earnings move, or clear the move.')
    return e
  }

  // everything about one position that does not depend on a view
  function setup(i, today) {
    const e = validate(i, today)
    if (e.length) return { errors: e }
    const side = SIDES[i.oSide], { call, buy, dir } = side, legs = legsOf(i), S0 = i.oSpot, ok = Number.isFinite
    const T = i.oDte / 365, r = i.oRate / 100, df = Math.exp(-r * T), N = tradingDays(today, i.oDte)
    const hold = ok(i.oDays) ? i.oDays : i.oDte, X = Math.max(1, tradingDays(today, hold)), toExp = X === N
    const half = legs.reduce((t, l) => t + (l.ask - l.bid) / 2, 0), mid = legs.reduce((t, l) => t + l.sign * (l.ask + l.bid) / 2, 0)
    const width = buy ? null : Math.abs(i.oK - i.oK2), entry = buy ? i.oAsk : i.oBid - i.oAsk2, nLegs = legs.length
    if (!buy && !(entry > 0)) e.push(`This spread pays no credit: sell at ${usd(i.oBid, 2)}, buy at ${usd(i.oAsk2, 2)}.`)
    if (!buy && entry >= width) e.push('The credit is not below the spread width. Check the quotes.')
    const byStock = i.oBy === 'stock', out = buy ? mid - half : mid + half   // price to close right now
    const up = v => (dir > 0 ? v > S0 : v < S0)
    if (byStock) {
      if (ok(i.oTgt) && !(i.oTgt > 0 && up(i.oTgt))) e.push(`Target stock price must be ${dir > 0 ? 'above' : 'below'} ${usd(S0, 2)} for this trade.`)
      if (ok(i.oStp) && i.oStp !== 0 && !(i.oStp > 0 && !up(i.oStp) && i.oStp !== S0)) e.push(`Stop stock price must be ${dir > 0 ? 'below' : 'above'} ${usd(S0, 2)} for this trade.`)
    } else if (buy) {
      if (ok(i.oTgt) && !(i.oTgt > entry)) e.push(`Target option price must be above the ${usd(entry, 2)} you pay.`)
      if (ok(i.oStp) && !(i.oStp >= 0 && i.oStp < out)) e.push(`Stop option price must be below the ${usd(out, 2)} you could sell at now.`)
    } else {
      if (ok(i.oTgt) && !(i.oTgt >= 0 && i.oTgt < entry)) e.push(`Target buy-back price must be below the ${usd(entry, 2)} credit.`)
      if (ok(i.oStp) && i.oStp !== 0 && !(i.oStp > out)) e.push(`Stop buy-back price must be above the ${usd(out, 2)} it costs to close now.`)
    }
    if (e.length) return { errors: e }

    // volatility solved from the mid price = the market's odds and the option prices. A typed IV only changes how much the stock moves in your view.
    const single = solveIv(call, [{ ...legs[0], sign: 1 }], S0, (i.oBid + i.oAsk) / 2, T, df, 0.4)
    const solved = buy ? single : solveIv(call, legs, S0, mid, T, df, single || 0.4)
    const typed = ok(i.oIv) ? i.oIv / 100 : null, iv = solved || typed
    if (!iv) return { errors: ['No volatility fits these quotes (common for very deep strikes with a wide bid and ask). Type the IV yourself, or pick another strike.'] }
    const V0 = iv * iv * T, ivOwn = typed || iv, V0own = ivOwn * ivOwn * T

    // earnings: a one-night jump taken out of the total movement, so the option loses that part of its value the next day
    let eDay = 0, J = 0
    if (i.oEarnDate) {
      const d = daysTo(today, i.oEarnDate)
      if (d >= 0 && d < i.oDte) eDay = Math.min(N, tradingDays(today, d) + (i.oEarnTime === 'bmo' ? 0 : 1)) || 1
    }
    if (eDay && ok(i.oEarn)) {
      J = Math.pow(i.oEarn / 100 * Math.sqrt(Math.PI / 2), 2)   // typical (average) move -> variance
      const max = Math.sqrt(V0 * 0.98) / Math.sqrt(Math.PI / 2)
      if (J > V0 * 0.98) return { errors: [`The option prices only allow an earnings move up to about ${pct(max, 1)}. Type a smaller move.`] }
      if (J > V0own * 0.98) return { errors: ['Your IV or EM is too small to hold the earnings move you typed. Raise it or lower the earnings move.'] }
    }
    const vd = (V0 - J) / N, vdOwn = (V0own - J) / N, m = N <= 60 ? 6 : 2   // price checks after the open: about hourly, or midday and close for long trades
    const chg = (i.oIvChg || 0) / 100, steps = []
    for (let d = 1; d <= X; d++) for (let k = 0; k <= m; k++) {
      const t = d - 1 + NIGHT + (1 - NIGHT) * k / m, jump = k === 0 && d === eDay ? J : 0, dt = k ? (1 - NIGHT) / m : NIGHT
      steps.push({ t, d, dt, var: vd * dt + jump, own: vdOwn * dt + jump })
    }
    const offset = mid - net(call, legs, S0, V0, df)   // zero unless no IV fits the quotes
    const varLeft = t => { const q = Math.max(0, iv + chg * Math.min(1, t / X)) / iv; return (vd * Math.max(0, N - t) + (eDay && t < eDay - 1 + NIGHT - 1e-9 ? J : 0)) * q * q }
    const midAt = (S, t) => { const left = Math.max(0, 1 - t / N); return Math.max(0, net(call, legs, S, varLeft(t), Math.exp(-r * T * left)) + offset * left) }
    const lapse = (v, t) => t >= N - 1e-9 && v < 0.005   // expired worthless: nothing to close, no commission
    const closeAt = (S, t) => { const v = midAt(S, t); return lapse(v, t) ? 0 : buy ? Math.max(0, v - half) : Math.min(width, v + half) }
    const pnlAt = (S, t) => {
      const c = closeAt(S, t), fee = i.oFee * nLegs * (lapse(midAt(S, t), t) ? 1 : 2)
      return (buy ? c - entry : entry - c) * 100 - fee
    }
    const maxLoss = (buy ? entry : width - entry) * 100 + 2 * i.oFee * nLegs

    // the stock level (y = log move in the trade's direction) that sets off the target or the stop at each check
    const good = (y, t) => (buy ? 1 : -1) * closeAt(S0 * Math.exp(dir * y), t)
    const level = (v, t) => { let lo = -3, hi = 3; if (good(hi, t) < v) return Infinity; if (good(lo, t) >= v) return -Infinity; for (let k = 0; k < 40; k++) { const c = (lo + hi) / 2; if (good(c, t) >= v) hi = c; else lo = c } return hi }
    const hasT = ok(i.oTgt), hasS = ok(i.oStp) && !(i.oStp === 0)
    const tOf = t => !hasT ? Infinity : byStock ? dir * Math.log(i.oTgt / S0) : level((buy ? 1 : -1) * i.oTgt, t)
    const sOf = t => !hasS ? -Infinity : byStock ? dir * Math.log(i.oStp / S0) : level((buy ? 1 : -1) * i.oStp, t)
    steps.forEach(s => { s.hi = tOf(s.t); s.lo = sOf(s.t) })
    const be = buy ? (call ? i.oK + entry : i.oK - entry) : (call ? i.oK + entry : i.oK - entry)
    return { errors: e, side, i, S0, T, r, df, N, X, hold, toExp, entry, mid, half, width, legs, iv, ivOwn, typedIv: !!typed, noMarketIv: !solved, eDay, J, steps, m, vd, V0, maxLoss, midAt, closeAt, pnlAt, be, buy, dir, call,
      hasT, hasS, byStock, exitDate: lastWeekday(addDays(today, hold), today), expDate: addDays(today, i.oDte), fair: S0 * Math.exp(r * T * X / N), spreadCost: 2 * half * 100,
      varToExit: steps.reduce((a, s) => a + s.var, 0), ownToExit: steps.reduce((a, s) => a + s.own, 0) }
  }

  // Kelly over every simulated result: the number of contracts per $1 of capital that grows fastest
  function kellyOver(x, maxLoss) {
    const g = k => { let t = 0; for (let j = 0; j < x.length; j++) t += x[j] / (1 + k * x[j]); return t }
    let lo = 0, hi = 0.99 / maxLoss
    if (g(0) <= 0) return 0
    if (g(hi) > 0) return hi
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (g(m) > 0) lo = m; else hi = m }
    return lo
  }

  function summary(q, x, how, days) {
    let w = 0, sw = 0, sl = 0, sum = 0, ss = 0, worst = 0
    for (let j = 0; j < x.length; j++) { const v = x[j]; sum += v; if (v > 0) { w++; sw += v } else sl -= v; if (v < worst) worst = v }
    for (let j = 0; j < x.length; j += 2) { const v = (x[j] + x[j + 1]) / 2 - sum / x.length; ss += v * v }
    const n = x.length, p = w / n, avgWin = w ? sw / w : 0, avgLoss = n - w ? sl / (n - w) : 0, ev = sum / n, se = Math.sqrt(ss / (n / 2) / (n / 2))
    const b = avgLoss ? avgWin / avgLoss : 0, clear = ev > 2 * se   // an edge smaller than the simulation's own noise is not an edge
    const unit = avgLoss || q.maxLoss, perDollar = clear ? kellyOver(x, q.maxLoss) : 0
    return { x, p, b, avgWin, avgLoss, ev, se, clear, worst: -worst, target: how[1] / n, stop: how[2] / n, time: how[0] / n, days: days / n,
      simple: b ? Math.max(0, K.kelly(p, b)) : 0, unit, f: perDollar * unit }
  }

  // jobs = [{ q: setup, view: average stock price expected on the exit day, or null for no direction, own: true = the stock moves with your IV }]; all jobs see the same luck
  function simulate(jobs, seed) {
    const long = jobs.reduce((a, j) => (j.q.steps.length > a.length ? j.q.steps : a), []), n = long.length, z = new Float64Array(n)
    const run = jobs.map(({ q, view, own: mine }) => {
      const vars = q.steps.map(s => (mine ? s.own : s.var))
      const total = Math.log((view || q.fair) / q.S0), all = q.steps.reduce((a, s) => a + s.dt, 0), own = vars.map(Math.sqrt)
      return { q, own, drift: q.steps.map((s, k) => total * s.dt / all - vars[k] / 2), hi: Float64Array.from(q.steps, s => s.hi), lo: Float64Array.from(q.steps, s => s.lo),
        x: new Float64Array(PATHS), how: [0, 0, 0], days: 0 }
    })
    let a = seed >>> 0
    const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    for (let j = 0; j < PATHS; j += 2) {
      for (let k = 0; k < n; k += 2) {
        const u = Math.sqrt(-2 * Math.log(1 - rnd())), v = 2 * Math.PI * rnd()
        z[k] = u * Math.cos(v); if (k + 1 < n) z[k + 1] = u * Math.sin(v)
      }
      for (let c = 0; c < run.length; c++) {
        const o = run[c], q = o.q, len = q.steps.length
        for (let g = 0; g < 2; g++) {
          const sgn = g ? -1 : 1
          let x = 0, k = 0, why = 0
          for (; k < len; k++) {
            x += sgn * o.own[k] * z[k] + o.drift[k]
            const y = q.dir * x
            if (y >= o.hi[k]) { why = 1; break }
            if (y <= o.lo[k]) { why = 2; break }
          }
          const s = q.steps[Math.min(k, len - 1)]
          o.x[j + g] = q.pnlAt(q.S0 * Math.exp(x), s.t)
          o.how[why]++; o.days += s.d
        }
      }
    }
    return run.map(o => summary(o.q, o.x, o.how, o.days))
  }

  // market's own chance that the stock is at or past a price on the exit day
  const reach = (q, price) => { const s = Math.sqrt(q.varToExit), d = (Math.log(q.fair / price) - q.varToExit / 2) / s; return price >= q.S0 ? cdf(d) : cdf(-d) }
  const delta = (call, S, X, iv, T, r) => { const s = iv * Math.sqrt(T), d1 = (Math.log(S / X) + r * T) / s + s / 2; return call ? cdf(d1) : cdf(d1) - 1 }

  // the same plan for the opposite option: option-price exits keep the same % gain and loss, stock-price exits swap places
  function mirror(i) {
    const o = { ...i, oSide: i.oSide === 'call' ? 'put' : 'call', oK: i.oKo, oBid: i.oBidO, oAsk: i.oAskO }
    if (i.oBy === 'stock') { o.oTgt = i.oStp; o.oStp = i.oTgt; if (!(o.oTgt > 0)) o.oTgt = NaN }
    else { o.oTgt = i.oTgt / i.oAsk * i.oAskO; o.oStp = i.oStp / i.oAsk * i.oAskO }
    return o
  }

  // expected move by expiration and back
  const em = (S, iv, dte) => S * iv * Math.sqrt(dte / 365), ivFromEm = (S, move, dte) => move / (S * Math.sqrt(dte / 365))

  // IV (as 0.49) against its 1-year low and high in percent: where it sits, and a drift halfway back to the middle. A rule of thumb, not a forecast
  const ivYear = (iv, lo, hi) => {
    if (!(iv > 0 && lo > 0 && hi > lo)) return null
    const now = iv * 100, mid = (lo + hi) / 2, raw = (now - lo) / (hi - lo) * 100
    return { now, mid, raw, rank: Math.min(100, Math.max(0, raw)), chg: Math.round((mid - now) / 2 * 10) / 10 }
  }

  const api = { ivYear, em, ivFromEm, PATHS, SIDES, cdf, price, solveIv, setup, simulate, kellyOver, reach, delta, mirror, addDays, daysTo, weekday, tradingDays }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.OptMath = api
})(typeof window !== 'undefined' ? window : globalThis)
