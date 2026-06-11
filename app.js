/* Golazo26 — Match Center: 2026 World Cup schedule + live scores (ESPN public API) */
(() => {
  const API = 'https://site.api.espn.com/apis/site/v2/sports/soccer/fifa.world/scoreboard';
  const REFRESH_MS = 60_000;

  // Tournament window (ESPN groups match days by US time; we render kickoff in local tz)
  const FIRST_DAY = new Date(2026, 5, 11);  // Jun 11 2026
  const LAST_DAY  = new Date(2026, 6, 19);  // Jul 19 2026

  const STAGES = [
    { label: 'Group',    start: new Date(2026, 5, 11) },
    { label: 'Rd of 32', start: new Date(2026, 5, 28) },
    { label: 'Rd of 16', start: new Date(2026, 6, 4) },
    { label: 'Quarters', start: new Date(2026, 6, 9) },
    { label: 'Semis',    start: new Date(2026, 6, 14) },
    { label: '3rd Place', start: new Date(2026, 6, 18) },
    { label: 'Final',    start: new Date(2026, 6, 19) },
  ];

  const $ = (id) => document.getElementById(id);
  const list = $('matchList');
  const strip = $('dateStrip');
  const chips = $('stageChips');
  const statusEl = $('refreshStatus');

  let selected = clampDay(stripToDay(new Date()));
  let timer = null;
  let fetchSeq = 0;

  /* ---------- tabs ---------- */
  function showTab(name) {
    document.querySelectorAll('.tab').forEach((b) => {
      const on = b.dataset.tab === name;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on);
    });
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    $('panel-' + name).classList.add('active');
    history.replaceState(null, '', name === 'game' ? '#game' : '#matches');
  }
  document.querySelectorAll('.tab').forEach((btn) =>
    btn.addEventListener('click', () => showTab(btn.dataset.tab)));
  if (location.hash === '#game') showTab('game');

  /* ---------- helpers ---------- */
  function stripToDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function clampDay(d) { return d < FIRST_DAY ? FIRST_DAY : d > LAST_DAY ? LAST_DAY : d; }
  function ymd(d) {
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  }
  function sameDay(a, b) { return a.getTime() === b.getTime(); }
  const today = () => clampDay(stripToDay(new Date()));

  /* ---------- date strip ---------- */
  function buildStrip() {
    strip.innerHTML = '';
    for (let d = new Date(FIRST_DAY); d <= LAST_DAY; d.setDate(d.getDate() + 1)) {
      const day = new Date(d);
      const cell = document.createElement('button');
      cell.className = 'date-cell';
      if (sameDay(day, stripToDay(new Date()))) cell.classList.add('today-cell');
      if (sameDay(day, selected)) cell.classList.add('selected');
      cell.innerHTML = `
        <div class="dow">${day.toLocaleDateString(undefined, { weekday: 'short' })}</div>
        <div class="dom">${day.getDate()}</div>
        <div class="mon">${day.toLocaleDateString(undefined, { month: 'short' })}</div>`;
      cell.addEventListener('click', () => selectDay(day));
      cell.dataset.ts = day.getTime();
      strip.appendChild(cell);
    }
    queueMicrotask(scrollToSelected);
  }

  function scrollToSelected() {
    const sel = strip.querySelector('.date-cell.selected');
    if (sel) sel.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }

  function buildChips() {
    chips.innerHTML = '';
    STAGES.forEach((s) => {
      const c = document.createElement('button');
      c.className = 'chip';
      c.textContent = s.label;
      c.addEventListener('click', () => selectDay(s.start));
      chips.appendChild(c);
    });
    const todayChip = document.createElement('button');
    todayChip.className = 'chip';
    todayChip.textContent = '● Today';
    todayChip.addEventListener('click', () => selectDay(today()));
    chips.prepend(todayChip);
    syncChips();
  }

  function syncChips() {
    const cells = [...chips.children];
    const todayChip = cells[0];
    todayChip.classList.toggle('active', sameDay(selected, today()));
    STAGES.forEach((s, i) => {
      const next = STAGES[i + 1];
      const active = selected >= s.start && (!next || selected < next.start);
      cells[i + 1].classList.toggle('active', active && !todayChip.classList.contains('active'));
    });
  }

  function selectDay(day) {
    selected = clampDay(stripToDay(day));
    strip.querySelectorAll('.date-cell').forEach((c) =>
      c.classList.toggle('selected', Number(c.dataset.ts) === selected.getTime()));
    syncChips();
    scrollToSelected();
    load(true);
  }

  /* ---------- fetch & render ---------- */
  async function load(showSpinner) {
    const seq = ++fetchSeq;
    if (showSpinner) list.innerHTML = '<div class="loading">Loading matches…</div>';
    statusEl.textContent = 'Updating…';
    try {
      const res = await fetch(`${API}?dates=${ymd(selected)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (seq !== fetchSeq) return; // a newer request superseded this one
      render(data.events || []);
      statusEl.textContent = 'Updated ' + new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    } catch (err) {
      if (seq !== fetchSeq) return;
      list.innerHTML = '<div class="empty">Couldn’t load scores — check your connection and tap Refresh.</div>';
      statusEl.textContent = 'Update failed';
    }
    scheduleAutoRefresh();
  }

  function render(events) {
    if (!events.length) {
      list.innerHTML = '<div class="empty">No matches on this day — rest day for the tournament. 🏖️</div>';
      return;
    }
    events.sort((a, b) => new Date(a.date) - new Date(b.date));
    list.innerHTML = '';
    events.forEach((ev) => {
      const comp = ev.competitions?.[0];
      if (!comp) return;
      const home = comp.competitors.find((c) => c.homeAway === 'home');
      const away = comp.competitors.find((c) => c.homeAway === 'away');
      const st = comp.status?.type || {};
      const state = st.state; // pre | in | post
      const card = document.createElement('div');
      card.className = 'match-card' + (state === 'in' ? ' live' : '');

      const kick = new Date(ev.date).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      let mid;
      if (state === 'pre') {
        mid = `<div class="mc-score">${kick}</div><div class="mc-time">Kickoff</div>`;
      } else if (state === 'in') {
        mid = `<div class="mc-score">${esc(home.score)} – ${esc(away.score)}</div>
               <div class="mc-time"><span class="mc-live-clock">● ${esc(comp.status.displayClock || 'LIVE')}</span></div>`;
      } else {
        mid = `<div class="mc-score">${esc(home.score)} – ${esc(away.score)}</div>
               <div class="mc-time">${esc(st.shortDetail || 'FT')}</div>`;
      }

      const venue = comp.venue ? `${comp.venue.fullName}${comp.venue.address ? ' · ' + comp.venue.address.city : ''}` : '';
      card.innerHTML = `
        <div class="mc-team home">
          <span class="mc-name">${esc(home.team.displayName)}</span>
          ${logo(home.team)}
        </div>
        <div class="mc-mid">${mid}</div>
        <div class="mc-team away">
          ${logo(away.team)}
          <span class="mc-name">${esc(away.team.displayName)}</span>
        </div>
        ${venue ? `<div class="mc-venue">${esc(venue)}</div>` : ''}`;
      list.appendChild(card);
    });
  }

  function logo(team) {
    return team.logo
      ? `<img src="${esc(team.logo)}" alt="" loading="lazy" onerror="this.style.display='none'">`
      : '';
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (ch) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  /* ---------- auto refresh (only while viewing today) ---------- */
  function scheduleAutoRefresh() {
    clearTimeout(timer);
    if (sameDay(selected, today())) timer = setTimeout(() => load(false), REFRESH_MS);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && sameDay(selected, today())) load(false);
  });

  /* ---------- wire up ---------- */
  $('refreshBtn').addEventListener('click', () => load(true));
  $('datePrev').addEventListener('click', () => selectDay(new Date(selected.getTime() - 86_400_000)));
  $('dateNext').addEventListener('click', () => selectDay(new Date(selected.getTime() + 86_400_000)));

  buildChips();
  buildStrip();
  load(true);
})();
