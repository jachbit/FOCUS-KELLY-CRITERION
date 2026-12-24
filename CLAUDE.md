# F.O.C.U.S.(c) Kelly Criterion Calculator - project rules

- Static GitHub Pages page, no build, no server, no credentials. Local preview port 8148 (`start.bat`).
- `kelly-math.js` = all math + the one `VERSION` constant; `app.js` = page, SVG chart, PDF; `index.html` = markup + CSS.
- On every change: bump `VERSION`, add a line to Version history (`index.html` How It Works tab) and `README.md`, run `node test_math.js`.
- Kelly's f is the share of capital LOST if the trade fails: risk per contract = (entry - stop) x multiplier, not the premium.
  Contracts always round down and are capped by the cash needed to buy them.
- The default example is the user's slide ($5,000, 30%, 3 to 1). The slide rounds 6.67% to 7% and quarter Kelly up to 1 contract;
  the page keeps exact numbers (quarter = 0 contracts) on purpose.
- Form fields are written only on load / Reset, never while typing.
- PDF: jsPDF from `vendor/` (Latin-1 text only, via `L1()`), no solid fills, subtitle line, 3-line footer.
- Run `backup_all.bat` before editing. Own git repo in this folder; push only after the user approves the file list.
