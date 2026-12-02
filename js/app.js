/* CISI Exam Simulator – multiple exams
   Data: window.CISI_EXAMS (built from exams/<CODE>/*.json by build.py) */
(function () {
  "use strict";

  const EXAMS = window.CISI_EXAMS || [];
  const LETTERS = ["A", "B", "C", "D"];
  const LEGACY_KEYS = { TIM: "cisiTim.ed13.v1" };   // progress saved before multi-exam support

  // current exam (set by selectExam)
  let META = { chapters: [] }, BANK = {}, NOTES = {}, SUMMARY_PDF = null, ALL = [], BY_ID = {}, STORE_KEY = null, store = null;

  // ---------- helpers ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
  const chapterTitle = (n) => (META.chapters.find((c) => c.chapter === n) || {}).title || "";
  const isRoman = (q) => /\n\s*I+V?\.\s/.test(q.question) || q.options.some((o) => /^(I|II|III|IV)(,| and| only|\s*&)/.test(o));

  // ---------- persistence (per-viewer, per-exam, optional) ----------
  const storeKey = (code) => "cisiSim.exam." + code;
  function loadStore(code) {
    const empty = { q: {}, bestMock: null, passMark: null };
    try {
      let raw = localStorage.getItem(storeKey(code));
      if (!raw && LEGACY_KEYS[code]) raw = localStorage.getItem(LEGACY_KEYS[code]);
      return JSON.parse(raw) || empty;
    } catch (e) { return empty; }
  }
  function saveStore() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* storage unavailable: progress is just not kept */ } }
  function record(id, correct) {
    const s = store.q[id] || { a: 0, c: 0, last: null };
    s.a++; if (correct) s.c++; s.last = !!correct;
    store.q[id] = s;
  }
  const passMark = () => store.passMark || META.passMarkPercent || 70;

  // ---------- exam selection ----------
  function selectExam(code) {
    const ex = EXAMS.find((e) => e.meta.code === code);
    if (!ex) return false;
    META = ex.meta; BANK = ex.bank; NOTES = ex.notes || {}; SUMMARY_PDF = ex.summaryPdf || null; notesCh = null; ALL = []; BY_ID = {};
    Object.keys(BANK).forEach((k) => BANK[k].forEach((q) => { const it = { chapter: +k, q }; ALL.push(it); BY_ID[q.id] = it; }));
    STORE_KEY = storeKey(code);
    store = loadStore(code);
    $("examSwitch").value = code;
    try { localStorage.setItem("cisiSim.lastExam", code); } catch (e) { /* ignore */ }
    return true;
  }
  const examLabel = (m) => `${m.provider || "CISI"} · ${m.level || ""}${m.edition ? " · " + m.edition : ""}`;

  // ---------- views ----------
  function show(view) {
    if (view !== "viewQuiz") stopTimer();          // leaving a mock stops its clock
    ["viewLibrary", "viewHome", "viewQuiz", "viewResults", "viewNotes"].forEach((v) => $(v).classList.toggle("d-none", v !== view));
    // breadcrumb: My exams > EXAM > (Practice / Mock / Results)
    $("crumbs").classList.toggle("d-none", view === "viewLibrary");
    if (view !== "viewLibrary") {
      const sub = view === "viewQuiz" ? (S && S.mode === "mock" ? "Mock Exam" : "Practice") : view === "viewResults" ? "Results" : view === "viewNotes" ? "Book Summary" : "";
      const name = `${esc(META.code)} · ${esc(META.name)}`;
      $("crumbExam").innerHTML = sub ? `<a href="#" id="crumbExamLink">${name}</a>` : name;
      $("crumbExam").classList.toggle("active", !sub);
      $("crumbView").textContent = sub;
      $("crumbView").classList.toggle("d-none", !sub);
      const l = $("crumbExamLink");
      if (l) l.addEventListener("click", (e) => { e.preventDefault(); leave(renderHome); });
    }
    window.scrollTo(0, 0);
  }

  // leaving a running session asks first; anywhere else just goes
  function leave(fn) {
    if (!$("viewQuiz").classList.contains("d-none") && S && !S.submitted) {
      confirmBox("Exit session", S.mode === "mock" ? "Exit this mock? It won't be scored." : "Exit practice? Answers you've already given are saved.", "Exit", fn);
    } else fn();
  }

  // ---------- LIBRARY ----------
  function renderLibrary() {
    document.body.classList.remove("mode-mock");
    const grid = $("examGrid");
    grid.innerHTML = "";
    EXAMS.forEach((ex) => {
      const m = ex.meta;
      const st = loadStore(m.code);
      const total = Object.values(ex.bank).reduce((n, qs) => n + qs.length, 0);
      const ids = new Set(); Object.values(ex.bank).forEach((qs) => qs.forEach((q) => ids.add(q.id)));
      const att = Object.keys(st.q).filter((id) => ids.has(id));
      const corr = att.filter((id) => st.q[id].last).length;
      const col = document.createElement("div");
      col.className = "col-md-6 col-xl-4";
      col.innerHTML = `
        <div class="card exam-card h-100 shadow-sm" role="button" tabindex="0" data-exam="${esc(m.code)}">
          <div class="card-body d-flex flex-column">
            <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
              <span class="exam-code">${esc(m.code)}</span>
              <span class="small text-secondary text-end">${esc(examLabel(m))}</span>
            </div>
            <h2 class="h5 mb-3">${esc(m.name)}</h2>
            <div class="row g-2 text-center small mb-3">
              <div class="col-4"><div class="stat-num">${m.chapters.length}</div><div class="text-secondary">chapters</div></div>
              <div class="col-4"><div class="stat-num">${total}</div><div class="text-secondary">questions</div></div>
              <div class="col-4"><div class="stat-num">${m.totalQuestions || "–"}</div><div class="text-secondary">in exam</div></div>
            </div>
            <div class="progress mb-1" style="height:6px" title="Attempted"><div class="progress-bar" style="width:${pct(att.length, total)}%"></div></div>
            <div class="small d-flex justify-content-between mb-3">
              <span>Attempted ${att.length}/${total}</span>
              <span>${att.length ? `Accuracy ${pct(corr, att.length)}%` : ""}${st.bestMock != null ? ` · Best mock ${st.bestMock}%` : ""}</span>
            </div>
            <span class="btn btn-primary mt-auto">Open exam</span>
          </div>
        </div>`;
      grid.appendChild(col);
    });
    const add = document.createElement("div");
    add.className = "col-md-6 col-xl-4";
    add.innerHTML = `<button class="card add-card h-100 w-100" id="btnAddExam" type="button">
        <div class="card-body d-flex flex-column align-items-center justify-content-center text-center">
          <div class="add-plus">+</div>
          <div class="fw-semibold">Add another exam</div>
          <div class="small text-secondary">How to add a new workbook</div>
        </div></button>`;
    grid.appendChild(add);
    grid.querySelectorAll(".exam-card").forEach((el) => {
      const open = () => { if (selectExam(el.dataset.exam)) renderHome(); };
      el.addEventListener("click", open);
      el.addEventListener("keydown", (e) => { if (e.key === "Enter") open(); });
    });
    $("btnAddExam").addEventListener("click", () => bootstrap.Modal.getOrCreateInstance($("addExamModal")).show());
    show("viewLibrary");
  }

  // ---------- HOME ----------
  function renderHome() {
    document.body.classList.remove("mode-mock");
    $("examKicker").textContent = `${META.code} · ${examLabel(META)}`;
    $("examTitle").textContent = META.name;
    const totalQ = META.chapters.reduce((n, c) => n + (c.examWeight || 0), 0);
    $("btnMock").textContent = `Start ${totalQ}-question Mock (${mockMinutes()} min)`;
    $("mockDesc").textContent = `A ${totalQ}-question paper drawn at random from the bank and weighted by chapter, as the workbook states (` +
      META.chapters.map((c) => `Ch${c.chapter} ${c.examWeight}`).join(" · ") + `). You have ${mockMinutes()} minutes; the paper is submitted automatically when time runs out. You only see answers after you submit, as in the real exam.`;
    const grid = $("chapterGrid");
    grid.innerHTML = "";
    META.chapters.forEach((c) => {
      const qs = BANK[String(c.chapter)] || [];
      const att = qs.filter((q) => store.q[q.id]).length;
      const corr = qs.filter((q) => store.q[q.id] && store.q[q.id].last).length;
      const wrong = qs.filter((q) => store.q[q.id] && store.q[q.id].last === false).length;
      const col = document.createElement("div");
      col.className = "col-md-6 col-xl-4";
      col.innerHTML = `
        <div class="card chapter-card h-100 shadow-sm">
          <div class="card-body d-flex flex-column">
            <div class="ch-num">Chapter ${c.chapter} · ~${c.examWeight} of ${META.totalQuestions || totalQ} exam questions</div>
            <h3 class="h6 mt-1 mb-2">${esc(c.title)}</h3>
            <div class="small text-secondary mb-2">${qs.length} questions · ${qs.filter((q) => q.level === "intermediate").length} intermediate / ${qs.filter((q) => q.level === "advanced").length} advanced</div>
            <div class="progress mb-1" title="Attempted"><div class="progress-bar" style="width:${pct(att, qs.length)}%"></div></div>
            <div class="small d-flex justify-content-between mb-3">
              <span>Attempted ${att}/${qs.length}</span>
              <span>${att ? `Correct ${pct(corr, att)}%` : ""}${wrong ? ` · <span class="text-danger">${wrong} wrong</span>` : ""}</span>
            </div>
            <div class="d-flex gap-2 mt-auto">
              <button class="btn btn-outline-primary btn-sm flex-fill" ${qs.length ? "" : "disabled"} data-ch="${c.chapter}">${qs.length ? "Practise this chapter" : "Question bank missing"}</button>
              ${NOTES[String(c.chapter)] ? `<button class="btn btn-outline-secondary btn-sm" data-notes="${c.chapter}">Summary</button>` : ""}
            </div>
          </div>
        </div>`;
      grid.appendChild(col);
    });
    grid.querySelectorAll("button[data-ch]").forEach((b) => b.addEventListener("click", () => openPracticeModal(+b.dataset.ch)));
    grid.querySelectorAll("button[data-notes]").forEach((b) => b.addEventListener("click", () => renderNotes(+b.dataset.notes)));

    const ids = Object.keys(store.q).filter((id) => BY_ID[id]);
    const att = ids.length;
    const corr = ids.filter((id) => store.q[id].last).length;
    $("statAttempted").textContent = `${att} / ${ALL.length}`;
    $("statAccuracy").textContent = att ? pct(corr, att) + "%" : "–";
    $("statWrong").textContent = ids.filter((id) => store.q[id].last === false).length;
    $("statBestMock").textContent = store.bestMock != null ? store.bestMock + "%" : "–";
    $("passMark").value = passMark();
    show("viewHome");
  }

  // ---------- study notes ----------
  // Notes are trusted HTML fragments written into exams/<CODE>/notes/chNN.html and bundled by build.py.
  let notesCh = null;
  function renderNotes(ch) {
    const pdf = $("btnNotesPdf");
    pdf.classList.toggle("d-none", !SUMMARY_PDF);
    if (SUMMARY_PDF) pdf.href = SUMMARY_PDF.pdf;
    const chs = META.chapters.map((c) => c.chapter).filter((n) => NOTES[String(n)]);
    if (!chs.length) {
      $("notesKicker").textContent = `${META.code} · ${examLabel(META)}`;
      $("notesTitle").textContent = META.name;
      $("notesTabs").innerHTML = "";
      $("notesBody").innerHTML = '<p class="text-secondary mb-0">No book summary has been added for this exam yet.</p>';
      ["btnNotesPrev", "btnNotesNext", "btnNotesPractice"].forEach((b) => { $(b).disabled = true; });
      show("viewNotes");
      return;
    }
    notesCh = chs.includes(ch) ? ch : (chs.includes(notesCh) ? notesCh : chs[0]);
    $("notesKicker").textContent = `${META.code} · ${examLabel(META)}`;
    $("notesTitle").textContent = META.name;
    $("notesTabs").innerHTML = chs.map((n) => `<li class="nav-item"><a href="#" class="nav-link${n === notesCh ? " active" : ""}" data-n="${n}" title="${esc(chapterTitle(n))}">Ch ${n}</a></li>`).join("");
    $("notesBody").dataset.ch = notesCh;
    $("notesTabs").querySelectorAll("a[data-n]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); renderNotes(+a.dataset.n); }));
    $("notesBody").innerHTML = `<h2 class="notes-ch-title">Chapter ${notesCh} · ${esc(chapterTitle(notesCh))}</h2>` + NOTES[String(notesCh)];
    const i = chs.indexOf(notesCh);
    $("btnNotesPrev").disabled = i === 0;
    $("btnNotesNext").disabled = i === chs.length - 1;
    $("btnNotesPrev").onclick = () => renderNotes(chs[i - 1]);
    $("btnNotesNext").onclick = () => renderNotes(chs[i + 1]);
    $("btnNotesPractice").disabled = !(BANK[String(notesCh)] || []).length;
    show("viewNotes");
  }
  $("btnNotesPractice").addEventListener("click", () => openPracticeModal(notesCh));
  $("btnNotesPrint").addEventListener("click", () => window.print());
  // one-click download of the whole Book Summary PDF; works from a double-clicked (file://) page
  function saveSummaryPdf(code, info) {
    const b64 = window.CISI_PDF && window.CISI_PDF[code];
    if (!b64) { window.open(info.pdf, "_blank"); return; }        // fallback: open the PDF itself
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url; a.download = info.file; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  $("btnNotesPdf").addEventListener("click", (e) => {
    if (!SUMMARY_PDF) return;
    e.preventDefault();
    const code = META.code, info = SUMMARY_PDF, btn = $("btnNotesPdf");
    if (window.CISI_PDF && window.CISI_PDF[code]) { saveSummaryPdf(code, info); return; }
    const label = btn.textContent;
    btn.textContent = "Preparing PDF…"; btn.classList.add("disabled");
    const s = document.createElement("script");
    s.src = info.js;
    s.onload = s.onerror = () => { btn.textContent = label; btn.classList.remove("disabled"); saveSummaryPdf(code, info); };
    document.body.appendChild(s);
  });
  // exam page tabs: Practice & Mock | Book Summary
  document.querySelectorAll(".exam-tabs a[data-tab]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    if (a.dataset.tab === "summary") renderNotes(notesCh); else renderHome();
  }));

  // ---------- practice modal ----------
  let pmChapter = null;
  const practiceModal = new bootstrap.Modal($("practiceModal"));
  function openPracticeModal(ch) {
    pmChapter = ch;
    $("pmTitle").textContent = `Chapter ${ch}: ${chapterTitle(ch)}`;
    $("pmEmpty").classList.add("d-none");
    const qs = BANK[String(ch)] || [];
    $("pmAllOpt").textContent = `All ${qs.length} questions`;
    $("pmIntOpt").textContent = `Intermediate only (${qs.filter((q) => q.level === "intermediate").length})`;
    $("pmAdvOpt").textContent = `Advanced only (${qs.filter((q) => q.level === "advanced").length})`;
    practiceModal.show();
  }
  $("pmStart").addEventListener("click", () => {
    let qs = (BANK[String(pmChapter)] || []).map((q) => BY_ID[q.id]);
    const lvl = $("pmLevel").value;
    if (lvl !== "all") qs = qs.filter((it) => it.q.level === lvl);
    const set = $("pmSet").value;
    if (set === "unseen") qs = qs.filter((it) => !store.q[it.q.id]);
    if (set === "wrong") qs = qs.filter((it) => store.q[it.q.id] && store.q[it.q.id].last === false);
    if ($("pmShuffle").checked || set === "r25" || set === "r50") qs = shuffle(qs);
    if (set === "r25") qs = qs.slice(0, 25);
    if (set === "r50") qs = qs.slice(0, 50);
    if (!qs.length) { $("pmEmpty").classList.remove("d-none"); return; }
    practiceModal.hide();
    startSession("practice", qs, `Ch ${pmChapter} Practice`);
  });

  // ---------- confirm modal ----------
  const confirmModal = new bootstrap.Modal($("confirmModal"));
  let confirmCb = null;
  function confirmBox(title, html, okText, cb) {
    $("cmTitle").textContent = title; $("cmBody").innerHTML = html; $("cmOk").textContent = okText || "OK";
    confirmCb = cb; confirmModal.show();
  }
  $("cmOk").addEventListener("click", () => { confirmModal.hide(); const cb = confirmCb; confirmCb = null; if (cb) cb(); });

  // ---------- MOCK TIMER ----------
  const mockMinutes = () => META.mockMinutes || 30;
  let timerId = null;
  const fmtTime = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }
  function tick() {
    if (!S || S.mode !== "mock" || S.submitted) { stopTimer(); return; }
    const left = S.endsAt - Date.now();
    const el = $("cntTimer");
    el.textContent = fmtTime(left);
    el.className = "val timer " + (left <= 60000 ? "timer-crit" : left <= 5 * 60000 ? "timer-warn" : "");
    if (left <= 0) {
      stopTimer();
      S.timeUp = true;
      confirmCb = null; confirmModal.hide();      // close any open "submit?" / "exit?" box
      finish();
    }
  }
  function startTimer() {
    stopTimer();
    S.startedAt = Date.now();
    S.endsAt = S.startedAt + mockMinutes() * 60000;
    tick();
    timerId = setInterval(tick, 250);
  }

  // ---------- SESSION ----------
  let S = null;
  function startSession(mode, items, label) {
    stopTimer();
    S = {
      mode, label, idx: 0, submitted: false, timeUp: false, startedAt: Date.now(), endsAt: null,
      items: items.map((it) => ({
        ...it,
        // shuffle option order, except Roman-numeral questions whose options read in a logical order
        order: isRoman(it.q) ? [0, 1, 2, 3] : shuffle([0, 1, 2, 3]),
        sel: null, flag: false, struck: [],
      })),
    };
    document.body.classList.toggle("mode-mock", mode === "mock");
    $("modeBadge").textContent = mode === "mock" ? "Mock Exam" : label;
    $("modeBadge").className = "badge fs-6 " + (mode === "mock" ? "text-bg-primary" : "text-bg-dark");
    $("btnSubmit").textContent = mode === "mock" ? "Submit exam" : "Finish & see results";
    renderQuestion();
    show("viewQuiz");
    if (mode === "mock") startTimer();
  }

  function startMock() {
    const advOnly = $("mockAdvancedOnly").checked;
    let paper = [];
    META.chapters.forEach((c) => {
      let pool = (BANK[String(c.chapter)] || []).map((q) => BY_ID[q.id]);
      if (advOnly) pool = pool.filter((it) => it.q.level === "advanced");
      const pick = shuffle(pool).slice(0, c.examWeight);
      paper = paper.concat(pick);
    });
    if (!paper.length) return;
    startSession("mock", shuffle(paper), "Mock Exam");
  }

  const correctDisplayIdx = (item) => item.order.indexOf(item.q.answer);
  const isCorrect = (item) => item.sel !== null && item.order[item.sel] === item.q.answer;

  function renderQuestion() {
    const it = S.items[S.idx];
    const q = it.q;
    const reveal = S.mode === "practice" && it.sel !== null;

    $("qChapter").textContent = `Chapter ${it.chapter} · ${q.section || chapterTitle(it.chapter)}`;
    $("qLevel").textContent = q.level === "advanced" ? "Advanced" : "Intermediate";
    $("qLevel").className = "badge " + (q.level === "advanced" ? "text-bg-danger" : "text-bg-info");
    $("qId").textContent = q.id;
    $("qText").textContent = q.question;

    const box = $("qOptions");
    box.innerHTML = "";
    it.order.forEach((orig, k) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "list-group-item list-group-item-action text-start";
      el.innerHTML = `<span class="opt-letter">${LETTERS[k]}</span><span>${esc(q.options[orig])}</span>`;
      if (it.sel === k) el.classList.add("selected");
      if (it.struck.includes(k)) el.classList.add("struck");
      el.title = "Right-click to strike out / restore this option";
      if (reveal) {
        el.classList.add("locked");
        if (orig === q.answer) el.classList.add("correct");
        else if (it.sel === k) el.classList.add("wrong");
      }
      el.addEventListener("click", () => choose(k));
      el.addEventListener("contextmenu", (e) => { e.preventDefault(); toggleStrike(k); });
      box.appendChild(el);
    });

    // feedback (practice mode only, shown immediately after answering)
    const fb = $("feedback");
    if (reveal) {
      const ok = isCorrect(it);
      const ck = correctDisplayIdx(it);
      fb.className = "feedback mt-4 " + (ok ? "ok" : "bad");
      $("fbTitle").textContent = ok ? "✔ Correct" : "✘ Incorrect";
      $("fbAnswer").innerHTML = `Correct answer: <strong>${LETTERS[ck]}. ${esc(q.options[q.answer])}</strong>` +
        (ok ? "" : `<br><span class="text-danger">Your answer: ${LETTERS[it.sel]}. ${esc(q.options[it.order[it.sel]])}</span>`);
      $("fbExplain").textContent = q.explanation;
      $("fbRef").textContent = `Workbook reference: Chapter ${it.chapter}, ${q.section}`;
    } else {
      fb.className = "feedback mt-4 d-none";
    }

    $("btnPrev").disabled = S.idx === 0;
    $("btnNext").classList.toggle("d-none", S.idx === S.items.length - 1);
    $("btnFlag").textContent = it.flag ? "Unflag" : "Flag for review";
    $("btnFlag").classList.toggle("active", it.flag);
    updateCounters();
    renderPalette();
  }

  // right-click: strike out an option you've ruled out (click again to restore)
  function toggleStrike(k) {
    const it = S.items[S.idx];
    const i = it.struck.indexOf(k);
    if (i >= 0) it.struck.splice(i, 1); else it.struck.push(k);
    renderQuestion();
  }

  function choose(k) {
    const it = S.items[S.idx];
    if (S.mode === "practice" && it.sel !== null) return;   // locked once answered
    it.struck = it.struck.filter((x) => x !== k);            // choosing an option un-strikes it
    if (S.mode === "practice") {
      if (it.sel !== null) return;          // locked once answered
      it.sel = k;
      record(it.q.id, isCorrect(it));
      saveStore();
    } else {
      it.sel = it.sel === k ? null : k;     // mock: change or clear the answer freely
    }
    renderQuestion();
  }

  function updateCounters() {
    const n = S.items.length;
    const answered = S.items.filter((i) => i.sel !== null).length;
    const correct = S.items.filter(isCorrect).length;
    $("cntQ").textContent = `${S.idx + 1} / ${n}`;
    $("cntAnswered").textContent = answered;
    $("cntUnanswered").textContent = n - answered;
    $("cntCorrect").textContent = correct;
    $("cntWrong").textContent = answered - correct;
    const sc = pct(correct, answered);
    $("cntScore").textContent = answered ? `${sc}%` : "–";
    $("cntScore").className = "val " + (!answered ? "" : sc >= passMark() ? "text-success" : "text-danger");
    $("cntFlagged").textContent = S.items.filter((i) => i.flag).length;
    $("progressBar").style.width = pct(answered, n) + "%";
  }

  function renderPalette() {
    const p = $("palette");
    p.innerHTML = "";
    S.items.forEach((it, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = i + 1;
      if (it.sel !== null) b.classList.add(S.mode === "practice" ? (isCorrect(it) ? "ok" : "bad") : "ans");
      if (it.flag) b.classList.add("flag");
      if (i === S.idx) b.classList.add("cur");
      b.addEventListener("click", () => { S.idx = i; renderQuestion(); });
      p.appendChild(b);
    });
  }

  function go(d) {
    const n = S.idx + d;
    if (n >= 0 && n < S.items.length) { S.idx = n; renderQuestion(); }
  }

  function submit() {
    const n = S.items.length;
    const unanswered = S.items.filter((i) => i.sel === null).length;
    const flagged = S.items.filter((i) => i.flag).length;
    const msg = S.mode === "mock"
      ? `You have <strong>${unanswered}</strong> unanswered and <strong>${flagged}</strong> flagged question(s) out of ${n}.<br>Unanswered questions count as wrong. Submit now?`
      : `You have answered ${n - unanswered} of ${n} questions. Finish and see your results?`;
    confirmBox(S.mode === "mock" ? "Submit exam" : "Finish practice", msg, S.mode === "mock" ? "Submit" : "Finish", finish);
  }

  // ---------- RESULTS ----------
  let lastResults = null;
  function finish() {
    if (S.submitted) return;
    S.submitted = true;
    stopTimer();
    const usedMs = Date.now() - S.startedAt;
    if (S.mode === "mock") {
      S.items.forEach((it) => record(it.q.id, isCorrect(it)));
    }
    const n = S.items.length;
    const correct = S.items.filter(isCorrect).length;
    const score = pct(correct, n);
    if (S.mode === "mock" && (store.bestMock == null || score > store.bestMock)) store.bestMock = score;
    saveStore();
    lastResults = S;

    $("resScore").textContent = score + "%";
    const pass = score >= passMark();
    $("resVerdict").innerHTML = pass ? '<span class="text-success">PASS</span>' : '<span class="text-danger">FAIL</span>';
    $("resDetail").innerHTML = `${correct} of ${n} correct · pass mark ${passMark()}%` +
      (S.mode === "mock" ? `<br>Time used: ${fmtTime(Math.min(usedMs, mockMinutes() * 60000))} of ${mockMinutes()}:00` +
        (S.timeUp ? '<br><span class="text-danger fw-semibold">Time up: paper submitted automatically</span>' : "") : "");

    const byCh = {};
    S.items.forEach((it) => { const b = (byCh[it.chapter] = byCh[it.chapter] || { n: 0, c: 0 }); b.n++; if (isCorrect(it)) b.c++; });
    $("resTable").innerHTML = Object.keys(byCh).sort((a, b) => a - b).map((ch) => {
      const b = byCh[ch]; const p = pct(b.c, b.n);
      return `<tr><td class="small">Ch ${ch} · ${esc(chapterTitle(+ch))}</td><td class="text-end">${b.c}/${b.n}</td><td class="text-end">${p}%</td>
        <td><div class="progress" style="height:8px"><div class="progress-bar ${p >= passMark() ? "bg-success" : "bg-danger"}" style="width:${p}%"></div></div></td></tr>`;
    }).join("");

    const lv = (l) => { const xs = S.items.filter((i) => i.q.level === l); return xs.length ? `${l[0].toUpperCase() + l.slice(1)}: ${xs.filter(isCorrect).length}/${xs.length} (${pct(xs.filter(isCorrect).length, xs.length)}%)` : ""; };
    $("resLevels").textContent = [lv("intermediate"), lv("advanced")].filter(Boolean).join("  ·  ");

    $("btnRetryWrong").disabled = correct === n;
    $("revAll").checked = true;
    renderReview("all");
    show("viewResults");
  }

  function renderReview(filter) {
    const items = lastResults.items.map((it, i) => ({ it, i })).filter(({ it }) => filter === "all" || !isCorrect(it));
    $("review").innerHTML = items.length ? items.map(({ it, i }) => {
      const ok = isCorrect(it);
      const opts = it.order.map((orig, k) => {
        const cls = orig === it.q.answer ? "correct" : it.sel === k ? "wrong" : "";
        return `<div class="opt ${cls}">${LETTERS[k]}. ${esc(it.q.options[orig])}${orig === it.q.answer ? " ✔" : ""}${it.sel === k && !ok ? " (your answer)" : ""}</div>`;
      }).join("");
      return `<div class="card review-item ${ok ? "ok" : "bad"} shadow-sm mb-2"><div class="card-body">
        <div class="small text-secondary mb-1">Q${i + 1} · ${esc(it.q.id)} · Chapter ${it.chapter} · ${esc(it.q.section)} · ${it.q.level}${it.sel === null ? ' · <span class="text-danger">not answered</span>' : ""}</div>
        <div class="q fw-semibold mb-2">${esc(it.q.question)}</div>${opts}
        <div class="small mt-2"><strong>Why:</strong> ${esc(it.q.explanation)}</div></div></div>`;
    }).join("") : '<div class="text-secondary">Nothing to show. Every answer was correct.</div>';
  }

  // ---------- events ----------
  $("btnMock").addEventListener("click", startMock);
  $("btnPrev").addEventListener("click", () => go(-1));
  $("btnNext").addEventListener("click", () => go(1));
  $("btnSubmit").addEventListener("click", submit);
  $("btnFlag").addEventListener("click", () => { const it = S.items[S.idx]; it.flag = !it.flag; renderQuestion(); });
  $("btnTogglePalette").addEventListener("click", () => $("paletteCol").classList.toggle("collapsed-sm"));
  $("btnQuit").addEventListener("click", () => leave(renderHome));
  $("navHome").addEventListener("click", (e) => { e.preventDefault(); leave(renderLibrary); });
  $("crumbLibrary").addEventListener("click", (e) => { e.preventDefault(); leave(renderLibrary); });
  // header exam switcher
  $("examSwitch").innerHTML = EXAMS.map((e) => `<option value="${esc(e.meta.code)}">${esc(e.meta.code)} · ${esc(e.meta.name)}</option>`).join("");
  $("examSwitch").addEventListener("change", (e) => {
    const target = e.target.value, prev = META.code;
    e.target.value = prev || target;          // only switch once confirmed
    leave(() => { if (selectExam(target)) renderHome(); });
  });
  $("btnHome2").addEventListener("click", renderHome);
  $("btnRetryWrong").addEventListener("click", () => {
    const wrong = lastResults.items.filter((it) => !isCorrect(it)).map((it) => BY_ID[it.q.id]);
    if (wrong.length) startSession("practice", shuffle(wrong), "Retry wrong");
  });
  $("btnAllWrong").addEventListener("click", () => {
    const wrong = Object.keys(store.q).filter((id) => BY_ID[id] && store.q[id].last === false).map((id) => BY_ID[id]);
    if (!wrong.length) { confirmBox("Nothing to review", "You have no questions marked wrong yet.", "OK", null); return; }
    startSession("practice", shuffle(wrong), "All wrong answers");
  });
  $("btnReset").addEventListener("click", () => confirmBox("Reset progress", "This clears all saved attempts and your best mock score. Continue?", "Reset", () => { store = { q: {}, bestMock: null, passMark: store.passMark }; saveStore(); renderHome(); }));
  $("passMark").addEventListener("change", (e) => { const v = Math.min(100, Math.max(1, +e.target.value || 70)); store.passMark = v; saveStore(); e.target.value = v; });
  document.querySelectorAll('input[name="revFilter"]').forEach((r) => r.addEventListener("change", () => renderReview(r.value)));

  document.addEventListener("keydown", (e) => {
    if ($("viewQuiz").classList.contains("d-none") || document.querySelector(".modal.show")) return;
    if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
    const k = e.key.toUpperCase();
    const map = { A: 0, B: 1, C: 2, D: 3, 1: 0, 2: 1, 3: 2, 4: 3 };
    if (k in map) { choose(map[k]); e.preventDefault(); }
    else if (e.key === "ArrowRight") go(1);
    else if (e.key === "ArrowLeft") go(-1);
  });

  // ---------- theme switch ----------
  function applyTheme(t) {
    document.documentElement.setAttribute("data-bs-theme", t);
    $("themeSwitch").checked = t === "dark";
  }
  applyTheme(document.documentElement.getAttribute("data-bs-theme") || "light");
  $("themeSwitch").addEventListener("change", (e) => {
    const t = e.target.checked ? "dark" : "light";
    applyTheme(t);
    try { localStorage.setItem("cisiTim.theme", t); } catch (err) { /* not saved; still applies this session */ }
  });

  // start on the exam library; the switcher remembers the last exam used
  let last = null;
  try { last = localStorage.getItem("cisiSim.lastExam"); } catch (e) { /* ignore */ }
  if (EXAMS.length) selectExam(EXAMS.some((e) => e.meta.code === last) ? last : EXAMS[0].meta.code);
  renderLibrary();
})();
