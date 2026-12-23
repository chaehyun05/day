(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ROWS = 18;                      // 할 일 줄 수
  const HOURS = [6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,0,1,2,3,4,5];
  const DOW = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
  const COLORS = ['#f6c8b8','#bcd8f0','#c9e4c5','#f3e1a6','#d9c9ef','#f5c6dc','#bfe3e0','#f2d0a9','#d6d6d6','#c7d3b0'];
  const STATES = ['', 'doing', 'done', 'later'];
  const STATE_MARK = { '': '', doing: '▶', done: '✔', later: '>' };
  const LS = 'myday-v1', LS_ROOM = 'myday-room';

  // ───── 상태 ─────
  let state = load();
  let cur = todayStr();
  let paint = null;      // 선택한 과목 (null이면 지우개)
  let dragMode = null;   // 'set' | 'clear'

  function blank() { return { kind: 'myday', v: 1, days: {}, settings: { dday: 'auto', colors: {} }, su: 0 }; }
  function load() {
    try { const d = JSON.parse(localStorage.getItem(LS)); if (d && d.kind === 'myday') return fix(d); } catch {}
    return blank();
  }
  function fix(d) { d.days = d.days || {}; d.settings = d.settings || { dday: 'auto', colors: {} }; d.settings.colors = d.settings.colors || {}; d.su = d.su || 0; return d; }
  function persist() { try { localStorage.setItem(LS, JSON.stringify(state)); } catch {} cloud.queue(); }

  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayStr() { return ymd(new Date()); }
  function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); }

  function day(s = cur, create = false) {
    let d = state.days[s];
    if (!d && create) d = state.days[s] = { tasks: [], cells: {}, memo: '', line: '', q: null, u: 0 };
    return d;
  }
  function touch(s = cur) { const d = day(s, true); d.u = Date.now(); persist(); }

  // ───── 날짜 / D-day / 문장 ─────
  function renderHead() {
    const d = parse(cur);
    $('date-text').innerHTML = `${d.getFullYear()} ${pad(d.getMonth() + 1)} ${pad(d.getDate())}<span class="dow">${DOW[d.getDay()]}</span>`;
    $('go-today').style.visibility = cur === todayStr() ? 'hidden' : 'visible';
    const dd = day();
    $('myline').value = dd?.line || '';
    $('memo').value = dd?.memo || '';
    renderDday();
    renderQuote();
  }

  function renderDday() {
    const sel = $('dday-sel');
    const choice = state.settings.dday || 'auto';
    const base = parse(cur);
    const future = DDAYS.filter((x) => parse(x.date) >= base);
    const auto = future[0] || DDAYS[DDAYS.length - 1];
    sel.innerHTML = `<option value="auto">자동: 가장 가까운 시험</option>` +
      DDAYS.map((x) => `<option value="${x.id}">${x.name} (${x.date.slice(5).replace('-', '/')})</option>`).join('');
    sel.value = DDAYS.some((x) => x.id === choice) ? choice : 'auto';
    const t = sel.value === 'auto' ? auto : DDAYS.find((x) => x.id === sel.value);
    const diff = Math.round((parse(t.date) - base) / 86400000);
    $('dday-num').textContent = diff === 0 ? 'D-DAY' : diff > 0 ? `D-${diff}` : `D+${-diff}`;
    sel.title = t.name;
    if (sel.value === 'auto') sel.options[0].textContent = `자동: ${t.name}`;
  }

  function hashStr(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
  function renderQuote() {
    const dd = day();
    const i = dd && Number.isInteger(dd.q) ? dd.q : hashStr(cur) % QUOTES.length;
    $('quote').textContent = QUOTES[i % QUOTES.length];
  }

  // ───── 할 일 ─────
  function subjects() {
    const dd = day();
    const set = [];
    for (const t of dd?.tasks || []) { const s = (t.s || '').trim(); if (s && !set.includes(s)) set.push(s); }
    return set;
  }
  function colorOf(sub) {
    const c = state.settings.colors;
    if (!c[sub]) { c[sub] = COLORS[Object.keys(c).length % COLORS.length]; state.su = Date.now(); persist(); }
    return c[sub];
  }

  function rowHtml(i, t) {
    const st = t.st || '';
    return `<div class="trow ${st === 'done' ? 'done' : ''}" data-i="${i}">
        <input class="sub" value="${esc(t.s)}" data-k="s" aria-label="과목 ${i + 1}">
        <div class="task" contenteditable="true" data-k="t" aria-label="할 일 ${i + 1}">${escH(t.t)}</div>
        <button class="st s-${st}" data-st aria-label="상태">${STATE_MARK[st]}</button>
      </div>`;
  }
  function renderTasks() {
    const tasks = day()?.tasks || [];
    const n = Math.max(ROWS, tasks.length + 1);
    let html = '';
    for (let i = 0; i < n; i++) html += rowHtml(i, tasks[i] || { s: '', t: '', st: '' });
    $('task-rows').innerHTML = html;
  }
  function escH(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function esc(s) { return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  $('task-rows').addEventListener('input', (e) => {
    const inp = e.target.closest('[data-k]'); if (!inp) return;
    const i = +inp.closest('.trow').dataset.i;
    const dd = day(cur, true);
    while (dd.tasks.length <= i) dd.tasks.push({ s: '', t: '', st: '' });
    dd.tasks[i][inp.dataset.k] = inp.dataset.k === 't' ? inp.textContent.replace(/\n/g, ' ') : inp.value;
    trimTasks(dd);
    touch();
    if (inp.dataset.k === 's') renderPalette();
    const rows = $('task-rows');
    if (!rows.querySelector(`[data-i="${i + 1}"]`)) rows.insertAdjacentHTML('beforeend', rowHtml(i + 1, { s: '', t: '', st: '' }));
  });
  $('task-rows').addEventListener('keydown', (e) => {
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
  function trimTasks(dd) { while (dd.tasks.length && !dd.tasks[dd.tasks.length - 1].s && !dd.tasks[dd.tasks.length - 1].t && !dd.tasks[dd.tasks.length - 1].st) dd.tasks.pop(); }

  $('task-rows').addEventListener('click', (e) => {
    const b = e.target.closest('[data-st]'); if (!b) return;
    const i = +b.closest('.trow').dataset.i;
    const dd = day(cur, true);
    const t = dd.tasks[i];
    if (!t || (!t.s && !t.t)) return;
    const next = STATES[(STATES.indexOf(t.st || '') + 1) % STATES.length];
    t.st = next;
    if (next === 'later') {
      const nd = day(addDays(cur, 1), true);
      if (!nd.tasks.some((x) => x.s === t.s && x.t === t.t)) { nd.tasks.push({ s: t.s, t: t.t, st: '' }); nd.u = Date.now(); }
      toast('내일 할 일로 넘겼어요 →');
    }
    touch(); renderTasks();
  });

  // ───── 계획 불러오기 ─────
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
    const list = [{ s: '운동', t: exerciseFor(s) }];
    for (const x of PLAN[s] || []) list.push(x);
    if (s >= '2027-01-01' && s <= '2027-02-28' && !NO_READING.includes(s)) {
      list.push({ s: '책', t: (s < '2027-02-01' ? '『반도체 오디세이』' : '『프로그래머의 뇌』') + ' 20분' });
      list.push({ s: '프랑스어', t: '10분' });
    }
    return list;
  }
  $('load-plan').addEventListener('click', () => {
    const items = planFor(cur);
    const dd = day(cur, true);
    let added = 0;
    for (const it of items) {
      if (dd.tasks.some((x) => x.s === it.s && x.t === it.t)) continue;
      const empty = dd.tasks.findIndex((x) => !x.s && !x.t);
      if (empty >= 0) dd.tasks[empty] = { ...it, st: '' }; else dd.tasks.push({ ...it, st: '' });
      added++;
    }
    touch(); renderTasks(); renderPalette();
    toast(PLAN[cur] ? `계획 ${added}개 불러왔어요` : added ? '운동 계획만 있어요. 나머지는 직접 적어 줘!' : '이미 다 들어 있어요');
  });

  // ───── 시간표 ─────
  function renderPalette() {
    const subs = subjects();
    if (paint !== null && !subs.includes(paint)) paint = subs[0] ?? null;
    if (paint === null && subs.length && !renderPalette.erasing) paint = subs[0];
    const p = $('palette');
    p.innerHTML = subs.map((s) => `<button data-p="${esc(s)}" style="background:${colorOf(s)}" class="${paint === s ? 'on' : ''}">${esc(s)}</button>`).join('') +
      `<button data-p="" class="erase ${paint === null ? 'on' : ''}">지우개</button>` +
      (subs.length ? '' : '<span class="hint" style="font-size:12px">과목을 적으면 색이 생겨요</span>');
  }
  $('palette').addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    paint = b.dataset.p === '' ? null : b.dataset.p;
    renderPalette.erasing = paint === null;
    renderPalette();
  });

  function renderGrid() {
    const dd = day();
    const cells = dd?.cells || {};
    let html = '';
    HOURS.forEach((h, r) => {
      html += `<div class="grow"><span class="h">${h}</span>`;
      for (let c = 0; c < 6; c++) {
        const v = cells[r]?.[c];
        html += `<span class="c" data-r="${r}" data-c="${c}" style="${v ? 'background:' + colorOf(v) : ''}"></span>`;
      }
      html += '</div>';
    });
    $('grid').innerHTML = html;
    renderTotal();
  }
  function setCell(el) {
    const r = +el.dataset.r, c = +el.dataset.c;
    const dd = day(cur, true);
    dd.cells[r] = dd.cells[r] || [null, null, null, null, null, null];
    const val = dragMode === 'set' ? paint : null;
    if (dd.cells[r][c] === val) return;
    dd.cells[r][c] = val;
    if (dd.cells[r].every((x) => !x)) delete dd.cells[r];
    el.style.background = val ? colorOf(val) : '';
  }
  const grid = $('grid');
  grid.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.c'); if (!el) return;
    e.preventDefault();
    const dd = day();
    const v = dd?.cells?.[+el.dataset.r]?.[+el.dataset.c];
    dragMode = paint === null || v === paint ? 'clear' : 'set';
    if (dragMode === 'set' && paint === null) dragMode = 'clear';
    setCell(el);
    grid.setPointerCapture?.(e.pointerId);
  });
  grid.addEventListener('pointermove', (e) => {
    if (!dragMode) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el && el.classList.contains('c') && grid.contains(el)) setCell(el);
  });
  const endDrag = () => { if (!dragMode) return; dragMode = null; touch(); renderTotal(); };
  grid.addEventListener('pointerup', endDrag);
  grid.addEventListener('pointercancel', endDrag);

  function renderTotal() {
    const dd = day();
    const by = {};
    let n = 0;
    for (const row of Object.values(dd?.cells || {})) for (const v of row) if (v) { n++; by[v] = (by[v] || 0) + 1; }
    const fmt = (k) => { const m = k * 10; return (m >= 60 ? Math.floor(m / 60) + 'H ' : '') + (m % 60 || m < 60 ? (m % 60) + 'M' : ''); };
    $('total').textContent = n ? fmt(n).trim() : '0H 0M';
    $('breakdown').textContent = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${fmt(v).toLowerCase().replace(/ /g, '')}`).join(' · ');
  }

  // ───── 입력 ─────
  $('myline').addEventListener('input', (e) => { day(cur, true).line = e.target.value; touch(); });
  $('memo').addEventListener('input', (e) => { day(cur, true).memo = e.target.value; touch(); });
  $('reroll').addEventListener('click', () => {
    const dd = day(cur, true);
    let i; do { i = Math.floor(Math.random() * QUOTES.length); } while (QUOTES.length > 1 && i === dd.q);
    dd.q = i; touch(); renderQuote();
  });
  $('dday-sel').addEventListener('change', (e) => { state.settings.dday = e.target.value; state.su = Date.now(); persist(); renderDday(); });
  $('prev').addEventListener('click', () => go(addDays(cur, -1)));
  $('next').addEventListener('click', () => go(addDays(cur, 1)));
  $('go-today').addEventListener('click', () => go(todayStr()));
  function go(s) { cur = s; renderAll(); }
  function renderAll() { renderHead(); renderTasks(); renderPalette(); renderGrid(); }

  // ───── 탭 ─────
  $('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
    document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('on', p.id === b.dataset.tab));
    try { localStorage.setItem('myday-tab', b.dataset.tab); } catch {}
    window.scrollTo(0, 0);
  });
  try { const t = localStorage.getItem('myday-tab'); if (t) document.querySelector(`[data-tab="${t}"]`)?.click(); } catch {}

  let toastTimer;
  function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el);
      Object.assign(el.style, { position: 'fixed', left: '50%', bottom: '24px', transform: 'translateX(-50%)', background: '#3b3a36', color: '#fff', padding: '6px 14px', borderRadius: '14px', fontSize: '16px', zIndex: 50, transition: 'opacity .3s' }); }
    el.textContent = msg; el.style.opacity = 1;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.style.opacity = 0), 1800);
  }

  // ───── 클라우드 (PLAN·YEAR 앱과 같은 서버, 별도 칸) ─────
  const cloud = (() => {
    const URL = 'https://dadrltcnnfsuedtaaxyp.supabase.co', KEY = 'sb_publishable_3-pIppwor5S7xl1NumRJEA_a3_RI9wX';
    let key = null, revision = 0, timer = null, saving = false, dirty = false;
    let mode = localStorage.getItem('myday-cloud-mode') === 'alt' ? 'alt' : 'main';
    const status = (t) => { $('cloud-status').textContent = t; };
    async function rpc(name, args) {
      const c = new AbortController(), to = setTimeout(() => c.abort(), 15000);
      try {
        const r = await fetch(URL + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: c.signal });
        const text = await r.text(); let d = null;
        try { d = text ? JSON.parse(text) : null; } catch { throw Error('서버 응답 오류 (HTTP ' + r.status + ')'); }
        if (!r.ok) throw Error((d?.code || r.status) + ': ' + (d?.message || text));
        return d;
      } catch (e) {
        if (e.name === 'AbortError') throw Error('서버 응답이 늦어요');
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
      if (!remote) return false;
      let changedLocal = false, localNewer = false;
      const all = new Set([...Object.keys(state.days), ...Object.keys(remote.days)]);
      for (const d of all) {
        const a = state.days[d], b = remote.days[d];
        if (b && (!a || (b.u || 0) > (a.u || 0))) { state.days[d] = b; changedLocal = true; }
        else if (a && (!b || (a.u || 0) > (b.u || 0))) localNewer = true;
      }
      if ((remote.su || 0) > (state.su || 0)) { state.settings = remote.settings; state.su = remote.su; changedLocal = true; }
      else if ((state.su || 0) > (remote.su || 0)) localNewer = true;
      if (changedLocal) { try { localStorage.setItem(LS, JSON.stringify(state)); } catch {} }
      return { changedLocal, localNewer };
    }
    async function read() {
      const d = await rpc('read_shared_planner', { p_key: key });
      return { revision: d ? d.revision : 0, data: d ? unpack(d.payload) : null };
    }
    async function save(retry = true) {
      if (!key || saving) { if (key) dirty = true; return; }
      saving = true; dirty = false; status('저장 중…');
      try {
        let rev;
        try { rev = await rpc('save_shared_planner', { p_key: key, p_payload: pack(), p_expected: revision }); }
        catch (e) {
          if (/CONFLICT/i.test(e.message)) throw e;
          if (mode === 'alt') throw e;
          mode = 'alt'; localStorage.setItem('myday-cloud-mode', 'alt');
          rev = await rpc('save_shared_planner', { p_key: key, p_payload: pack(), p_expected: revision });
        }
        revision = typeof rev === 'number' ? rev : revision + 1;
        status('클라우드 저장 완료 ☁️');
      } catch (e) {
        if (/CONFLICT/i.test(e.message) && retry) {
          const r = await read(); revision = r.revision; const m = merge(r.data);
          if (m && m.changedLocal) renderAll();
          saving = false; return save(false);
        }
        status('저장 실패: ' + e.message + ' (이 기기엔 저장됨)');
      } finally { saving = false; if (dirty) queue(); }
    }
    function queue() { if (!key) return; status('저장 대기…'); clearTimeout(timer); timer = setTimeout(save, 900); }
    async function open(name) {
      name = name.trim();
      if (!name) { key = null; localStorage.removeItem(LS_ROOM); status('이 기기에만 저장 중'); return; }
      status('연결 중…');
      try {
        key = await hash(name);
        const r = await read();
        revision = r.revision;
        const m = merge(r.data);
        localStorage.setItem(LS_ROOM, name);
        renderAll();
        if (!r.data || (m && m.localNewer)) await save(); else status('기록방 「' + name + '」 연결됨 ☁️');
      } catch (e) { status('연결 실패: ' + e.message); key = null; }
    }
    async function refresh() {
      if (!key || saving) return;
      try { const r = await read(); if (r.revision !== revision) { revision = r.revision; const m = merge(r.data); if (m?.changedLocal) renderAll(); if (m?.localNewer) queue(); } } catch {}
    }
    return { queue, open, refresh };
  })();

  $('room-btn').addEventListener('click', () => cloud.open($('room').value));
  $('room').addEventListener('keydown', (e) => { if (e.key === 'Enter') cloud.open($('room').value); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { cloud.refresh(); if (cur !== todayStr() && !day(cur)) go(todayStr()); } });

  renderAll();
  const saved = localStorage.getItem(LS_ROOM);
  if (saved) { $('room').value = saved; cloud.open(saved); }
})();
