'use strict';
// Twin Gardens — a spot-the-difference game.
// Two code-drawn pictures sit side by side; click every difference in either
// panel before the timer runs out. Wrong clicks cost a heart and five seconds.
// Keyboard: arrows move the crosshair, Enter marks, H hint, P pause, M mute.

const { LEVELS, PANEL_W, PANEL_H } = window.TwinScenes;
const sound = window.TwinAudio.sound;

const W = 1280, H = 720;
const PANEL_Y = 104;
const PANELS = [
  { x: 24, y: PANEL_Y },
  { x: 24 + PANEL_W + 24, y: PANEL_Y },
];
const MAX_HEARTS = 5;
const MAX_HINTS = 3;
const WRONG_TIME_PENALTY = 5;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

// Offscreen copies of the two pictures, redrawn each frame so the magnifier
// can sample them and markers can sit cleanly on top.
const panelCanvas = [document.createElement('canvas'), document.createElement('canvas')];
for (const pc of panelCanvas) { pc.width = PANEL_W; pc.height = PANEL_H; }
const panelCtx = panelCanvas.map((pc) => pc.getContext('2d'));

// ---------- state ----------

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const shotMode = shot !== null;

const S = {
  screen: 'title', // title | play | clear | over | complete
  level: 0,
  found: new Set(),
  hearts: MAX_HEARTS,
  hints: MAX_HINTS,
  score: 0,
  levelStartScore: 0,
  combo: 0,
  timeLeft: 0,
  elapsed: 0,
  paused: false,
  message: '',
  messageUntil: 0,
  hintId: null,
  hintUntil: 0,
  wrongFlash: null, // {panel, x, y, until}
  particles: [],
  floaters: [], // score popups {x, y, text, until, color}
  shakeUntil: 0,
  foundAt: {},
  rings: [], // expanding genjutsu rings {x,y,start,color,maxR}
  displayScore: 0,
  flashUntil: 0,
  overlayAt: -9,
  transitionAt: -9,
  comboAt: -9,
  heartPopAt: -9,
  best: Number(localStorage.getItem('twin-gardens-best') || 0),
  unlocked: Math.min(LEVELS.length - 1, Number(localStorage.getItem('twin-gardens-unlocked') || 0)),
  stars: JSON.parse(localStorage.getItem('twin-gardens-stars') || '[]'),
  lastTickSecond: -1,
};

const mouse = { x: -100, y: -100, down: false };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const crosshair = { panel: 0, x: PANEL_W / 2, y: PANEL_H / 2, active: false };
let buttons = []; // {x, y, w, h, label, action, primary}
let view = { scale: 1, ox: 0, oy: 0 };

function level() { return LEVELS[S.level]; }
function remaining() { return level().diffs.length - S.found.size; }

// Remotion-style spring: overshoot then settle (stiffness/damping tuned by eye).
function spring01(x) {
  if (x >= 1) return 1;
  if (x <= 0) return 0;
  return 1 - Math.exp(-6.5 * x) * Math.cos(11 * x);
}
function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }
function clamp01(x) { return Math.max(0, Math.min(1, x)); }

function say(text) { statusEl.textContent = text; }
function toast(text, seconds = 2.4) {
  S.message = text;
  S.messageUntil = S.elapsed + seconds;
  say(text);
}

function startLevel(index, keepScore = true) {
  S.level = index;
  S.found = new Set();
  S.foundAt = {};
  S.hearts = MAX_HEARTS;
  S.hints = MAX_HINTS;
  S.combo = 0;
  S.timeLeft = level().time;
  S.paused = false;
  S.hintId = null;
  S.wrongFlash = null;
  S.particles = [];
  S.floaters = [];
  S.rings = [];
  S.transitionAt = S.elapsed;
  S.displayScore = keepScore ? S.score : 0;
  S.lastTickSecond = -1;
  if (!keepScore) S.score = 0;
  S.levelStartScore = S.score;
  S.screen = 'play';
  toast(`${level().name} — find ${level().diffs.length} differences!`, 2.6);
}

function starsFor() {
  if (S.hearts >= 5 && S.hints >= 2) return 3;
  if (S.hearts >= 3) return 2;
  return 1;
}

function levelCleared() {
  S.flashUntil = S.elapsed + 0.45;
  S.overlayAt = S.elapsed + 0.28; // hit-stop beat before the card springs in
  if (!reducedMotion) {
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, sp = 90 + Math.random() * 300;
      S.particles.push({ x: W / 2, y: 300, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 190,
        life: 1 + Math.random() * 0.8, age: 0, r: 2.4 + Math.random() * 3.6, petal: i % 3 === 0,
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 9,
        color: ['#ffd23e', '#ff8fab', '#7cc46a', '#ffffff', '#ffb703'][i % 5] });
    }
    S.rings.push({ x: W / 2, y: 300, start: S.elapsed, color: '#ffd23e', maxR: 340 });
    S.rings.push({ x: W / 2, y: 300, start: S.elapsed + 0.12, color: '#ff8fab', maxR: 260 });
  }
  const bonus = Math.round(S.timeLeft) * 10 + S.hearts * 50;
  S.score += bonus;
  const stars = starsFor();
  S.stars[S.level] = Math.max(S.stars[S.level] || 0, stars);
  S.unlocked = Math.max(S.unlocked, Math.min(LEVELS.length - 1, S.level + 1));
  localStorage.setItem('twin-gardens-stars', JSON.stringify(S.stars));
  localStorage.setItem('twin-gardens-unlocked', String(S.unlocked));
  if (S.level === LEVELS.length - 1) {
    S.screen = 'complete';
    if (S.score > S.best) {
      S.best = S.score;
      localStorage.setItem('twin-gardens-best', String(S.best));
    }
    sound.fanfare();
    say(`You finished Twin Gardens with ${S.score} points.`);
  } else {
    S.screen = 'clear';
    sound.levelClear();
    say(`${level().name} complete. Bonus ${bonus} points.`);
  }
}

function gameOver(reason) {
  S.screen = 'over';
  sound.gameOver();
  say(reason);
}

// ---------- actions ----------

function burst(panel, x, y, color = '#ffd23e') {
  if (reducedMotion) return;
  const px = PANELS[panel].x + x, py = PANELS[panel].y + y;
  for (let i = 0; i < 22; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 130;
    S.particles.push({
      x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50,
      life: 0.7 + Math.random() * 0.4, age: 0, r: 2 + Math.random() * 3.4,
      petal: i % 2 === 0, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 10,
      color: [color, '#ffffff', '#57ab67', '#ff8fab'][i % 4],
    });
  }
}

function markAt(panel, x, y) {
  if (S.screen !== 'play' || S.paused) return;
  sound.unlock();
  // Nearest unfound difference whose circle contains the click wins, so
  // neighbouring differences never steal each other's clicks.
  let bestDiff = null, bestDist = Infinity;
  for (const d of level().diffs) {
    if (S.found.has(d.id)) continue;
    const dist = Math.hypot(x - d.x, y - d.y);
    if (dist <= d.r && dist < bestDist) { bestDiff = d; bestDist = dist; }
  }
  if (bestDiff) {
    S.found.add(bestDiff.id);
    S.foundAt[bestDiff.id] = S.elapsed;
    S.combo += 1;
    const gained = 100 + (S.combo - 1) * 25;
    S.score += gained;
    if (S.hintId === bestDiff.id) S.hintId = null;
    sound.found(S.combo);
    S.comboAt = S.elapsed;
    burst(panel, bestDiff.x, bestDiff.y);
    if (!reducedMotion) {
      for (const pp of PANELS) {
        S.rings.push({ x: pp.x + bestDiff.x, y: pp.y + bestDiff.y, start: S.elapsed, color: '#2fbf71', maxR: bestDiff.r * 2.6 });
        S.rings.push({ x: pp.x + bestDiff.x, y: pp.y + bestDiff.y, start: S.elapsed + 0.1, color: '#ffd23e', maxR: bestDiff.r * 1.9 });
      }
    }
    S.floaters.push({
      x: PANELS[panel].x + bestDiff.x, y: PANELS[panel].y + bestDiff.y - bestDiff.r - 8,
      text: `+${gained}`, until: S.elapsed + 1.1, color: '#ffe66d',
    });
    toast(bestDiff.label, 2.2);
    if (remaining() === 0) levelCleared();
    return;
  }
  // Already-found spot: gentle reminder, no penalty.
  for (const d of level().diffs) {
    if (S.found.has(d.id) && Math.hypot(x - d.x, y - d.y) <= d.r) {
      toast('Already found that one.', 1.4);
      sound.click();
      return;
    }
  }
  S.combo = 0;
  S.hearts -= 1;
  S.timeLeft = Math.max(0, S.timeLeft - WRONG_TIME_PENALTY);
  S.wrongFlash = { panel, x, y, until: S.elapsed + 0.55 };
  S.heartPopAt = S.elapsed;
  if (!reducedMotion) S.rings.push({ x: PANELS[panel].x + x, y: PANELS[panel].y + y, start: S.elapsed, color: '#ff5d73', maxR: 64 });
  S.shakeUntil = S.elapsed + 0.32;
  sound.wrong();
  S.floaters.push({
    x: PANELS[panel].x + x, y: PANELS[panel].y + y - 26,
    text: `-${WRONG_TIME_PENALTY}s`, until: S.elapsed + 1, color: '#ff8fa3',
  });
  if (S.hearts <= 0) gameOver('Out of hearts. The twins keep their secrets this time.');
  else if (S.timeLeft <= 0) gameOver('Time is up.');
  else toast(`Not there — ${S.hearts} ${S.hearts === 1 ? 'heart' : 'hearts'} left.`, 1.6);
}

function useHint() {
  if (S.screen !== 'play' || S.paused) return;
  if (S.hints <= 0) { toast('No hints left this level.', 1.6); return; }
  const open = level().diffs.filter((d) => !S.found.has(d.id));
  if (!open.length) return;
  const pick = open[Math.floor(Math.random() * open.length)];
  S.hints -= 1;
  S.score = Math.max(S.levelStartScore, S.score - 50);
  S.hintId = pick.id;
  S.hintUntil = S.elapsed + 2.6;
  sound.hint();
  toast('Hint: watch the pulsing ring (−50).', 2);
}

// ---------- drawing: chrome ----------

function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(str, x, y, size, color, align = 'center', weight = 700, tracking = 0) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, -apple-system, sans-serif`;
  try { ctx.letterSpacing = tracking + 'px'; } catch (e) { /* older canvas */ }
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  try { ctx.letterSpacing = '0px'; } catch (e) { /* noop */ }
}
function pill(x, y, w, h, fill, stroke = 'rgba(255,217,102,0.35)') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
  rr(x, y, w, h, h / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  rr(x, y, w, h, h / 2);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
function heart(x, y, s, filled) {
  ctx.beginPath();
  ctx.moveTo(x, y + 10 * s);
  ctx.bezierCurveTo(x - 16 * s, y - 4 * s, x - 8 * s, y - 16 * s, x, y - 6 * s);
  ctx.bezierCurveTo(x + 8 * s, y - 16 * s, x + 16 * s, y - 4 * s, x, y + 10 * s);
  ctx.fillStyle = filled ? '#ff5d73' : 'rgba(255,255,255,0.18)';
  ctx.fill();
}
function starShape(x, y, r, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1d3529');
  g.addColorStop(0.6, '#24402f');
  g.addColorStop(1, '#17251f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 330, 80, W / 2, 330, 760);
  glow.addColorStop(0, 'rgba(255,217,102,0.14)');
  glow.addColorStop(0.55, 'rgba(124,196,106,0.05)');
  glow.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(247,240,220,0.05)';
  for (let gx = 18; gx < W; gx += 36) {
    for (let gy = 14; gy < H; gy += 36) {
      ctx.beginPath(); ctx.arc(gx + ((gy / 36) % 2) * 18, gy, 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // soft decorative leaves in the corners
  ctx.save();
  ctx.globalAlpha = 0.16;
  for (const [x, y, rot, s] of [[40, 40, 0.6, 1], [1240, 30, -0.8, 1.2], [30, 690, 2.4, 1.1], [1252, 692, 3.6, 0.9]]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    ctx.beginPath(); ctx.ellipse(0, 0, 46, 20, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7cc46a'; ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawPanels(t) {
  for (let i = 0; i < 2; i++) {
    const pc = panelCtx[i];
    pc.clearRect(0, 0, PANEL_W, PANEL_H);
    level().draw(pc, t, (id) => i === 1);
    const { x, y } = PANELS[i];
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    rr(x - 5, y - 5, PANEL_W + 10, PANEL_H + 10, 20);
    ctx.fillStyle = '#f7f0dc';
    ctx.fill();
    ctx.restore();
    ctx.save();
    rr(x, y, PANEL_W, PANEL_H, 15);
    ctx.clip();
    ctx.drawImage(panelCanvas[i], x, y);
    const light = ctx.createLinearGradient(x, y, x, y + PANEL_H);
    light.addColorStop(0, 'rgba(255,244,200,0.10)');
    light.addColorStop(0.45, 'rgba(255,255,255,0)');
    light.addColorStop(1, 'rgba(20,40,28,0.13)');
    ctx.fillStyle = light;
    ctx.fillRect(x, y, PANEL_W, PANEL_H);
    drawPetals(x, y, PANEL_W, PANEL_H, t, 14, 0.5);
    ctx.restore();
    rr(x - 5, y - 5, PANEL_W + 10, PANEL_H + 10, 20);
    ctx.strokeStyle = 'rgba(255,183,3,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    rr(x, y, PANEL_W, PANEL_H, 15);
    ctx.strokeStyle = 'rgba(23,37,31,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // panel caption chip
    pill(x + 14, y + PANEL_H - 40, i === 0 ? 96 : 118, 28, 'rgba(23,37,31,0.72)');
    text(i === 0 ? 'ORIGINAL' : 'TWIN COPY', x + 14 + (i === 0 ? 48 : 59), y + PANEL_H - 25, 13, '#f7f0dc', 'center', 800, 1.6);
  }
  drawMarkers(t);
}

// Deterministic drifting petals. Same seed + same t in both panels, so the
// atmosphere is phase-locked and can never leak a difference.
function drawPetals(ox, oy, w, h, t, count, alpha) {
  if (reducedMotion) return;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const seed = i * 137.5;
    const speed = 14 + (i % 5) * 5;
    const px = ox + ((seed * 7.3 + t * speed) % (w + 60)) - 30;
    const py = oy + ((seed * 3.1 + t * (9 + (i % 4) * 4)) % (h + 40)) - 20
      + Math.sin(t * 1.4 + seed) * 12;
    const rot = t * (0.6 + (i % 3) * 0.35) + seed;
    const sway = 0.65 + 0.35 * Math.sin(t * 2.1 + seed * 2);
    ctx.save();
    ctx.translate(px, py); ctx.rotate(rot); ctx.scale(1, sway);
    ctx.globalAlpha = alpha * (0.35 + 0.3 * Math.sin(t + seed) ** 2);
    ctx.beginPath(); ctx.ellipse(0, 0, 7, 3.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? '#ffb7c9' : i % 3 === 1 ? '#ffe9a8' : '#bfe3b4';
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawRings() {
  if (reducedMotion) return;
  for (const r of S.rings) {
    const age = (S.elapsed - r.start) / 0.65;
    if (age < 0 || age > 1) continue;
    const rad = 8 + easeOutCubic(age) * r.maxR;
    ctx.save();
    ctx.globalAlpha = (1 - age) * 0.85;
    ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
    ctx.strokeStyle = r.color; ctx.lineWidth = 4.5 * (1 - age) + 1; ctx.stroke();
    ctx.globalAlpha = (1 - age) * 0.35;
    ctx.beginPath(); ctx.arc(r.x, r.y, rad * 0.72, 0, Math.PI * 2);
    ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  }
}

function drawCriticalVignette(t) {
  if (S.screen !== 'play' || reducedMotion) return;
  const frac = S.timeLeft / level().time;
  const danger = Math.max(frac < 0.18 ? (0.18 - frac) / 0.18 : 0, S.hearts <= 2 ? 0.55 : 0);
  if (danger <= 0) return;
  const pulse = 0.75 + 0.25 * Math.sin(t * 5.2);
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.78);
  g.addColorStop(0, 'rgba(160,20,40,0)');
  g.addColorStop(1, `rgba(160,20,40,${0.42 * danger * pulse})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawDreamTransition(t) {
  if (reducedMotion) return;
  const age = (S.elapsed - S.transitionAt) / 0.7;
  if (age < 0 || age > 1) return;
  const a = Math.sin(age * Math.PI);
  ctx.fillStyle = `rgba(247,240,220,${0.34 * a})`;
  ctx.fillRect(0, 0, W, H);
  drawPetals(0, 0, W, H, t * 2.2, 42, 0.95 * a + 0.1);
}

function drawMarkers(t) {
  for (const d of level().diffs) {
    const isFound = S.found.has(d.id);
    const isHint = S.hintId === d.id && S.elapsed < S.hintUntil;
    if (!isFound && !isHint) continue;
    for (const p of PANELS) {
      const cx = p.x + d.x, cy = p.y + d.y;
      if (isFound) {
        const age = clamp01((S.elapsed - (S.foundAt[d.id] ?? -9)) / 0.55);
        const pop = reducedMotion ? 1 : 0.35 + 0.65 * spring01(age);
        ctx.save();
        ctx.translate(cx, cy); ctx.scale(pop, pop); ctx.translate(-cx, -cy);
        ctx.beginPath(); ctx.arc(cx, cy, d.r * 0.78, 0, Math.PI * 2);
        ctx.strokeStyle = '#2fbf71'; ctx.lineWidth = 5; ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, d.r * 0.78, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.8; ctx.stroke();
        // check badge
        ctx.beginPath(); ctx.arc(cx + d.r * 0.55, cy - d.r * 0.55, 13, 0, Math.PI * 2);
        ctx.fillStyle = '#2fbf71'; ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx + d.r * 0.55 - 6, cy - d.r * 0.55);
        ctx.lineTo(cx + d.r * 0.55 - 1.5, cy - d.r * 0.55 + 5);
        ctx.lineTo(cx + d.r * 0.55 + 7, cy - d.r * 0.55 - 5);
        ctx.stroke();
        ctx.restore();
      } else {
        const pulse = d.r * (0.85 + 0.22 * Math.sin(t * 7));
        ctx.beginPath(); ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 5;
        ctx.setLineDash([12, 9]); ctx.lineDashOffset = -t * 40; ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
  if (S.wrongFlash && S.elapsed < S.wrongFlash.until) {
    const f = S.wrongFlash;
    const cx = PANELS[f.panel].x + f.x, cy = PANELS[f.panel].y + f.y;
    ctx.strokeStyle = '#ff5d73'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy - 15); ctx.lineTo(cx + 15, cy + 15);
    ctx.moveTo(cx + 15, cy - 15); ctx.lineTo(cx - 15, cy + 15);
    ctx.stroke();
  }
}

function drawMagnifier() {
  if (S.screen !== 'play' || S.paused || crosshair.active) return;
  for (let i = 0; i < 2; i++) {
    const p = PANELS[i];
    const lx = mouse.x - p.x, ly = mouse.y - p.y;
    if (lx < 0 || ly < 0 || lx > PANEL_W || ly > PANEL_H) continue;
    const R = 60, zoom = 2.15;
    ctx.save();
    ctx.beginPath(); ctx.arc(mouse.x, mouse.y, R, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(panelCanvas[i],
      lx - R / zoom, ly - R / zoom, (R * 2) / zoom, (R * 2) / zoom,
      mouse.x - R, mouse.y - R, R * 2, R * 2);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
    ctx.beginPath(); ctx.arc(mouse.x, mouse.y, R, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 5; ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.arc(mouse.x, mouse.y, R - 4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(247,240,220,0.9)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(mouse.x, mouse.y, R + 4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(23,37,31,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    // handle
    ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mouse.x + R * 0.72, mouse.y + R * 0.72);
    ctx.lineTo(mouse.x + R * 0.72 + 34, mouse.y + R * 0.72 + 34);
    ctx.stroke();
    // centre dot
    ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,93,115,0.95)'; ctx.fill();
  }
}

function drawCrosshair() {
  if (!crosshair.active || S.screen !== 'play') return;
  const p = PANELS[crosshair.panel];
  const cx = p.x + crosshair.x, cy = p.y + crosshair.y;
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.stroke();
  for (const [dx, dy] of [[0, -36], [0, 36], [-36, 0], [36, 0]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * 0.62, cy + dy * 0.62);
    ctx.lineTo(cx + dx, cy + dy);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd23e'; ctx.fill();
}

function drawHud() {
  // level name + progress dots
  text('TWIN GARDENS', 28, 20, 12, '#ffd23e', 'left', 800, 3.2);
  text(`LEVEL ${S.level + 1} · ${level().name.toUpperCase()}`, 28, 46, 25, '#f7f0dc', 'left', 800, 0.6);
  text(level().sub, 28, 70, 15, 'rgba(247,240,220,0.72)', 'left', 500);
  LEVELS.forEach((_, i) => {
    ctx.beginPath(); ctx.arc(34 + i * 24, 86, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = i === S.level ? '#ffd23e' : i < S.level ? '#57ab67' : 'rgba(255,255,255,0.25)';
    ctx.fill();
  });
  // remaining counter, centre stage
  const left = remaining();
  const cg = ctx.createLinearGradient(0, 14, 0, 76);
  cg.addColorStop(0, 'rgba(16,34,24,0.88)');
  cg.addColorStop(1, 'rgba(16,34,24,0.62)');
  pill(W / 2 - 168, 14, 336, 62, cg);
  text(String(left), W / 2 - 108, 46, 42, '#ffd23e', 'center', 900);
  text(left === 1 ? 'difference left' : 'differences left', W / 2 + 34, 38, 19, '#f7f0dc', 'center', 700);
  text(`found ${S.found.size} of ${level().diffs.length}`, W / 2 + 34, 62, 15, 'rgba(247,240,220,0.75)', 'center', 500);
  // timer bar
  const frac = Math.max(0, S.timeLeft / level().time);
  rr(W / 2 - 168, 84, 336, 10, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  if (frac > 0) {
    rr(W / 2 - 168, 84, 336 * frac, 10, 5);
    ctx.fillStyle = frac < 0.18 ? '#ff5d73' : frac < 0.4 ? '#ffb703' : '#57ab67';
    ctx.fill();
  }
  pill(W / 2 + 184, 22, 92, 46, 'rgba(16,34,24,0.66)');
  const secs = Math.ceil(S.timeLeft);
  text(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`,
    W / 2 + 230, 46, 28, frac < 0.18 ? '#ff8fa3' : '#f7f0dc', 'center', 800);
  // score, hearts, hints on the right, grouped in one card
  const rg = ctx.createLinearGradient(0, 12, 0, 98);
  rg.addColorStop(0, 'rgba(16,34,24,0.82)');
  rg.addColorStop(1, 'rgba(16,34,24,0.55)');
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
  rr(W - 252, 12, 228, 86, 20); ctx.fillStyle = rg; ctx.fill(); ctx.restore();
  rr(W - 252, 12, 228, 86, 20); ctx.strokeStyle = 'rgba(255,217,102,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(`SCORE ${Math.round(S.displayScore)}`, W - 44, 34, 23, '#f7f0dc', 'right', 800, 0.4);
  for (let i = 0; i < MAX_HEARTS; i++) {
    const popAge = clamp01((S.elapsed - S.heartPopAt) / 0.45);
    const hs = (!reducedMotion && i === S.hearts) ? 1 + 0.55 * Math.sin(popAge * Math.PI) : 1;
    heart(W - 196 + i * 34, 66, hs, i < S.hearts);
  }
  for (let i = 0; i < MAX_HINTS; i++) {
    const hx = W - 178 + i * 34;
    ctx.beginPath(); ctx.arc(hx, 88, 10, 0, Math.PI * 2);
    ctx.fillStyle = i < S.hints ? '#ffd23e' : 'rgba(255,255,255,0.18)';
    ctx.fill();
    text('?', hx, 89, 14, i < S.hints ? '#5a3a00' : 'rgba(255,255,255,0.5)');
  }
  text('HINTS', W - 44, 88, 12, 'rgba(247,240,220,0.7)', 'right', 700, 1.8);
  // footer: controls + message
  text('Click a difference in either picture · H hint · P pause · R restart · M sound · Arrows + Enter to mark',
    W / 2, H - 13, 14, 'rgba(247,240,220,0.55)', 'center', 500);
  if (S.message && S.elapsed < S.messageUntil) {
    ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(S.message).width + 44;
    pill(W / 2 - w / 2, PANEL_Y + PANEL_H + 10, w, 36, 'rgba(16,34,24,0.88)');
    text(S.message, W / 2, PANEL_Y + PANEL_H + 29, 18, '#ffe9a8');
  }
  if (S.combo >= 2 && S.screen === 'play') {
    const heat = Math.min(1, (S.combo - 2) / 5);
    const popAge = clamp01((S.elapsed - S.comboAt) / 0.5);
    const scale = reducedMotion ? 1 : 0.8 + 0.2 * spring01(popAge) + heat * 0.12 * Math.sin(S.elapsed * 9);
    ctx.save();
    ctx.translate(257, 87); ctx.scale(scale, scale); ctx.translate(-257, -87);
    const fg = ctx.createLinearGradient(198, 72, 316, 100);
    fg.addColorStop(0, `rgba(${150 + heat * 105},${30 + heat * 60},45,0.85)`);
    fg.addColorStop(1, `rgba(255,${120 - heat * 40},40,0.85)`);
    pill(198, 72, 118, 28, fg, 'rgba(255,217,102,0.75)');
    text(S.combo >= 5 ? `ON FIRE x${S.combo}` : `COMBO x${S.combo}`, 257, 87, 15, '#fff3d6', 'center', 900, 0.8);
    ctx.restore();
  }
}

function button(x, y, w, h, label, action, primary = false, dark = false) {
  buttons.push({ x, y, w, h, label, action });
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.save();
  ctx.shadowColor = primary ? 'rgba(255,183,3,0.45)' : 'rgba(0,0,0,0.3)';
  ctx.shadowBlur = hover ? 20 : 12; ctx.shadowOffsetY = hover ? 5 : 3;
  rr(x, y, w, h, h / 2);
  if (primary) {
    const bg = ctx.createLinearGradient(0, y, 0, y + h);
    bg.addColorStop(0, hover ? '#ffd23e' : '#ffc93e');
    bg.addColorStop(1, hover ? '#ffb703' : '#f59e0b');
    ctx.fillStyle = bg;
  } else {
    ctx.fillStyle = dark ? (hover ? 'rgba(44,95,70,0.18)' : 'rgba(44,95,70,0.09)') : (hover ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.13)');
  }
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = primary ? 'rgba(90,58,0,0.35)' : dark ? 'rgba(44,95,70,0.45)' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, 20, primary ? '#4a2f00' : dark ? '#2c5f46' : '#f7f0dc', 'center', 800);
}

function overlayCard(w, h) {
  const age = clamp01((S.elapsed - S.overlayAt) / 0.55);
  if (!reducedMotion && age < 1) {
    const sc = 0.82 + 0.18 * spring01(age);
    ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.translate(-W / 2, -H / 2);
  }
  ctx.fillStyle = 'rgba(12,22,17,0.62)';
  ctx.fillRect(0, 0, W, H);
  const x = (W - w) / 2, y = (H - h) / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 12;
  rr(x, y, w, h, 26);
  ctx.fillStyle = '#fdf6e3'; ctx.fill();
  ctx.restore();
  rr(x, y, w, h, 26);
  ctx.strokeStyle = 'rgba(255,183,3,0.7)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#ffb703';
  rr(x + w / 2 - 44, y + 16, 88, 5, 2.5); ctx.fill();
  return { x, y };
}

function drawTitle(t) {
  drawPanels(t);
  ctx.fillStyle = 'rgba(12,22,17,0.55)';
  ctx.fillRect(0, 0, W, H);
  text('TWIN GARDENS', W / 2, 168, 84, '#f7f0dc', 'center', 900, 2);
  text('SPOT THE DIFFERENCE', W / 2, 228, 30, '#ffd23e', 'center', 800, 6);
  ctx.fillStyle = 'rgba(255,210,62,0.8)';
  rr(W / 2 - 300, 222, 86, 3, 1.5); ctx.fill();
  rr(W / 2 + 214, 222, 86, 3, 1.5); ctx.fill();
  text('Six twin pictures. Every copy hides a handful of changes — find them all before time runs out.',
    W / 2, 276, 19, 'rgba(247,240,220,0.9)', 'center', 500);
  text('Wrong clicks cost a heart and 5 seconds. Hover for the magnifier, or use arrows + Enter.',
    W / 2, 304, 17, 'rgba(247,240,220,0.72)', 'center', 500);
  button(W / 2 - 150, 336, 300, 62, S.unlocked > 0 ? '▶  CONTINUE' : '▶  START GAME',
    () => startLevel(S.unlocked, false), true);
  if (S.best > 0) text(`Best score ${S.best}`, W / 2, 432, 18, '#ffe9a8', 'center', 700);
  // level select
  text('CHOOSE A PICTURE', W / 2, 478, 16, 'rgba(247,240,220,0.75)', 'center', 800);
  LEVELS.forEach((lv, i) => {
    const bx = W / 2 - 372 + i * 128, by = 502, bw = 116, bh = 92;
    const locked = i > S.unlocked;
    const hover = !locked && mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + bh;
    rr(bx, by, bw, bh, 16);
    ctx.fillStyle = locked ? 'rgba(255,255,255,0.07)' : hover ? 'rgba(255,183,3,0.32)' : 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1.6; ctx.stroke();
    text(String(i + 1), bx + bw / 2, by + 26, 26, locked ? 'rgba(247,240,220,0.4)' : '#ffd23e', 'center', 900);
    text(locked ? 'LOCKED' : lv.name, bx + bw / 2, by + 54, locked ? 18 : 14.5,
      locked ? 'rgba(247,240,220,0.5)' : '#f7f0dc', 'center', 700);
    if (!locked) {
      for (let s = 0; s < 3; s++) {
        starShape(bx + bw / 2 - 24 + s * 24, by + 76, 9,
          s < (S.stars[i] || 0) ? '#ffd23e' : 'rgba(255,255,255,0.22)');
      }
      buttons.push({ x: bx, y: by, w: bw, h: bh, label: lv.name, action: () => startLevel(i, false) });
    }
  });
}

function drawClear() {
  const { x, y } = overlayCard(560, 380);
  text('PICTURE COMPLETE!', W / 2, y + 64, 38, '#2c5f46', 'center', 900);
  text(`${level().name} — every difference found`, W / 2, y + 104, 18, '#5a6b5a', 'center', 500);
  for (let s = 0; s < 3; s++) {
    starShape(W / 2 - 56 + s * 56, y + 162, 30, s < starsFor() ? '#ffb703' : '#e3d9c2');
  }
  text(`Score ${S.score} · ${Math.ceil(S.timeLeft)}s to spare · ${S.hearts} hearts left`,
    W / 2, y + 218, 19, '#33415c', 'center', 700);
  button(x + 56, y + 262, 200, 56, '↻ REPLAY', () => { S.score = S.levelStartScore; startLevel(S.level); }, false, true);
  button(x + 304, y + 262, 200, 56, 'NEXT ▶', () => startLevel(S.level + 1), true);
}

function drawOver() {
  const { x, y } = overlayCard(560, 380);
  text(S.hearts <= 0 ? 'OUT OF HEARTS' : 'TIME IS UP', W / 2, y + 64, 38, '#c75146', 'center', 900);
  text(`${level().name} still hides ${remaining()} ${remaining() === 1 ? 'difference' : 'differences'}.`,
    W / 2, y + 106, 19, '#5a6b5a', 'center', 500);
  text(`Found ${S.found.size} of ${level().diffs.length} · Score ${S.score}`,
    W / 2, y + 150, 20, '#33415c', 'center', 700);
  text('Tip: sweep one corner at a time, and save hints for the last few.',
    W / 2, y + 192, 16.5, '#7a8a7a', 'center', 500);
  button(x + 56, y + 262, 200, 56, '⌂ MENU', () => { S.screen = 'title'; }, false, true);
  button(x + 304, y + 262, 200, 56, '↻ TRY AGAIN', () => { S.score = S.levelStartScore; startLevel(S.level); }, true);
}

function drawComplete() {
  const { x, y } = overlayCard(620, 420);
  text('TWIN GARDENS MASTER', W / 2, y + 66, 36, '#2c5f46', 'center', 900, 1);
  text('All six twin pictures solved. Sharp eyes!', W / 2, y + 106, 19, '#5a6b5a', 'center', 500);
  const totalStars = S.stars.reduce((a, b) => a + (b || 0), 0);
  for (let s = 0; s < 3; s++) {
    starShape(W / 2 - 56 + s * 56, y + 162, 30,
      totalStars >= [10, 15, 18][s] ? '#ffb703' : '#e3d9c2');
  }
  text(`Final score ${S.score} · ${totalStars} of 18 stars`, W / 2, y + 220, 22, '#33415c', 'center', 800);
  if (S.best > 0) text(`Best score ${S.best}`, W / 2, y + 252, 17, '#7a8a7a', 'center', 600);
  button(x + 66, y + 300, 220, 56, '⌂ MENU', () => { S.screen = 'title'; }, false, true);
  button(x + 334, y + 300, 220, 56, '↻ PLAY AGAIN', () => startLevel(0, false), true);
}

function drawPaused() {
  const { x, y } = overlayCard(440, 320);
  text('PAUSED', W / 2, y + 62, 38, '#2c5f46', 'center', 900);
  text(`${remaining()} differences still hiding`, W / 2, y + 102, 18, '#5a6b5a', 'center', 500);
  button(x + 90, y + 140, 260, 54, '▶ RESUME', () => { S.paused = false; }, true);
  button(x + 90, y + 210, 260, 54, '⌂ MENU', () => { S.paused = false; S.screen = 'title'; }, false, true);
}

function drawFx() {
  for (const p of S.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    if (p.petal) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0);
      ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.9, p.r, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  for (const f of S.floaters) {
    const age = 1.1 - (f.until - S.elapsed);
    ctx.globalAlpha = Math.max(0, 1 - age / 1.1);
    ctx.font = '900 24px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(16,34,24,0.85)';
    ctx.strokeText(f.text, f.x, f.y - age * 44);
    text(f.text, f.x, f.y - age * 44, 24, f.color, 'center', 900);
  }
  ctx.globalAlpha = 1;
}

// ---------- frame ----------

function render(t) {
  buttons = [];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#17251f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  if (!reducedMotion && S.elapsed < S.shakeUntil) {
    const k = (S.shakeUntil - S.elapsed) / 0.32;
    ctx.translate(Math.sin(S.elapsed * 90) * 7 * k, Math.cos(S.elapsed * 110) * 4 * k);
  }
  drawBackground();
  drawPetals(0, 0, W, H, shotMode ? 2.5 : S.elapsed, 22, 0.4);
  if (S.screen === 'title') {
    drawTitle(t);
  } else {
    drawPanels(t);
    drawRings();
    drawHud();
    drawMagnifier();
    drawCrosshair();
    drawFx();
    drawCriticalVignette(t);
    if (!reducedMotion && S.elapsed < S.flashUntil) {
      ctx.fillStyle = `rgba(255,244,200,${0.5 * (S.flashUntil - S.elapsed) / 0.45})`;
      ctx.fillRect(0, 0, W, H);
    }
    drawDreamTransition(t);
    if (S.screen === 'clear') drawClear();
    else if (S.screen === 'over') drawOver();
    else if (S.screen === 'complete') drawComplete();
    else if (S.paused) drawPaused();
  }
}

let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  if (!shotMode) {
    S.elapsed += dt;
    if (S.screen === 'play' && !S.paused) {
      S.timeLeft -= dt;
      const secs = Math.ceil(S.timeLeft);
      if (secs <= 10 && secs >= 1 && secs !== S.lastTickSecond) {
        S.lastTickSecond = secs;
        sound.tick();
      }
      if (S.timeLeft <= 0) {
        S.timeLeft = 0;
        gameOver('Time is up.');
      }
    }
    S.displayScore += (S.score - S.displayScore) * Math.min(1, dt * 7);
    if (Math.abs(S.score - S.displayScore) < 1) S.displayScore = S.score;
    S.rings = S.rings.filter((r) => S.elapsed - r.start < 0.8);
    for (const p of S.particles) {
      p.age += dt;
      if (p.vr) p.rot += p.vr * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
    }
    S.particles = S.particles.filter((p) => p.age < p.life);
    S.floaters = S.floaters.filter((f) => S.elapsed < f.until);
  }
  render(shotMode ? 2.5 : S.elapsed);
  requestAnimationFrame(frame);
}

// ---------- input ----------

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  view.scale = Math.min(canvas.width / W, canvas.height / H);
  view.ox = (canvas.width - W * view.scale) / 2;
  view.oy = (canvas.height - H * view.scale) / 2;
}
addEventListener('resize', resize);
resize();

function toGame(e) {
  const rect = canvas.getBoundingClientRect();
  const px = (e.clientX - rect.left) * (canvas.width / rect.width);
  const py = (e.clientY - rect.top) * (canvas.height / rect.height);
  return { x: (px - view.ox) / view.scale, y: (py - view.oy) / view.scale };
}

canvas.addEventListener('pointermove', (e) => {
  const p = toGame(e);
  mouse.x = p.x; mouse.y = p.y;
  crosshair.active = false;
});
canvas.addEventListener('pointerdown', (e) => {
  const p = toGame(e);
  mouse.x = p.x; mouse.y = p.y; mouse.down = true;
  sound.unlock();
  for (const b of buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      sound.click();
      b.action();
      return;
    }
  }
  if (S.screen === 'play' && !S.paused) {
    for (let i = 0; i < 2; i++) {
      const lx = p.x - PANELS[i].x, ly = p.y - PANELS[i].y;
      if (lx >= 0 && ly >= 0 && lx <= PANEL_W && ly <= PANEL_H) markAt(i, lx, ly);
    }
  }
});
addEventListener('pointerup', () => { mouse.down = false; });

addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  sound.unlock();
  if (key === 'm') { toast(sound.toggle() ? 'Sound off' : 'Sound on', 1.2); return; }
  if (S.screen === 'title') {
    if (key === 'enter' || key === ' ') startLevel(S.unlocked, false);
    return;
  }
  if (key === 'p' || key === 'escape') {
    if (S.screen === 'play') S.paused = !S.paused;
    return;
  }
  if (S.screen !== 'play') {
    if (key === 'enter' || key === ' ') {
      if (S.screen === 'clear') startLevel(S.level + 1);
      else if (S.screen === 'over') { S.score = S.levelStartScore; startLevel(S.level); }
      else if (S.screen === 'complete') startLevel(0, false);
    }
    return;
  }
  if (S.paused) return;
  if (key === 'h') useHint();
  else if (key === 'r') { S.score = S.levelStartScore; startLevel(S.level); }
  else if (key === 'tab') {
    e.preventDefault();
    crosshair.panel = 1 - crosshair.panel;
    crosshair.active = true;
  } else if (key.startsWith('arrow')) {
    crosshair.active = true;
    const step = e.shiftKey ? 42 : 15;
    if (key === 'arrowleft') crosshair.x -= step;
    if (key === 'arrowright') crosshair.x += step;
    if (key === 'arrowup') crosshair.y -= step;
    if (key === 'arrowdown') crosshair.y += step;
    crosshair.x = Math.max(8, Math.min(PANEL_W - 8, crosshair.x));
    crosshair.y = Math.max(8, Math.min(PANEL_H - 8, crosshair.y));
  } else if (key === 'enter' || key === ' ') {
    if (crosshair.active) markAt(crosshair.panel, crosshair.x, crosshair.y);
  }
});

// ---------- screenshot staging (?shot=cover|harbor|night|complete|start|play|end) ----------

function stageShot(name) {
  S.elapsed = 30;
  if (name === 'start') {
    S.level = 0; S.screen = 'title';
    return;
  }
  if (name === 'complete' || name === 'end') {
    S.level = LEVELS.length - 1;
    S.found = new Set(level().diffs.map((d) => d.id));
    S.score = 4850; S.best = 4850;
    S.stars = [3, 3, 2, 3, 2, 3];
    S.hearts = 4; S.hints = 1; S.timeLeft = 42;
    S.displayScore = 4850; S.overlayAt = S.elapsed - 1;
    S.screen = 'complete';
    return;
  }
  const stage = {
    cover: { level: 0, found: 3, score: 350, hearts: 5, hints: 3, time: 96 },
    play: { level: 0, found: 3, score: 350, hearts: 5, hints: 3, time: 96 },
    harbor: { level: 1, found: 3, score: 1250, hearts: 4, hints: 2, time: 88, mouse: 4 },
    kitchen: { level: 2, found: 4, score: 2100, hearts: 5, hints: 2, time: 74 },
    night: { level: 3, found: 4, score: 2980, hearts: 4, hints: 1, time: 81, mouse: 7 },
  }[name] || { level: 0, found: 3, score: 350, hearts: 5, hints: 3, time: 96 };
  S.level = stage.level;
  S.found = new Set(level().diffs.slice(0, stage.found).map((d) => d.id));
  S.score = stage.score;
  S.levelStartScore = stage.score - 350;
  S.hearts = stage.hearts;
  S.hints = stage.hints;
  S.timeLeft = stage.time;
  S.combo = 4;
  S.comboAt = S.elapsed - 0.18;
  S.displayScore = stage.score - 40;
  S.transitionAt = -9;
  level().diffs.slice(0, stage.found).forEach((d, i) => { S.foundAt[d.id] = S.elapsed - 0.12 - i * 0.06; });
  const lastD = level().diffs[stage.found - 1];
  for (const pp of PANELS) {
    S.rings.push({ x: pp.x + lastD.x, y: pp.y + lastD.y, start: S.elapsed - 0.16, color: '#2fbf71', maxR: lastD.r * 2.6 });
    S.rings.push({ x: pp.x + lastD.x, y: pp.y + lastD.y, start: S.elapsed - 0.06, color: '#ffd23e', maxR: lastD.r * 1.9 });
  }
  S.floaters.push({ x: PANELS[1].x + lastD.x, y: PANELS[1].y + lastD.y - lastD.r - 8, text: '+175', until: S.elapsed + 0.75, color: '#ffe66d' });
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    S.particles.push({ x: PANELS[1].x + lastD.x + Math.cos(a) * (18 + i % 5 * 9),
      y: PANELS[1].y + lastD.y + Math.sin(a) * (14 + i % 4 * 8),
      vx: 0, vy: 0, life: 1, age: 0.25, r: 2.6 + (i % 3), petal: i % 2 === 0,
      rot: a, vr: 0, color: ['#ffd23e', '#ff8fab', '#7cc46a', '#ffffff'][i % 4] });
  }
  S.screen = 'play';
  S.message = level().diffs[stage.found - 1].label;
  S.messageUntil = S.elapsed + 10;
  mouse.x = PANELS[1].x + level().diffs[stage.mouse ?? stage.found].x;
  mouse.y = PANELS[1].y + level().diffs[stage.mouse ?? stage.found].y;
}

if (shotMode) stageShot(shot);
requestAnimationFrame(frame);
