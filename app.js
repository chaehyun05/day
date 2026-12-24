(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ROWS = 18;
  const HOURS = [6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,0,1,2,3,4,5];
  const DOW = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
  const DOW_KO = ['일','월','화','수','목','금','토'];
  const COLORS = ['#f6c8b8','#bcd8f0','#c9e4c5','#f3e1a6','#d9c9ef','#f5c6dc','#bfe3e0','#f2d0a9','#d6d6d6','#c7d3b0','#f0b9a0','#a9cbe8'];
  const STATES = ['', 'doing', 'done', 'later'];
  const MARK = { '': '', doing: '/', done: '✔', later: '>' };
  const FONTS = {
    gaegu: ['개구 (기본)', "'Gaegu', cursive"],
    gamja: ['감자꽃', "'Gamja Flower', cursive"],
    poor: ['푸어스토리', "'Poor Story', cursive"],
    melody: ['하이멜로디', "'Hi Melody', cursive"],
    jua: ['주아 (제일 또렷)', "'Jua', sans-serif"],
    pen: ['나눔펜', "'Nanum Pen Script', cursive"],
  };
  const LS = 'myday-v1', LS_ROOM = 'myday-room', LS_ROOMS = 'myday-rooms';

  let state = load();
  let cur = todayStr();

  // ───────── 저장 ─────────
  function blank() { return { kind: 'myday', v: 2, days: {}, settings: {}, su: 0 }; }
  function fix(d) {
    d.days = d.days || {};
    const s = d.settings = d.settings || {};
    s.colors = s.colors || {}; s.info = s.info || {}; s.dday = s.dday || 'auto'; s.font = s.font || 'gaegu';
    d.su = d.su || 0;
    if (Array.isArray(s.events) && typeof DEFAULT_EVENTS !== 'undefined') {
      s.evSeen = s.evSeen || ['mid', 'koica', 'final', 'jungcheo-reg', 'hanra', 'history', 'jungcheo', 'sqld', 'bigdata', 'jungcheo2', 'linux', 'bigdata2', 'back'];
      for (const ev of s.events) if (/⚠/.test(ev.name)) { ev.name = ev.name.replace(/\s*⚠\s*/g, ' ').trim(); ev.est = true; }
      for (const ev of DEFAULT_EVENTS) if (!s.evSeen.includes(ev.id)) { if (!s.events.some((x) => x.id === ev.id)) s.events.push({ ...ev }); s.evSeen.push(ev.id); }
    }
    for (const x of Object.values(d.days)) { x.tasks = x.tasks || []; x.cells = x.cells || {}; x.total = x.total || ''; }
    return d;
  }
  function load() { try { const d = JSON.parse(localStorage.getItem(LS)); if (d && d.kind === 'myday') return fix(d); } catch {} return fix(blank()); }
  function persist() { try { localStorage.setItem(LS, JSON.stringify(state)); } catch {} cloud.queue(); }
  function touch(s = cur) { day(s, true).u = Date.now(); record(); persist(); }
  function touchSettings() { state.su = Date.now(); record(); persist(); }

  // ───────── 되돌리기 (Ctrl+Z) / 다시 하기 (Ctrl+Shift+Z, Ctrl+Y) ─────────
  const undoStack = [], redoStack = [];
  let stable = JSON.stringify(state), burst = null;
  function record() {                       // 연속 입력은 0.7초 단위로 한 번에 묶어서 저장
    if (!burst) { undoStack.push(stable); if (undoStack.length > 150) undoStack.shift(); redoStack.length = 0; }
    clearTimeout(burst); burst = setTimeout(settle, 700);
  }
  function settle() { clearTimeout(burst); burst = null; stable = JSON.stringify(state); }
  function restore(snap) {
    const before = state, next = fix(JSON.parse(snap)), now = Date.now();
    for (const k of new Set([...Object.keys(before.days), ...Object.keys(next.days)])) {
      const a = before.days[k], b = next.days[k];
      if (JSON.stringify(a) === JSON.stringify(b)) continue;
      next.days[k] = b || { tasks: [], cells: {}, memo: '', q: null, total: '', u: 0 };
      next.days[k].u = now;                 // 다른 기기와 맞출 때 되돌린 쪽이 이기도록
    }
    if (JSON.stringify(before.settings) !== JSON.stringify(next.settings)) next.su = now;
    state = next; stable = JSON.stringify(state);
    try { localStorage.setItem(LS, JSON.stringify(state)); } catch {}
    cloud.queue(); renderAll();
  }
  function undo() {
    if (burst) settle();
    if (!undoStack.length) return toast('더 되돌릴 게 없어');
    redoStack.push(JSON.stringify(state)); restore(undoStack.pop()); toast('↶ 되돌렸어');
  }
  function redo() {
    if (burst) settle();
    if (!redoStack.length) return toast('다시 할 게 없어');
    undoStack.push(JSON.stringify(state)); restore(redoStack.pop()); toast('↷ 다시 했어');
  }
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (!['z', 'y'].includes(k)) return;
    if (!$('win-back').hidden && e.target.closest?.('.win')) return;   // 창 안(명언·계획 수정 등)은 글자 되돌리기 그대로
    e.preventDefault();
    if (k === 'y' || (k === 'z' && e.shiftKey)) redo(); else undo();
  });

  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayStr() { return ymd(new Date()); }
  function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); }
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function day(s = cur, create = false) {
    let d = state.days[s];
    if (!d && create) d = state.days[s] = { tasks: [], cells: {}, memo: '', q: null, total: '', u: 0 };
    return d;
  }
  const DEF_CAT = Object.fromEntries(DEFAULT_EVENTS.map((x) => [x.id, x.cat]));
  const events = () => (state.settings.events || DEFAULT_EVENTS).map((x) => ({ ...x, cat: x.cat || DEF_CAT[x.id] || '내 일정' })).sort((a, b) => a.date.localeCompare(b.date));
  const catSelect = (v) => `<select class="cat">${EVENT_CATS.map((c) => `<option ${c === v ? 'selected' : ''}>${c}</option>`).join('')}</select>`;
  const quotes = () => (state.settings.quotes && state.settings.quotes.length ? state.settings.quotes : DEFAULT_QUOTES);
  function splitQuote(q) { const i = q.lastIndexOf('|'); return i < 0 ? [q.trim(), ''] : [q.slice(0, i).trim(), q.slice(i + 1).trim()]; }
  function colorOf(label) {
    const c = state.settings.colors;
    if (!c[label]) { c[label] = COLORS[Object.keys(c).length % COLORS.length]; state.su = Date.now(); try { localStorage.setItem(LS, JSON.stringify(state)); } catch {} }
    return c[label];
  }
  function applyFont() { document.documentElement.style.setProperty('--hand', (FONTS[state.settings.font] || FONTS.gaegu)[1]); }

  // ───────── 머리 부분 ─────────
  function renderHead() {
    const d = parse(cur);
    $('date-text').innerHTML = `${d.getFullYear()} ${pad(d.getMonth() + 1)} ${pad(d.getDate())}<span class="dow">${DOW[d.getDay()]}</span>`;
    $('go-today').hidden = cur === todayStr();
    $('memo').value = day()?.memo || '';
    renderDday(); renderQuote(); renderTotal();
  }
  function ddayTarget() {
    const base = parse(cur), list = events();
    const auto = list.find((x) => parse(x.date) >= base) || list[list.length - 1];
    const t = state.settings.dday === 'auto' ? auto : list.find((x) => x.id === state.settings.dday) || auto;
    return t;
  }
  function renderDday() {
    const t = ddayTarget();
    if (!t) { $('dday-num').textContent = 'D-?'; $('dday-name').textContent = '+ 일정'; return; }
    const diff = Math.round((parse(t.date) - parse(cur)) / 86400000);
    $('dday-num').textContent = diff === 0 ? 'D-DAY' : diff > 0 ? `D-${diff}` : `D+${-diff}`;
    $('dday-name').textContent = t.name; $('dday-name').classList.toggle('est', !!t.est);
  }
  function openDdayPicker() {
    const list = events(), choice = state.settings.dday, today = parse(cur);
    const target = ddayTarget();
    let opened; try { opened = JSON.parse(localStorage.getItem('myday-ddopen') || 'null'); } catch {}
    const isOpen = (c) => (opened ? opened.includes(c) : target && target.cat === c && parse(target.date) >= today);
    const item = (x) => `<button data-dd="${esc(x.id)}" class="${choice === x.id ? 'on' : ''}"><span class="${x.est ? 'est' : ''}">${esc(x.name)}</span><small>${x.date.slice(2).replace(/-/g, '.')} (${DOW_KO[parse(x.date).getDay()]})</small></button>`;
    const upcoming = list.filter((x) => parse(x.date) >= today), past = list.filter((x) => parse(x.date) < today);
    const groups = EVENT_CATS.map((c) => [c, upcoming.filter((x) => x.cat === c)]).filter(([, xs]) => xs.length);
    openWin('dday', {
      title: '🎯 D-day 일정', small: true,
      html: `<div class="pick-list">
        <button data-dd="auto" class="${choice === 'auto' ? 'on' : ''}"><span>자동 (가장 가까운 일정)</span></button>
        ${groups.map(([c, xs]) => `<details class="fold" data-cat="${esc(c)}" ${isOpen(c) ? 'open' : ''}><summary><span>${CAT_ICON[c] || '📁'} ${esc(c)}</span><small>${xs.length}개 · 가장 가까운 ${xs[0].date.slice(5).replace('-', '/')}</small></summary><div class="fold-body">${xs.map(item).join('')}</div></details>`).join('')}
        ${past.length ? `<details class="fold past" data-cat="__past" ${opened && opened.includes('__past') ? 'open' : ''}><summary><span>🗃️ 지난 일정</span><small>${past.length}개</small></summary><div class="fold-body">${past.reverse().map(item).join('')}</div></details>` : ''}
      </div>
      <div class="btns" style="margin-top:10px"><button class="btn dark" id="dd-add">+ 일정 추가</button><button class="btn" id="dd-cal">📅 달력에서 고치기</button></div>`,
      bind(body) {
        body.querySelectorAll('[data-dd]').forEach((b) => b.addEventListener('click', () => { state.settings.dday = b.dataset.dd; touchSettings(); renderDday(); closeWin(); }));
        body.querySelectorAll('details.fold').forEach((d) => d.addEventListener('toggle', () => {
          const open = [...body.querySelectorAll('details.fold[open]')].map((x) => x.dataset.cat);
          try { localStorage.setItem('myday-ddopen', JSON.stringify(open)); } catch {}
        }));
        $('dd-add').addEventListener('click', () => openAddEvent());
        $('dd-cal').addEventListener('click', () => openCalendar());
      },
    });
  }
  function hashStr(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
  function renderQuote() {
    const q = quotes(), dd = day();
    const i = dd && Number.isInteger(dd.q) && dd.q < q.length ? dd.q : hashStr(cur) % q.length;
    $('quote').dataset.text = splitQuote(q[i])[0];
    fitQuote();
  }
  // 명언 줄 나누기: 쉼표·마침표에서 먼저 줄을 바꾸고, 그래도 길면 그 덩어리만 "위가 짧게" 나누기
  const measureCtx = document.createElement('canvas').getContext('2d');
  function fitQuote() {
    const el = $('quote'), text = el.dataset.text || '';
    const W = Math.max(80, el.parentElement.clientWidth - 8);
    const phone = window.innerWidth < 560;
    const maxFs = phone ? 30 : 40, H = phone ? 112 : 132, LH = 1.3, okFs = phone ? 15 : 20;
    measureCtx.font = `700 100px ${getComputedStyle(el).fontFamily}`;
    const wsp = measureCtx.measureText(' ').width;
    const wd = (line) => line.reduce((t, w) => t + measureCtx.measureText(w).width, 0) + wsp * (line.length - 1);
    const fsOf = (lines) => Math.min(maxFs, (W / Math.max(...lines.map(wd))) * 100 * 0.98, H / (lines.length * LH));
    // 덩어리(절) 나누기
    const words = text.split(/\s+/).filter(Boolean);
    let lines = [], curL = [];
    for (const w of words) { curL.push(w); if (/[.,!?…;:)」』]$/.test(w)) { lines.push(curL); curL = []; } }
    if (curL.length) lines.push(curL);
    while (lines.length > 3) { // 너무 많으면 가장 짧은 이웃끼리 합치기
      let k = 0, best = Infinity;
      for (let i = 0; i < lines.length - 1; i++) { const t = wd(lines[i]) + wd(lines[i + 1]); if (t < best) { best = t; k = i; } }
      lines.splice(k, 2, [...lines[k], ...lines[k + 1]]);
    }
    // 한 덩어리를 위가 짧게 두 줄로
    const split2 = (ln) => {
      let bestS = null;
      for (let i = 1; i < ln.length; i++) {
        const a = wd(ln.slice(0, i)), b = wd(ln.slice(i));
        if (a > b * 1.03) continue;
        const sc = b - a + (a < b * 0.45 ? b : 0);
        if (!bestS || sc < bestS.sc) bestS = { sc, i };
      }
      if (!bestS) { let i = Math.ceil(ln.length / 2); return [ln.slice(0, i), ln.slice(i)]; }
      return [ln.slice(0, bestS.i), ln.slice(bestS.i)];
    };
    let fs = fsOf(lines);
    while (fs < okFs && lines.length < 4) {
      let k = 0; for (let i = 1; i < lines.length; i++) if (wd(lines[i]) > wd(lines[k])) k = i;
      if (lines[k].length < 2) break;
      const next = [...lines.slice(0, k), ...split2(lines[k]), ...lines.slice(k + 1)];
      const f2 = fsOf(next);
      if (f2 <= fs) break;
      lines = next; fs = f2;
    }
    el.innerHTML = lines.map((l) => esc(l.join(' '))).join('<br>');
    el.style.fontSize = Math.max(13, Math.floor(fs)) + 'px';
    el.style.lineHeight = LH;
  }
  window.addEventListener('resize', () => fitQuote());

  // ───────── 할 일 ─────────
  function rowHtml(i, t) {
    const st = t.st || '';
    return `<div class="trow ${st === 'done' ? 'done' : ''}" data-i="${i}">
      <input class="sub" spellcheck="false" autocorrect="off" autocapitalize="off" value="${esc(t.s)}" data-k="s" aria-label="과목 ${i + 1}">
      <div class="task" contenteditable="true" spellcheck="false" autocorrect="off" autocapitalize="off" data-k="t" aria-label="할 일 ${i + 1}">${esc(t.t)}</div>
      <button class="st s-${st}" data-st aria-label="상태"><span class="box">${MARK[st]}</span></button>
    </div>`;
  }
  function renderTasks() {
    const tasks = day()?.tasks || [];
    const n = Math.max(ROWS, tasks.length + 1);
    let html = '';
    for (let i = 0; i < n; i++) html += rowHtml(i, tasks[i] || {});
    $('task-rows').innerHTML = html;
  }
  function trimTasks(dd) { while (dd.tasks.length) { const t = dd.tasks[dd.tasks.length - 1]; if (t.s || t.t || t.st) break; dd.tasks.pop(); } }
  $('task-rows').addEventListener('input', (e) => {
    const inp = e.target.closest('[data-k]'); if (!inp) return;
    const i = +inp.closest('.trow').dataset.i;
    const dd = day(cur, true);
    while (dd.tasks.length <= i) dd.tasks.push({ s: '', t: '', st: '' });
    dd.tasks[i][inp.dataset.k] = inp.dataset.k === 't' ? inp.textContent.replace(/\n/g, ' ') : inp.value;
    trimTasks(dd); touch();
    const rows = $('task-rows');
    if (!rows.querySelector(`[data-i="${i + 1}"]`)) rows.insertAdjacentHTML('beforeend', rowHtml(i + 1, {}));
  });
  $('task-rows').addEventListener('keydown', (e) => {
    if (e.key === 'Backspace' && e.target.matches('[data-k]')) {
      const i = +e.target.closest('.trow').dataset.i;
      const dd = day(cur, true), t = dd.tasks[i] || { s: '', t: '' };
      const isTask = e.target.dataset.k === 't';
      const empty = isTask ? !e.target.textContent.length : !e.target.value.length && !(t.t || '').length;
      if (empty) {                                  // 빈 칸에서 ⌫ → 그 줄을 통째로 없애고 아래를 끌어올리기
        e.preventDefault();
        if (i < dd.tasks.length) { dd.tasks.splice(i, 1); trimTasks(dd); touch(); }
        renderTasks();
        const prev = $('task-rows').querySelector(`[data-i="${Math.max(0, i - 1)}"] .task`);
        if (prev) { prev.focus(); const r = document.createRange(); r.selectNodeContents(prev); r.collapse(false); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
        return;
      }
    }
    if (e.key === 'Enter' && e.target.matches('[data-k]')) {
      e.preventDefault();
      const i = +e.target.closest('.trow').dataset.i;
      $('task-rows').querySelector(`[data-i="${i + 1}"] [data-k="${e.target.dataset.k}"]`)?.focus();
    }
  });
  $('task-rows').addEventListener('paste', (e) => {
    if (!e.target.matches('[contenteditable]')) return;
    e.preventDefault();
    document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s+/g, ' '));
  });
  // 줄 여러 개 드래그로 고르기 (마우스: 아무 데서나 위아래로 / 폰: □ 칸에서) → ⌫·Delete 또는 🗑 버튼으로 한 번에 지우기
  let rsel = null, picked = null, skipClick = false;
  const rowsEl = $('task-rows');
  function markRows(lo, hi) {
    rowsEl.querySelectorAll('.rsel').forEach((x) => x.classList.remove('rsel'));
    if (lo == null) return;
    for (let k = lo; k <= hi; k++) rowsEl.querySelector(`[data-i="${k}"]`)?.classList.add('rsel');
  }
  function clearPicked() { picked = null; markRows(); $('rowbar').hidden = true; rowsEl.classList.remove('selecting'); }
  function deletePicked() {
    if (!picked) return;
    const dd = day(cur, true);
    dd.tasks.splice(picked.lo, picked.hi - picked.lo + 1); trimTasks(dd); touch();
    clearPicked(); renderTasks(); toast('깨끗하게 비웠어');
  }
  rowsEl.addEventListener('pointerdown', (e) => {
    const row = e.target.closest('.trow'); if (!row) return;
    const onBox = !!e.target.closest('[data-st]');
    if (e.pointerType === 'touch' && !onBox) return;
    if (picked) clearPicked();
    rsel = { a: +row.dataset.i, b: +row.dataset.i, y: e.clientY, moved: false, pid: e.pointerId, onBox };
  });
  rowsEl.addEventListener('pointermove', (e) => {
    if (!rsel) return;
    const row = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.trow');
    const idx = row && rowsEl.contains(row) ? +row.dataset.i : rsel.b;
    if (!rsel.moved) {
      if (rsel.onBox ? Math.abs(e.clientY - rsel.y) < 6 : idx === rsel.a) return;   // 글자 칸에서는 다른 줄로 넘어가야 줄 선택
      rsel.moved = true;
      try { rowsEl.setPointerCapture(rsel.pid); } catch {}
      rowsEl.classList.add('selecting'); document.activeElement?.blur?.(); getSelection().removeAllRanges();
    }
    e.preventDefault(); getSelection().removeAllRanges();
    rsel.b = idx; markRows(Math.min(rsel.a, rsel.b), Math.max(rsel.a, rsel.b));
  });
  const endRowDrag = () => {
    if (!rsel) return;
    const r = rsel; rsel = null; rowsEl.classList.remove('selecting');
    if (!r.moved) return;
    skipClick = true; setTimeout(() => (skipClick = false), 300);
    picked = { lo: Math.min(r.a, r.b), hi: Math.max(r.a, r.b) };
    markRows(picked.lo, picked.hi);
    const bar = $('rowbar');
    bar.querySelector('b').textContent = picked.hi - picked.lo + 1;
    bar.hidden = false;
  };
  rowsEl.addEventListener('pointerup', endRowDrag);
  rowsEl.addEventListener('pointercancel', () => { rsel = null; rowsEl.classList.remove('selecting'); });
  document.addEventListener('keydown', (e) => {
    if (!picked || !back.hidden) return;
    if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); deletePicked(); }
    else if (e.key === 'Escape') clearPicked();
  });
  document.addEventListener('pointerdown', (e) => { if (picked && !e.target.closest('#rowbar') && !e.target.closest('#task-rows')) clearPicked(); });
  $('rowbar-del').addEventListener('click', deletePicked);
  $('rowbar-cancel').addEventListener('click', clearPicked);

  $('task-rows').addEventListener('click', (e) => {
    const b = e.target.closest('[data-st]'); if (!b || skipClick) return;
    const i = +b.closest('.trow').dataset.i;
    const t = day()?.tasks[i];
    if (!t || (!t.s && !t.t)) return;
    t.st = STATES[(STATES.indexOf(t.st || '') + 1) % STATES.length];
    if (t.st === 'later') {
      const nd = day(addDays(cur, 1), true);
      if (!nd.tasks.some((x) => x.s === t.s && x.t === t.t)) {
        const item = { s: t.s, t: t.t, st: '' }, k = nd.tasks.findIndex((x) => !x.s && !x.t);
        if (k >= 0) nd.tasks[k] = item; else nd.tasks.push(item);
        nd.u = Date.now();
      }
      toast('내일의 나에게 맡겨 뒀어 →');
    }
    touch(); renderTasks();
  });

  // ───────── 계획 불러오기 ─────────
  const PLAN = {};
  for (const line of PLAN_TEXT.trim().split('\n')) {
    const [d, rest] = line.split('|'); if (!rest) continue;
    PLAN[d.trim()] = rest.split(';').map((x) => { const k = x.indexOf(':'); return { s: x.slice(0, k).trim(), t: x.slice(k + 1).trim() }; });
  }
  function exerciseFor(s) {
    if (EXERCISE_OVERRIDE[s]) return EXERCISE_OVERRIDE[s];
    const w = parse(s).getDay();
    if (w === 0) return '아침 영상 전체 · 자기 전 스트레칭 (저녁 쉼)';
    if (w === 6) return '아침 영상 전체 + 저녁: 허벅지 · 자기 전';
    if (w === 2 || w === 4) return '아침 영상 + 저녁: 복근 · 샤워 후 · 자기 전';
    return '아침 영상 + 저녁: 허벅지 · 샤워 후 · 자기 전';
  }
  function planFor(s) {
    const list = [{ s: '운동', t: exerciseFor(s) }, ...(PLAN[s] || [])];
    if (s >= '2027-01-01' && s <= '2027-02-28' && !NO_READING.includes(s)) {
      list.push({ s: '책', t: (s < '2027-02-01' ? '『반도체 오디세이』' : '『프로그래머의 뇌』') + ' 20분' });
      list.push({ s: '프랑스어', t: '10분' });
    }
    return list;
  }
  $('load-plan').addEventListener('click', () => {
    const dd = day(cur, true);
    let added = 0;
    for (const it of planFor(cur)) {
      if (dd.tasks.some((x) => x.s === it.s && x.t === it.t)) continue;
      const empty = dd.tasks.findIndex((x) => !x.s && !x.t);
      if (empty >= 0) dd.tasks[empty] = { ...it, st: '' }; else dd.tasks.push({ ...it, st: '' });
      added++;
    }
    touch(); renderTasks();
    const d = parse(cur);
    toast(added ? `${d.getMonth() + 1}/${d.getDate()}의 계획 ${added}개를 옮겨 적었어` : '이미 다 적혀 있어');
  });

  // ───────── 시간표 (드래그: 빈칸 = 추가, 칠한 칸 = 삭제) ─────────
  function renderGrid() {
    const cells = day()?.cells || {};
    let html = '';
    HOURS.forEach((h, r) => {
      html += `<div class="grow"><span class="h">${h}</span>`;
      for (let c = 0; c < 6; c++) {
        const v = cells[r]?.[c];
        html += `<span class="c" data-i="${r * 6 + c}" style="${v ? 'background:' + colorOf(v) : ''}"></span>`;
      }
      html += '</div>';
    });
    $('grid').innerHTML = html + labelsHtml();
    fitLabels();
    renderTotal();
  }
  // 이어진 같은 일정은 이름을 한 번만, 칠한 부분에서 가장 넓은 네모의 한가운데에
  function labelsHtml() {
    const n = HOURS.length * 6;
    let html = '';
    for (let a = 0; a < n; a++) {
      const v = cellVal(a);
      if (!v) continue;
      let b = a;
      while (b + 1 < n && cellVal(b + 1) === v) b++;
      const r1 = Math.floor(a / 6), r2 = Math.floor(b / 6);
      let best = null;
      for (let top = r1; top <= r2; top++) for (let bot = top; bot <= r2; bot++) {
        const c1 = top === r1 ? a % 6 : 0, c2 = bot === r2 ? b % 6 : 5;
        const area = (c2 - c1 + 1) * (bot - top + 1);
        if (c2 >= c1 && (!best || area > best.area)) best = { top, bot, c1, c2, area };
      }
      html += `<div class="lab" style="--r:${best.top};--rs:${best.bot - best.top + 1};--c:${best.c1};--cs:${best.c2 - best.c1 + 1};--n:${HOURS.length}"><span style="background:${colorOf(v)}">${esc(v)}</span></div>`;
      a = b;
    }
    return html;
  }
  // 칸보다 긴 이름은 글씨를 줄이고, 그래도 넘치면 잘리지 않는 쪽으로 삐져나오게
  function fitLabels() {
    $('grid').querySelectorAll('.lab').forEach((el) => {
      const t = el.firstElementChild;
      t.style.fontSize = ''; el.classList.remove('over', 'end');
      let size = parseFloat(getComputedStyle(t).fontSize);
      while (t.offsetWidth > el.clientWidth && size > 9) t.style.fontSize = --size + 'px';
      if (t.offsetWidth > el.clientWidth) el.classList.add('over', ...(+el.style.getPropertyValue('--c') + +el.style.getPropertyValue('--cs') === 6 ? ['end'] : []));
    });
  }
  window.addEventListener('resize', fitLabels);
  document.fonts?.addEventListener?.('loadingdone', fitLabels);
  const cellVal = (i) => day()?.cells?.[Math.floor(i / 6)]?.[i % 6] || null;
  function setRange(a, b, val) {
    const dd = day(cur, true);
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
      const r = Math.floor(i / 6), c = i % 6;
      if (!dd.cells[r]) { if (!val) continue; dd.cells[r] = [null, null, null, null, null, null]; }
      dd.cells[r][c] = val;
      if (dd.cells[r].every((x) => !x)) delete dd.cells[r];
    }
  }
  const grid = $('grid');
  let drag = null;
  function mark() {
    grid.querySelectorAll('.sel,.del').forEach((x) => x.classList.remove('sel', 'del'));
    if (!drag) return;
    const lo = Math.min(drag.a, drag.b), hi = Math.max(drag.a, drag.b);
    for (let i = lo; i <= hi; i++) grid.querySelector(`[data-i="${i}"]`)?.classList.add(drag.mode === 'add' ? 'sel' : 'del');
  }
  let lastPointer = 'mouse', pend = null;
  grid.addEventListener('pointerdown', (e) => {
    lastPointer = e.pointerType;
    if (e.pointerType === 'touch') return;          // 폰: 톡-톡 방식 (아래 click)
    const el = e.target.closest('.c'); if (!el) return;
    e.preventDefault();
    const i = +el.dataset.i;
    drag = { a: i, b: i, mode: cellVal(i) ? 'del' : 'add' };
    grid.setPointerCapture?.(e.pointerId);
    mark();
  });
  grid.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.c');
    if (el && grid.contains(el) && +el.dataset.i !== drag.b) { drag.b = +el.dataset.i; mark(); }
  });
  function endDrag() {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.mode === 'del') { setRange(d.a, d.b, null); touch(); renderGrid(); toast('깨끗하게 비웠어'); }
    else openPicker(d.a, d.b);
  }
  grid.addEventListener('pointerup', endDrag);
  grid.addEventListener('pointercancel', () => { drag = null; mark(); });

  // 폰: 꾹 누르고(0.35초) 드래그 = 여러 칸 한 번에 추가/삭제
  let lp = null, ignoreClick = false;
  grid.addEventListener('touchstart', (e) => {
    const t = e.touches[0], el = t && document.elementFromPoint(t.clientX, t.clientY)?.closest?.('.c');
    if (!el || e.touches.length > 1) return;
    const i = +el.dataset.i;
    lp = { x: t.clientX, y: t.clientY, timer: setTimeout(() => {
      drag = { a: i, b: i, mode: cellVal(i) ? 'del' : 'add' }; pend = null; markPend(); mark();
      navigator.vibrate?.(15);
    }, 350) };
  }, { passive: true });
  grid.addEventListener('touchmove', (e) => {
    const t = e.touches[0]; if (!t) return;
    if (drag) {
      e.preventDefault();
      const el = document.elementFromPoint(t.clientX, t.clientY)?.closest?.('.c');
      if (el && grid.contains(el) && +el.dataset.i !== drag.b) { drag.b = +el.dataset.i; mark(); }
      return;
    }
    if (lp && Math.hypot(t.clientX - lp.x, t.clientY - lp.y) > 8) { clearTimeout(lp.timer); lp = null; }
  }, { passive: false });
  grid.addEventListener('touchend', () => {
    if (lp) { clearTimeout(lp.timer); lp = null; }
    if (drag) { ignoreClick = true; setTimeout(() => (ignoreClick = false), 400); endDrag(); }
  });

  // 폰: 시작 칸 톡 → 끝 칸 톡 = 추가 / 칠한 칸 톡 = 삭제
  grid.addEventListener('click', (e) => {
    if (lastPointer !== 'touch' || ignoreClick) return;
    const el = e.target.closest('.c'); if (!el) return;
    const i = +el.dataset.i;
    if (cellVal(i)) { if (pend !== null) { pend = null; markPend(); } return openDelete(i); }
    if (pend === null) { pend = i; markPend(); toast('끝나는 칸을 눌러 (같은 칸 = 10분)'); return; }
    const a = pend; pend = null;
    openPicker(a, i);
  });
  function markPend() {
    grid.querySelectorAll('.pend').forEach((x) => x.classList.remove('pend'));
    if (pend !== null) grid.querySelector(`[data-i="${pend}"]`)?.classList.add('pend');
  }
  function openDelete(i) {
    const v = cellVal(i);
    let a = i, b = i;
    while (a > 0 && cellVal(a - 1) === v) a--;
    while (b < 143 && cellVal(b + 1) === v) b++;
    const endT = b + 1 >= 144 ? '6:00' : timeOf(b + 1);
    openWin('del', {
      title: '🗑 일정 지우기', small: true,
      html: `<p style="margin:0 0 10px"><b>${esc(v)}</b> ${timeOf(a)} ~ ${endT}</p>
        <div class="btns"><button class="btn red" id="del-all">이 일정 지우기</button><button class="btn" id="del-one">이 칸(10분)만</button><button class="btn" data-close>취소</button></div>
        <p class="sub">여러 줄을 한 번에 지우려면 칠한 칸을 <b>꾹 누른 채</b> 끝까지 드래그해.</p>`,
      bind() {
        $('del-all').addEventListener('click', () => { setRange(a, b, null); touch(); closeWin(); renderGrid(); });
        $('del-one').addEventListener('click', () => { setRange(i, i, null); touch(); closeWin(); renderGrid(); });
      },
    });
  }

  function timeOf(i) { const h = HOURS[Math.floor(i / 6)]; return `${h}:${pad((i % 6) * 10)}`; }
  function openPicker(a, b) {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const subs = [];
    for (const t of day()?.tasks || []) { const s = (t.s || '').trim(); if (s && !subs.includes(s)) subs.push(s); }
    for (const s of Object.keys(state.settings.colors)) if (!subs.includes(s) && subs.length < 16) subs.push(s);
    const endT = hi + 1 >= 144 ? '6:00' : timeOf(hi + 1);
    openWin('picker', {
      title: `${timeOf(lo)} ~ ${endT} 일정 추가`, small: true,
      html: `<div class="form">
        <div class="chips">${subs.map((s) => `<button data-pick="${esc(s)}" style="background:${colorOf(s)}">${esc(s)}</button>`).join('') || '<span class="sub">할 일에 과목을 적으면 여기 떠</span>'}</div>
        <label>직접 입력<input id="pick-in" placeholder="예: 코테, 정처기, 운동" autocomplete="off"></label>
        <div class="btns"><button class="btn dark" id="pick-ok">추가</button><button class="btn" data-close>취소</button></div>
      </div>`,
      onClose: () => { mark(); markPend(); },
      bind(body) {
        const done = (v) => { v = (v || '').trim(); if (!v) return; setRange(lo, hi, v); touch(); closeWin(); renderGrid(); };
        body.querySelectorAll('[data-pick]').forEach((b2) => b2.addEventListener('click', () => done(b2.dataset.pick)));
        $('pick-ok').addEventListener('click', () => done($('pick-in').value));
        $('pick-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') done(e.target.value); });
        if (lastPointer !== 'touch') setTimeout(() => $('pick-in').focus(), 30);
      },
    });
  }

  // TOTAL TIME = 내가 실제로 공부한 양을 직접 적는 칸 (타임테이블과 상관없음)
  function renderTotal() {
    const inp = $('total');
    if (document.activeElement !== inp) inp.value = day()?.total || '';
  }
  $('total').addEventListener('input', (e) => { day(cur, true).total = e.target.value; touch(); });
  $('total').addEventListener('blur', () => { const dd = day(); if (dd && dd.total && !dd.total.trim()) { dd.total = ''; touch(); } renderTotal(); });

  // 할 일 / 타임테이블 전체 삭제 (지금 보고 있는 날만)
  function askClear(what, onOk) {
    const d = parse(cur);
    openWin('clear', {
      title: '🗑 전체 삭제', small: true,
      html: `<p style="margin:0 0 10px"><b>${d.getMonth() + 1}/${d.getDate()} ${what}</b>을 전부 지울까?</p>
        <div class="btns"><button class="btn red" id="clear-ok">전부 지우기</button><button class="btn" data-close>취소</button></div>`,
      bind() { $('clear-ok').addEventListener('click', () => { onOk(day(cur, true)); touch(); closeWin(); renderAll(); toast('깨끗하게 비웠어'); }); },
    });
  }
  $('clear-tasks').addEventListener('click', () => {
    if (!day()?.tasks.length) return toast('지울 할 일이 없어');
    clearPicked(); askClear('할 일', (dd) => { dd.tasks = []; });
  });
  $('clear-grid').addEventListener('click', () => {
    if (!Object.keys(day()?.cells || {}).length) return toast('지울 일정이 없어');
    pend = null; markPend(); askClear('타임테이블', (dd) => { dd.cells = {}; });
  });

  // ───────── 자르기·복사·붙여넣기 (Ctrl+X / C / V) ─────────
  // 할 일: 고른 줄 (없으면 커서가 있는 줄) · 타임테이블: 마우스를 올린 일정
  const CLIP_ROWS = 'application/x-day-rows', CLIP_BLOCK = 'application/x-day-block';
  let hoverCell = null;
  grid.addEventListener('pointermove', (e) => { const el = e.pointerType === 'touch' ? null : e.target.closest?.('.c'); hoverCell = el ? +el.dataset.i : null; });
  grid.addEventListener('pointerleave', () => { hoverCell = null; });
  function hasTextSelection() {
    const el = document.activeElement;
    if (el?.matches?.('input, textarea')) { try { return el.selectionStart !== el.selectionEnd; } catch { return true; } }
    return !getSelection().isCollapsed;
  }
  function focusedRow() { const r = document.activeElement?.closest?.('#task-rows .trow'); return r ? +r.dataset.i : null; }
  function focusRow(i, key) { rowsEl.querySelector(`[data-i="${i}"] [data-k="${key || 't'}"]`)?.focus(); }
  function onCopy(e) {
    if (!back.hidden) return;
    const cut = e.type === 'cut';
    const put = (type, data, text) => { e.preventDefault(); e.stopPropagation(); e.clipboardData.setData(type, JSON.stringify(data)); e.clipboardData.setData('text/plain', text); };
    if (!picked && hasTextSelection()) return;                    // 글자를 골랐으면 평소처럼 글자만
    const v = !picked && hoverCell !== null ? cellVal(hoverCell) : null;
    if (v) {
      let a = hoverCell, b = hoverCell;
      while (a > 0 && cellVal(a - 1) === v) a--;
      while (b < 143 && cellVal(b + 1) === v) b++;
      put(CLIP_BLOCK, { v, len: b - a + 1 }, v);
      if (cut) { setRange(a, b, null); touch(); renderGrid(); }
      return toast(`${cut ? '✂ 잘랐어' : '복사했어'} · 옮길 칸에 마우스를 올리고 Ctrl+V`);
    }
    const f = focusedRow();
    const lo = picked ? picked.lo : f, hi = picked ? picked.hi : f;
    if (lo === null) return;
    const rows = (day()?.tasks || []).slice(lo, hi + 1).map((t) => ({ s: t.s || '', t: t.t || '', st: t.st || '' }));
    if (!rows.some((t) => t.s || t.t)) return;
    put(CLIP_ROWS, rows, rows.map((t) => [t.s, t.t].filter(Boolean).join('\t')).join('\n'));
    if (cut) {
      const key = document.activeElement?.dataset?.k, dd = day(cur, true);
      dd.tasks.splice(lo, hi - lo + 1); trimTasks(dd); touch();
      clearPicked(); renderTasks();
      if (f !== null) focusRow(f, key);
    }
    toast(`${rows.length}줄 ${cut ? '✂ 잘랐어' : '복사했어'} · 옮길 줄을 누르고 Ctrl+V`);
  }
  function onPaste(e) {
    if (!back.hidden) return;
    const read = (type) => { try { return JSON.parse(e.clipboardData.getData(type)); } catch { return null; } };
    const block = read(CLIP_BLOCK);
    if (block?.v && block.len > 0 && hoverCell !== null) {
      e.preventDefault(); e.stopPropagation();
      setRange(hoverCell, Math.min(143, hoverCell + block.len - 1), block.v); touch(); renderGrid();
      return;
    }
    const rows = read(CLIP_ROWS), ae = document.activeElement, f = focusedRow();
    if (!Array.isArray(rows) || !rows.length || (f === null && ae?.matches?.('input, textarea'))) return;
    e.preventDefault(); e.stopPropagation();
    const key = ae?.dataset?.k, dd = day(cur, true);
    const at = picked ? picked.lo : f ?? dd.tasks.length;
    while (dd.tasks.length < at) dd.tasks.push({ s: '', t: '', st: '' });
    let empty = 0;                                                // 빈 줄이면 채우고, 아니면 그 자리에 끼워 넣기
    while (empty < rows.length && dd.tasks[at + empty] && !dd.tasks[at + empty].s && !dd.tasks[at + empty].t) empty++;
    dd.tasks.splice(at, empty, ...rows.map((t) => ({ s: String(t.s || ''), t: String(t.t || ''), st: t.st in MARK ? t.st : '' })));
    touch(); clearPicked(); renderTasks();
    if (f !== null) focusRow(at + rows.length - 1, key);
  }
  document.addEventListener('cut', onCopy, true);
  document.addEventListener('copy', onCopy, true);
  document.addEventListener('paste', onPaste, true);

  // ───────── 입력들 ─────────
  $('memo').addEventListener('input', (e) => { day(cur, true).memo = e.target.value; touch(); });
  $('reroll').addEventListener('click', () => {
    const dd = day(cur, true), n = quotes().length;
    let i; do { i = Math.floor(Math.random() * n); } while (n > 1 && i === dd.q);
    dd.q = i; touch(); renderQuote();
  });
  $('dday-name').addEventListener('click', openDdayPicker);
  // 날짜 두 번 누르기 → 달력 (마우스 더블클릭 + 폰 두 번 톡)
  $('date-text').addEventListener('click', () => openCalendar());
  $('prev').addEventListener('click', () => go(addDays(cur, -1)));
  $('next').addEventListener('click', () => go(addDays(cur, 1)));
  $('go-today').addEventListener('click', () => go(todayStr()));
  function go(s) { cur = s; renderAll(); }
  function renderAll() { applyFont(); renderHead(); renderTasks(); renderGrid(); }

  // ───────── 창 ─────────
  const back = $('win-back'), win = back.querySelector('.win');
  let winOpts = null;
  function openWin(id, o) {
    winOpts = { id, ...o };
    $('win-title').textContent = o.title;
    $('win-tools').innerHTML = o.tools || '';
    $('win-tabs').innerHTML = o.tabs || ''; $('win-tabs').hidden = !o.tabs;
    const body = $('win-body');
    body.className = 'win-body'; body.removeAttribute('contenteditable'); body.spellcheck = false;
    body.innerHTML = o.html;
    win.classList.toggle('small', !!o.small);
    win.style.transform = '';
    back.hidden = false;
    body.scrollTop = 0;
    o.bind?.(body);
    body.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeWin));
  }
  function closeWin() {
    if (back.hidden) return;
    const o = winOpts; winOpts = null; back.hidden = true;
    o?.onClose?.();
  }
  $('win-x').addEventListener('click', closeWin);
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeWin(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeWin(); });
  (() => { // 제목 줄을 잡고 창 옮기기
    let sx, sy, ox = 0, oy = 0, on = false;
    const bar = $('win-bar');
    bar.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || document.body.classList.contains('m')) return;
      on = true; sx = e.clientX; sy = e.clientY;
      const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(win.style.transform || ''); ox = m ? +m[1] : 0; oy = m ? +m[2] : 0;
      bar.setPointerCapture(e.pointerId);
    });
    bar.addEventListener('pointermove', (e) => { if (on) win.style.transform = `translate(${ox + e.clientX - sx}px, ${oy + e.clientY - sy}px)`; });
    bar.addEventListener('pointerup', () => (on = false));
  })();

  $('topbar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-win]'); if (!b) return;
    const id = b.dataset.win;
    if (id === 'calendar') return openCalendar();
    if (id === 'settings') return openSettings();
    if (id === 'plans') return openPlans(lastPlanTab);
    if (id === 'stats') return openStats();
  });

  const PLAN_SUBJ = { y2027: '계획', study: '공부', cert: '자격증', workout: '운동', diet: '식단', career: '진로', habit: '습관' };
  const PLAN_TABS = [['y2027', '🎯 2027'], ['study', '📚 공부'], ['cert', '📜 자격증'], ['workout', '🏋️ 운동'], ['diet', '🥗 식단'], ['career', '💼 진로'], ['habit', '🔥 습관']];
  let lastPlanTab = (() => { try { return localStorage.getItem('myday-plantab') || 'y2027'; } catch { return 'y2027'; } })();
  function openPlans(tab) {
    lastPlanTab = tab; try { localStorage.setItem('myday-plantab', tab); } catch {}
    const tpl = document.getElementById('info-' + tab);
    openWin('plans', {
      title: '📖 계획 보기',
      tabs: `<div class="wtabs">${PLAN_TABS.map(([k, t]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div>`,
      html: `<div class="qadd"><input id="qa-s" placeholder="과목" value="${esc(PLAN_SUBJ[tab])}"><input id="qa-t" placeholder="오늘 할 일로 바로 추가"><button class="btn dark" id="qa-ok">＋ 추가</button></div>
        <p class="sub qadd-help">줄 옆 <b>＋</b>를 누르면 그 내용이 ${(() => { const d = parse(cur); return `${d.getMonth() + 1}/${d.getDate()}`; })()} 할 일로 들어가.</p>
        <div id="plan-body">${state.settings.info[tab] || tpl.innerHTML}</div>`,
      tools: `<button id="w-edit">✏️ 수정</button>`,
      bind() {
        const addTask = (sub, text) => {
          text = (text || '').replace(/\s+/g, ' ').trim(); if (!text) return;
          const dd = day(cur, true), item = { s: sub, t: text, st: '' };
          const k = dd.tasks.findIndex((x) => !x.s && !x.t);
          if (k >= 0) dd.tasks[k] = item; else dd.tasks.push(item);
          touch(); renderTasks(); toast('오늘 페이지에 적어 뒀어 ✍️');
        };
        const decorate = () => {
          $('plan-body').querySelectorAll('li, tr').forEach((el) => {
            if (el.querySelector('th') || el.querySelector('.addp')) return;
            const b = document.createElement('button'); b.className = 'addp'; b.type = 'button'; b.textContent = '＋'; b.contentEditable = 'false';
            (el.tagName === 'TR' ? el.lastElementChild : el).appendChild(b);
          });
        };
        decorate();
        $('plan-body').addEventListener('click', (e) => {
          const b = e.target.closest('.addp'); if (!b) return;
          const row = b.closest('li, tr');
          const text = row.tagName === 'TR' ? [...row.children].map((c) => c.textContent.replace('＋', '').trim()).filter((x) => x.length > 1).slice(0, 2).join(' · ') : row.textContent.replace('＋', '');
          addTask(PLAN_SUBJ[tab], text);
        });
        $('qa-ok').addEventListener('click', () => { addTask($('qa-s').value.trim() || PLAN_SUBJ[tab], $('qa-t').value); $('qa-t').value = ''; $('qa-t').focus(); });
        $('qa-t').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('qa-ok').click(); });
        $('win-tabs').querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => openPlans(b.dataset.t)));
        $('w-edit').addEventListener('click', () => {
          const body = $('plan-body');
          body.querySelectorAll('.addp').forEach((x) => x.remove());
          body.contentEditable = 'true'; $('win-body').classList.add('editing'); body.focus();
          $('win-tools').innerHTML = `<button id="w-save">💾 저장</button><button id="w-reset">기본으로</button>`;
          $('w-save').addEventListener('click', () => {
            state.settings.info[tab] = body.innerHTML; touchSettings();
            body.contentEditable = 'false'; $('win-body').classList.remove('editing');
            $('win-tools').innerHTML = ''; toast('잘 간직해 둘게'); openPlans(tab);
          });
          $('w-reset').addEventListener('click', () => {
            if (!window.confirm('처음 내용으로 되돌릴까?')) return;
            delete state.settings.info[tab]; touchSettings(); openPlans(tab);
          });
        });
      },
    });
  }

  // ───────── 📊 기록 (habit-tracker 스타일) ─────────
  let statYM = null, statMode = (() => { try { return localStorage.getItem('myday-statmode') || 'pct'; } catch { return 'pct'; } })();
  function minutesOf(dd) {
    if (!dd) return 0;                      // 직접 적은 TOTAL TIME만 센다
    if (dd.total) {
      const c = /^\s*(\d+):(\d{1,2})\s*$/.exec(dd.total); if (c) return +c[1] * 60 + +c[2];
      const p = /^\s*(\d+(?:\.\d+)?)\s*$/.exec(dd.total); if (p) return Math.round(+p[1] * 60);   // 숫자만 = 시간
      const h = /(\d+(?:\.\d+)?)\s*[Hh시]/.exec(dd.total), m = /(\d+)\s*[Mm분]/.exec(dd.total); const v = (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0); if (v) return v;
    }
    return 0;
  }
  function openStats() {
    const d = parse(cur); statYM = [d.getFullYear(), d.getMonth()];
    openWin('stats', { title: '📊 기록', html: '<div id="stat-wrap"></div>', bind: renderStats });
  }
  function renderStats() {
    const [y, m] = statYM;
    const n = new Date(y, m + 1, 0).getDate(), now = new Date();
    const isNowMonth = y === now.getFullYear() && m === now.getMonth();
    const lastDay = isNowMonth ? now.getDate() : new Date(y, m, 1) > now ? 0 : n;
    const per = [], tot = [], mins = [], bySub = {};
    for (let k = 1; k <= n; k++) {
      const dd = state.days[`${y}-${pad(m + 1)}-${pad(k)}`];
      const ts = (dd?.tasks || []).filter((t) => t.s || t.t);
      per.push(ts.filter((t) => t.st === 'done').length); tot.push(ts.length); mins.push(minutesOf(dd));
      for (const t of ts) { const s2 = (t.s || '기타').trim() || '기타'; bySub[s2] = bySub[s2] || [0, 0]; bySub[s2][1]++; if (t.st === 'done') bySub[s2][0]++; }
    }
    const seen = per.slice(0, lastDay), seenT = tot.slice(0, lastDay);
    const done = seen.reduce((a, b) => a + b, 0), all = seenT.reduce((a, b) => a + b, 0);
    const rate = all ? Math.round((done / all) * 100) : 0;
    const daysWith = seenT.filter((x) => x).length;
    const pcts = seen.map((v, i) => (seenT[i] ? Math.round((v / seenT[i]) * 100) : null));
    const avgPct = daysWith ? Math.round(pcts.filter((x) => x !== null).reduce((a, b) => a + b, 0) / daysWith) : 0;
    const fullDays = pcts.filter((x) => x === 100).length;
    let best = 0, run = 0; seen.forEach((c) => { run = c > 0 ? run + 1 : 0; best = Math.max(best, run); });
    let cur2 = 0; for (let k = seen.length - 1; k >= 0 && seen[k] > 0; k--) cur2++;
    const totalMin = mins.slice(0, lastDay || n).reduce((a, b) => a + b, 0);
    const hm = (v) => `${Math.floor(v / 60)}h${v % 60 ? ' ' + (v % 60) + 'm' : ''}`;

    // 꺾은선: 달성률(%) 또는 개수
    const pctMode = statMode === 'pct';
    const H = pctMode ? 100 : Math.max(3, ...seen, ...seenT);
    const bw = 22, padL = 44, padB = 26, padT = 18, ch = 160, W = padL + n * bw + 6, Ht = padT + ch + padB;
    const yv = (v) => padT + ch - (v / H) * ch, cx = (i) => padL + i * bw + bw / 2;
    let sv = `<svg viewBox="0 0 ${W} ${Ht}" width="${W}" height="${Ht}" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke="#e07a5f" stroke-width="1.4"/></pattern></defs>`;
    const step = pctMode ? 25 : H <= 6 ? 1 : H <= 12 ? 2 : Math.ceil(H / 6);
    for (let v = 0; v <= H; v += step) sv += `<line x1="${padL}" x2="${W}" y1="${yv(v)}" y2="${yv(v)}" stroke="#d9d2c3" stroke-dasharray="${v ? '2 3' : '0'}"/><text x="${padL - 6}" y="${yv(v) + 5}" text-anchor="end" font-size="14">${v}${pctMode ? '%' : ''}</text>`;
    const vals = pctMode ? pcts : seen;
    if (!pctMode && seen.length) sv += `<path d="${seenT.map((v, i) => (i ? 'L' : 'M') + cx(i) + ' ' + yv(v)).join(' ')}" fill="none" stroke="#b9b1a2" stroke-width="1.6" stroke-dasharray="4 4"/>`;
    const pts = vals.map((v, i) => (v === null ? null : [cx(i), yv(v), v, i])).filter(Boolean);
    if (pts.length) {
      const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
      sv += `<path d="${line} L${pts[pts.length - 1][0]} ${yv(0)} L${pts[0][0]} ${yv(0)} Z" fill="url(#hatch)" opacity=".5"/>`;
      sv += `<path d="${line}" fill="none" stroke="#e07a5f" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
      pts.forEach((p, k) => {
        const [x, yy, v, i] = p, last = k === pts.length - 1, full = pctMode && v === 100;
        sv += `<circle cx="${x}" cy="${yy}" r="${last ? 5 : full ? 4.2 : 3.4}" fill="${last || full ? '#e07a5f' : '#fdfbf5'}" stroke="#e07a5f" stroke-width="1.8"><title>${i + 1}일: ${seen[i]}/${seenT[i]}개 (${pcts[i]}%)</title></circle>`;
        if (last) sv += `<text x="${x}" y="${yy - 10}" text-anchor="middle" font-size="15" style="fill:#34332f">${pctMode ? v + '%' : v + '개'}</text>`;
      });
    }
    for (let k = 1; k <= n; k++) if (k === 1 || k % 5 === 0 || (isNowMonth && k === now.getDate())) sv += `<text x="${cx(k - 1)}" y="${Ht - 6}" text-anchor="middle" font-size="14" ${isNowMonth && k === now.getDate() ? 'style="fill:#e07a5f;font-weight:700"' : ''}>${k}</text>`;
    sv += '</svg>';

    // 막대: 하루 공부 시간
    const Hm = Math.max(120, ...mins), ch2 = 120, Ht2 = padT + ch2 + padB;
    const y2 = (v) => padT + ch2 - (v / Hm) * ch2;
    let sb = `<svg viewBox="0 0 ${W} ${Ht2}" width="${W}" height="${Ht2}" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="hatch2" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke="#3d6ea8" stroke-width="1.4"/></pattern></defs>`;
    const hstep = Hm <= 240 ? 60 : Hm <= 600 ? 120 : 180;
    for (let v = 0; v <= Hm; v += hstep) sb += `<line x1="${padL}" x2="${W}" y1="${y2(v)}" y2="${y2(v)}" stroke="#d9d2c3" stroke-dasharray="${v ? '2 3' : '0'}"/><text x="${padL - 6}" y="${y2(v) + 5}" text-anchor="end" font-size="14">${v / 60}h</text>`;
    mins.forEach((v, i) => { if (!v) return; sb += `<rect x="${padL + i * bw + 4}" y="${y2(v)}" width="${bw - 8}" height="${y2(0) - y2(v)}" fill="url(#hatch2)" stroke="#3d6ea8" stroke-width="1.2" rx="2"><title>${i + 1}일: ${hm(v)}</title></rect>`; });
    for (let k = 1; k <= n; k++) if (k === 1 || k % 5 === 0 || (isNowMonth && k === now.getDate())) sb += `<text x="${cx(k - 1)}" y="${Ht2 - 6}" text-anchor="middle" font-size="14" ${isNowMonth && k === now.getDate() ? 'style="fill:#e07a5f;font-weight:700"' : ''}>${k}</text>`;
    sb += '</svg>';

    const bars = Object.entries(bySub).sort((a, b) => b[1][1] - a[1][1]).map(([k, [dn, tt]]) => {
      const p = Math.round((dn / tt) * 100);
      return `<div class="hbar" style="--c:${colorOf(k)}"><span class="nm" title="${esc(k)}">${esc(k)}</span><span class="track"><span class="fill" style="width:${p}%"></span></span><span class="pct">${p}%</span><span class="cnt">${dn}/${tt}</span></div>`;
    }).join('') || '<p class="sub">아직 이 달의 첫 페이지가 비어 있어. 오늘 한 줄부터 적어 보자.</p>';

    const wrap = $('stat-wrap');
    wrap.innerHTML = `<div class="cal-head"><button id="st-p">‹</button><b>${y}년 ${m + 1}월</b><button id="st-n">›</button></div>
      <div class="stats">
        <div class="stat"><b>${rate}%</b><span>이번 달, 해낸 만큼</span></div>
        <div class="stat"><b>${done}<small>/${all}</small></b><span>지워 낸 할 일</span></div>
        <div class="stat"><b>${avgPct}%</b><span>하루하루의 평균</span></div>
        <div class="stat"><b>${fullDays}일</b><span>마침표 찍은 날</span></div>
        <div class="stat"><b>${cur2}일</b><span>멈추지 않은 날 · 최고 ${best}일</span></div>
        <div class="stat"><b>${hm(totalMin)}</b><span>책상 앞에 쌓은 시간</span></div>
      </div>
      <div class="scard"><div class="sc-head"><h3>${pctMode ? '오늘의 나는 얼마나 해냈을까' : '하루하루 지워 낸 할 일'}</h3><span class="seg"><button data-sm="pct" class="${pctMode ? 'on' : ''}">달성률 %</button><button data-sm="cnt" class="${pctMode ? '' : 'on'}">개수</button></span></div>
        <p class="sub" style="margin:0 0 4px">${pctMode ? '조금만 적은 날도, 다 해냈다면 100%야. 꽉 찬 점은 마침표를 찍은 날, 빈자리는 쉬어 간 날.' : '주황은 해낸 것, 점선은 그날 해 보고 싶었던 것.'}</p><div class="scroll">${sv}</div></div>
      <div class="scard"><h3>책상 앞에 머문 시간</h3><p class="sub" style="margin:0 0 4px">한 칸 한 칸이 나중의 나를 만들어.</p><div class="scroll">${sb}</div></div>
      <div class="scard"><h3>과목마다 쌓인 마음</h3><p class="sub" style="margin:0 0 4px">조금씩 가까워지고 있어.</p>${bars}</div>`;
    wrap.querySelectorAll('[data-sm]').forEach((b) => (b.onclick = () => { statMode = b.dataset.sm; try { localStorage.setItem('myday-statmode', statMode); } catch {} renderStats(); }));
    $('st-p').onclick = () => { statYM = m === 0 ? [y - 1, 11] : [y, m - 1]; renderStats(); };
    $('st-n').onclick = () => { statYM = m === 11 ? [y + 1, 0] : [y, m + 1]; renderStats(); };
    wrap.querySelectorAll('.scroll').forEach((el) => { if (isNowMonth) el.scrollLeft = Math.max(0, padL + now.getDate() * bw - el.clientWidth + 40); });
  }

  // 달력
  let calYM = null;
  function openCalendar() {
    const d = parse(cur); calYM = [d.getFullYear(), d.getMonth()];
    openWin('calendar', { title: '📅 달력', html: '<div id="cal-wrap"></div>', bind: renderCal });
  }
  function renderCal() {
    const [y, m] = calYM;
    const first = new Date(y, m, 1), start = new Date(y, m, 1 - first.getDay());
    const evs = events(), today = todayStr();
    let cells = DOW_KO.map((w) => `<div class="dw">${w}</div>`).join('');
    for (let k = 0; k < 42; k++) {
      const dt = new Date(start); dt.setDate(start.getDate() + k);
      if (k >= 35 && dt.getMonth() !== m) break;
      const s = ymd(dt), dd = state.days[s];
      const tasks = (dd?.tasks || []).filter((t) => t.s || t.t);
      const done = tasks.filter((t) => t.st === 'done').length;
      const tot = dd?.total || '';
      const ev = evs.filter((x) => x.date === s).map((x) => `<span class="ev${x.est ? ' est' : ''}" title="${esc(x.name)}">${esc(x.name.replace(/\s*\(.*?\)\s*/g, ' ').trim())}</span>`).join('');
      const plan = (PLAN[s] || []).find((x) => x.s === '일정');
      const cls = ['d', dt.getMonth() !== m ? 'out' : '', s === today ? 'today' : '', s === cur ? 'cur' : '', dt.getDay() === 0 ? 'sun' : '', dt.getDay() === 6 ? 'sat' : ''].join(' ');
      cells += `<div class="${cls}" data-d="${s}"><span class="n">${dt.getDate()}</span>${ev}${!ev && plan ? `<span class="pl">${esc(plan.t.replace('★ ', ''))}</span>` : ''}${tasks.length ? `<span class="stt">✔ ${done}/${tasks.length}</span>` : ''}${tot ? `<span class="pl">⏱ ${esc(tot)}</span>` : ''}</div>`;
    }
    const wrap = $('cal-wrap');
    wrap.innerHTML = `<div class="cal-head"><button id="cal-p">‹</button><b>${y}년 ${m + 1}월</b><button id="cal-n">›</button></div><div class="cal">${cells}</div>
      <p class="sub">날짜를 누르면 그날 일정을 고치거나 플래너로 갈 수 있어. 분홍 = 일정 · <u class="est">점선 밑줄</u> = 공고 전 추정 · ✔ = 완료/할 일 · ⏱ = 공부 시간</p>`;
    $('cal-p').onclick = () => { calYM = m === 0 ? [y - 1, 11] : [y, m - 1]; renderCal(); };
    $('cal-n').onclick = () => { calYM = m === 11 ? [y + 1, 0] : [y, m + 1]; renderCal(); };
    wrap.querySelectorAll('[data-d]').forEach((el) => el.addEventListener('click', () => openCalDay(el.dataset.d)));
  }

  function openCalDay(s) {
    const d = parse(s);
    const mine = events().filter((x) => x.date === s);
    openWin('calday', {
      title: `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW_KO[d.getDay()]})`, small: true,
      html: `<div class="form">
        <ul class="ev-list" id="cd-list">${mine.map((x) => `<li data-id="${esc(x.id)}"><input class="nm" value="${esc(x.name)}"><input type="date" value="${x.date}">${catSelect(x.cat)}<label class="estc" title="공고 전 추정"><input type="checkbox" ${x.est ? 'checked' : ''}>추정</label><button class="btn red" data-del>삭제</button></li>`).join('') || ''}</ul>
        <div class="btns"><button class="btn" id="cd-new">+ 이 날 일정 추가</button><button class="btn dark" id="cd-save">💾 저장</button></div>
        <div class="btns"><button class="btn" id="cd-go">📒 이 날 플래너 열기</button><button class="btn" id="cd-back">← 달력</button></div>
      </div>`,
      bind() {
        const list = $('cd-list');
        list.addEventListener('click', (e) => { if (e.target.closest('[data-del]')) e.target.closest('li').remove(); });
        $('cd-new').addEventListener('click', () => { list.insertAdjacentHTML('beforeend', `<li data-id="e${Date.now().toString(36)}"><input class="nm" placeholder="일정 이름"><input type="date" value="${s}">${catSelect('내 일정')}<label class="estc"><input type="checkbox">추정</label><button class="btn red" data-del>삭제</button></li>`); list.lastElementChild.querySelector('.nm').focus(); });
        $('cd-save').addEventListener('click', () => {
          const edited = [...list.children].map((li) => ({ id: li.dataset.id, name: li.querySelector('.nm').value.trim(), date: li.querySelector('[type=date]').value, cat: li.querySelector('.cat').value, est: li.querySelector('[type=checkbox]').checked })).filter((x) => x.name && x.date);
          const rest = (state.settings.events || DEFAULT_EVENTS).filter((x) => x.date !== s);
          state.settings.events = [...rest, ...edited]; state.settings.evSeen = state.settings.evSeen || DEFAULT_EVENTS.map((x) => x.id); touchSettings(); renderDday();
          toast('일정을 정리해 뒀어'); calYM = [d.getFullYear(), d.getMonth()]; openWin('calendar', { title: '📅 달력', html: '<div id="cal-wrap"></div>', bind: renderCal });
        });
        $('cd-go').addEventListener('click', () => { closeWin(); go(s); window.scrollTo(0, 0); });
        $('cd-back').addEventListener('click', () => { calYM = [d.getFullYear(), d.getMonth()]; openWin('calendar', { title: '📅 달력', html: '<div id="cal-wrap"></div>', bind: renderCal }); });
      },
    });
  }

  // 일정 추가 / 설정
  function openAddEvent() {
    openWin('add-event', {
      title: '📌 일정 추가', small: true,
      html: `<div class="form">
        <label>이름<input id="ev-name" placeholder="예: 정처기 필기" autocomplete="off"></label>
        <label>날짜<input id="ev-date" type="date" value="${cur}"></label>
        <label>테마<select id="ev-cat">${EVENT_CATS.map((c) => `<option ${c === '내 일정' ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <div class="btns"><button class="btn dark" id="ev-ok">추가</button><button class="btn" data-close>취소</button></div>
        <p class="sub">추가한 일정은 D-day 목록이랑 달력에 나와. 고치거나 지우는 건 ⚙️ 설정에서.</p>
      </div>`,
      bind() {
        $('ev-name').focus();
        $('ev-ok').addEventListener('click', () => {
          const name = $('ev-name').value.trim(), date = $('ev-date').value;
          if (!name || !date) return toast('이름이랑 날짜를 넣어 줘');
          const id = 'e' + Date.now().toString(36);
          state.settings.events = [...(state.settings.events || DEFAULT_EVENTS), { id, name, date, cat: $('ev-cat').value }];
          state.settings.evSeen = state.settings.evSeen || DEFAULT_EVENTS.map((x) => x.id);
          state.settings.dday = id; touchSettings();
          closeWin(); renderDday(); toast('달력에 새 약속이 생겼어 📌');
        });
      },
    });
  }
  function renderRooms() {
    const bx = $('room-box'); if (!bx) return;
    const room = localStorage.getItem(LS_ROOM) || '';
    const list = roomList(); if (room && !list.some((x) => x.name === room)) list.unshift({ name: room, last: 0 });
    const when = (t) => { if (!t) return ''; const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}에 엶`; };
    bx.innerHTML = `${room ? `<div class="room-now"><span>지금 기록방 <b>${esc(room)}</b></span><button class="btn red" id="room-leave">나가기</button></div>` : ''}
      <label>${room ? '다른 기록방 열기' : '기록방 이름'}<input id="room" placeholder="남이 못 맞힐 이름" autocomplete="off"></label>
      <div class="btns"><button class="btn dark" id="room-btn">연결</button></div>
      ${list.length ? `<p class="sub room-cap">이 기기에서 열었던 기록방 ${list.length}개</p>
      <ul class="room-list">${list.map((x) => `<li class="${x.name === room ? 'on' : ''}"><button data-room="${esc(x.name)}" ${x.name === room ? 'disabled' : ''}><b>${esc(x.name)}</b><small>${x.name === room ? '✔ 지금 여기' : when(x.last)}</small></button>${x.name === room ? '' : `<button class="room-x" data-forget="${esc(x.name)}" aria-label="목록에서 빼기" title="목록에서 빼기">✕</button>`}</li>`).join('')}</ul>` : ''}`;
    const run = async (fn, msg) => {
      bx.querySelectorAll('button').forEach((b) => (b.disabled = true));
      const ok = await fn();
      renderRooms(); if (ok) toast(msg);
    };
    const conn = (name) => { name = name.trim(); if (!name) return toast('기록방 이름을 적어 줘'); run(() => cloud.open(name), `「${name}」 기록방을 열었어`); };
    $('room-btn').addEventListener('click', () => conn($('room').value));
    $('room').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) conn(e.target.value); });
    $('room-leave')?.addEventListener('click', () => {
      if (!window.confirm(`「${room}」 기록방에서 나갈까?\n이 기기 화면만 비워지고 기록방에 저장된 기록은 그대로 남아. 같은 이름으로 다시 열면 돌아와.`)) return;
      run(() => cloud.leave(), '기록방에서 나왔어');
    });
    bx.querySelectorAll('[data-room]').forEach((b) => b.addEventListener('click', () => conn(b.dataset.room)));
    bx.querySelectorAll('[data-forget]').forEach((b) => b.addEventListener('click', () => {
      if (!window.confirm(`「${b.dataset.forget}」을 목록에서 뺄까?\n기록은 안 지워지지만, 다시 열려면 이름을 기억해야 해.`)) return;
      saveRooms(roomList().filter((x) => x.name !== b.dataset.forget)); renderRooms();
    }));
  }
  function openSettings() {
    const evs = events();
    openWin('settings', {
      title: '⚙️ 설정',
      html: `<div class="form">
        <h2>☁️ 기록방 (폰·노트북 같이 쓰기)</h2>
        <div id="room-box"></div>
        <p class="sub" id="cloud-status2"></p>
        <p class="sub">폰이랑 노트북에 같은 이름을 넣으면 기록이 이어져. 이름을 아는 사람은 볼 수 있어.</p>
        <h2>글씨체</h2>
        <select id="set-font">${Object.entries(FONTS).map(([k, v]) => `<option value="${k}" ${state.settings.font === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select>
        <h2>💬 명언 <small class="sub">(${quotes().length}개)</small></h2>
        <div class="btns"><button class="btn" id="q-open">✏️ 명언 수정하기</button></div>
        <div id="q-box" hidden>
          <p class="sub">한 줄에 하나씩. 고치거나 지우거나 맨 아래에 추가하고 저장. ("| 누구" 부분은 화면에 안 나와)</p>
          <textarea id="q-area" class="quote-area">${esc(quotes().join('\n'))}</textarea>
          <div class="btns"><button class="btn dark" id="q-save">💾 명언 저장</button><button class="btn" id="q-reset">기본 명언으로</button></div>
        </div>
        <h2>일정 (D-day · 달력)</h2>
        <ul class="ev-list" id="ev-list">${evs.slice().sort((a, b) => EVENT_CATS.indexOf(a.cat) - EVENT_CATS.indexOf(b.cat) || a.date.localeCompare(b.date)).map((x) => `<li data-id="${esc(x.id)}"><input class="nm" value="${esc(x.name)}"><input type="date" value="${x.date}">${catSelect(x.cat)}<label class="estc" title="공고 전 추정"><input type="checkbox" ${x.est ? 'checked' : ''}>추정</label><button class="btn red" data-del>삭제</button></li>`).join('')}</ul>
        <div class="btns"><button class="btn" id="ev-new">+ 일정 추가</button><button class="btn dark" id="ev-save">💾 일정 저장</button><button class="btn" id="ev-def">기본 일정으로</button></div>
      </div>`,
      bind() {
        $('cloud-status2').textContent = $('cloud-line').textContent;
        $('set-font').addEventListener('change', (e) => { state.settings.font = e.target.value; touchSettings(); applyFont(); setTimeout(fitQuote, 400); });
        $('q-open').addEventListener('click', () => { const bx = $('q-box'); bx.hidden = !bx.hidden; $('q-open').textContent = bx.hidden ? '✏️ 명언 수정하기' : '접기'; });
        $('q-save').addEventListener('click', () => {
          const lines = $('q-area').value.split('\n').map((x) => x.trim()).filter(Boolean);
          if (!lines.length) return toast('한 줄 이상 있어야 해');
          state.settings.quotes = lines;
          for (const d of Object.values(state.days)) if (Number.isInteger(d.q) && d.q >= lines.length) d.q = null;
          touchSettings(); renderQuote(); toast(`명언 ${lines.length}개 저장`);
        });
        $('q-reset').addEventListener('click', () => {
          if (!window.confirm('기본 명언으로 되돌릴까? (고친 건 사라져)')) return;
          state.settings.quotes = null; touchSettings(); renderQuote(); openSettings();
        });
        const list = $('ev-list');
        list.addEventListener('click', (e) => { if (e.target.closest('[data-del]')) e.target.closest('li').remove(); });
        $('ev-new').addEventListener('click', () => {
          list.insertAdjacentHTML('beforeend', `<li data-id="e${Date.now().toString(36)}"><input class="nm" placeholder="이름"><input type="date" value="${cur}">${catSelect('내 일정')}<label class="estc"><input type="checkbox">추정</label><button class="btn red" data-del>삭제</button></li>`);
          list.lastElementChild.querySelector('.nm').focus();
        });
        $('ev-save').addEventListener('click', () => {
          const out = [...list.children].map((li) => ({ id: li.dataset.id, name: li.querySelector('.nm').value.trim(), date: li.querySelector('[type=date]').value, cat: li.querySelector('.cat').value, est: li.querySelector('[type=checkbox]').checked })).filter((x) => x.name && x.date);
          state.settings.events = out; state.settings.evSeen = DEFAULT_EVENTS.map((x) => x.id); touchSettings(); renderDday(); toast(`일정 ${out.length}개 저장`);
        });
        $('ev-def').addEventListener('click', () => { if (!window.confirm('기본 일정으로 되돌릴까?')) return; state.settings.events = null; touchSettings(); renderDday(); openSettings(); });
        renderRooms();
      },
    });
  }

  let toastTimer;
  function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg; el.style.opacity = 1;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.style.opacity = 0), 1800);
  }

  // 이 기기에서 열었던 기록방 목록 (서버에는 이름이 저장되지 않아서 여기에만 있음)
  function roomList() { try { const l = JSON.parse(localStorage.getItem(LS_ROOMS)); if (Array.isArray(l)) return l.filter((x) => x && typeof x.name === 'string'); } catch {} return []; }
  function saveRooms(l) { try { localStorage.setItem(LS_ROOMS, JSON.stringify(l.slice(0, 30))); } catch {} }
  function rememberRoom(name) { saveRooms([{ name, last: Date.now() }, ...roomList().filter((x) => x.name !== name)]); }

  // ───────── 클라우드 (PLAN·YEAR 앱과 같은 서버, 별도 칸) ─────────
  const cloud = (() => {
    const URL = 'https://dadrltcnnfsuedtaaxyp.supabase.co', KEY = 'sb_publishable_3-pIppwor5S7xl1NumRJEA_a3_RI9wX';
    let key = null, revision = 0, timer = null, saving = false, dirty = false;
    let mode = localStorage.getItem('myday-cloud-mode') === 'alt' ? 'alt' : 'main';
    const status = (t) => { $('cloud-line').textContent = t; const s2 = $('cloud-status2'); if (s2) s2.textContent = t; };
    async function rpc(name, args) {
      const c = new AbortController(), to = setTimeout(() => c.abort(), 15000);
      try {
        const r = await fetch(URL + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: c.signal });
        const text = await r.text(); let d = null;
        try { d = text ? JSON.parse(text) : null; } catch { throw Error('서버 응답 오류 (HTTP ' + r.status + ')'); }
        if (!r.ok) throw Error((d?.code || r.status) + ': ' + (d?.message || text));
        return d;
      } catch (e) {
        if (e.name === 'AbortError') throw Error('서버 응답이 늦어');
        if (/Failed to fetch|Load failed/.test(e.message)) throw Error('인터넷 연결을 확인해 줘');
        throw e;
      } finally { clearTimeout(to); }
    }
    async function hash(s) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('myplan-day-v1:' + s));
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    function pack() {
      const json = JSON.stringify(state);
      const base = { 'myplan-data-v2': null, 'myplan-meals-v1': null, 'myplan-habits-v1': null };
      return mode === 'alt' ? { ...base, 'myplan-data-v2': json } : { ...base, 'myplan-day-v1': json };
    }
    function unpack(p) {
      if (!p) return null;
      for (const k of ['myplan-day-v1', 'myplan-data-v2']) {
        if (typeof p[k] !== 'string') continue;
        try { const d = JSON.parse(p[k]); if (d?.kind === 'myday') { if (k === 'myplan-data-v2') mode = 'alt'; return fix(d); } } catch {}
      }
      return null;
    }
    function merge(remote) {
      const res = { changedLocal: false, localNewer: false };
      if (!remote) { res.localNewer = Object.keys(state.days).length > 0 || state.su > 0; return res; }
      const all = new Set([...Object.keys(state.days), ...Object.keys(remote.days)]);
      for (const d of all) {
        const a = state.days[d], b = remote.days[d];
        if (b && (!a || (b.u || 0) > (a.u || 0))) { state.days[d] = b; res.changedLocal = true; }
        else if (a && (!b || (a.u || 0) > (b.u || 0))) res.localNewer = true;
      }
      if ((remote.su || 0) > (state.su || 0)) { state.settings = remote.settings; state.su = remote.su; res.changedLocal = true; }
      else if ((state.su || 0) > (remote.su || 0)) res.localNewer = true;
      if (res.changedLocal) { fix(state); try { localStorage.setItem(LS, JSON.stringify(state)); } catch {} stable = JSON.stringify(state); }
      return res;
    }
    async function read() {
      const d = await rpc('read_shared_planner', { p_key: key });
      return { revision: d ? d.revision : 0, data: d ? unpack(d.payload) : null };
    }
    async function save(retry = true) {
      if (!key) return false;
      if (saving) { dirty = true; return false; }
      saving = true; dirty = false; status('저장 중…');
      try {
        let rev;
        try { rev = await rpc('save_shared_planner', { p_key: key, p_payload: pack(), p_expected: revision }); }
        catch (e) {
          if (/CONFLICT/i.test(e.message) || mode === 'alt') throw e;
          mode = 'alt'; localStorage.setItem('myday-cloud-mode', 'alt');
          rev = await rpc('save_shared_planner', { p_key: key, p_payload: pack(), p_expected: revision });
        }
        revision = typeof rev === 'number' ? rev : revision + 1;
        status('☁️ 클라우드 저장 완료');
        return true;
      } catch (e) {
        if (/CONFLICT/i.test(e.message) && retry) {
          try { const r = await read(); revision = r.revision; if (merge(r.data).changedLocal) renderAll(); } catch {}
          saving = false; return await save(false);
        }
        status('저장 실패: ' + e.message + ' (이 기기엔 저장됨)');
        return false;
      } finally { saving = false; if (dirty) queue(); }
    }
    function queue() { if (!key) return; status('저장 대기…'); clearTimeout(timer); timer = setTimeout(save, 900); }
    const connected = () => !!key;
    // 아직 안 올라간 기록까지 다 올리고 성공했는지 알려 줌
    async function flush() {
      for (let i = 0; saving && i < 200; i++) await new Promise((r) => setTimeout(r, 100));
      clearTimeout(timer);
      const ok = await save();
      clearTimeout(timer);
      return ok === true && !dirty;
    }
    function wipeLocal() {                    // 이 기기 화면만 비움 (서버 기록은 그대로)
      clearTimeout(timer); clearTimeout(burst); burst = null; dirty = false;
      state = fix(blank()); stable = JSON.stringify(state); undoStack.length = redoStack.length = 0;
      try { localStorage.setItem(LS, JSON.stringify(state)); } catch {}
    }
    let busy = false;
    async function open(name) {
      name = (name || '').trim();
      if (!name) { status('기록방 이름을 적어 줘'); return false; }
      if (busy) return false;
      busy = true;
      const old = { key, revision, mode }, prev = localStorage.getItem(LS_ROOM) || '', moving = !!prev && prev !== name;
      status('연결 중…');
      try {
        if (moving) {                         // 다른 방으로 옮길 때: 지금 방에 저장부터, 기록은 섞지 않음
          if (!key) { key = await hash(prev); const r0 = await read(); revision = r0.revision; merge(r0.data); }
          if (!(await flush())) throw Error(`「${prev}」에 저장을 못 해서 옮기지 않았어`);
          old.key = key; old.revision = revision;
        }
        const nk = await hash(name), cur0 = key;
        key = nk; let r;
        try { r = await read(); } catch (e) { key = cur0; throw e; }
        if (moving) wipeLocal();
        revision = r.revision;
        const m = merge(r.data);
        localStorage.setItem(LS_ROOM, name); rememberRoom(name);
        renderAll();
        if (m.localNewer) await save(); else status(`☁️ 기록방 「${name}」 연결됨`);
        return true;
      } catch (e) {
        if (moving && old.key) { key = old.key; revision = old.revision; mode = old.mode; } else key = null;
        status('연결 실패: ' + e.message);
        return false;
      } finally { busy = false; }
    }
    async function leave() {
      const prev = localStorage.getItem(LS_ROOM);
      if (!prev || busy) return false;
      busy = true;
      try {
        status('나가기 전에 저장 중…');
        if (!key) { key = await hash(prev); const r = await read(); revision = r.revision; merge(r.data); }
        if (!(await flush())) throw Error('저장을 못 했어');
        rememberRoom(prev);
        key = null; revision = 0; localStorage.removeItem(LS_ROOM);
        wipeLocal(); renderAll(); status('이 기기에만 저장 중 · ⚙️ 설정에서 기록방 연결');
        return true;
      } catch (e) { status('기록이 사라지지 않게 나가기를 멈췄어: ' + e.message); return false; }
      finally { busy = false; }
    }
    async function refresh() {
      if (!key || saving || busy) return;
      try { const r = await read(); if (r.revision !== revision) { revision = r.revision; const m = merge(r.data); if (m.changedLocal) renderAll(); if (m.localNewer) queue(); } } catch {}
    }
    return { queue, open, refresh, leave, connected };
  })();

  $('open-settings').addEventListener('click', () => openSettings());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') cloud.refresh(); });

  renderAll();
  if (document.fonts?.ready) document.fonts.ready.then(fitQuote);
  const savedRoom = localStorage.getItem(LS_ROOM);
  if (savedRoom) cloud.open(savedRoom); else $('cloud-line').textContent = '이 기기에만 저장 중 · ⚙️ 설정에서 기록방 연결';
})();
