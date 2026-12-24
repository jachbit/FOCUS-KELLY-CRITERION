# F.O.C.U.S.© Kelly Criterion Calculator

Jachbit 2026 · v1.2.1 · How much of your risk capital to put on one trade, with the math shown.

- **Calculator**: risk capital, win chance and odds (from entry / target / stop, typed in, or your average win / loss). Gives Full, Half, Quarter and Custom Kelly in dollars and whole contracts, always rounded down.
- **Capital Needed**: the reverse. Type the premium, contracts, win chance and target; get the risk capital that makes it Full, Half or Quarter Kelly. Type the optional "Capital I have" and it also shows the most premium to pay and the win chance the trade needs at each size, with Use this buttons that fill the boxes.
- **Growth chart**: how fast an account grows at each size, and the size where it starts to shrink.
- **What if your win chance is wrong**, and losing streaks at the picked size.
- **Exit Plan**: winner, loser, scratch, rolling, expiration and spread, with dollars for your size.
- **User Guide** button: `FOCUS_Kelly_User_Guide.pdf`, 5 pages with worked examples.
- **Save PDF**: the plan with every number's math. On the Capital Needed tab it saves that tab's own sheet.

Formula: `f = p - q / b` (p = win chance, q = 1 - p, b = dollars won per $1 lost).

Static page: no server, no account, no data feed. Inputs stay in your browser.

## Run it locally

Double-click `start.bat` (http://localhost:8148). Test the math with `node test_math.js`. Make the User Guide PDF with `python generate_guide.py` (needs `pip install reportlab` and Node).

## Versions

- **1.2.1** (2026-12-23): User Guide button.
- **1.2.0** (2026-12-23): premium and win chance that fit your capital, with Use this buttons.
- **1.1.0** (2026-12-23): Capital Needed tab (reverse Kelly) with its own PDF.
- **1.0.0** (2026-12-23): first version.

PDF libraries in `vendor/` (jsPDF 2.5.2, jsPDF-AutoTable 3.8.4) are MIT licensed; see the license files there.

Trading is risky. Personal research only, not financial advice. © 2026 Jachbit. All rights reserved.
