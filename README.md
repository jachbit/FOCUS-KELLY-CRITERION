# F.O.C.U.S.© Kelly Criterion Calculator

Jachbit 2026 · v1.6.0 · How much of your risk capital to put on one trade, with the math shown.

- **Calculator**: risk capital, win chance and odds (from entry / target / stop, typed in, or your average win / loss). Gives Full, Half, Quarter and Custom Kelly in dollars and whole contracts, always rounded down.
- **Capital Needed**: the reverse. Type the premium, contracts, win chance and target; get the risk capital that makes it Full, Half or Quarter Kelly. Type the optional "Capital I have" and it also shows the most premium to pay and the win chance the trade needs at each size, with Use this buttons that fill the boxes.
- **Trade Study**: long, deep ITM, credit spread and cash-secured put / covered call, each with its own loss. Related trades share one Kelly size. Shows how the size changes if the win chance is a few points off, and simulates 1,000 accounts in whole contracts (typical, unlucky, lucky), also with a different true win chance. It plays out the odds you type; it is not a forecast or a backtest.
- **Trade Study, use a real option**: load the chain for a US stock or ETF by ticker and days to expiration (Yahoo price, Nasdaq chain and earnings date through our own Cloudflare worker), pick Buy Call, Buy Put or a credit spread, type the plan and your view of the stock. 10,000 simulated price paths give the win chance, average win and loss, and the Kelly size, next to the market's own odds and the opposite option side by side. IV and Expected Move are filled in from the quotes and editable (yours changes only your view); IV Rank is a guide; the 1-year IV low and high (typed from the broker) work it out and suggest an IV change. Everything can also be typed by hand.
- **Growth chart**: how fast an account grows at each size, and the size where it starts to shrink.
- **What if your win chance is wrong**, and losing streaks at the picked size.
- **Exit Plan**: winner, loser, scratch, rolling, expiration and spread, with dollars for your size.
- **User Guide** button: `FOCUS_Kelly_User_Guide.pdf`, with worked examples.
- **Save PDF**: the plan with every number's math. The Capital Needed and Trade Study tabs save their own sheets.

Formula: `f = p - q / b` (p = win chance, q = 1 - p, b = dollars won per $1 lost).

Static page: no account. Inputs stay in your browser; Load chain sends only the ticker and date to the data worker.

## Run it locally

Double-click `start.bat` (http://localhost:8148). Test the math with `node test_math.js`. Make the User Guide PDF with `python generate_guide.py` (needs `pip install reportlab` and Node).

## Versions

- **1.6.0** (2026-12-27): suggested IV change and IV Rank from the 1-year IV low and high; clearer Use market IV button.
- **1.5.0** (2026-12-27): editable IV, Expected Move and IV Rank, with Use market IV.
- **1.4.0** (2026-12-27): Trade Study with a real option: chain by ticker and days, simulated price paths, call and put side by side.
- **1.3.0** (2026-12-27): Trade Study tab with a simulation of 1,000 accounts and its own PDF.
- **1.2.1** (2026-12-23): User Guide button.
- **1.2.0** (2026-12-23): premium and win chance that fit your capital, with Use this buttons.
- **1.1.0** (2026-12-23): Capital Needed tab (reverse Kelly) with its own PDF.
- **1.0.0** (2026-12-23): first version.

PDF libraries in `vendor/` (jsPDF 2.5.2, jsPDF-AutoTable 3.8.4) are MIT licensed; see the license files there.

Trading is risky. Personal research only, not financial advice. © 2026 Jachbit. All rights reserved.
