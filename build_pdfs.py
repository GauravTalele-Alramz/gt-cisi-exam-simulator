"""Render each exam's Book Summary (exams/<CODE>/notes/chNN.html) into one PDF:
    exams/<CODE>/<CODE>-Book-Summary.pdf

Needs Python Playwright (pip install playwright). It uses Playwright's own Chromium if installed
(python -m playwright install chromium), otherwise the installed Chrome or Edge.

An optional exams/<CODE>/notes/intro.html is placed before chapter 1 as an exam-wide front chapter.

Run after editing any notes:   python build_pdfs.py        (all exams)
                               python build_pdfs.py TIM    (one exam)
Then run python build.py so the app's download button picks the PDF up."""
import glob, html, json, os, pathlib, sys
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
BROWSERS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
]

PDF_CSS = """
  body { background: #fff; font-size: 10.5pt; }
  .notes { line-height: 1.5; }
  .cover { height: 250mm; display: flex; flex-direction: column; justify-content: center; }
  .cover .kicker { font-size: 11pt; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); font-weight: 700; }
  .cover h1 { font-size: 30pt; font-weight: 800; color: var(--brand); margin: .3rem 0 .2rem; }
  .cover .sub { font-size: 14pt; color: var(--brand-2); font-weight: 600; }
  .cover .bar { height: 6px; width: 120px; background: var(--brand-2); border-radius: 3px; margin: 1.2rem 0; }
  .toc { margin-top: 2rem; }
  .toc ol { padding-left: 1.2rem; font-size: 11.5pt; }
  .toc li { padding: .25rem 0; border-bottom: 1px dashed var(--pal-border); }
  .toc .w { float: right; color: var(--muted); font-size: 10pt; }
  .legend-box { margin-top: 1.5rem; font-size: 10pt; color: var(--muted); }
  .chapter { break-before: page; }
  .notes .notes-ch-title { font-size: 17pt; }
  .notes figure.dg, .notes .mnemonic, .notes .trap, .notes table, .notes .numgrid .n, .notes ul.hy > li { break-inside: avoid; }
  .notes h3, .notes h4 { break-after: avoid; }
  .notes figure.dg { overflow: visible; }
"""


def find_browser():
    for b in BROWSERS:
        if os.path.exists(b):
            return b
    return None


def compose(meta, notes, intro=None):
    chapters = [c for c in meta["chapters"] if str(c["chapter"]) in notes]
    total = meta.get("totalQuestions") or sum(c.get("examWeight", 0) for c in meta["chapters"])
    toc = "".join(
        f'<li>{html.escape(c["title"])}<span class="w">~{c.get("examWeight", "?")} of {total} exam questions</span></li>'
        for c in chapters)
    if intro:   # optional notes/intro.html: exam-wide front chapter (strategy, blueprint), PDF only
        toc = f'<li>Exam Strategy &amp; Blueprint<span class="w">read first</span></li>' + toc
    body = (f'<section class="chapter"><div class="notes"><h2 class="notes-ch-title">Exam Strategy &amp; Blueprint</h2>{intro}</div></section>'
            if intro else "") + "".join(
        f'<section class="chapter"><div class="notes"><h2 class="notes-ch-title">Chapter {c["chapter"]} &middot; '
        f'{html.escape(c["title"])}</h2>{notes[str(c["chapter"])]}</div></section>'
        for c in chapters)
    css = "".join(f'<link rel="stylesheet" href="{(here / p).as_uri()}">' for p in ("lib/bootstrap.min.css", "css/style.css", "css/notes.css"))
    return f"""<!doctype html><html lang="en" data-bs-theme="light"><head><meta charset="utf-8">
<title>{html.escape(meta["code"])} Book Summary</title>{css}<style>{PDF_CSS}</style></head><body>
<section class="cover">
  <div class="kicker">{html.escape(meta.get("provider", "CISI"))} &middot; {html.escape(meta.get("level", ""))}</div>
  <h1>{html.escape(meta["name"])}</h1>
  <div class="sub">Book Summary &mdash; high-yield points, memory tricks and diagrams</div>
  <div class="bar"></div>
  <div>{html.escape(meta.get("edition", ""))} &middot; exam code {html.escape(meta["code"])}</div>
  <div class="toc"><h2 class="h5">Contents</h2><ol>{toc}</ol></div>
  <div class="legend-box">&#9733; high-yield point &nbsp;&middot;&nbsp; <b style="color:var(--ok)">green box</b> = memory trick
   &nbsp;&middot;&nbsp; <b style="color:var(--bad)">red box</b> = exam trap &nbsp;&middot;&nbsp; highlighted chips = key numbers</div>
</section>{body}</body></html>"""


def main(codes):
    browser_path = None
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch()
        except Exception:
            browser_path = find_browser()
            if not browser_path:
                sys.exit("No Chromium found: run 'python -m playwright install chromium' or install Chrome/Edge.")
            browser = p.chromium.launch(executable_path=browser_path)
        page = browser.new_page()
        for meta_path in sorted(glob.glob(str(here / "exams" / "*" / "exam.json"))):
            folder = pathlib.Path(meta_path).parent
            meta = json.load(open(meta_path, encoding="utf-8"))
            if codes and meta["code"] not in codes:
                continue
            notes = {str(int(f.name[2:4])): f.read_text(encoding="utf-8") for f in sorted(folder.glob("notes/ch[0-9][0-9].html"))}
            if not notes:
                print(f'{meta["code"]:>8}: no notes, skipped')
                continue
            intro_path = folder / "notes" / "intro.html"
            intro = intro_path.read_text(encoding="utf-8") if intro_path.exists() else None
            tmp = folder / "notes" / "_book.html"
            tmp.write_text(compose(meta, notes, intro), encoding="utf-8")
            try:
                page.goto(tmp.as_uri())
                page.emulate_media(media="print")
                out = folder / f'{meta["code"]}-Book-Summary.pdf'
                footer = (f'<div style="font-size:8px;width:100%;padding:0 12mm;color:#888;display:flex;justify-content:space-between">'
                          f'<span>{html.escape(meta["code"])} &middot; {html.escape(meta["name"])} &middot; Book Summary</span>'
                          f'<span>Page <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>')
                page.pdf(path=str(out), format="A4", print_background=True, display_header_footer=True,
                         header_template="<span></span>", footer_template=footer,
                         margin={"top": "14mm", "bottom": "16mm", "left": "12mm", "right": "12mm"})
                print(f'{meta["code"]:>8}: {len(notes)} chapters -> {out.relative_to(here)} ({out.stat().st_size // 1024} KB)')
            finally:
                tmp.unlink(missing_ok=True)
        browser.close()


if __name__ == "__main__":
    main(set(sys.argv[1:]))
