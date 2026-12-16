'use strict';
(() => {
// Twin Gardens scenes: six hand-authored, code-drawn pictures.
// Every scene is drawn twice per frame — once as the original, once with its
// differences applied. `alt(id)` is true only on the altered copy, so each
// difference lives exactly where the picture changes. Panel space is 604x548.
// Animated details (clouds, water, fireflies) use the same phase on both
// copies, so motion itself is never a difference.

const PANEL_W = 604;
const PANEL_H = 548;

// ---------- small drawing helpers ----------

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
function circ(c, x, y, r, fill) {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
}
function ell(c, x, y, rx, ry, fill, rot = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
}
function poly(c, pts, fill) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
}
function line(c, x1, y1, x2, y2, stroke, w = 3) {
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
  c.strokeStyle = stroke; c.lineWidth = w; c.lineCap = 'round'; c.stroke();
}
function grad(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [o, col] of stops) g.addColorStop(o, col);
  return g;
}
// Deterministic scatter: same pseudo-random values on both copies, every frame.
function rnd(seed) {
  let s = seed * 2654435761 % 4294967296;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
function cloud(c, x, y, s, fill = 'rgba(255,255,255,0.92)') {
  ell(c, x, y, 42 * s, 20 * s, fill);
  ell(c, x - 30 * s, y + 6 * s, 28 * s, 15 * s, fill);
  ell(c, x + 32 * s, y + 6 * s, 30 * s, 16 * s, fill);
  ell(c, x + 2 * s, y - 12 * s, 28 * s, 17 * s, fill);
}
function bird(c, x, y, s, col = '#3a4a5a') {
  c.beginPath();
  c.arc(x - 9 * s, y, 9 * s, Math.PI * 1.15, Math.PI * 1.95);
  c.arc(x + 9 * s, y, 9 * s, Math.PI * 1.05, Math.PI * 1.85);
  c.strokeStyle = col; c.lineWidth = 2.4 * s; c.lineCap = 'round'; c.stroke();
}
function tree(c, x, y, s, leaf = '#3e8e4f', leaf2 = '#57ab67') {
  rr(c, x - 7 * s, y - 62 * s, 14 * s, 66 * s, 6 * s); c.fillStyle = '#7a5230'; c.fill();
  circ(c, x, y - 105 * s, 46 * s, leaf);
  circ(c, x - 36 * s, y - 78 * s, 32 * s, leaf2);
  circ(c, x + 36 * s, y - 78 * s, 32 * s, leaf);
  circ(c, x - 12 * s, y - 122 * s, 26 * s, leaf2);
}
function pine(c, x, y, s, col = '#2c5f46', col2 = '#37755a') {
  rr(c, x - 6 * s, y - 26 * s, 12 * s, 28 * s, 4 * s); c.fillStyle = '#6b4630'; c.fill();
  poly(c, [[x, y - 150 * s], [x - 34 * s, y - 78 * s], [x + 34 * s, y - 78 * s]], col);
  poly(c, [[x, y - 118 * s], [x - 42 * s, y - 40 * s], [x + 42 * s, y - 40 * s]], col2);
  poly(c, [[x, y - 82 * s], [x - 48 * s, y - 8 * s], [x + 48 * s, y - 8 * s]], col);
}
function flower(c, x, y, s, petal, center = '#ffd23e') {
  line(c, x, y, x, y - 16 * s, '#3e8e4f', 3 * s);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    circ(c, x + Math.cos(a) * 8 * s, y - 22 * s + Math.sin(a) * 8 * s, 7 * s, petal);
  }
  circ(c, x, y - 22 * s, 5.5 * s, center);
}
function star(c, x, y, r, fill, rot = -Math.PI / 2) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = rot + (i / 10) * Math.PI * 2;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath(); c.fillStyle = fill; c.fill();
}
function cat(c, x, y, s, body = '#e8913a', collar = '#d64550') {
  ell(c, x, y, 30 * s, 20 * s, body);                       // body
  circ(c, x - 30 * s, y - 16 * s, 17 * s, body);            // head
  poly(c, [[x - 44 * s, y - 26 * s], [x - 40 * s, y - 42 * s], [x - 30 * s, y - 30 * s]], body);
  poly(c, [[x - 26 * s, y - 31 * s], [x - 18 * s, y - 44 * s], [x - 14 * s, y - 28 * s]], body);
  c.beginPath();                                            // tail
  c.arc(x + 34 * s, y - 6 * s, 16 * s, -0.4, 1.7);
  c.strokeStyle = body; c.lineWidth = 8 * s; c.lineCap = 'round'; c.stroke();
  circ(c, x - 36 * s, y - 18 * s, 2.6 * s, '#263238');      // eyes
  circ(c, x - 24 * s, y - 18 * s, 2.6 * s, '#263238');
  ell(c, x - 30 * s, y - 10 * s, 3.4 * s, 2.4 * s, '#c95f6e'); // nose
  if (collar) {                                             // collar + bell
    c.beginPath(); c.arc(x - 30 * s, y - 8 * s, 15 * s, 0.25, Math.PI - 0.25);
    c.strokeStyle = collar; c.lineWidth = 5 * s; c.stroke();
    circ(c, x - 30 * s, y + 8 * s, 5 * s, '#ffd23e');
  }
  ell(c, x - 16 * s, y + 18 * s, 10 * s, 5 * s, body);      // paws
  ell(c, x + 18 * s, y + 18 * s, 10 * s, 5 * s, body);
}

// ---------- level 1: Sunny Garden ----------

function drawGarden(c, t, alt) {
  c.fillStyle = grad(c, 0, 0, 0, PANEL_H, [[0, '#8fd3f4'], [0.55, '#cdeffd'], [1, '#eafbe7']]);
  c.fillRect(0, 0, PANEL_W, PANEL_H);
  // sun (difference: smaller and orange on the copy)
  const sunR = alt('sun') ? 27 : 38;
  c.save(); c.translate(92, 92); c.rotate(t * 0.05);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    line(c, Math.cos(a) * (sunR + 6), Math.sin(a) * (sunR + 6),
      Math.cos(a) * (sunR + 20), Math.sin(a) * (sunR + 20), alt('sun') ? '#f08c2e' : '#ffb703', 5);
  }
  c.restore();
  circ(c, 92, 92, sunR, alt('sun') ? '#fb8500' : '#ffd23e');
  circ(c, 92, 92, sunR - 9, alt('sun') ? '#ffa040' : '#ffe066');
  // clouds (difference: the right cloud is gone on the copy)
  cloud(c, 250 + Math.sin(t * 0.11) * 8, 74, 0.9);
  if (!alt('cloud')) cloud(c, 452 + Math.sin(t * 0.09 + 2) * 8, 96, 1.05);
  cloud(c, 548, 52, 0.62);
  bird(c, 330, 130 + Math.sin(t * 1.7) * 3, 1);
  bird(c, 372, 112 + Math.cos(t * 1.9) * 3, 0.8);
  // hills and lawn
  ell(c, 90, 420, 320, 150, '#8fd07a');
  ell(c, 540, 430, 320, 160, '#7cc46a');
  c.fillStyle = grad(c, 0, 380, 0, PANEL_H, [[0, '#69b857'], [1, '#4c9a44']]);
  c.fillRect(0, 392, PANEL_W, PANEL_H - 392);
  // cottage
  rr(c, 228, 238, 168, 132, 8); c.fillStyle = '#fff3d6'; c.fill();
  poly(c, [[212, 246], [312, 168], [412, 246]], '#c75146');
  poly(c, [[212, 246], [312, 168], [412, 246], [396, 246], [312, 182], [228, 246]], '#a93e35');
  rr(c, 356, 186, 26, 48, 4); c.fillStyle = '#9c6644'; c.fill(); // chimney
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.14 + i / 3) % 1;
    ell(c, 369 + p * 22, 178 - p * 46, 8 + p * 12, 6 + p * 8, `rgba(255,255,255,${0.75 - p * 0.6})`);
  }
  rr(c, 292, 296, 42, 74, 18); c.fillStyle = '#7a4a2b'; c.fill(); // door
  circ(c, 326, 336, 4, '#ffd23e');
  // windows (difference: left window turns pink)
  for (const wx of [248, 344]) {
    rr(c, wx, 262, 34, 40, 5); c.fillStyle = '#ffffff'; c.fill();
    rr(c, wx + 4, 266, 26, 32, 3);
    c.fillStyle = wx === 248 && alt('window') ? '#ff8fab' : '#a8dcf0'; c.fill();
    line(c, wx + 17, 266, wx + 17, 298, '#ffffff', 3);
    line(c, wx + 4, 282, wx + 30, 282, '#ffffff', 3);
  }
  // path
  poly(c, [[296, 370], [330, 370], [366, PANEL_H], [252, PANEL_H]], '#ecd9a8');
  const rp = rnd(7);
  for (let i = 0; i < 9; i++) ell(c, 282 + rp() * 56, 388 + i * 18, 13, 6, '#dec48e');
  // apple tree (difference: one apple turns green)
  tree(c, 112, 392, 1.25);
  const apples = [[78, 268], [128, 246], [152, 292], [96, 312], [132, 322], [66, 306]];
  apples.forEach(([ax, ay], i) => {
    circ(c, ax, ay, 9, i === 2 && alt('apple') ? '#7ac74f' : '#e63946');
    ell(c, ax - 3, ay - 3, 3, 2, 'rgba(255,255,255,0.55)');
  });
  tree(c, 512, 386, 1.05, '#357a46', '#4c9a5c');
  // fence (difference: one plank missing)
  for (let i = 0; i < 6; i++) {
    if (i === 2 && alt('fence')) continue;
    const fx = 24 + i * 34;
    rr(c, fx, 420, 20, 62, 4); c.fillStyle = '#f4ead5'; c.fill();
    poly(c, [[fx, 422], [fx + 10, 408], [fx + 20, 422]], '#f4ead5');
  }
  line(c, 18, 440, 222, 440, '#e3d3ae', 7);
  line(c, 18, 464, 222, 464, '#e3d3ae', 7);
  // tulip bed (difference: middle tulip changes colour)
  const tulips = ['#e63946', '#ffb703', '#e63946', '#ff7b9c', '#e63946', '#ffb703', '#ff7b9c'];
  tulips.forEach((col, i) => {
    const fx = 424 + i * 27, fy = 512 + (i % 2) * 12;
    flower(c, fx, fy, 1.05, i === 3 && alt('tulip') ? '#9b5de5' : col);
  });
  for (let i = 0; i < 7; i++) flower(c, 36 + i * 30, 528 - (i % 3) * 8, 0.8, i % 2 ? '#ff7b9c' : '#ffffff');
  // cat (difference: collar colour)
  cat(c, 516, 430, 0.95, '#e8913a', alt('cat') ? '#4361ee' : '#d64550');
  // watering can (difference: colour)
  const can = alt('can') ? '#ffb703' : '#2a9d8f';
  rr(c, 366, 458, 52, 42, 9); c.fillStyle = can; c.fill();
  poly(c, [[366, 470], [338, 446], [330, 456], [362, 486]], can);
  c.beginPath(); c.arc(392, 456, 20, Math.PI, 0);
  c.strokeStyle = can; c.lineWidth = 7; c.stroke();
  ell(c, 392, 458, 18, 5, 'rgba(0,0,0,0.14)');
  // butterflies + grass
  for (const [bx, by, ph] of [[196, 330, 0], [452, 320, 2.1]]) {
    const flap = Math.sin(t * 9 + ph) * 0.7;
    const yy = by + Math.sin(t * 1.6 + ph) * 9;
    ell(c, bx - 8, yy, 10, 6, '#ff8fab', -0.5 - flap * 0.4);
    ell(c, bx + 8, yy, 10, 6, '#ff8fab', 0.5 + flap * 0.4);
    ell(c, bx, yy, 3, 8, '#5a3a5a');
  }
  const rg = rnd(21);
  c.strokeStyle = '#3f8f3a'; c.lineWidth = 2.4; c.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const gx = rg() * PANEL_W, gy = 404 + rg() * 138;
    c.beginPath(); c.moveTo(gx, gy); c.quadraticCurveTo(gx + 3, gy - 9, gx + 6, gy - 13); c.stroke();
  }
}

// ---------- level 2: Harbor Morning ----------

function drawHarbor(c, t, alt) {
  c.fillStyle = grad(c, 0, 0, 0, 330, [[0, '#ffd9a0'], [0.6, '#ffe9c4'], [1, '#cdeffd']]);
  c.fillRect(0, 0, PANEL_W, 330);
  circ(c, 520, 84, 34, '#ffb703'); circ(c, 520, 84, 26, '#ffd23e');
  cloud(c, 180 + Math.sin(t * 0.08) * 7, 70, 0.85, 'rgba(255,244,224,0.95)');
  cloud(c, 380, 48, 0.6, 'rgba(255,244,224,0.9)');
  // gulls (difference: an extra gull on the copy)
  bird(c, 300, 118 + Math.sin(t * 1.8) * 3, 1.05, '#54677a');
  bird(c, 348, 96 + Math.cos(t * 2.1) * 3, 0.85, '#54677a');
  if (alt('gull')) bird(c, 452, 140 + Math.sin(t * 1.6 + 1) * 3, 0.95, '#54677a');
  // distant headland
  poly(c, [[0, 330], [0, 268], [120, 238], [250, 292], [330, 330]], '#7fae8e');
  poly(c, [[604, 330], [604, 282], [500, 252], [420, 300], [380, 330]], '#8fbc9c');
  // lighthouse (difference: middle stripe turns blue)
  poly(c, [[66, 356], [80, 168], [118, 168], [132, 356]], '#f7f3e8');
  c.save();
  c.beginPath(); c.moveTo(66, 356); c.lineTo(80, 168); c.lineTo(118, 168); c.lineTo(132, 356); c.closePath(); c.clip();
  c.fillStyle = '#e63946'; c.fillRect(60, 196, 80, 34);
  c.fillStyle = alt('lighthouse') ? '#4361ee' : '#e63946'; c.fillRect(60, 262, 80, 34);
  c.fillStyle = '#e63946'; c.fillRect(60, 326, 80, 34);
  c.restore();
  rr(c, 76, 138, 46, 34, 5); c.fillStyle = '#33415c'; c.fill();
  circ(c, 99, 155, 11, '#ffe66d');
  poly(c, [[70, 140], [99, 112], [128, 140]], '#c75146');
  ell(c, 99, 362, 52, 14, '#8a8f98');
  // harbor house (difference: window goes dark)
  rr(c, 404, 248, 104, 84, 7); c.fillStyle = '#fdf0d5'; c.fill();
  poly(c, [[394, 252], [456, 206], [518, 252]], '#7a4a2b');
  rr(c, 440, 286, 30, 46, 13); c.fillStyle = '#5a7d8a'; c.fill();
  rr(c, 416, 264, 24, 26, 4); c.fillStyle = '#ffffff'; c.fill();
  rr(c, 419, 267, 18, 20, 3); c.fillStyle = alt('housewin') ? '#33415c' : '#ffe66d'; c.fill();
  rr(c, 476, 264, 24, 26, 4); c.fillStyle = '#ffffff'; c.fill();
  rr(c, 479, 267, 18, 20, 3); c.fillStyle = '#ffe66d'; c.fill();
  // sea
  c.fillStyle = grad(c, 0, 330, 0, PANEL_H, [[0, '#4fb3c9'], [1, '#22779b']]);
  c.fillRect(0, 330, PANEL_W, PANEL_H - 330);
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 3; c.lineCap = 'round';
  const rw = rnd(5);
  for (let i = 0; i < 26; i++) {
    const wx = rw() * PANEL_W, wy = 344 + rw() * 190, wl = 18 + rw() * 30;
    const off = Math.sin(t * 1.4 + i * 1.7) * 5;
    c.beginPath(); c.moveTo(wx + off, wy); c.quadraticCurveTo(wx + wl / 2 + off, wy - 5, wx + wl + off, wy); c.stroke();
  }
  // sailboat (difference: flag missing on the copy)
  const bob = Math.sin(t * 1.5) * 4;
  c.save(); c.translate(292, 372 + bob); c.rotate(Math.sin(t * 1.5) * 0.02);
  line(c, 0, 0, 0, -128, '#7a4a2b', 6);
  poly(c, [[6, -124], [6, -14], [74, -14]], '#ffffff');
  poly(c, [[-6, -112], [-6, -14], [-58, -14]], '#ffd9a0');
  if (!alt('flag')) poly(c, [[0, -128], [34, -118], [0, -106]], '#e63946');
  poly(c, [[-72, 0], [82, 0], [58, 34], [-48, 34]], '#c75146');
  rr(c, -72, -6, 154, 10, 4); c.fillStyle = '#8a3b32'; c.fill();
  circ(c, -30, 16, 7, '#ffe9c4'); circ(c, 2, 16, 7, '#ffe9c4'); circ(c, 34, 16, 7, '#ffe9c4');
  c.restore();
  ell(c, 292, 424 + bob * 0.4, 86, 9, 'rgba(255,255,255,0.35)');
  // small rowboat
  c.save(); c.translate(492, 452 + Math.cos(t * 1.3) * 3);
  poly(c, [[-52, 0], [56, 0], [38, 26], [-36, 26]], '#2a9d8f');
  rr(c, -52, -6, 108, 9, 4); c.fillStyle = '#1f7a6e'; c.fill();
  line(c, 18, -4, 52, -30, '#7a4a2b', 5);
  c.restore();
  // dock, crates (difference: star on the crate), anchor (difference: missing)
  c.fillStyle = '#9c6644'; c.fillRect(0, 486, 252, 16);
  for (let i = 0; i < 5; i++) { c.fillStyle = '#7a4a2b'; c.fillRect(14 + i * 54, 486, 10, 44); }
  rr(c, 118, 438, 52, 48, 5); c.fillStyle = '#c98d54'; c.fill();
  rr(c, 118, 438, 52, 48, 5); c.strokeStyle = '#9c6644'; c.lineWidth = 4; c.stroke();
  line(c, 118, 462, 170, 462, '#9c6644', 4);
  if (!alt('crate')) star(c, 144, 462, 13, '#e63946');
  rr(c, 176, 452, 42, 34, 5); c.fillStyle = '#b57e46'; c.fill();
  circ(c, 54, 466, 17, 'none');
  c.beginPath(); c.arc(54, 466, 17, 0, Math.PI * 2); c.strokeStyle = '#e63946'; c.lineWidth = 9; c.stroke();
  c.beginPath(); c.arc(54, 466, 17, 0.4, 1.2); c.strokeStyle = '#ffffff'; c.stroke();
  c.beginPath(); c.arc(54, 466, 17, 2.6, 3.4); c.strokeStyle = '#ffffff'; c.stroke();
  if (!alt('anchor')) {
    c.strokeStyle = '#33415c'; c.lineWidth = 6; c.lineCap = 'round';
    line(c, 238, 430, 238, 478, '#33415c', 6);
    line(c, 220, 446, 256, 446, '#33415c', 6);
    c.beginPath(); c.arc(238, 462, 20, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    circ(c, 238, 424, 7, 'none');
    c.beginPath(); c.arc(238, 424, 7, 0, Math.PI * 2); c.lineWidth = 5; c.stroke();
  }
  // buoy (difference: colour) and jumping fish (difference: missing)
  const bb = Math.sin(t * 1.9 + 1) * 4;
  poly(c, [[522, 512 + bb], [540, 470 + bb], [558, 512 + bb]], alt('buoy') ? '#ffb703' : '#e63946');
  rr(c, 528, 490 + bb, 24, 9, 3); c.fillStyle = '#ffffff'; c.fill();
  circ(c, 540, 464 + bb, 6, '#ffe66d');
  if (!alt('fish')) {
    const fp = (t * 0.22) % 1;
    const fx = 356 + fp * 90, fy = 500 - Math.sin(fp * Math.PI) * 44;
    c.save(); c.translate(fx, fy); c.rotate((fp - 0.5) * 1.5);
    ell(c, 0, 0, 19, 9, '#8ecae6');
    poly(c, [[-16, 0], [-30, -10], [-30, 10]], '#5aa9cf');
    circ(c, 10, -2, 2.6, '#16324a');
    c.restore();
    ell(c, 356, 502, 16, 4, 'rgba(255,255,255,0.55)');
    ell(c, 446, 502, 16, 4, 'rgba(255,255,255,0.55)');
  }
}

// ---------- level 3: Cozy Kitchen ----------

function drawKitchen(c, t, alt) {
  c.fillStyle = grad(c, 0, 0, 0, PANEL_H, [[0, '#f7e3c3'], [1, '#eed3ac']]);
  c.fillRect(0, 0, PANEL_W, PANEL_H);
  // wall tiles
  c.strokeStyle = 'rgba(190,150,100,0.35)'; c.lineWidth = 2;
  for (let x = 0; x <= PANEL_W; x += 52) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 360); c.stroke(); }
  for (let y = 0; y <= 360; y += 52) { c.beginPath(); c.moveTo(0, y); c.lineTo(PANEL_W, y); c.stroke(); }
  // floor
  c.fillStyle = '#b57e46'; c.fillRect(0, 440, PANEL_W, PANEL_H - 440);
  c.strokeStyle = 'rgba(122,74,43,0.5)';
  for (let x = -80; x < PANEL_W; x += 84) { c.beginPath(); c.moveTo(x, 440); c.lineTo(x - 40, PANEL_H); c.stroke(); }
  line(c, 0, 440, PANEL_W, 440, '#8a5a33', 5);
  // window with curtains (difference: curtain dots gone)
  rr(c, 52, 64, 150, 190, 10); c.fillStyle = '#ffffff'; c.fill();
  rr(c, 62, 74, 130, 170, 7);
  c.fillStyle = grad(c, 0, 74, 0, 244, [[0, '#a8dcf0'], [1, '#dff6e3']]); c.fill();
  circ(c, 156, 112, 20, '#ffd23e');
  ell(c, 96, 226, 62, 26, '#8fd07a'); ell(c, 168, 232, 52, 22, '#7cc46a');
  tree(c, 84, 222, 0.42);
  line(c, 127, 74, 127, 244, '#ffffff', 7);
  line(c, 62, 159, 192, 159, '#ffffff', 7);
  for (const cx of [52, 168]) {
    poly(c, [[cx, 58], [cx + 34, 58], [cx + 26, 196], [cx + 8, 196]], '#e76f8a');
    if (cx !== 52 || !alt('curtain')) {
      for (let i = 0; i < 5; i++) circ(c, cx + 15 + (i % 2) * 9, 84 + i * 24, 4.4, '#ffd9e2');
    }
  }
  rr(c, 44, 50, 166, 12, 6); c.fillStyle = '#7a4a2b'; c.fill();
  // clock (difference: hands show a different time)
  circ(c, 316, 112, 46, '#ffffff');
  c.beginPath(); c.arc(316, 112, 46, 0, Math.PI * 2); c.strokeStyle = '#7a4a2b'; c.lineWidth = 7; c.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    circ(c, 316 + Math.sin(a) * 36, 112 - Math.cos(a) * 36, i % 3 === 0 ? 3.6 : 2, '#7a4a2b');
  }
  const hourA = alt('clock') ? (8.1 / 12) * Math.PI * 2 : (4.1 / 12) * Math.PI * 2;
  const minA = alt('clock') ? (50 / 60) * Math.PI * 2 : (10 / 60) * Math.PI * 2;
  line(c, 316, 112, 316 + Math.sin(hourA) * 22, 112 - Math.cos(hourA) * 22, '#33415c', 6);
  line(c, 316, 112, 316 + Math.sin(minA) * 33, 112 - Math.cos(minA) * 33, '#33415c', 4);
  circ(c, 316, 112, 5, '#e63946');
  // picture (difference: flower colour)
  rr(c, 428, 66, 112, 96, 8); c.fillStyle = '#7a4a2b'; c.fill();
  rr(c, 438, 76, 92, 76, 5); c.fillStyle = '#fdf6e3'; c.fill();
  flower(c, 484, 140, 1.7, alt('picture') ? '#4361ee' : '#e63946');
  ell(c, 458, 128, 10, 5, '#57ab67', -0.6); ell(c, 510, 128, 10, 5, '#57ab67', 0.6);
  // shelf with jars
  rr(c, 404, 216, 168, 12, 5); c.fillStyle = '#9c6644'; c.fill();
  const jars = [['#e63946', 424], ['#ffb703', 466], ['#2a9d8f', 508]];
  for (const [col, jx] of jars) {
    rr(c, jx, 176, 32, 40, 7); c.fillStyle = 'rgba(255,255,255,0.75)'; c.fill();
    rr(c, jx + 4, 192, 24, 20, 5); c.fillStyle = col; c.fill();
    rr(c, jx + 2, 168, 28, 10, 4); c.fillStyle = '#7a4a2b'; c.fill();
  }
  // counter and cabinets
  rr(c, 36, 352, 532, 20, 7); c.fillStyle = '#8a5a33'; c.fill();
  rr(c, 48, 372, 508, 78, 8); c.fillStyle = '#5a7d8a'; c.fill();
  for (let i = 0; i < 4; i++) {
    rr(c, 64 + i * 126, 386, 104, 50, 7); c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 3; c.stroke();
    circ(c, 116 + i * 126, 398, 5, '#ffd23e');
  }
  // stove + kettle (difference: kettle colour)
  rr(c, 486, 330, 72, 22, 6); c.fillStyle = '#33415c'; c.fill();
  circ(c, 506, 341, 9, '#1d2735'); circ(c, 538, 341, 9, '#1d2735');
  const kettle = alt('kettle') ? '#4361ee' : '#e63946';
  ell(c, 522, 312, 27, 21, kettle);
  poly(c, [[498, 306], [478, 292], [484, 284], [504, 296]], kettle);
  c.beginPath(); c.arc(522, 300, 19, Math.PI * 1.05, Math.PI * 1.95);
  c.strokeStyle = '#33415c'; c.lineWidth = 5; c.stroke();
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.3 + i / 3) % 1;
    ell(c, 480 + Math.sin(p * 6) * 4, 282 - p * 34, 5 + p * 6, 4 + p * 5, `rgba(255,255,255,${0.7 - p * 0.55})`);
  }
  // fruit bowl (difference: banana missing)
  ell(c, 330, 344, 58, 15, '#4361ee');
  ell(c, 330, 338, 58, 13, '#5a7df0');
  circ(c, 300, 322, 16, '#e63946'); circ(c, 332, 314, 17, '#ffb703'); circ(c, 360, 324, 15, '#7ac74f');
  line(c, 300, 308, 304, 298, '#5a7d3a', 4); line(c, 360, 311, 364, 301, '#5a7d3a', 4);
  if (!alt('banana')) {
    c.beginPath(); c.arc(330, 306, 34, 0.15 * Math.PI, 0.8 * Math.PI);
    c.strokeStyle = '#ffd23e'; c.lineWidth = 11; c.lineCap = 'round'; c.stroke();
  }
  // mug (difference: colour) and teapot
  const mug = alt('mug') ? '#9b5de5' : '#2a9d8f';
  rr(c, 132, 316, 38, 36, 7); c.fillStyle = mug; c.fill();
  c.beginPath(); c.arc(176, 334, 13, -1.2, 1.2); c.strokeStyle = mug; c.lineWidth = 7; c.stroke();
  star(c, 151, 334, 9, '#ffffff');
  ell(c, 226, 332, 30, 21, '#e76f8a');
  poly(c, [[200, 326], [182, 312], [188, 304], [206, 316]], '#e76f8a');
  circ(c, 226, 308, 7, '#c7516e');
  // hanging pans
  line(c, 250, 196, 380, 196, '#7a4a2b', 6);
  for (const px of [272, 322, 366]) {
    line(c, px, 196, px, 216, '#33415c', 5);
    circ(c, px, 240, 23, '#5a6b7d'); circ(c, px, 240, 16, '#42536a');
  }
  // chair with cushion (difference: cushion gone)
  rr(c, 96, 404, 14, 84, 6); c.fillStyle = '#7a4a2b'; c.fill();
  rr(c, 96, 404, 66, 13, 6); c.fillStyle = '#7a4a2b'; c.fill();
  rr(c, 92, 452, 76, 14, 6); c.fillStyle = '#9c6644'; c.fill();
  rr(c, 100, 466, 12, 44, 5); c.fillStyle = '#7a4a2b'; c.fill();
  rr(c, 148, 466, 12, 44, 5); c.fillStyle = '#7a4a2b'; c.fill();
  if (!alt('cushion')) { rr(c, 98, 436, 64, 18, 9); c.fillStyle = '#e76f8a'; c.fill(); }
  // rug (difference: stripe colour) + sleeping cat
  ell(c, 352, 502, 150, 34, '#c75146');
  ell(c, 352, 502, 118, 25, alt('rug') ? '#4361ee' : '#e8913a');
  ell(c, 352, 502, 84, 17, '#f4ead5');
  cat(c, 352, 492, 0.92, '#8d99ae', null);
  // plant on counter
  poly(c, [[66, 352], [76, 322], [104, 322], [114, 352]], '#c75146');
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.42;
    ell(c, 90 + Math.cos(a) * 22, 318 + Math.sin(a) * 22, 16, 7, i % 2 ? '#57ab67' : '#3e8e4f', a);
  }
}

// ---------- level 4: Night Camp ----------

function drawCamp(c, t, alt) {
  c.fillStyle = grad(c, 0, 0, 0, PANEL_H, [[0, '#101c3a'], [0.55, '#1d2f57'], [1, '#274067']]);
  c.fillRect(0, 0, PANEL_W, PANEL_H);
  // stars (difference: one constellation star missing)
  const rs = rnd(31);
  for (let i = 0; i < 90; i++) {
    const sx = rs() * PANEL_W, sy = rs() * 300, sr = 0.8 + rs() * 1.8;
    circ(c, sx, sy, sr, `rgba(255,255,255,${0.45 + 0.4 * Math.sin(t * 2 + i * 1.3) ** 2})`);
  }
  const cons = [[96, 70], [138, 96], [176, 78], [214, 112], [252, 92]];
  c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 2;
  c.beginPath();
  cons.forEach(([x, y], i) => { if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); });
  c.stroke();
  cons.forEach(([x, y], i) => {
    if (i === 2 && alt('star')) return;
    star(c, x, y, 8, '#ffe66d');
  });
  // moon (difference: crescent flips)
  circ(c, 508, 88, 38, '#f7ead0');
  circ(c, 508 + (alt('moon') ? -17 : 17), 78, 33, '#16264a');
  // mountains + ground
  poly(c, [[0, 380], [110, 240], [220, 380]], '#22355c');
  poly(c, [[150, 380], [300, 218], [450, 380]], '#1b2c4e');
  poly(c, [[380, 380], [500, 256], [604, 380]], '#22355c');
  poly(c, [[272, 252], [300, 218], [328, 252], [312, 244], [300, 256], [288, 244]], '#e8f1fb');
  c.fillStyle = grad(c, 0, 372, 0, PANEL_H, [[0, '#2c4a3e'], [1, '#1e362c']]);
  c.fillRect(0, 372, PANEL_W, PANEL_H - 372);
  // pines and owl (difference: owl missing)
  pine(c, 62, 430, 1.15, '#1d4034', '#26503f');
  pine(c, 552, 424, 1.25, '#1d4034', '#26503f');
  pine(c, 128, 404, 0.8, '#26503f', '#2f5f4b');
  if (!alt('owl')) {
    ell(c, 62, 318, 17, 22, '#8a6242');
    circ(c, 55, 308, 8, '#f4ead5'); circ(c, 69, 308, 8, '#f4ead5');
    circ(c, 55, 308, 3.4, '#1d2735'); circ(c, 69, 308, 3.4, '#1d2735');
    poly(c, [[58, 316], [66, 316], [62, 322]], '#ffb703');
    ell(c, 62, 332, 10, 12, '#c9a06c');
  }
  // tent (difference: door colour)
  poly(c, [[120, 452], [216, 318], [312, 452]], '#e76f51');
  poly(c, [[216, 318], [312, 452], [262, 452]], '#d95f43');
  poly(c, [[216, 356], [252, 452], [180, 452]], alt('tent') ? '#2a9d8f' : '#7a2e2e');
  line(c, 216, 356, 216, 452, 'rgba(0,0,0,0.25)', 4);
  line(c, 120, 452, 84, 486, '#c9a06c', 3); line(c, 312, 452, 348, 486, '#c9a06c', 3);
  poly(c, [[216, 318], [216, 292], [244, 300], [216, 308]], '#ffd23e');
  ell(c, 216, 458, 104, 12, 'rgba(0,0,0,0.25)');
  // campfire (difference: marshmallow stick missing)
  ell(c, 404, 478, 74, 16, 'rgba(0,0,0,0.3)');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ell(c, 404 + Math.cos(a) * 52, 474 + Math.sin(a) * 12, 13, 9, '#6b7280');
  }
  line(c, 372, 478, 436, 462, '#7a4a2b', 11);
  line(c, 436, 478, 372, 462, '#8a5a33', 11);
  const flick = Math.sin(t * 11) * 4 + Math.sin(t * 23) * 2;
  poly(c, [[404, 396 + flick], [376, 462], [432, 462]], '#f4842c');
  poly(c, [[404, 416 + flick], [386, 462], [422, 462]], '#ffb703');
  poly(c, [[404, 436 + flick * 0.6], [394, 462], [414, 462]], '#ffe66d');
  const glow = c.createRadialGradient(404, 450, 10, 404, 450, 150);
  glow.addColorStop(0, 'rgba(255,170,60,0.32)'); glow.addColorStop(1, 'rgba(255,170,60,0)');
  c.fillStyle = glow; c.fillRect(254, 300, 300, 248);
  if (!alt('mallow')) {
    line(c, 470, 502, 428, 446, '#c9a06c', 4);
    rr(c, 414, 430, 20, 16, 7); c.fillStyle = '#fff6ea'; c.fill();
  }
  // log bench + guitar (difference: guitar missing)
  rr(c, 300, 500, 130, 22, 11); c.fillStyle = '#7a4a2b'; c.fill();
  ell(c, 306, 511, 10, 11, '#c9a06c'); ell(c, 424, 511, 10, 11, '#c9a06c');
  if (!alt('guitar')) {
    c.save(); c.translate(140, 492); c.rotate(-0.5);
    ell(c, 0, 0, 26, 21, '#c98d54'); ell(c, 14, -14, 18, 15, '#c98d54');
    circ(c, 4, -4, 8, '#5a3a1e');
    rr(c, 22, -34, 44, 9, 4); c.fillStyle = '#7a4a2b'; c.fill();
    c.restore();
  }
  // lantern (difference: light colour) on a stump
  rr(c, 496, 470, 44, 40, 8); c.fillStyle = '#6b4630'; c.fill();
  ell(c, 518, 470, 22, 7, '#c9a06c');
  rr(c, 500, 424, 36, 44, 8); c.fillStyle = '#33415c'; c.fill();
  rr(c, 506, 430, 24, 32, 6); c.fillStyle = alt('lantern') ? '#8ecae6' : '#ffd23e'; c.fill();
  c.beginPath(); c.arc(518, 424, 13, Math.PI, 0); c.strokeStyle = '#33415c'; c.lineWidth = 5; c.stroke();
  // backpack (difference: colour)
  const pack = alt('pack') ? '#9b5de5' : '#2a9d8f';
  rr(c, 330, 442, 44, 56, 16); c.fillStyle = pack; c.fill();
  rr(c, 340, 472, 24, 20, 8); c.fillStyle = 'rgba(0,0,0,0.18)'; c.fill();
  rr(c, 342, 442, 20, 14, 7); c.fillStyle = 'rgba(255,255,255,0.25)'; c.fill();
  // fireflies (difference: fewer on the copy)
  const rf = rnd(47);
  const flies = alt('flies') ? 5 : 11;
  for (let i = 0; i < flies; i++) {
    const fx = 60 + rf() * 480 + Math.sin(t * 0.9 + i * 2.2) * 14;
    const fy = 300 + rf() * 170 + Math.cos(t * 1.1 + i * 1.7) * 10;
    circ(c, fx, fy, 3.2, `rgba(255,230,109,${0.45 + 0.45 * Math.sin(t * 3 + i * 2.6) ** 2})`);
  }
}

// ---------- level 5: Market Street ----------

function drawMarket(c, t, alt) {
  c.fillStyle = grad(c, 0, 0, 0, PANEL_H, [[0, '#ffe3b3'], [0.5, '#fff1d6'], [1, '#f7dcb0']]);
  c.fillRect(0, 0, PANEL_W, PANEL_H);
  circ(c, 66, 64, 28, '#ffb703'); circ(c, 66, 64, 21, '#ffd23e');
  // buildings
  const blocks = [
    [16, 120, 150, 330, '#f4a261'], [178, 88, 150, 362, '#e76f8a'],
    [340, 128, 128, 322, '#8ecae6'], [480, 100, 112, 350, '#a7c957'],
  ];
  for (const [x, y, w, h, col] of blocks) {
    rr(c, x, y, w, h, 8); c.fillStyle = col; c.fill();
    rr(c, x - 5, y - 12, w + 10, 18, 8); c.fillStyle = 'rgba(0,0,0,0.18)'; c.fill();
  }
  // windows; one has a cat (difference), one shutters change (difference)
  const wins = [[44, 160], [104, 160], [44, 238], [206, 140], [268, 140], [206, 218], [268, 218],
    [366, 176], [416, 176], [366, 252], [504, 152], [504, 232]];
  wins.forEach(([x, y], i) => {
    rr(c, x, y, 36, 48, 6); c.fillStyle = '#ffffff'; c.fill();
    rr(c, x + 4, y + 4, 28, 40, 4); c.fillStyle = '#bfe6f5'; c.fill();
    line(c, x + 18, y + 4, x + 18, y + 44, '#ffffff', 3);
    if (i === 5 && !alt('wincat')) cat(c, x + 18, y + 34, 0.52, '#5a4a6a', null);
  });
  // shutters on the blue building window
  const shut = alt('shutters');
  rr(c, shut ? 364 : 346, 246, 18, 60, 4); c.fillStyle = '#2a6f97'; c.fill();
  rr(c, shut ? 384 : 404, 246, 18, 60, 4); c.fillStyle = '#2a6f97'; c.fill();
  // bunting (difference: one flag colour)
  c.strokeStyle = 'rgba(90,60,40,0.7)'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(8, 66); c.quadraticCurveTo(302, 128, 596, 60); c.stroke();
  const flagCols = ['#e63946', '#ffb703', '#2a9d8f', '#4361ee', '#ff7b9c'];
  for (let i = 0; i < 11; i++) {
    const p = i / 10;
    const fx = 26 + p * 552;
    const fy = 70 + Math.sin(p * Math.PI) * 34 - p * 4;
    const sway = Math.sin(t * 2.2 + i) * 3;
    poly(c, [[fx - 13, fy], [fx + 13, fy], [fx + sway, fy + 30]],
      i === 6 && alt('bunting') ? '#111111' : flagCols[i % flagCols.length]);
  }
  // street
  c.fillStyle = '#cbb59a'; c.fillRect(0, 450, PANEL_W, PANEL_H - 450);
  c.strokeStyle = 'rgba(140,110,80,0.55)'; c.lineWidth = 3;
  for (let x = -40; x < PANEL_W; x += 76) { c.beginPath(); c.moveTo(x, 450); c.lineTo(x - 26, PANEL_H); c.stroke(); }
  line(c, 0, 450, PANEL_W, 450, '#a98a68', 5);
  // bakery stall: awning (difference: stripe colour), sign (difference: icon)
  for (let i = 0; i < 6; i++) {
    c.fillStyle = i % 2 ? '#ffffff' : (alt('awning') ? '#4361ee' : '#e63946');
    poly(c, [[36 + i * 34, 330], [70 + i * 34, 330], [76 + i * 34, 368], [30 + i * 34, 368]], c.fillStyle);
  }
  rr(c, 44, 368, 196, 84, 8); c.fillStyle = '#fff3d6'; c.fill();
  rr(c, 36, 442, 212, 16, 6); c.fillStyle = '#9c6644'; c.fill();
  circ(c, 142, 300, 30, '#7a4a2b');
  circ(c, 142, 300, 25, '#fdf0d5');
  if (alt('sign')) {
    ell(c, 142, 300, 17, 9, '#4361ee');
    poly(c, [[126, 300], [114, 291], [114, 309]], '#4361ee');
    circ(c, 152, 297, 2.6, '#16324a');
  } else {
    ell(c, 142, 302, 18, 11, '#e0a458');
    line(c, 130, 296, 136, 302, '#b57e46', 3.4);
    line(c, 142, 294, 148, 300, '#b57e46', 3.4);
    line(c, 154, 296, 160, 302, '#b57e46', 3.4);
  }
  // bread shelf
  for (let i = 0; i < 4; i++) {
    ell(c, 76 + i * 44, 404, 19, 12, '#e0a458');
    line(c, 68 + i * 44, 398, 74 + i * 44, 404, '#b57e46', 3);
  }
  for (let i = 0; i < 3; i++) circ(c, 92 + i * 46, 434, 13, '#c98d54');
  // fruit crates (difference: fruit colour)
  rr(c, 268, 404, 96, 54, 7); c.fillStyle = '#9c6644'; c.fill();
  line(c, 268, 422, 364, 422, '#7a4a2b', 5); line(c, 268, 440, 364, 440, '#7a4a2b', 5);
  const fruit = alt('fruit') ? '#e63946' : '#fb8500';
  for (let i = 0; i < 5; i++) circ(c, 288 + i * 17, 400 - (i % 2) * 8, 12, fruit);
  for (let i = 0; i < 4; i++) circ(c, 296 + i * 17, 384, 12, fruit);
  rr(c, 376, 418, 74, 40, 7); c.fillStyle = '#b57e46'; c.fill();
  for (let i = 0; i < 4; i++) circ(c, 394 + i * 16, 414, 11, '#7ac74f');
  // lamp (difference: lit on the copy)
  line(c, 540, 452, 540, 268, '#33415c', 8);
  c.beginPath(); c.arc(540, 262, 26, Math.PI, 0); c.strokeStyle = '#33415c'; c.lineWidth = 7; c.stroke();
  circ(c, 514, 268, 14, alt('lamp') ? '#ffe66d' : '#dfe7ee');
  if (alt('lamp')) {
    const g = c.createRadialGradient(514, 268, 4, 514, 268, 66);
    g.addColorStop(0, 'rgba(255,230,109,0.55)'); g.addColorStop(1, 'rgba(255,230,109,0)');
    c.fillStyle = g; c.fillRect(448, 202, 132, 132);
  }
  // bicycle (difference: basket flowers missing)
  c.strokeStyle = '#33415c'; c.lineWidth = 5; c.lineCap = 'round';
  circ(c, 452, 500, 27, 'none');
  c.beginPath(); c.arc(452, 500, 27, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(540, 500, 27, 0, Math.PI * 2); c.stroke();
  line(c, 452, 500, 492, 458, '#c75146', 6);
  line(c, 492, 458, 540, 500, '#c75146', 6);
  line(c, 492, 458, 500, 500, '#c75146', 6);
  line(c, 452, 500, 500, 500, '#c75146', 6);
  line(c, 486, 452, 504, 452, '#33415c', 7);
  line(c, 540, 500, 532, 456, '#33415c', 6);
  line(c, 520, 450, 546, 450, '#33415c', 7);
  poly(c, [[540, 458], [572, 458], [564, 486], [548, 486]], '#c98d54');
  if (!alt('basket')) {
    flower(c, 548, 462, 0.85, '#e63946');
    flower(c, 562, 460, 0.8, '#ffb703');
  }
  // barrel (difference: metal band missing)
  ell(c, 96, 512, 30, 10, '#9c6644');
  rr(c, 66, 476, 60, 40, 10); c.fillStyle = '#b57e46'; c.fill();
  ell(c, 96, 516, 30, 10, '#9c6644');
  if (!alt('barrel')) { rr(c, 66, 490, 60, 8, 4); c.fillStyle = '#5a6b7d'; c.fill(); }
  // pigeons
  for (const [px, py] of [[238, 512], [282, 524]]) {
    ell(c, px, py, 15, 10, '#8d99ae');
    circ(c, px + 14, py - 8, 7, '#6b7a90');
    poly(c, [[px - 14, py - 2], [px - 28, py - 8], [px - 26, py + 4]], '#6b7a90');
    circ(c, px + 16, py - 9, 1.8, '#1d2735');
  }
}

// ---------- level 6: Snowy Village ----------

function drawSnow(c, t, alt) {
  c.fillStyle = grad(c, 0, 0, 0, PANEL_H, [[0, '#a8c8ec'], [0.55, '#d8ecfa'], [1, '#f2f9ff']]);
  c.fillRect(0, 0, PANEL_W, PANEL_H);
  // moon (difference: star beside it missing)
  circ(c, 540, 76, 30, '#fdf6e3');
  circ(c, 552, 68, 26, '#b9d4f0');
  if (!alt('moonstar')) star(c, 486, 58, 11, '#ffe66d');
  const rs = rnd(61);
  for (let i = 0; i < 46; i++) circ(c, rs() * PANEL_W, rs() * 210, 1 + rs() * 1.6, 'rgba(255,255,255,0.8)');
  // hills and snowfield
  ell(c, 80, 430, 330, 150, '#e6f2fc');
  ell(c, 540, 440, 320, 160, '#dceefb');
  c.fillStyle = grad(c, 0, 400, 0, PANEL_H, [[0, '#f4faff'], [1, '#dcecfa']]);
  c.fillRect(0, 408, PANEL_W, PANEL_H - 408);
  // cabin (difference: chimney smoke missing; wreath missing)
  rr(c, 196, 262, 196, 140, 9); c.fillStyle = '#8a5a3b'; c.fill();
  for (let y = 282; y < 402; y += 24) line(c, 196, y, 392, y, 'rgba(0,0,0,0.16)', 4);
  poly(c, [[180, 272], [294, 182], [408, 272]], '#6b4630');
  poly(c, [[180, 272], [294, 182], [408, 272], [392, 272], [294, 196], [196, 272]], '#ffffff');
  rr(c, 344, 196, 28, 52, 5); c.fillStyle = '#7a4a2b'; c.fill();
  rr(c, 340, 188, 36, 12, 6); c.fillStyle = '#ffffff'; c.fill();
  if (!alt('smoke')) {
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.13 + i / 3) % 1;
      ell(c, 358 + p * 26, 180 - p * 52, 9 + p * 13, 7 + p * 9, `rgba(255,255,255,${0.85 - p * 0.65})`);
    }
  }
  rr(c, 272, 322, 46, 80, 20); c.fillStyle = '#5a3a1e'; c.fill();
  circ(c, 308, 364, 4.5, '#ffd23e');
  if (!alt('wreath')) {
    c.beginPath(); c.arc(295, 344, 15, 0, Math.PI * 2);
    c.strokeStyle = '#2c7a4b'; c.lineWidth = 9; c.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      circ(c, 295 + Math.cos(a) * 15, 344 + Math.sin(a) * 15, 3.4, '#e63946');
    }
    poly(c, [[295, 362], [284, 374], [295, 372], [306, 374]], '#e63946');
  }
  for (const wx of [216, 336]) {
    rr(c, wx, 292, 38, 44, 6); c.fillStyle = '#ffffff'; c.fill();
    rr(c, wx + 4, 296, 30, 36, 4); c.fillStyle = '#ffe9a8'; c.fill();
    line(c, wx + 19, 296, wx + 19, 332, '#ffffff', 3.4);
    line(c, wx + 4, 314, wx + 34, 314, '#ffffff', 3.4);
    rr(c, wx - 3, 284, 44, 10, 5); c.fillStyle = '#ffffff'; c.fill();
  }
  // icicles (difference: fewer on the copy)
  const icicles = alt('icicles') ? [212, 252, 332] : [212, 232, 252, 312, 332, 352];
  for (const ix of icicles) poly(c, [[ix, 272], [ix + 9, 272], [ix + 4.5, 296]], 'rgba(190,225,250,0.95)');
  // decorated pine (difference: ornament colour)
  pine(c, 96, 452, 1.5, '#256b4a', '#2f7d57');
  ell(c, 96, 316, 30, 9, '#ffffff'); ell(c, 96, 366, 40, 10, '#ffffff');
  star(c, 96, 224, 14, '#ffd23e');
  const orn = alt('ornaments') ? '#4361ee' : '#e63946';
  [[76, 330], [116, 342], [88, 382], [110, 404], [70, 414], [98, 356]].forEach(([ox, oy], i) => {
    circ(c, ox, oy, 7, i % 2 ? '#ffb703' : orn);
  });
  pine(c, 540, 408, 0.95, '#256b4a', '#2f7d57');
  pine(c, 470, 396, 0.7, '#2f7d57', '#37915f');
  // snowman (differences: scarf colour, carrot nose direction)
  ell(c, 486, 486, 46, 14, 'rgba(140,180,220,0.4)');
  circ(c, 486, 452, 42, '#ffffff');
  circ(c, 486, 386, 31, '#ffffff');
  circ(c, 486, 334, 23, '#ffffff');
  circ(c, 478, 330, 3.2, '#263238'); circ(c, 494, 330, 3.2, '#263238');
  if (alt('nose')) poly(c, [[486, 338], [452, 344], [486, 348]], '#fb8500');
  else poly(c, [[486, 338], [520, 344], [486, 348]], '#fb8500');
  for (let i = 0; i < 3; i++) circ(c, 486, 372 + i * 20, 4, '#263238');
  const scarf = alt('scarf') ? '#2a9d8f' : '#e63946';
  rr(c, 460, 352, 52, 15, 7); c.fillStyle = scarf; c.fill();
  rr(c, 496, 362, 15, 38, 6); c.fillStyle = scarf; c.fill();
  line(c, 446, 392, 408, 362, '#7a4a2b', 6);
  line(c, 526, 392, 562, 356, '#7a4a2b', 6);
  // sled (difference: colour)
  const sled = alt('sled') ? '#4361ee' : '#e63946';
  rr(c, 150, 478, 104, 13, 6); c.fillStyle = sled; c.fill();
  for (let i = 0; i < 4; i++) rr(c, 162 + i * 24, 466, 13, 14, 4), c.fillStyle = '#c98d54', c.fill();
  c.strokeStyle = '#7a4a2b'; c.lineWidth = 6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(146, 506); c.lineTo(262, 506); c.quadraticCurveTo(282, 506, 282, 488); c.stroke();
  line(c, 168, 491, 168, 506, '#7a4a2b', 6); line(c, 238, 491, 238, 506, '#7a4a2b', 6);
  // footprints (difference: missing)
  if (!alt('prints')) {
    for (let i = 0; i < 5; i++) {
      ell(c, 322 + i * 26, 512 - (i % 2) * 13, 9, 5.5, 'rgba(150,190,228,0.75)', 0.5);
    }
  }
  // lamp post (difference: glow colour)
  line(c, 44, 470, 44, 348, '#33415c', 8);
  circ(c, 44, 334, 17, alt('lamp') ? '#8ecae6' : '#ffe66d');
  c.beginPath(); c.arc(44, 334, 17, 0, Math.PI * 2); c.strokeStyle = '#33415c'; c.lineWidth = 5; c.stroke();
  poly(c, [[22, 322], [44, 302], [66, 322]], '#33415c');
  ell(c, 44, 322, 24, 6, '#ffffff');
  // falling snow, identical on both copies
  const rf = rnd(83);
  for (let i = 0; i < 70; i++) {
    const sx = (rf() * PANEL_W + t * (8 + rf() * 14)) % PANEL_W;
    const sy = (rf() * PANEL_H + t * (26 + rf() * 30)) % PANEL_H;
    circ(c, sx, sy, 1.6 + rf() * 2.2, 'rgba(255,255,255,0.9)');
  }
}

// ---------- level table ----------

const LEVELS = [
  {
    name: 'Sunny Garden', sub: 'Warm up among the tulips', time: 120, draw: drawGarden,
    diffs: [
      { id: 'sun', x: 92, y: 92, r: 52, label: 'The sun shrank and turned orange' },
      { id: 'cloud', x: 452, y: 96, r: 58, label: 'A cloud drifted away' },
      { id: 'window', x: 265, y: 282, r: 36, label: 'The cottage window turned pink' },
      { id: 'apple', x: 152, y: 292, r: 34, label: 'One apple is still green' },
      { id: 'fence', x: 102, y: 440, r: 38, label: 'A fence plank is missing' },
      { id: 'tulip', x: 505, y: 500, r: 38, label: 'A tulip changed colour' },
      { id: 'cat', x: 486, y: 422, r: 38, label: "The cat's collar changed colour" },
      { id: 'can', x: 392, y: 476, r: 42, label: 'The watering can changed colour' },
    ],
  },
  {
    name: 'Harbor Morning', sub: 'Gulls, sails and a lighthouse', time: 130, draw: drawHarbor,
    diffs: [
      { id: 'gull', x: 452, y: 140, r: 40, label: 'An extra gull arrived' },
      { id: 'lighthouse', x: 99, y: 279, r: 44, label: 'A lighthouse stripe turned blue' },
      { id: 'housewin', x: 428, y: 277, r: 34, label: 'The harbor house window went dark' },
      { id: 'flag', x: 310, y: 252, r: 40, label: "The sailboat's flag is gone" },
      { id: 'crate', x: 144, y: 462, r: 38, label: 'The star on the crate vanished' },
      { id: 'anchor', x: 238, y: 452, r: 42, label: 'The anchor is missing' },
      { id: 'buoy', x: 540, y: 492, r: 42, label: 'The buoy changed colour' },
      { id: 'fish', x: 401, y: 472, r: 46, label: 'The jumping fish stayed under' },
    ],
  },
  {
    name: 'Cozy Kitchen', sub: 'Tea, toast and a sleepy cat', time: 130, draw: drawKitchen,
    diffs: [
      { id: 'curtain', x: 86, y: 128, r: 52, label: 'The curtain dots disappeared' },
      { id: 'clock', x: 316, y: 112, r: 50, label: 'The clock shows another time' },
      { id: 'picture', x: 484, y: 118, r: 46, label: 'The picture flower turned blue' },
      { id: 'kettle', x: 522, y: 310, r: 44, label: 'The kettle changed colour' },
      { id: 'banana', x: 330, y: 312, r: 46, label: 'The banana is missing' },
      { id: 'mug', x: 151, y: 334, r: 40, label: 'The mug changed colour' },
      { id: 'cushion', x: 130, y: 444, r: 42, label: 'The chair cushion is gone' },
      { id: 'rug', x: 352, y: 502, r: 52, label: 'The rug stripe changed colour' },
    ],
  },
  {
    name: 'Night Camp', sub: 'Fireflies and a crackling fire', time: 140, draw: drawCamp,
    diffs: [
      { id: 'star', x: 176, y: 78, r: 38, label: 'A constellation star went out' },
      { id: 'moon', x: 508, y: 88, r: 48, label: 'The crescent moon flipped' },
      { id: 'owl', x: 62, y: 318, r: 40, label: 'The owl flew away' },
      { id: 'tent', x: 216, y: 404, r: 52, label: 'The tent door changed colour' },
      { id: 'flies', x: 300, y: 330, r: 60, label: 'Half the fireflies left' },
      { id: 'mallow', x: 444, y: 468, r: 42, label: 'The marshmallow stick is gone' },
      { id: 'guitar', x: 140, y: 486, r: 46, label: 'The guitar is missing' },
      { id: 'lantern', x: 518, y: 446, r: 42, label: 'The lantern light turned blue' },
      { id: 'pack', x: 352, y: 470, r: 42, label: 'The backpack changed colour' },
    ],
  },
  {
    name: 'Market Street', sub: 'Bunting, bread and bicycles', time: 150, draw: drawMarket,
    diffs: [
      { id: 'bunting', x: 358, y: 96, r: 42, label: 'One bunting flag turned black' },
      { id: 'sign', x: 142, y: 300, r: 40, label: 'The bakery sign became a fish' },
      { id: 'wincat', x: 224, y: 252, r: 40, label: 'The window cat left' },
      { id: 'shutters', x: 404, y: 276, r: 48, label: 'The shutters closed' },
      { id: 'awning', x: 138, y: 348, r: 54, label: 'The awning stripes turned blue' },
      { id: 'fruit', x: 316, y: 392, r: 48, label: 'Oranges became apples' },
      { id: 'lamp', x: 514, y: 268, r: 40, label: 'The street lamp switched on' },
      { id: 'basket', x: 556, y: 452, r: 40, label: 'The basket flowers are gone' },
      { id: 'barrel', x: 96, y: 494, r: 42, label: 'The barrel lost its metal band' },
    ],
  },
  {
    name: 'Snowy Village', sub: 'A quiet cabin and a snowman', time: 150, draw: drawSnow,
    diffs: [
      { id: 'moonstar', x: 486, y: 58, r: 36, label: 'The star by the moon vanished' },
      { id: 'smoke', x: 368, y: 150, r: 46, label: 'The chimney smoke stopped' },
      { id: 'icicles', x: 282, y: 284, r: 52, label: 'Some icicles melted' },
      { id: 'wreath', x: 295, y: 352, r: 40, label: 'The door wreath is missing' },
      { id: 'ornaments', x: 96, y: 368, r: 54, label: 'The ornaments changed colour' },
      { id: 'lamp', x: 44, y: 334, r: 38, label: 'The lamp glow turned blue' },
      { id: 'nose', x: 503, y: 343, r: 38, label: "The snowman's nose points the other way" },
      { id: 'scarf', x: 486, y: 366, r: 40, label: "The snowman's scarf changed colour" },
      { id: 'sled', x: 202, y: 484, r: 52, label: 'The sled changed colour' },
      { id: 'prints', x: 374, y: 505, r: 48, label: 'The footprints were covered' },
    ],
  },
];

window.TwinScenes = { LEVELS, PANEL_W, PANEL_H };
})();
