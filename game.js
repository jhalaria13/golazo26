/* Golazo26 — Penalty Shootout. You shoot, you save. Best of 5, then sudden death. */
(() => {
  const canvas = document.getElementById('pitch');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  /* ---------- geometry ---------- */
  const GOAL = { left: 170, right: 730, top: 130, line: 395 };       // goal mouth
  const SPOT = { x: W / 2, y: 505 };                                  // penalty spot
  const COLS = 3, ROWS = 2;
  const ZW = (GOAL.right - GOAL.left) / COLS;
  const ZH = (GOAL.line - GOAL.top) / ROWS;
  const zoneCenter = (z) => ({
    x: GOAL.left + (z % COLS) * ZW + ZW / 2,
    y: GOAL.top + Math.floor(z / COLS) * ZH + ZH / 2,
  });
  const pointZone = (p) => {
    const c = Math.min(COLS - 1, Math.max(0, Math.floor((p.x - GOAL.left) / ZW)));
    const r = Math.min(ROWS - 1, Math.max(0, Math.floor((p.y - GOAL.top) / ZH)));
    return r * COLS + c;
  };
  const inGoal = (p) =>
    p.x > GOAL.left + 6 && p.x < GOAL.right - 6 && p.y > GOAL.top + 6 && p.y < GOAL.line - 4;

  const TEAMS = [
    ['🇺🇸', 'USA'], ['🇲🇽', 'Mexico'], ['🇨🇦', 'Canada'], ['🇦🇷', 'Argentina'],
    ['🇧🇷', 'Brazil'], ['🇫🇷', 'France'], ['🏴󠁧󠁢󠁥󠁮󠁧󠁿', 'England'], ['🇪🇸', 'Spain'],
    ['🇩🇪', 'Germany'], ['🇵🇹', 'Portugal'], ['🇳🇱', 'Netherlands'], ['🇮🇹', 'Italy'],
    ['🇯🇵', 'Japan'], ['🇰🇷', 'South Korea'], ['🇲🇦', 'Morocco'], ['🇭🇷', 'Croatia'],
  ];

  // deep link: ?team=usa#game jumps straight into a match
  const qsTeam = new URLSearchParams(location.search).get('team');

  /* ---------- state ---------- */
  const S = {
    you: null, cpu: null,
    phase: 'idle',        // aim | flight | pick | cpuflight | over
    round: 0,             // kicks taken by you
    yourKicks: [], cpuKicks: [],   // true = goal
    aim: null,
    ball: null,           // {from,to,t,dur,scored,saveDive}
    keeper: { x: W / 2, y: GOAL.line - 52, dive: null, t: 0 },
    confetti: [],
    msgFlash: 0,
  };

  const $ = (id) => document.getElementById(id);
  const msg = (t, color) => {
    const el = $('gameMsg');
    el.textContent = t;
    el.style.color = color || 'var(--accent)';
  };

  /* ---------- team select ---------- */
  const grid = $('teamGrid');
  TEAMS.forEach(([flag, name]) => {
    const b = document.createElement('button');
    b.className = 'team-btn';
    b.innerHTML = `<span class="flag">${flag}</span><span class="tname">${name}</span>`;
    b.addEventListener('click', () => startMatch([flag, name]));
    grid.appendChild(b);
  });
  if (qsTeam) {
    const t = TEAMS.find(([, n]) => n.toLowerCase() === qsTeam.toLowerCase());
    if (t) startMatch(t);
  }

  function startMatch(team) {
    S.you = team;
    const pool = TEAMS.filter((t) => t[1] !== team[1]);
    S.cpu = pool[Math.floor(Math.random() * pool.length)];
    $('teamSelect').hidden = true;
    $('gameWrap').hidden = false;
    resetShootout();
  }

  function resetShootout() {
    S.round = 0; S.yourKicks = []; S.cpuKicks = []; S.confetti = [];
    S.phase = 'aim'; S.aim = null; S.ball = null;
    S.keeper = { x: W / 2, y: GOAL.line - 52, dive: null, t: 0 };
    $('sbYou').innerHTML = `<span class="flag">${S.you[0]}</span> ${S.you[1]}`;
    $('sbCpu').innerHTML = `${S.cpu[1]} <span class="flag">${S.cpu[0]}</span>`;
    updateBoard();
    msg('Your kick — click (or tap) inside the goal. Corners are harder to save… and to hit!');
  }

  $('restartBtn').addEventListener('click', resetShootout);
  $('changeTeamBtn').addEventListener('click', () => {
    $('gameWrap').hidden = true;
    $('teamSelect').hidden = false;
    S.phase = 'idle';
  });

  /* ---------- scoreboard ---------- */
  function updateBoard() {
    const g = (arr) => arr.filter(Boolean).length;
    $('sbScore').textContent = `${g(S.yourKicks)} – ${g(S.cpuKicks)}`;
    const marks = (arr, n) =>
      Array.from({ length: Math.max(n, arr.length) }, (_, i) =>
        i < arr.length ? (arr[i] ? '⚽' : '❌') : '·').join(' ');
    $('sbPens').textContent = `${marks(S.yourKicks, 5)}  |  ${marks(S.cpuKicks, 5)}`;
  }

  /* ---------- outcome logic ---------- */
  function decideWinner() {
    const y = S.yourKicks, c = S.cpuKicks;
    const yg = y.filter(Boolean).length, cg = c.filter(Boolean).length;
    if (y.length >= 5 && c.length >= 5 && y.length === c.length) {
      if (yg !== cg) return yg > cg ? 'you' : 'cpu';
    }
    // early decision inside first 5
    if (y.length <= 5 && c.length <= 5) {
      const yLeft = 5 - y.length, cLeft = 5 - c.length;
      if (yg > cg + cLeft) return 'you';
      if (cg > yg + yLeft) return 'cpu';
    }
    return null;
  }

  function endShootout(winner) {
    S.phase = 'over';
    if (winner === 'you') {
      msg(`🏆 ${S.you[1]} win the shootout! GOLAZO!`, 'var(--accent2)');
      spawnConfetti();
    } else {
      msg(`💔 ${S.cpu[1]} take it. Tap “New shootout” for revenge.`, 'var(--live)');
    }
  }

  function afterKick() {
    updateBoard();
    const w = decideWinner();
    if (w) return endShootout(w);
    setTimeout(() => {
      if (S.yourKicks.length > S.cpuKicks.length) startCpuTurn();
      else {
        S.phase = 'aim';
        S.keeper = { x: W / 2, y: GOAL.line - 52, dive: null, t: 0 };
        const sd = S.yourKicks.length >= 5 ? ' Sudden death!' : '';
        msg(`Your kick.${sd} Click inside the goal to shoot.`);
      }
    }, 1300);
  }

  /* ---------- player shooting ---------- */
  function shoot(target) {
    const scatter = 26;
    const final = {
      x: target.x + (Math.random() - 0.5) * scatter * 2,
      y: target.y + (Math.random() - 0.5) * scatter * 2,
    };
    const offTarget = !inGoal(final);

    // keeper AI: 38% reads your true zone, else picks one of the 6
    const yourZone = pointZone(target);
    const dive = Math.random() < 0.38 ? yourZone : Math.floor(Math.random() * 6);
    const dc = zoneCenter(dive);

    let scored;
    if (offTarget) scored = false;
    else if (dive === pointZone(final)) {
      // same zone: corners beat the keeper more often
      const edge = Math.min(final.x - GOAL.left, GOAL.right - final.x, final.y - GOAL.top);
      const saveProb = edge < 55 ? 0.45 : 0.85;
      scored = Math.random() > saveProb;
    } else scored = true;

    S.phase = 'flight';
    S.ball = { from: { ...SPOT }, to: final, t: 0, dur: 620, scored, offTarget, saved: !scored && !offTarget, mine: true };
    S.keeper.dive = dc; S.keeper.t = 0;
  }

  /* ---------- CPU turn ---------- */
  function startCpuTurn() {
    S.phase = 'pick';
    S.keeper = { x: W / 2, y: GOAL.line - 52, dive: null, t: 0 };
    msg(`🧤 ${S.cpu[1]} step up… click a zone to dive!`, 'var(--accent2)');
  }

  function cpuShoot(playerDiveZone) {
    const zone = Math.floor(Math.random() * 6);
    const c = zoneCenter(zone);
    const target = {
      x: c.x + (Math.random() - 0.5) * ZW * 0.55,
      y: c.y + (Math.random() - 0.5) * ZH * 0.55,
    };
    const blaze = Math.random() < 0.1; // CPU skies it sometimes
    if (blaze) { target.y = GOAL.top - 30 - Math.random() * 40; target.x += (Math.random() - 0.5) * 200; }

    let scored;
    if (blaze) scored = false;
    else if (playerDiveZone === zone) scored = Math.random() > 0.78; // right guess usually saves
    else if (Math.abs((playerDiveZone % COLS) - (zone % COLS)) === 0) scored = Math.random() > 0.25; // same column, wrong height
    else scored = true;

    S.phase = 'cpuflight';
    S.ball = { from: { ...SPOT }, to: target, t: 0, dur: 620, scored, offTarget: blaze, saved: !scored && !blaze, mine: false };
    S.keeper.dive = zoneCenter(playerDiveZone); S.keeper.t = 0;
  }

  /* ---------- input ---------- */
  function canvasPoint(ev) {
    const r = canvas.getBoundingClientRect();
    return { x: (ev.clientX - r.left) * (W / r.width), y: (ev.clientY - r.top) * (H / r.height) };
  }
  canvas.addEventListener('pointermove', (ev) => {
    if (S.phase === 'aim' || S.phase === 'pick') S.aim = canvasPoint(ev);
  });
  canvas.addEventListener('pointerleave', () => { S.aim = null; });
  canvas.addEventListener('pointerdown', (ev) => {
    const p = canvasPoint(ev);
    if (S.phase === 'aim') {
      msg('…');
      shoot(p);
    } else if (S.phase === 'pick') {
      const z = pointZone({
        x: Math.min(Math.max(p.x, GOAL.left + 1), GOAL.right - 1),
        y: Math.min(Math.max(p.y, GOAL.top + 1), GOAL.line - 1),
      });
      msg('…');
      cpuShoot(z);
    }
  });

  /* ---------- confetti ---------- */
  function spawnConfetti() {
    const colors = ['#ffd166', '#3ddc84', '#ff4d6d', '#4dabff', '#ffffff'];
    for (let i = 0; i < 160; i++) {
      S.confetti.push({
        x: Math.random() * W, y: -20 - Math.random() * H * 0.5,
        vy: 2 + Math.random() * 3, vx: (Math.random() - 0.5) * 2,
        s: 4 + Math.random() * 6, rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.2,
        c: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  /* ---------- drawing ---------- */
  function drawScene(now) {
    // sky + stands
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0a0f24'); sky.addColorStop(0.55, '#141d3f'); sky.addColorStop(1, '#0e1530');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    // crowd (deterministic dots)
    ctx.save();
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 60; i++) {
        const x = (i * 97 + row * 41) % W;
        const y = 14 + row * 18 + ((i * 53) % 7);
        const tw = (Math.floor(now / 400) + i + row) % 17 === 0; // a few camera flashes
        ctx.fillStyle = tw ? '#ffffff' : `hsl(${(i * 47 + row * 90) % 360} 35% ${28 + (i % 4) * 6}%)`;
        ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill();
      }
    }
    ctx.restore();
    // stand wall
    ctx.fillStyle = '#1c2750'; ctx.fillRect(0, 104, W, 14);

    // pitch
    const grass = ctx.createLinearGradient(0, 118, 0, H);
    grass.addColorStop(0, '#1c7a3d'); grass.addColorStop(1, '#0f5e2c');
    ctx.fillStyle = grass; ctx.fillRect(0, 118, W, H - 118);
    // mow stripes
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 8; i++) { if (i % 2) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 118 + i * 56, W, 56); } }
    ctx.globalAlpha = 1;
    // six-yard box hint
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3;
    ctx.strokeRect(GOAL.left - 60, GOAL.line, GOAL.right - GOAL.left + 120, 92);
    // penalty spot
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.beginPath(); ctx.arc(SPOT.x, SPOT.y - 18, 4, 0, 7); ctx.fill();

    drawNet();
    drawZones();
    drawKeeper();
    drawBall();
    drawReticle();
    drawConfetti();
  }

  function drawNet() {
    ctx.save();
    // net mesh
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1;
    for (let x = GOAL.left; x <= GOAL.right; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, GOAL.top); ctx.lineTo(x, GOAL.line); ctx.stroke();
    }
    for (let y = GOAL.top; y <= GOAL.line; y += 24) {
      ctx.beginPath(); ctx.moveTo(GOAL.left, y); ctx.lineTo(GOAL.right, y); ctx.stroke();
    }
    // frame
    ctx.strokeStyle = '#f4f6ff'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(GOAL.left, GOAL.line); ctx.lineTo(GOAL.left, GOAL.top);
    ctx.lineTo(GOAL.right, GOAL.top); ctx.lineTo(GOAL.right, GOAL.line);
    ctx.stroke();
    ctx.restore();
  }

  function drawZones() {
    if (S.phase !== 'pick') return;
    ctx.save();
    for (let z = 0; z < 6; z++) {
      const cx = GOAL.left + (z % COLS) * ZW, cy = GOAL.top + Math.floor(z / COLS) * ZH;
      const hover = S.aim && pointZone(S.aim) === z && S.aim.x > GOAL.left && S.aim.x < GOAL.right && S.aim.y > GOAL.top && S.aim.y < GOAL.line;
      ctx.fillStyle = hover ? 'rgba(61,220,132,.32)' : 'rgba(77,171,255,.12)';
      ctx.fillRect(cx + 4, cy + 4, ZW - 8, ZH - 8);
      ctx.strokeStyle = 'rgba(255,255,255,.25)';
      ctx.strokeRect(cx + 4, cy + 4, ZW - 8, ZH - 8);
    }
    ctx.restore();
  }

  function drawKeeper() {
    const k = S.keeper;
    let x = k.x, y = k.y, lean = 0;
    if (k.dive) {
      k.t = Math.min(1, k.t + 0.055);
      const e = 1 - Math.pow(1 - k.t, 3); // ease-out
      x = k.x + (k.dive.x - k.x) * e;
      y = k.y + (Math.min(k.dive.y + 28, GOAL.line - 30) - k.y) * e;
      lean = (k.dive.x - k.x) / (GOAL.right - GOAL.left) * 1.6;
    }
    ctx.save();
    ctx.translate(x, y); ctx.rotate(lean);
    // legs
    ctx.strokeStyle = '#11203f'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, 18); ctx.lineTo(-12, 46); ctx.moveTo(7, 18); ctx.lineTo(12, 46); ctx.stroke();
    // body
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.roundRect(-16, -18, 32, 40, 8); ctx.fill();
    // arms spread
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 8;
    const spread = k.dive ? 1.25 : 0.7;
    ctx.beginPath();
    ctx.moveTo(-14, -8); ctx.lineTo(-14 - 26 * spread, -8 - 26 * spread);
    ctx.moveTo(14, -8); ctx.lineTo(14 + 26 * spread, -8 - 26 * spread);
    ctx.stroke();
    // gloves
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-14 - 26 * spread, -8 - 26 * spread, 6, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(14 + 26 * spread, -8 - 26 * spread, 6, 0, 7); ctx.fill();
    // head
    ctx.fillStyle = '#e8b88a';
    ctx.beginPath(); ctx.arc(0, -30, 12, 0, 7); ctx.fill();
    ctx.restore();
  }

  function drawBall() {
    let x = SPOT.x, y = SPOT.y, r = 13;
    if (S.ball) {
      const b = S.ball;
      b.t = Math.min(1, b.t + 16.7 / b.dur);
      const e = b.t;
      x = b.from.x + (b.to.x - b.from.x) * e;
      y = b.from.y + (b.to.y - b.from.y) * e - Math.sin(e * Math.PI) * 60; // arc
      r = 13 - 5 * e; // depth shrink
      if (b.t >= 1 && !b.done) {
        b.done = true;
        resolveBall(b);
      }
    } else if (S.phase === 'pick' || S.phase === 'over') {
      y = SPOT.y; // ball back on the spot
    }
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(x, Math.min(y + r + 6, H - 6), r * 0.9, r * 0.35, 0, 0, 7); ctx.fill();
    // ball
    const g = ctx.createRadialGradient(x - 4, y - 4, 2, x, y, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#c9d2ea');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#39406a'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, 7); ctx.stroke();
  }

  function resolveBall(b) {
    setTimeout(() => {
      if (b.mine) {
        S.yourKicks.push(b.scored);
        if (b.offTarget) msg('😱 Off target!', 'var(--live)');
        else if (b.scored) msg('⚽ GOOOAL! ' + (Math.random() < 0.3 ? 'Top bins!' : 'Cool as you like.'), 'var(--accent)');
        else msg('🧤 Saved by the keeper!', 'var(--live)');
      } else {
        S.cpuKicks.push(b.scored);
        if (b.offTarget) msg(`🚀 ${S.cpu[1]} blaze it over!`, 'var(--accent)');
        else if (b.scored) msg(`⚽ ${S.cpu[1]} score. Wrong way!`, 'var(--live)');
        else msg('🧤 WHAT A SAVE! You guessed right!', 'var(--accent2)');
      }
      S.ball = null;
      afterKick();
    }, 60);
  }

  function drawReticle() {
    if (S.phase !== 'aim' || !S.aim) return;
    const p = S.aim;
    ctx.save();
    ctx.strokeStyle = inGoal(p) ? 'rgba(61,220,132,.95)' : 'rgba(255,77,109,.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, 7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - 24, p.y); ctx.lineTo(p.x - 8, p.y);
    ctx.moveTo(p.x + 8, p.y); ctx.lineTo(p.x + 24, p.y);
    ctx.moveTo(p.x, p.y - 24); ctx.lineTo(p.x, p.y - 8);
    ctx.moveTo(p.x, p.y + 8); ctx.lineTo(p.x, p.y + 24);
    ctx.stroke();
    ctx.restore();
  }

  function drawConfetti() {
    if (!S.confetti.length) return;
    S.confetti.forEach((c) => {
      c.x += c.vx; c.y += c.vy; c.rot += c.vr;
      ctx.save();
      ctx.translate(c.x, c.y); ctx.rotate(c.rot);
      ctx.fillStyle = c.c;
      ctx.fillRect(-c.s / 2, -c.s / 2, c.s, c.s * 0.6);
      ctx.restore();
    });
    S.confetti = S.confetti.filter((c) => c.y < H + 20);
  }

  /* ---------- main loop ---------- */
  function loop(now) {
    drawScene(now || 0);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
