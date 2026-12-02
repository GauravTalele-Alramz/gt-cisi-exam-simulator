# Prompt: add a CISI exam (questions + Book Summary + PDF) to the simulator

Copy everything below the line into Claude Code, opened in this repository, and fill in the three values at the top.
It reproduces how the TIM, UAEFRR and OPRISK exams were built.

---

**Workbook PDF:** `<full path to the workbook PDF>`
**Exam code:** `<SHORT CODE, e.g. OPRISK>`
**Questions per chapter:** 100 (30 intermediate, 70 hard)

Add this workbook as a new exam in this offline CISI exam simulator. It needs a question bank, a Book Summary and a one-click PDF of the summary. Work through the phases below in order and don't skip the checks.

## 0. Understand the project first
- Read `README.md`, `build.py`, `build_pdfs.py`, `exams/TIM/exam.json`, a sample of `exams/TIM/ch01.json`, one `exams/*/notes/chNN.html`, `css/notes.css`, and how `js/app.js` uses `level`, `section`, `notes` and `summaryPdf`.
- The app has only two levels: `"intermediate"` and `"advanced"`. **"Hard" means `"advanced"`.**
- `build.py` bundles `exams/<CODE>/` into `js/exams.js` (and the PDF into `js/pdf/<CODE>.js`), because a double-clicked page can't load `.json` files.

## 1. Extract and split the workbook (in the scratchpad, never in the repo)
- Copy the PDF into its own empty scratchpad folder, then extract it with `pdftotext -enc UTF-8 -layout`. Use UTF-8, or the text gets mangled.
- Find the chapter boundaries: the `Chapter One` … title pages, and the line "This syllabus area will provide approximately N of the M examination questions".
- Note the "Examination Specification" table near the end, which gives the questions per chapter.
- Write one text file per chapter, from the chapter's title page up to the next one. The last chapter ends at the Glossary.
- Record each chapter's numbered top-level section headings from its contents block.
- Report the chapter list, word counts and weights before going on.

## 2. `exams/<CODE>/exam.json`
- Fields: `code`, `provider`, `name`, `level`, `edition` (edition and workbook version), `totalQuestions`, `passMarkPercent`, `mockMinutes`, `chapters[{chapter, title, examWeight}]`.
- `examWeight` comes from the examination specification, and the weights must add up to `totalQuestions`.
- If the workbook doesn't state the pass mark or exam length, use 70% and a sensible time, and **tell me they are assumptions**.

## 3. Question-bank checker (write it before generating anything)
A script `validate.py <chNN.json> <chapter>` that fails unless all of these hold:
- exactly 100 questions, with ids `CNN-001…CNN-100` in order
- the keys are exactly `id, level, section, question, options, answer, explanation`
- exactly 70 `advanced` and 30 `intermediate`
- 4 distinct options per question; `answer` is in 0–3
- the explanation and section are not empty, and there are no duplicate question texts
- each answer position is used 25 ± 2 times

## 4. Question banks: one sub-agent per chapter, all in parallel
Give every agent this brief, plus its chapter file, its section headings and its output path:
- **Format:** `{"chapter": N, "questions": [{"id","level","section","question","options","answer","explanation"}]}`. `section` is a top-level section heading exactly as written in the contents block. If a chapter has only one top-level section, use its `1.1`, `1.2`… headings instead. Order questions by section and spread them roughly in proportion to content. Mix the levels within each section.
- **Source only:** every fact must come from the chapter text. Never invent numbers, dates, Article numbers or thresholds. Skip garbled or self-contradictory passages and report them.
- **Intermediate:** recall of a single fact.
- **Advanced:** exam-style questions: short applied scenarios, "Which of the following… I/II/III/IV" combinations (statements in the question separated by `\n`), EXCEPT/NOT questions (in capitals), close numbers or thresholds, and similar concepts told apart. Distractors must be tempting, using numbers and terms from elsewhere in the chapter.
- **No giveaways:** the correct option must not tend to be the longest. Keep it the longest in at most ~35% of the questions that aren't I/II/III/IV. Don't use "All/None of the above". Don't copy the workbook's end-of-chapter questions word for word.
- **Explanation:** 1–2 sentences on why the answer is right, and where useful why a distractor is wrong. Use British spelling and the workbook's own terms.
- **Method:** write a generator script in the scratchpad that lists the correct option first and then places it with a seeded, balanced shuffle. Run the checker until it passes. Then review every answer against the source and fix any question that has two defensible answers. Touch only its own `chNN.json` and don't run `build.py`.
- **Report:** the checker output, section split, % where the longest option is correct, and passages skipped or uncertain.

## 5. Book Summary: sub-agents covering 1–2 chapters each (a heavy chapter gets its own agent)
Each agent writes `exams/<CODE>/notes/chNN.html`, a plain HTML fragment with no `<html>`, `<script>`, `<style>` or `style=""`. The app adds the "Chapter N · Title" heading itself. The fragment uses only the classes listed at the top of `css/notes.css` plus Bootstrap table classes, so that dark mode and print work. Required order:
1. `div.numgrid` showing the 6–10 most-tested numbers (`<div class="n"><b>value</b><span>label</span></div>`).
2. One `section.ns` per numbered workbook section, each with an `<h3>N. Title</h3>`, `ul.hy` bullets (key facts in `<b>`, numbers in `span.kn`) and comparison tables where they help.
3. At least 4 memory tricks: `div.mnemonic` > `div.mn-word` + `<p>`. Use acronyms, number-pegs, rhymes or contrasts, each mapping exactly onto facts in the text.
4. At least 3 diagrams in `figure.dg` with a `figcaption`, built from `div.flow` (steps), `div.tiers` (hierarchy), `div.tree` (org chart), `div.compare` (side-by-side) or `ol.timeline`, or an inline SVG using only the `.s-box .s-box2 .s-accent .s-line .s-text(.inv)` classes. The viewBox should be at most 720 wide, text at least 12px, and ids prefixed with the chapter number.
5. At least 3 `div.trap` boxes for classic confusions.
6. `section.ns` "Last-minute checklist" with 8–12 one-line facts.

Target length is about 1,200–2,200 words per chapter (more for heavy chapters). Everything must come from the source. Each file must pass an HTML parser check and a grep for `<script`, `<style` and `style="`.

## 6. Checks
- **Questions:** run the checker on every chapter. Across the exam, check for no duplicate questions and the % of questions where the longest option is correct. Spot-check one random advanced question per chapter against the source text with grep.
- **Diagrams:** use Playwright with the installed Chrome to render each notes fragment with the app's CSS. Flag SVG text that falls outside the viewBox or partly overlaps a shape. Skip rotated text, and note that big rings and ellipses give false alarms. Screenshot every flagged diagram and fix only real overlaps.
- **App:** screenshot the Book Summary in dark mode, light mode and at phone width (390px). `document.documentElement.scrollWidth` must equal the viewport width, with no page errors.

## 7. Build and verify
- `python build_pdfs.py <CODE>`: this makes `exams/<CODE>/<CODE>-Book-Summary.pdf` with a cover, contents, one chapter per page, colour diagrams and page numbers.
- Then run `python build.py`.
- **Smoke test (Playwright, from `file:///…/index.html`):**
  - open the exam card and start the mock; the number of questions must match `totalQuestions`
  - start a chapter practice and answer once; the feedback must show
  - in the Book Summary tab, **Download all summaries (PDF)** must produce a file starting with `%PDF-`
- Update the `README.md` exams table and features. Don't commit unless I ask.

## 8. Final report
- question counts and checker results
- PDF page counts
- the assumptions I need to confirm (pass mark, timer)
- workbook passages that were skipped or contradictory
- the list of files created or changed
