"""F.O.C.U.S.(c) Kelly Criterion Calculator - User Guide PDF | Jachbit 2026
Run: python generate_guide.py   (needs reportlab and node)
Version and every worked number come from kelly-math.js, so the guide always matches the page.
Layout = jachbit_pdf_base.py (exact copy of _TEMPLATES/jachbit_pdf_base_template.py, do not edit here)."""
import json
import os
import shutil
import subprocess

import jachbit_pdf_base as T
from jachbit_pdf_base import (BODY_S, BUL_S, CDATE_S, CONTENT_W, CSUB_S, CTIT_S, DISC_S, LINK_S, TD_B, TD_L, TH_S, WARN_S,
                              KeepTogether, Paragraph, SimpleDocTemplate, Table, grey_rule, section_bar, sp, std_table_style)
from pdf_superseded import retire_older

HERE = os.path.dirname(os.path.abspath(__file__))
JS = """
const K = require('./kelly-math.js'), D = K.DEFAULTS, {usd, pct, num} = K
const st = K.TYPES.map(t => ({ t, s: K.study({...D, sType: t.key, ...t.ex}) })), S = st[0].s, sim = w => K.simulate(S, w, 1), whole = v => usd(Math.round(v))
const simRow = (a, b) => a.map((x, k) => [x.label, whole(x.median), whole(x.low), whole(x.high), pct(x.below, 1), pct(x.halved, 1), whole(b[k].median)])
const O = require('./option-math.js'), DAY = '2026-12-27', q = O.setup(D, DAY), q2 = O.setup(O.mirror(D), DAY), V = D.oView   // the page's NVDA example
const [om, ov, pm, pv] = O.simulate([{ q, view: null }, { q, view: V }, { q: q2, view: null }, { q: q2, view: V }], 1), y = O.ivYear(q.iv, 35, 55), sg = x => (x > 0 ? '+' : '') + pct(x, 1)
const half = (x, y) => K.sizeOf(D.oCap, 1, x.unit, y.maxLoss, x.f, K.LEVELS[1]).contracts
const c = K.calc(D), r = K.reverse(D), h = K.reverse({...D, rHave: 1000, rQty: 1}).have.rows, h2 = K.reverse({...D, rHave: 1000}).have.rows
console.log(JSON.stringify({
  v: K.VERSION, b: num(c.b), bM: c.bMath, f: pct(c.f), fM: c.fMath, edge: usd(c.edge, 2), edgeM: c.edgeMath, be: pct(c.breakeven), beM: c.beMath, zero: pct(c.zero), zeroX: num(c.zero / c.f),
  lv: c.levels.map(l => [l.label, pct(l.f), l.fMath, usd(l.budget), l.budgetMath, l.contracts, l.contractsMath, usd(l.risk)]),
  oneX: num(c.one.kelly), oneF: pct(c.one.f), half: pct(c.pick.f),
  wrong: c.wrong.map(w => [num(w.winPct) + '%', pct(w.kelly), usd(w.edge, 2), (w.growth100 > 0 ? '+' : '') + pct(w.growth100, 1)]),
  streak: c.streak.map(s => [s.n, pct(s.chance, 1), usd(s.left), pct(s.down, 1)]),
  risk: usd(r.risk), riskM: r.riskMath, rb: num(r.b), rbM: r.bMath, rf: pct(r.f), rfM: r.fMath,
  rl: r.levels.map(l => [l.label, pct(l.f), usd(l.capital), l.math]),
  h: h.map(x => [x.label, usd(x.prem.prem, 2), usd(x.prem.total), x.prem.math]),
  st: st.map(({t, s}) => [t.label, `${usd(s.winPer)} = ${s.winMath}`, `${usd(s.lossPer)} = ${s.lossMath.replace(/ \\(rough.*/, '')}`, pct(s.breakeven), `${num(s.p * 100)}%`, pct(s.f), s.levels.map(l => l.contracts).join(' / ')]),
  opt: [['You pay, 1 contract', usd(q.entry * 100), usd(q2.entry * 100)], ['Break-even at expiration', `${usd(q.be, 2)} (${sg(q.be / q.S0 - 1)})`, `${usd(q2.be, 2)} (${sg(q2.be / q2.S0 - 1)})`],
    ["Win chance, market's odds", pct(om.p, 1), pct(pm.p, 1)], ["Average result, market's odds", usd(om.ev, 2), usd(pm.ev, 2)],
    [`Win chance, view of ${usd(V)}`, pct(ov.p, 1), pct(pv.p, 1)], [`Average result, view of ${usd(V)}`, usd(ov.ev, 2), usd(pv.ev, 2)], ['Full Kelly with that view', pct(ov.f), pct(pv.f)], ['Contracts at Half Kelly, $10,000', half(ov, q), half(pv, q2)]],
  reach: pct(O.reach(q, V), 1), vol: [['Market IV', pct(q.iv, 1), `the volatility that gives the middle price of ${usd(q.mid, 2)}`], ['EM by expiration', `+/- ${usd(O.em(q.S0, q.iv, D.oDte), 2)}`, `${usd(q.S0, 2)} x ${pct(q.iv, 1)} x sqrt(${D.oDte} / 365)`],
    ['Suggested IV change, 1-year IV 35% to 55%', `${y.chg} points`, `middle (35 + 55) / 2 = ${y.mid}; (${y.mid} - ${y.now.toFixed(1)}) / 2`], ['IV Rank, same range', y.rank.toFixed(0), `(${y.now.toFixed(1)} - 35) / (55 - 35)`],
    ['IV from a typed EM of $15', pct(O.ivFromEm(q.S0, 15, D.oDte), 1), `$15 / (${usd(q.S0, 2)} x sqrt(${D.oDte} / 365))`]],
  sim: simRow(sim(30), sim(20)),
  h2: h2.map(x => [x.label, x.useWin == null ? 'Not possible' : num(x.useWin, 1) + '%']) }))
"""


def P(t, s=BODY_S):
    return Paragraph(t, s)


def bullets(*items):
    return [P(f"•  {i}", BUL_S) for i in items]


def table(head, rows, widths):
    data = [[P(h, TH_S) for h in head]] + [[P(str(c), TD_B if k == 0 else TD_L) for k, c in enumerate(r)] for r in rows]
    t = Table(data, colWidths=[CONTENT_W * w for w in widths], repeatRows=1)
    t.setStyle(std_table_style())
    return t


def build():
    d = json.loads(subprocess.run(["node", "-e", JS], cwd=HERE, capture_output=True, text=True, encoding="utf-8", check=True).stdout)
    T.PROJECT_TITLE = "F.O.C.U.S.© — Kelly Criterion Calculator"
    T.FOOTER_LABEL = f"Kelly Criterion Calculator v{d['v']} User Guide"
    out = os.path.join(HERE, f"FOCUS_Kelly_User_Guide_{T.datetime.now():%Y%m%d_%H%M%S}.pdf")
    doc = SimpleDocTemplate(out, pagesize=T.letter, leftMargin=T.MARGIN_L, rightMargin=T.MARGIN_R, topMargin=T.MARGIN_T,
                            bottomMargin=T.MARGIN_B, title=f"F.O.C.U.S.© Kelly Criterion Calculator v{d['v']} User Guide", author="Jachbit 2026")
    n = [0]
    s = [sp(4), P("F.O.C.U.S.©", CSUB_S), sp(4), P("Kelly Criterion Calculator", CTIT_S), sp(4),
         P(f"User Guide · version {d['v']} · position sizing for option trades, with every number worked out", CDATE_S), sp(3),
         P(f"Generated: {T.NOW_STR}  ·  Jachbit 2026  ·  Personal research only, not financial advice", DISC_S), sp(8), grey_rule()]

    def sec(title, *flow):
        n[0] += 1
        s.append(KeepTogether([section_bar(f"{n[0]}.  {title}"), sp(6), *flow]))   # a section never splits across pages
        s.append(sp(11))

    sec("WHAT IT DOES",
        P("Kelly answers one question: how much of your risk capital should go on one trade when you have an edge? "
          "It sets the size. It does not tell you what to trade or when."), sp(4),
        *bullets("<b>As a ceiling:</b> Full Kelly is the most to risk, not a target. Half and Quarter Kelly are calmer.",
                 "<b>As a filter:</b> if Kelly is zero or below, the payoff does not cover the risk, so there is no trade."), sp(4),
        P('Live page: <link href="https://jachbit.github.io/FOCUS-KELLY-CRITERION/">https://jachbit.github.io/FOCUS-KELLY-CRITERION/</link>', LINK_S))

    sec("THE FORMULA",
        table(["Symbol", "Meaning"], [
            ["f = p - q / b", "The Kelly formula"],
            ["f", "Share of your risk capital to lose if the trade fails"],
            ["p", "Your chance to win"],
            ["q", "Your chance to lose = 1 - p"],
            ["b", "Net odds: dollars won for every $1 lost"]], [.25, .75]))

    sec("THE FIVE TABS",
        table(["Tab", "Use it when", "You get"], [
            ["Calculator", "You know your capital and want the size", "Contracts and dollars at Full, Half, Quarter or Custom Kelly, a growth chart, a wrong-win-chance table and losing streaks"],
            ["Capital Needed", "You know the option, or only your capital", "Risk capital the trade calls for, the most premium to pay, and the win chance needed"],
            ["Trade Study", "You want to compare position types, or test a size", "Type the odds, or load a real option by ticker and days. Sizes, a call and put side by side, and a simulation of 1,000 accounts"],
            ["Exit Plan", "Before you enter", "Six ways to leave a long option, with dollars for the size picked in the Calculator"],
            ["How It Works", "You want a reminder", "Formula, examples, limits and version history"]], [.18, .32, .50]))

    sec("CALCULATOR: WORKED EXAMPLE",
        P("$5,000 of risk capital, 30% win chance, a $1.00 option with a $4.00 target and no stop (the page's default)."), sp(5),
        table(["Value", "Result", "Math"], [
            ["Net odds (b)", f"{d['b']} to 1", d["bM"]], ["Full Kelly (f)", d["f"], d["fM"]],
            ["Edge per $1 risked", d["edge"], d["edgeM"]], ["Win chance to break even", d["be"], d["beM"]],
            ["Size where growth hits zero", d["zero"], f"{d['zeroX']} x Full Kelly. Above it the account shrinks over time even with this edge"]], [.27, .15, .58]), sp(6),
        table(["Size", "Share", "Risk budget", "Contracts", "Actual risk"],
              [[l[0], f"{l[1]} = {l[2]}", f"{l[3]} = {l[4]}", f"<b>{l[5]}</b> = {l[6]}", l[7]] for l in d["lv"]], [.15, .20, .22, .31, .12]), sp(5),
        P(f"Contracts always round down. Quarter Kelly gives 0 because one contract risks $100. Taking 1 anyway risks {d['oneF']} of capital, "
          f"which is {d['oneX']} x Full Kelly."))

    sec("WHERE THE ODDS COME FROM",
        table(["Choice", "What you type", "Odds"], [
            ["Entry / target / stop", "Option prices. Stop 0 = you can lose the whole premium", "(target - entry) / (entry - stop)"],
            ["Type the odds", "Net odds and the option price", "The number you type"],
            ["My average win / loss", "Averages for 1 contract from your own trade log", "average win / average loss"]], [.24, .44, .32]), sp(4),
        P("Your own trade log is the best source for both the win chance and the odds."))

    sec("IF YOUR WIN CHANCE IS WRONG",
        P(f"Same example at Half Kelly ({d['half']} of capital per trade). You size for 30%; this is the typical account after 100 trades if the truth is different."), sp(5),
        table(["True win chance", "True Full Kelly", "Edge per $1", "After 100 trades"], d["wrong"], [.25] * 4), sp(4),
        P("After 100 trades = (1 + b x f)^(100 x p) x (1 - f)^(100 x q) - 1"), sp(6),
        table(["Losses in a row", "Chance on the next trades", "Account left from $5,000", "Drawdown"], d["streak"], [.25] * 4))

    sec("CAPITAL NEEDED: FROM THE OPTION TO THE CAPITAL",
        P("You want to buy 2 contracts at $2.50, target $7.50, no stop, 40% win chance. Works the same for calls and puts."), sp(5),
        table(["Value", "Result", "Math"], [
            ["Amount at risk", d["risk"], d["riskM"]], ["Net odds (b)", f"{d['rb']} to 1", d["rbM"]], ["Full Kelly (f)", d["rf"], d["rfM"]],
            *[[f"Capital at {l[0]}", l[2], l[3]] for l in d["rl"]]], [.27, .15, .58]), sp(5),
        P("With a stop, the capital shown never drops below what the contracts cost to buy."))

    sec("CAPITAL NEEDED: FROM YOUR CAPITAL TO THE PREMIUM",
        P("Type <b>Capital I have</b> and the page answers both ways. Kelly can solve for the premium or the win chance, but not both at once. "
          "Example: $1,000, 40% win chance, 2 to 1."), sp(5),
        table(["Size", "Most premium, 1 contract", "Math", "Win chance needed if you keep 2 x $2.50"],
              [[a[0], f"<b>{a[1]}</b> ({a[2]} total)", a[3], w[1]] for a, w in zip(d["h"], d["h2"])], [.15, .21, .40, .24]), sp(5),
        *bullets("<b>Use this</b> puts that number in the boxes. With a premium, the target and stop move too, so the payoff stays the same.",
                 "You can change any box afterward. Everything recalculates.",
                 "Premiums round down and win chances round up, so the number you use really fits."), sp(4),
        P("<b>Win chance needed is a requirement, not a forecast.</b> If it is higher than you honestly believe, the trade is too big for your capital.", WARN_S))

    sec("TRADE STUDY: FOUR POSITION TYPES",
        P("Each type uses a different loss. These are the examples the page loads, with $10,000 of risk capital."), sp(5),
        table(["Position", "Win for 1 contract", "Loss for 1 contract", "Break even", "Win chance", "Full Kelly", "Contracts: Full / Half / Quarter"], d["st"], [.15, .20, .22, .09, .09, .10, .15]), sp(5),
        *bullets("<b>Deep ITM:</b> you risk less than you pay, but the full premium is still exposed if the stop fails.",
                 "<b>Credit spread:</b> 3 points matter. At 72% instead of 75%, Full Kelly drops from 16.67% to 6.67%. At 70% it is zero.",
                 "<b>Cash-secured put / covered call:</b> a rough guide only, because the real loss is not fixed.",
                 "<b>Related trades:</b> type how many are open. They share one Kelly size, so 3 related trades each get a third."))

    sec("TRADE STUDY: THE SIMULATION",
        P("1,000 pretend accounts take 100 trades each, sized again from the account before every trade, in whole contracts. "
          "This is the long call example: $10,000, 30% win chance, 3 to 1."), sp(5),
        table(["Size", "Typical account", "Unlucky (1 in 10 did worse)", "Lucky (1 in 10 did better)", "Ended below the start", "Fell by half from its high", "Typical if the truth is 20%"], d["sim"], [.14, .13, .15, .15, .14, .14, .15]), sp(5),
        *bullets("<b>True win chance:</b> type a different number to see what being wrong costs. The last column does that.",
                 "<b>Run again with new luck</b> replays the study, so you can see how much is chance.",
                 "<b>Trades sat out:</b> when 1 contract is too big for a size, the account waits."), sp(4),
        P("<b>This plays out the odds you type.</b> It is not a forecast and not a test on real market prices.", WARN_S))

    sec("TRADE STUDY: USE A REAL OPTION",
        table(["Step", "What you do"], [
            ["1. Find the option", "Type a US stock or ETF ticker and the days to expiration, press Load chain, pick Buy Call, Buy Put or a credit spread, then the strike"],
            ["2. Volatility", "IV and EM (Expected Move) are filled in and editable. The 1-year IV low and high from your broker give the IV Rank and a suggested IV change"],
            ["3. Your plan", "Target, stop and the day you get out. Use option prices or stock prices"],
            ["4. Your view", "The average stock price you expect by that day. Blank = only the market's odds"],
            ["5. Your money", "Risk capital and related trades. Commission and an earnings move are under Fine-tuning"]], [.20, .80]), sp(5),
        P("The page plays out 10,000 stock paths, prices the option along the way, and closes at your target, stop or exit day. Example: NVDA at $141.83 "
          "(Dec 24, 2026 close), Jan 15 expiration, 150 strike, target +100%, stop -50%, out after 14 days."), sp(5),
        table(["Result", "Buy Call $150", "Buy Put $150"], d["opt"], [.44, .28, .28]), sp(5),
        *bullets("<b>Market's odds:</b> the option price already holds them, so with no view both sides lose about what it costs to get in and out.",
                 f"<b>Your view is the only edge.</b> Here the market gives the stock a {d['reach']} chance of $150 or higher by the exit day. If the view is wrong, so is the size.",
                 "<b>Check half of your move</b> in the table If the stock does something else before you trust the size."), sp(4),
        P("<b>Not included:</b> bigger surprise moves than usual, dividends, early exercise. Quotes can be delayed. Index options (SPX, NDX) must be typed in.", WARN_S))

    sec("TRADE STUDY: IV, EXPECTED MOVE AND IV RANK",
        table(["Value", "Result", "Math"], d["vol"], [.27, .15, .58]), sp(5),
        *bullets("<b>IV and EM are the same thing.</b> Change one and the other follows. Brokers may use a slightly different EM formula; you can type theirs.",
                 "<b>Yours changes only your view.</b> The market's odds and the option prices keep the market IV. <b>Use market IV</b> undoes your number.",
                 "<b>IV Rank is a guide only.</b> 50 or more: options cost more than usual, which tends to suit credit spreads. Under 25: cheaper than usual, which tends to suit buying.",
                 "<b>IV change</b> is different: it moves the option prices by your exit day, so it changes both columns. The suggestion is a rule of thumb: IV gets halfway back to its 1-year middle. Press Use to apply it.",
                 "<b>Holding through earnings?</b> Type the earnings move under Fine-tuning and leave IV change at 0. The page already takes that value out after the report."))

    sec("EXIT PLAN",
        table(["Exit", "The idea"], [
            ["Winner", "When the trade has done what you planned, sell some or all of it"],
            ["Loser", "If the reason for the trade is gone, close it. One common rule is to cut or reduce at a 50% loss"],
            ["Scratch", "Going nowhere? Ask if the time and premium left are worth holding"],
            ["Rolling", "Only when the idea is still right but the strike or date is wrong, never to dodge a loss"],
            ["Expiration", "Close or roll before expiration if you do not want the shares. Do not count on your broker"],
            ["Spread", "Advanced: sell another option against the long one to cut what is still at risk"]], [.18, .82]))

    sec("WHAT KELLY DOES NOT KNOW",
        P("•  It assumes each trade hits the target or loses the full risk. Real exits land in between.", BUL_S),
        *bullets("It sizes one trade at a time. Open trades that move together count as one bigger trade.",
                 "Commissions, slippage and gaps past the stop are not included.",
                 "Prop-firm rules still come first. Use the drawdown buffer you can lose as risk capital, not the account size."))

    sec("PDF, SAVED NUMBERS AND HELP",
        table(["Question", "Answer"], [
            ["What does Save PDF save?", "On Capital Needed: that tab's sheet (FOCUS_Kelly_Capital_Needed_date_time.pdf). On Trade Study: the study with its simulation results (FOCUS_Kelly_Trade_Study or FOCUS_Kelly_Option_Study_ticker). On the other tabs: the Calculator plan with the exit plan (FOCUS_Kelly_Criterion_date_time.pdf)"],
            ["Where are my numbers kept?", "Only in your browser. Each tab saves and resets its own. Load chain sends only the ticker and date to our data helper"],
            ["The page shows an old version", "Press Ctrl+F5. Browsers can keep an old copy for up to 10 minutes after an update"],
            ["Save PDF does nothing", "A box has a number that does not work. The page says which one under CHECK YOUR NUMBERS"]], [.30, .70]))

    s.pop()   # no spacer after the last section: it can start a blank page
    doc.build(s, onFirstPage=T.on_page, onLaterPages=T.on_page)
    print(f"PDF generated: {out}")
    retire_older(out)
    shutil.copyfile(out, os.path.join(HERE, "FOCUS_Kelly_User_Guide.pdf"))   # fixed name = the page's User Guide button


if __name__ == "__main__":
    build()
