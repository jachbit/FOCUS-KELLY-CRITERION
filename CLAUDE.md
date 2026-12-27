# F.O.C.U.S.(c) Kelly Criterion Calculator - project rules

- Static GitHub Pages page, no build, no server of its own, no credentials. Local preview port 8148 (`start.bat`).
- `kelly-math.js` = all math + the one `VERSION` constant; `app.js` = page, SVG chart, PDF; `index.html` = markup + CSS.
- On every change: bump `VERSION` and the `?v=` on all four script tags and the User Guide link in `index.html` (stops a cached old script; the test checks they match), add a line to Version history (`index.html` How It Works tab) and `README.md`, run `node test_math.js`.
- Kelly's f is the share of capital LOST if the trade fails: risk per contract = (entry - stop) x multiplier, not the premium.
  Contracts always round down and are capped by the cash needed to buy them.
- Capital Needed tab = `reverse()`: capital = amount at risk / (f x level), rounded up to the cent, never below the cost to buy; its fields start with `r`
  (rPrem, rQty...), are saved and reset separately from the Calculator's, and have their own PDF (`buildRevPdf`).
- Trade Study tab = `study()` + `simulate()`; fields start with `s`, saved and reset on their own (`grp()` in app.js), PDF = `buildStudyPdf`. Loss used: premium - stop (long / ITM),
  width - credit (spread), typed planned loss (short put / covered call, marked rough guide). n related trades: share = f x level / n, and they win or lose together in the simulation.
  Simulation: 1,000 accounts, seeded (same seed = same answer, `Run again with new luck` = next seed), same luck for all sizes, whole contracts re-sized before every trade, sits out when 1 contract is too big.
  Always worded as playing out the typed odds, never a forecast or backtest. Picking a type loads its example (`TYPES[].ex`).
- Trade Study with a real option (`sMode: 'real'`): `option-math.js` (engine, tested) + `option-ui.js` (chain, form, results, `buildOptPdf`; loads before app.js and uses its helpers). Fields start with `o`.
  Data = the existing worker `mmm-proxy` (source: FOCUS-MMM-WEB/cf-worker-mmm.js, shared: do not change its routes): /chart, /options (one expiration per call, so Fridays near the DTE are tried nearest first), /earnings.
  No IV or Greeks in the data. SPX / NDX not available. Cboe's free chain refuses us (403, tested 2026-12-27).
  Rules: one IV per position, solved from today's mid (whole spread for spreads), drives both the stock paths and the repricing, so with no view the average result = minus the costs (test: "market odds are fair").
  Never add a drift, skew or fill rule that breaks that test. Pay the ask, sell at the bid; a zero or missing quote is refused, never replaced by a mid. Kelly = fastest growth over all simulated results, in units of the average loss.
  Volatility section: `oIv` is NaN = market IV; IV and EM boxes are one number (EM = S x IV x sqrt(DTE / 365)), written by `fillVol`, never into the focused box. A typed IV / EM moves the stock in the user's view only
  (`own` variances); market column and option prices keep the solved IV. If no IV fits the quotes the typed one is used for both and the page says so. IV Rank (`oIvr`) is a note only, by design. `oIvChg` changes both columns.
  1-year IV low / high (`oIvLo`, `oIvHi`, typed, no history in our data): `OptMath.ivYear` -> rank (a typed `oIvr` wins) and suggested change = (middle - IV now) / 2, applied only by the Use button. Hidden when an earnings move is typed: the engine already drops IV after that night, so a negative `oIvChg` would count it twice (warning).
  An average result under 2 standard errors counts as no edge. Earnings move = one-night jump taken out of the other nights. Side by side = `mirror()` (same % plan, or the two stock prices swapped).
- The default example is the user's slide ($5,000, 30%, 3 to 1). The slide rounds 6.67% to 7% and quarter Kelly up to 1 contract;
  the page keeps exact numbers (quarter = 0 contracts) on purpose.
- Form fields are written only on load / Reset / a "Use this" click / picking a Trade Study type, never while typing.
- Use this (Capital Needed): premium = capital x f / share at risk, rounded down; target and stop scale with it so the payoff stays the same.
  Win chance is labelled "needed", never "suggested" (it is a requirement, not a forecast).
- PDF: jsPDF from `vendor/` (Latin-1 text only, via `L1()`), no solid fills, subtitle line, 3-line footer.
- User Guide: `python generate_guide.py` -> `FOCUS_Kelly_User_Guide_<date>_<time>.pdf` (older copies go to `superceded PDF`). Version and worked numbers are read
  from `kelly-math.js`; update its text when a feature changes, then re-run. The generator also writes the fixed-name
  `FOCUS_Kelly_User_Guide.pdf` that the page's User Guide button opens: the only PDF in git, so re-run it after every version bump and before a push.
- Run `backup_all.bat` before editing. Own git repo in this folder; push only after the user approves the file list.
