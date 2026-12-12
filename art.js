'use strict';
/*
 * KRONLAND – Pixel-Art
 * Gelände, Gebäude, Straßen, Mauern und Figuren auf 32er Kacheln.
 * Alles wird im Code gezeichnet. Diese Datei wird vor game.js geladen
 * und nutzt dessen Werte (T, N, S, ter, hash, vnoise …) erst beim Zeichnen.
 */

const SW = 32, SH = 48, OVER = 16; // Sprite: 32 breit, 48 hoch, ragt 16 Pixel über das Feld
const OUT = '#2a1d16';
const MILL_HUB = [16, 17];
const SMOKE = { haus0: [22, 12], haus1: [24, 5], haus2: [25, 6], baecker: [24, 6], koehler: [15, 28], schmelze: [21, 2], schmiede: [7, 20], brauerei: [23, 2], ziegelei: [20, 6], badehaus: [10, 22] };

// ---------- Farben ----------
const clampB = (v) => Math.max(0, Math.min(255, Math.round(v)));
function hex2rgb(c) { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function rgb2hex(r, g, b) { return '#' + ((1 << 24) | (clampB(r) << 16) | (clampB(g) << 8) | clampB(b)).toString(16).slice(1); }
// f < 1: dunkler, f > 1: heller
function shade(c, f) {
  const [r, g, b] = hex2rgb(c);
  return f < 1 ? rgb2hex(r * f, g * f, b * f) : rgb2hex(r + (255 - r) * (f - 1), g + (255 - g) * (f - 1), b + (255 - b) * (f - 1));
}

// ---------- Zeichenhilfen ----------
function px(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
function disc(g, cx, cy, r, c) {
  if (r <= 0) { px(g, cx, cy, 1, 1, c); return; }
  for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y) + 0.45); px(g, cx - w, cy + y, 2 * w + 1, 1, c); }
}
function ell(g, cx, cy, rx, ry, c) {
  for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry)))); px(g, cx - w, cy + y, 2 * w + 1, 1, c); }
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// Umriss um alle sichtbaren Pixel – gibt jedem Sprite eine saubere Kontur
function outline(c, col = OUT) {
  const g = c.getContext('2d'), w = c.width, h = c.height, d = g.getImageData(0, 0, w, h).data;
  const a = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? d[(y * w + x) * 4 + 3] : 0);
  g.fillStyle = col;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (a(x, y) >= 128) continue;
    if (a(x - 1, y) >= 128 || a(x + 1, y) >= 128 || a(x, y - 1) >= 128 || a(x, y + 1) >= 128) g.fillRect(x, y, 1, 1);
  }
}

// Wände mit Struktur
function wall(g, x, y, w, h, kind, c) {
  px(g, x, y, w, h, c);
  const dk = shade(c, 0.8), lt = shade(c, 1.18);
  if (kind === 'plank') {
    for (let yy = y + 2; yy < y + h; yy += 3) px(g, x, yy, w, 1, dk);
    for (let yy = y, r = 0; yy < y + h; yy += 3, r++) px(g, x + ((r * 7 + 3) % Math.max(1, w - 1)), yy, 1, 2, dk);
  } else if (kind === 'log') {
    for (let yy = y; yy < y + h; yy += 3) { px(g, x, yy, w, 1, lt); px(g, x, yy + 2, w, 1, dk); px(g, x - 1, yy, 2, 3, shade(c, 1.3)); px(g, x + w - 1, yy, 2, 3, shade(c, 1.3)); px(g, x, yy + 1, 1, 1, dk); }
  } else if (kind === 'stone') {
    for (let yy = y, r = 0; yy < y + h; yy += 3, r++) {
      px(g, x, yy + 2, w, 1, dk);
      for (let xx = x + (r % 2 ? 2 : 4); xx < x + w; xx += 5) px(g, xx, yy, 1, 2, dk);
      if (r % 3 === 1) px(g, x + ((r * 5) % Math.max(1, w - 3)) + 1, yy, 2, 2, lt);
    }
  } else if (kind === 'plaster') {
    const beam = '#5a3a24';
    px(g, x, y, 1, h, beam); px(g, x + w - 1, y, 1, h, beam); px(g, x, y, w, 1, beam);
    for (let k = 1; k * 9 < h; k++) px(g, x, y + k * 9, w, 1, beam);
    for (let xx = x + 7; xx < x + w - 3; xx += 7) px(g, xx, y, 1, h, beam);
    for (let k = 0; k < 4; k++) { px(g, x + 1 + k, y + 1 + k * 2, 1, 2, beam); px(g, x + w - 2 - k, y + 1 + k * 2, 1, 2, beam); }
  }
  px(g, x, y, w, 1, lt);
  g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x + w - 3, y, 3, h); // Schattenseite
}
// Walmdach in Schrägansicht (oben schmaler)
function roofT(g, x, y, w, h, c) {
  const dk = shade(c, 0.76), lt = shade(c, 1.2), dd = shade(c, 0.6);
  for (let i = 0; i < h; i++) {
    const ins = Math.round((h - 1 - i) * 0.45), xx = x + ins, ww = w - 2 * ins;
    px(g, xx, y + i, ww, 1, c);
    if (i % 3 === 2) px(g, xx, y + i, ww, 1, dk);
    else for (let k = xx + ((((i / 3) | 0) % 2) ? 1 : 3); k < xx + ww; k += 4) px(g, k, y + i, 1, 1, dk);
    px(g, xx, y + i, 2, 1, lt); px(g, xx + ww - 2, y + i, 2, 1, dd);
  }
  const ins = Math.round((h - 1) * 0.45);
  px(g, x + ins, y, w - 2 * ins, 1, lt);
  px(g, x, y + h, w, 1, dd);
}
// Satteldach von vorn (Giebel)
function roofG(g, x, y, w, h, c) {
  const dk = shade(c, 0.74), lt = shade(c, 1.18);
  for (let i = 0; i < h; i++) {
    const ins = Math.floor((h - 1 - i) * (w / 2) / h), xx = x + ins, ww = w - 2 * ins, mid = x + (w >> 1);
    px(g, xx, y + i, ww, 1, c);
    if (mid < xx + ww) px(g, mid, y + i, xx + ww - mid, 1, dk);
    if (i % 3 === 2) px(g, xx, y + i, ww, 1, shade(c, 0.66));
    px(g, xx, y + i, 1, 1, lt);
  }
}
function win(g, x, y, w = 4, h = 5, lit = true) {
  px(g, x - 1, y - 1, w + 2, h + 2, '#4a3324');
  px(g, x, y, w, h, lit ? '#ffd27a' : '#6a8aa8');
  px(g, x, y, w, 1, lit ? '#fff0b8' : '#a8c8e0');
  px(g, x + (w >> 1), y, 1, h, '#4a3324'); px(g, x, y + (h >> 1), w, 1, '#4a3324');
  px(g, x - 1, y + h + 1, w + 2, 1, '#d8cbb0');
}
function door(g, x, y, w, h, c = '#7a4e2c') {
  px(g, x - 1, y - 1, w + 2, h + 1, '#3a2618');
  px(g, x, y, w, h, c);
  for (let k = x + 1; k < x + w; k += 2) px(g, k, y + 1, 1, h - 1, shade(c, 0.82));
  px(g, x, y, w, 1, shade(c, 0.7));
  px(g, x + w - 2, y + (h >> 1), 1, 1, '#e8c860');
}
function chimney(g, x, y, h, c = '#8a5040') {
  px(g, x, y, 4, h, c); px(g, x + 3, y, 1, h, shade(c, 0.75));
  for (let yy = y + 2; yy < y + h; yy += 3) px(g, x, yy, 3, 1, shade(c, 0.85));
  px(g, x - 1, y, 6, 2, shade(c, 0.7));
}
function flag(g, x, y, c) {
  px(g, x, y, 1, 14, '#5a4030'); px(g, x, y - 1, 1, 1, '#e8c860');
  px(g, x + 1, y + 1, 8, 5, c); px(g, x + 9, y + 2, 1, 4, c); px(g, x + 1, y + 6, 4, 1, c);
  px(g, x + 1, y + 1, 8, 1, shade(c, 1.25)); px(g, x + 2, y + 5, 7, 1, shade(c, 0.75));
}
function crenels(g, x, y, w, c) { for (let k = x; k < x + w - 1; k += 4) { px(g, k, y, 3, 3, c); px(g, k, y, 3, 1, shade(c, 1.15)); } }
function barrel(g, x, y) { px(g, x, y, 5, 6, '#8a5a2a'); px(g, x, y + 1, 5, 1, '#5a4030'); px(g, x, y + 4, 5, 1, '#5a4030'); px(g, x, y, 5, 1, '#a87440'); px(g, x + 4, y, 1, 6, '#6a4422'); }
function crate(g, x, y, c = '#b08050') { px(g, x, y, 6, 5, c); px(g, x, y, 6, 1, shade(c, 1.2)); px(g, x, y + 2, 6, 1, shade(c, 0.8)); px(g, x + 5, y, 1, 5, shade(c, 0.75)); }

// ---------- Gebäude ----------
const SPR = {
  haus0(g) {
    wall(g, 7, 30, 18, 15, 'plank', '#b07a48');
    door(g, 14, 36, 5, 9); win(g, 9, 34, 3, 4); win(g, 21, 34, 3, 4);
    roofT(g, 4, 18, 24, 12, '#b5452f');
    chimney(g, 20, 13, 8);
    barrel(g, 26, 39);
    px(g, 4, 43, 3, 2, '#5a9a42'); px(g, 5, 42, 1, 1, '#f07aa0');
  },
  haus1(g) {
    wall(g, 5, 23, 22, 22, 'plaster', '#ece2c8');
    for (const x of [8, 21]) { win(g, x, 26, 3, 4); px(g, x - 1, 31, 5, 1, '#5a8a3a'); px(g, x, 30, 1, 1, '#e04a4a'); px(g, x + 2, 30, 1, 1, '#ffd040'); }
    win(g, 8, 36, 3, 4); win(g, 21, 36, 3, 4);
    door(g, 14, 36, 5, 9);
    roofT(g, 2, 9, 28, 14, '#4a5f8f');
    win(g, 14, 14, 4, 4);
    chimney(g, 22, 6, 8, '#7a4a3a');
  },
  haus2(g) {
    wall(g, 3, 21, 26, 24, 'stone', '#d8d0c0');
    for (const x of [6, 14, 23]) { win(g, x, 24, 3, 5); win(g, x, 33, 3, 5); }
    px(g, 3, 31, 26, 1, '#b8ae9c');
    px(g, 12, 38, 8, 7, '#3a2618'); door(g, 13, 39, 6, 6, '#6a3a5a'); px(g, 11, 45, 10, 1, '#b8ae9c');
    px(g, 11, 30, 10, 1, '#5a4030'); for (let k = 11; k < 21; k += 2) px(g, k, 28, 1, 2, '#5a4030');
    roofT(g, 1, 7, 30, 14, '#6f3f8f');
    chimney(g, 24, 4, 7, '#8a7a70');
    px(g, 15, 3, 2, 4, '#ffd23f'); px(g, 14, 6, 4, 1, '#c8a020');
  },
  burg(g, c = PLAYER_COLOR) {
    const st = '#b4ada0', st2 = '#a39c8f', roofC = c === PLAYER_COLOR ? '#4f5a78' : shade(c, 0.78);
    wall(g, 6, 24, 20, 21, 'stone', st); crenels(g, 6, 21, 20, st);
    for (const x0 of [0, 21]) {
      wall(g, x0, 16, 11, 29, 'stone', st2);
      px(g, x0 + 4, 24, 2, 4, '#2a2420'); px(g, x0 + 4, 34, 2, 4, '#2a2420');
      roofG(g, x0 - 1, 5, 13, 11, roofC);
    }
    px(g, 11, 31, 10, 14, '#2a2018'); px(g, 12, 30, 8, 1, '#2a2018'); px(g, 13, 29, 6, 1, '#2a2018');
    for (let k = 12; k < 21; k += 2) px(g, k, 32, 1, 12, '#5a5048');
    for (let k = 33; k < 44; k += 3) px(g, 11, k, 10, 1, '#5a5048');
    px(g, 10, 29, 1, 16, '#8a8274'); px(g, 21, 29, 1, 16, '#8a8274');
    flag(g, 4, 0, c); flag(g, 22, 0, c);
    px(g, 14, 25, 4, 3, c);
  },
  turm(g, c = PLAYER_COLOR) {
    wall(g, 10, 15, 12, 30, 'stone', '#b4ada0');
    crenels(g, 9, 12, 15, '#b4ada0'); px(g, 9, 14, 14, 1, '#8a8274');
    px(g, 15, 20, 2, 5, '#2a2420'); px(g, 15, 30, 2, 5, '#2a2420');
    door(g, 14, 38, 4, 7, '#5a3a22');
    flag(g, 16, 0, c);
  },
  bergfried(g) {
    wall(g, 5, 11, 22, 34, 'stone', '#b4ada0');
    crenels(g, 4, 8, 24, '#b4ada0');
    for (const x0 of [3, 24]) { wall(g, x0, 6, 5, 8, 'stone', '#a39c8f'); crenels(g, x0, 4, 6, '#a39c8f'); }
    for (const x of [9, 20]) { px(g, x, 16, 3, 5, '#2a2420'); px(g, x, 27, 3, 5, '#2a2420'); }
    px(g, 13, 14, 6, 14, PLAYER_COLOR); px(g, 13, 14, 6, 1, shade(PLAYER_COLOR, 0.7)); px(g, 14, 28, 1, 2, PLAYER_COLOR); px(g, 17, 28, 1, 2, PLAYER_COLOR);
    px(g, 15, 18, 2, 6, '#b5452f');
    door(g, 13, 36, 6, 9, '#5a3a22');
    flag(g, 15, 0, PLAYER_COLOR);
  },
  holzfaeller(g) {
    wall(g, 4, 30, 17, 15, 'log', '#9a6638');
    door(g, 10, 36, 5, 9); win(g, 5, 34, 3, 3);
    roofG(g, 2, 20, 21, 11, '#6b7f3a');
    for (const [x, y] of [[23, 41], [28, 41], [25, 37], [30, 37], [27, 33]]) { disc(g, x, y, 2, '#7a4a24'); disc(g, x, y, 1, '#d8a868'); px(g, x, y, 1, 1, '#a87440'); }
    px(g, 25, 26, 4, 3, '#8a5a2a'); px(g, 25, 26, 4, 1, '#c89860'); px(g, 27, 21, 1, 5, '#6b4524'); px(g, 26, 21, 3, 2, '#c8ccd0');
  },
  saege(g) {
    px(g, 3, 26, 2, 19, '#6b4524'); px(g, 21, 26, 2, 19, '#6b4524');
    wall(g, 5, 28, 16, 9, 'plank', '#a87a48');
    roofT(g, 1, 17, 24, 9, '#8a5a2a');
    px(g, 4, 38, 18, 3, '#8a5a2a'); px(g, 4, 37, 18, 1, '#b08050');
    px(g, 5, 34, 14, 3, '#9a6638'); disc(g, 5, 35, 1, '#d8a868');
    disc(g, 14, 33, 4, '#c8ccd0'); disc(g, 14, 33, 1, '#7a7f8a'); for (let a = 0; a < 8; a++) px(g, 14 + Math.round(Math.cos(a * 0.785) * 5), 33 + Math.round(Math.sin(a * 0.785) * 5), 1, 1, '#a8acb4');
    for (let k = 0; k < 4; k++) { px(g, 23, 43 - k * 2, 8, 2, k % 2 ? '#d9a860' : '#e8bc78'); px(g, 23, 43 - k * 2, 8, 1, '#f0d098'); }
  },
  steinbruch(g) {
    ell(g, 14, 30, 13, 11, '#8a857c'); ell(g, 11, 27, 9, 8, '#a49d92'); ell(g, 9, 24, 5, 4, '#b8b2a8');
    px(g, 15, 24, 1, 8, '#6e685f'); px(g, 8, 32, 6, 1, '#6e685f'); px(g, 18, 30, 4, 1, '#6e685f');
    for (const [x, y] of [[3, 39], [10, 40], [16, 38]]) { px(g, x, y, 6, 5, '#a9a49a'); px(g, x, y, 6, 2, '#cfcac0'); px(g, x + 5, y, 1, 5, '#7a7569'); }
    px(g, 26, 12, 2, 33, '#6b4524'); px(g, 17, 12, 11, 2, '#6b4524'); px(g, 25, 14, 1, 3, '#6b4524');
    px(g, 19, 14, 1, 10, '#d8d0b0'); px(g, 17, 24, 5, 4, '#b8b3a8'); px(g, 17, 24, 5, 1, '#d8d2c8');
    px(g, 23, 43, 6, 1, '#6b4524'); px(g, 22, 41, 2, 4, '#7a7f8a');
  },
  fischer(g) {
    px(g, 0, 37, 32, 11, '#3f86c8'); px(g, 0, 37, 32, 1, '#9ccbee'); px(g, 3, 41, 5, 1, '#8cc0e8'); px(g, 20, 45, 6, 1, '#8cc0e8');
    for (const x of [3, 9, 15, 21]) px(g, x, 35, 2, 9, '#5a3a22');
    px(g, 1, 33, 24, 3, '#a87a48'); for (let k = 3; k < 25; k += 4) px(g, k, 33, 1, 3, '#8a5e34');
    wall(g, 5, 22, 14, 11, 'plank', '#b8885a'); door(g, 10, 26, 4, 7); win(g, 6, 25, 2, 3);
    roofT(g, 3, 14, 18, 8, '#3f6f8f');
    px(g, 22, 18, 1, 16, '#6b4524'); px(g, 30, 18, 1, 16, '#6b4524'); px(g, 22, 18, 9, 1, '#6b4524');
    for (let y = 20; y < 31; y += 2) for (let x = 23; x < 30; x += 2) px(g, x, y, 1, 1, '#e0d8b8');
    px(g, 24, 22, 2, 4, '#7ab0d0'); px(g, 27, 21, 2, 4, '#8ab8d8');
    px(g, 18, 41, 11, 3, '#7a4a24'); px(g, 19, 44, 9, 1, '#5a3a1a'); px(g, 18, 41, 11, 1, '#a87440'); px(g, 23, 36, 1, 5, '#d8d0b0');
  },
  farm(g, sea = 1) {
    const soil = sea === 3 ? '#e2eaf2' : '#8a6a3a';
    px(g, 0, 18, 32, 30, soil);
    for (let y = 19; y < 47; y += 3) {
      if (sea === 0) { px(g, 1, y + 1, 30, 1, '#7a5a30'); for (let x = 2; x < 31; x += 3) { px(g, x, y, 1, 2, '#7ac04a'); px(g, x + 1, y, 1, 1, '#9ad86a'); } }
      else if (sea === 1) { px(g, 1, y, 30, 2, '#e0c060'); for (let x = 1; x < 31; x += 2) px(g, x, y - 1, 1, 1, '#f0d878'); px(g, 1, y + 2, 30, 1, '#a88838'); }
      else if (sea === 2) { px(g, 1, y, 30, 1, '#c8a050'); for (let x = 2; x < 31; x += 3) px(g, x, y + 1, 1, 1, '#a88838'); }
      else { px(g, 1, y + 2, 30, 1, '#c4d0dc'); }
    }
    if (sea === 2) for (const [x, y] of [[3, 24], [10, 32], [4, 38], [13, 41]]) { px(g, x, y, 4, 6, '#e8c860'); px(g, x, y + 2, 4, 1, '#a88838'); px(g, x + 1, y - 1, 2, 1, '#f0d878'); }
    wall(g, 19, 22, 11, 9, 'plank', '#a8402a'); px(g, 22, 25, 5, 6, '#5a2a1a'); px(g, 22, 25, 5, 1, '#e8d8b0'); px(g, 24, 25, 1, 6, '#e8d8b0');
    roofG(g, 18, 13, 13, 9, '#6a3a2a');
  },
  muehle(g) {
    for (let y = 18; y < 45; y++) { const ins = Math.round((44 - y) * 0.12); px(g, 9 + ins, y, 14 - 2 * ins, 1, y % 3 === 0 ? '#d4cab4' : '#e8dfcc'); }
    px(g, 20, 18, 2, 27, 'rgba(0,0,0,.12)');
    door(g, 14, 37, 4, 8); win(g, 14, 27, 3, 4, false);
    roofG(g, 8, 8, 16, 11, '#8a5a2a');
    px(g, 3, 43, 5, 2, '#f0ece0'); px(g, 3, 42, 5, 1, '#d8d0c0');
  },
  baecker(g) {
    wall(g, 4, 28, 22, 17, 'plaster', '#e8cc96');
    win(g, 7, 31, 4, 4); px(g, 8, 33, 2, 1, '#c88a40'); door(g, 15, 36, 5, 9); win(g, 21, 32, 3, 4);
    roofT(g, 1, 16, 28, 12, '#a8502a');
    chimney(g, 22, 6, 13, '#9a5a44');
    px(g, 27, 28, 4, 1, '#5a3a22'); disc(g, 29, 32, 2, '#c88a40'); px(g, 29, 32, 1, 1, '#e8b870');
    px(g, 26, 40, 4, 5, '#f0ece0'); px(g, 26, 40, 4, 1, '#d8d0c0');
  },
  mine(g) {
    ell(g, 16, 37, 16, 14, '#7a7266'); ell(g, 13, 33, 12, 10, '#8f8576'); ell(g, 10, 30, 6, 5, '#a29886');
    for (const [x, y] of [[4, 38], [25, 34], [20, 26]]) { px(g, x, y, 3, 2, '#5e574c'); px(g, x, y, 3, 1, '#b0a694'); }
    px(g, 10, 30, 12, 15, '#16110c');
    px(g, 9, 29, 2, 16, '#7a4e2c'); px(g, 21, 29, 2, 16, '#7a4e2c'); px(g, 8, 28, 16, 2, '#7a4e2c'); px(g, 8, 28, 16, 1, '#a87440');
    px(g, 14, 33, 1, 2, '#ffd27a'); px(g, 13, 32, 3, 1, '#5a5048');
    px(g, 12, 44, 1, 3, '#5a5a60'); px(g, 19, 44, 1, 3, '#5a5a60');
    px(g, 22, 39, 8, 5, '#5a5a60'); px(g, 22, 39, 8, 1, '#8a8a90'); disc(g, 24, 45, 1, '#2a2a30'); disc(g, 28, 45, 1, '#2a2a30');
    for (const x of [23, 25, 27]) px(g, x, 38, 2, 2, '#b8642a');
  },
  koehler(g) {
    ell(g, 15, 39, 13, 8, '#3a3330'); ell(g, 13, 36, 9, 5, '#4a4240');
    for (const [x, y] of [[8, 40], [14, 37], [20, 41], [11, 43], [18, 35]]) { px(g, x, y, 2, 1, '#ff7a2a'); px(g, x, y, 1, 1, '#ffd040'); }
    px(g, 14, 30, 2, 2, '#2a2420');
    for (let k = 0; k < 3; k++) { px(g, 26, 43 - k * 3, 6, 2, '#8a5a2a'); disc(g, 26, 44 - k * 3, 1, '#d8a868'); }
    px(g, 1, 36, 1, 9, '#6b4524'); px(g, 0, 36, 4, 1, '#6b4524');
  },
  schmelze(g) {
    wall(g, 3, 25, 20, 20, 'stone', '#8a8478');
    wall(g, 17, 3, 7, 22, 'stone', '#7a7569'); px(g, 16, 2, 9, 2, '#5a554a');
    px(g, 7, 34, 10, 11, '#2a2018'); px(g, 8, 33, 8, 1, '#2a2018');
    px(g, 8, 36, 8, 9, '#ff7a2a'); px(g, 9, 38, 6, 7, '#ffb040'); px(g, 10, 40, 4, 5, '#ffe080');
    for (const [x, y] of [[24, 42], [27, 41], [25, 39]]) { px(g, x, y, 3, 3, '#b8642a'); px(g, x, y, 3, 1, '#d88a4a'); }
    px(g, 1, 40, 4, 5, '#2a2a2a');
  },
  schmiede(g) {
    wall(g, 3, 25, 26, 14, 'stone', '#9a958a');
    px(g, 2, 24, 2, 21, '#5a3a22'); px(g, 28, 24, 2, 21, '#5a3a22');
    roofT(g, 0, 14, 32, 10, '#5a4a3a');
    chimney(g, 5, 9, 12, '#7a7569');
    px(g, 3, 36, 9, 9, '#7a7569'); px(g, 4, 36, 7, 3, '#ff7a2a'); px(g, 5, 36, 5, 1, '#ffd040');
    px(g, 17, 38, 9, 3, '#3a3a40'); px(g, 16, 38, 2, 2, '#3a3a40'); px(g, 19, 41, 5, 4, '#2a2a30'); px(g, 17, 38, 9, 1, '#6a6a72');
    px(g, 15, 28, 1, 6, '#6b4524'); px(g, 14, 28, 3, 2, '#7a7f8a'); px(g, 20, 28, 1, 6, '#7a7f8a'); px(g, 24, 28, 3, 1, '#7a7f8a'); px(g, 25, 28, 1, 5, '#7a7f8a');
  },
  markt(g) {
    const stall = (x, c1, c2, goods) => {
      px(g, x + 1, 27, 1, 16, '#5a3a22'); px(g, x + 9, 27, 1, 16, '#5a3a22');
      for (let i = 0; i < 6; i++) { const ins = Math.round((5 - i) * 0.4); for (let k = x + ins; k < x + 11 - ins; k++) px(g, k, 21 + i, 1, 1, ((k - x) >> 1) % 2 ? c1 : c2); }
      px(g, x, 27, 11, 1, shade(c1, 0.7));
      px(g, x + 1, 36, 9, 4, '#9a6a3a'); px(g, x + 1, 36, 9, 1, '#c08850');
      goods.forEach((c, k) => { px(g, x + 2 + k * 3, 34, 2, 2, c); px(g, x + 2 + k * 3, 34, 2, 1, shade(c, 1.3)); });
    };
    stall(0, '#d0453a', '#f4ead5', ['#e8c860', '#d0453a', '#6fcf6a']);
    stall(11, '#3f6fd8', '#f4ead5', ['#c88a40', '#7ab0d0', '#e8c860']);
    stall(21, '#e0a030', '#f4ead5', ['#a9a49a', '#8a5a2a', '#d0453a']);
    barrel(g, 3, 40); crate(g, 13, 41); crate(g, 23, 41, '#a07040');
  },
  taverne(g) {
    wall(g, 3, 24, 24, 21, 'plaster', '#eadfc6');
    for (const x of [6, 21]) { win(g, x, 27, 3, 4); win(g, x, 36, 3, 4); }
    win(g, 13, 27, 4, 4); door(g, 13, 36, 5, 9);
    roofT(g, 1, 10, 30, 14, '#7a3a2a');
    chimney(g, 6, 7, 8, '#8a5040');
    px(g, 26, 25, 6, 1, '#5a3a22'); px(g, 27, 26, 4, 6, '#c8a050'); px(g, 28, 27, 2, 3, '#f0e0a0'); px(g, 30, 28, 1, 2, '#f0e0a0'); px(g, 28, 27, 2, 1, '#ffffff');
    barrel(g, 25, 39);
  },
  kirche(g) {
    wall(g, 2, 26, 19, 19, 'stone', '#ddd5c4');
    roofG(g, 1, 16, 21, 11, '#5a5a7a');
    disc(g, 11, 31, 3, '#5a4a40'); disc(g, 11, 31, 2, '#7ab0e0'); px(g, 11, 29, 1, 5, '#d0453a'); px(g, 9, 31, 5, 1, '#e8c860');
    px(g, 9, 37, 5, 8, '#3a2618'); px(g, 10, 36, 3, 1, '#3a2618'); door(g, 10, 38, 3, 7, '#6a4224');
    wall(g, 20, 12, 10, 33, 'stone', '#d2c9b6');
    px(g, 23, 17, 4, 5, '#2a2420'); px(g, 24, 18, 2, 3, '#c8a040'); win(g, 24, 28, 2, 5, false);
    roofG(g, 19, 0, 12, 13, '#5a5a7a');
    px(g, 25, 0, 1, 1, '#e8c860');
  },
  garten(g) {
    px(g, 1, 19, 30, 27, '#3f7a32'); px(g, 1, 19, 30, 2, '#5aa048');
    px(g, 3, 22, 26, 22, '#5ea24a');
    px(g, 14, 22, 4, 22, '#d8c8a0'); px(g, 3, 31, 26, 3, '#d8c8a0');
    const fl = ['#f07aa0', '#ffd040', '#ffffff', '#e04a4a', '#b07ae0'];
    for (const [x0, y0] of [[4, 23], [19, 23], [4, 35], [19, 35]]) {
      px(g, x0, y0, 9, 7, '#4a8a3a');
      for (let k = 0; k < 7; k++) { const x = x0 + ((k * 4) % 8), y = y0 + 1 + ((k * 3) % 5); px(g, x, y, 2, 2, fl[(k + x0) % fl.length]); px(g, x, y, 1, 1, '#ffffff'); }
    }
    px(g, 13, 19, 6, 2, '#d8c8a0');
  },
  brunnen(g) {
    px(g, 8, 22, 2, 16, '#6b4524'); px(g, 22, 22, 2, 16, '#6b4524');
    roofG(g, 5, 13, 22, 9, '#8a5a2a');
    px(g, 9, 25, 14, 1, '#6b4524'); px(g, 15, 26, 1, 6, '#d8d0b0'); px(g, 14, 32, 3, 3, '#8a5a2a');
    ell(g, 16, 40, 10, 5, '#a9a49a'); ell(g, 16, 39, 8, 3, '#2a5a92'); ell(g, 15, 38, 5, 1, '#5a9ad6');
    for (let k = 7; k < 26; k += 4) px(g, k, 43, 2, 1, '#7a7569');
  },
  statue(g) {
    px(g, 8, 35, 16, 10, '#cfc8ba'); px(g, 8, 35, 16, 2, '#e8e2d6'); px(g, 21, 35, 3, 10, '#a8a196'); px(g, 6, 43, 20, 2, '#b8b0a2');
    const gd = '#d8b040', gl = '#f8dc70', gk = '#a88420';
    px(g, 13, 26, 6, 9, gd); px(g, 13, 26, 2, 9, gl); px(g, 17, 26, 2, 9, gk);
    px(g, 14, 20, 4, 5, gd); px(g, 14, 20, 2, 2, gl); px(g, 13, 19, 6, 2, gk);
    px(g, 10, 27, 3, 6, gk); px(g, 9, 28, 2, 5, gd);
    px(g, 19, 22, 2, 6, gd); px(g, 20, 12, 1, 11, '#d8dce4'); px(g, 18, 21, 5, 1, gk);
    px(g, 14, 35, 2, 1, gk); px(g, 17, 35, 2, 1, gk);
  },
  jaeger(g) {
    wall(g, 5, 30, 17, 15, 'log', '#7a5030');
    door(g, 11, 36, 5, 9, '#5a3a22'); win(g, 18, 34, 2, 3);
    roofG(g, 3, 19, 21, 12, '#4f6a34');
    px(g, 11, 31, 1, 3, '#efe4c8'); px(g, 15, 31, 1, 3, '#efe4c8'); px(g, 9, 30, 3, 1, '#efe4c8'); px(g, 15, 30, 3, 1, '#efe4c8'); px(g, 12, 33, 3, 2, '#a8784a');
    px(g, 24, 29, 1, 16, '#6b4524'); px(g, 30, 29, 1, 16, '#6b4524'); px(g, 24, 29, 7, 1, '#6b4524');
    px(g, 25, 30, 5, 8, '#a8784a'); px(g, 26, 31, 3, 6, '#c49668'); px(g, 25, 30, 5, 1, '#8a5a34');
    for (let k = 0; k < 9; k++) px(g, 2 + Math.round(Math.sin(k / 8 * Math.PI) * 2), 35 + k, 1, 1, '#6b4524');
    px(g, 3, 35, 1, 9, '#e8dcc0');
  },
  schaeferei(g) {
    wall(g, 2, 22, 13, 10, 'plank', '#b08050'); door(g, 6, 26, 4, 6, '#6a4224');
    roofG(g, 1, 14, 15, 9, '#8a5a2a');
    for (let x = 1; x < 32; x += 5) px(g, x, 33, 2, 12, '#7a4e2c');
    px(g, 1, 35, 30, 1, '#a87440'); px(g, 1, 40, 30, 1, '#a87440');
    px(g, 17, 22, 2, 11, '#7a4e2c'); px(g, 17, 24, 14, 1, '#a87440'); px(g, 17, 29, 14, 1, '#a87440'); px(g, 30, 22, 2, 11, '#7a4e2c');
    const sheep = (x, y, d) => { ell(g, x, y, 4, 3, '#f4f0e8'); px(g, x - 3, y - 2, 3, 1, '#ffffff'); px(g, x + d * 4, y - 2, 3, 3, '#3a3230'); px(g, x - 2, y + 3, 1, 2, '#3a3230'); px(g, x + 2, y + 3, 1, 2, '#3a3230'); };
    sheep(23, 27, 1); sheep(8, 41, -1); sheep(20, 42, 1);
  },
  imkerei(g) {
    wall(g, 3, 28, 15, 13, 'plank', '#c49a62'); door(g, 8, 33, 4, 8); win(g, 14, 31, 2, 3);
    roofT(g, 1, 18, 19, 10, '#a86a2a');
    const skep = (x, y) => { ell(g, x, y, 4, 4, '#d8a840'); px(g, x - 4, y + 3, 9, 2, '#6b4524'); for (let k = -3; k < 3; k += 2) px(g, x - 3, y + k, 7, 1, '#b8862a'); px(g, x - 1, y + 1, 2, 2, '#3a2618'); };
    skep(24, 29); skep(27, 39); skep(18, 42);
    for (const [x, y] of [[21, 24], [28, 33], [24, 35], [14, 44], [30, 26]]) { px(g, x, y, 1, 1, '#2a2018'); px(g, x - 1, y - 1, 1, 1, '#ffffff'); }
    for (const [x, y, c] of [[2, 44, '#f07aa0'], [5, 45, '#ffd040'], [12, 45, '#b07ae0']]) { px(g, x, y, 2, 2, c); }
  },
  weingut(g, sea = 1) {
    const leaf = ['#6ab848', '#3f8a36', '#b88a30', null][sea];
    for (let y = 22; y < 47; y += 6) {
      px(g, 1, y + 3, 30, 1, '#8a6a48');
      for (let x = 2; x < 31; x += 5) {
        px(g, x, y, 1, 4, '#6b4524');
        if (leaf) { px(g, x - 1, y, 4, 3, leaf); px(g, x, y - 1, 2, 1, shade(leaf, 1.2)); }
        if (sea === 2 || (sea === 1 && x % 10 === 2)) { px(g, x + 1, y + 1, 2, 2, '#6a2a5a'); px(g, x + 1, y + 1, 1, 1, '#9a4a8a'); }
      }
    }
    wall(g, 19, 12, 11, 9, 'stone', '#d8ccb0'); door(g, 23, 15, 4, 6, '#6a4224');
    roofT(g, 17, 5, 15, 7, '#a8502a');
    barrel(g, 13, 15);
  },
  ziegelei(g) {
    ell(g, 12, 38, 10, 8, '#a8583a'); ell(g, 11, 35, 8, 6, '#b8684a');
    for (let k = 0; k < 4; k++) px(g, 4 + k * 4, 31 + (k % 2) * 6, 3, 1, '#8a4228');
    px(g, 9, 39, 6, 7, '#2a1a10'); px(g, 10, 41, 4, 5, '#ff8a2a'); px(g, 11, 43, 2, 3, '#ffd040');
    wall(g, 18, 8, 5, 26, 'stone', '#9a5a40'); px(g, 17, 7, 7, 2, '#6a3a28');
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) { const x = 24 + c * 4, y = 42 - r * 3; px(g, x, y, 4, 2, '#b8583a'); px(g, x, y, 4, 1, '#d8785a'); }
    px(g, 24, 30, 7, 1, '#6b4524'); px(g, 24, 30, 1, 3, '#6b4524'); px(g, 30, 30, 1, 3, '#6b4524');
  },
  brauerei(g) {
    wall(g, 3, 25, 22, 20, 'stone', '#c8a080');
    win(g, 6, 29, 3, 4); win(g, 19, 29, 3, 4); door(g, 12, 36, 6, 9, '#6a4224');
    roofT(g, 1, 13, 26, 12, '#6a4a3a');
    px(g, 21, 4, 5, 12, '#c87a3a'); px(g, 20, 3, 7, 2, '#a85a2a'); px(g, 21, 4, 1, 12, '#e8a060');
    px(g, 12, 28, 6, 5, '#e8d8a8'); px(g, 13, 29, 4, 3, '#d8a040'); px(g, 13, 28, 4, 1, '#ffffff');
    barrel(g, 26, 39); barrel(g, 26, 33); barrel(g, 0, 40);
  },
  weberei(g) {
    wall(g, 3, 26, 20, 19, 'plaster', '#eadfc6');
    win(g, 6, 29, 3, 4); win(g, 16, 29, 3, 4); door(g, 10, 37, 5, 8);
    roofT(g, 1, 14, 24, 12, '#4a6a8a');
    px(g, 24, 24, 1, 21, '#6b4524'); px(g, 31, 24, 1, 21, '#6b4524'); px(g, 24, 24, 8, 1, '#6b4524');
    px(g, 25, 25, 2, 12, '#3f6fd8'); px(g, 27, 25, 2, 9, '#d0453a'); px(g, 29, 25, 2, 14, '#e0a030');
    for (let y = 27; y < 37; y += 3) px(g, 25, y, 2, 1, '#6a8ae8');
    ell(g, 17, 43, 3, 2, '#8a5a2a'); px(g, 15, 41, 5, 1, '#f0ece4'); px(g, 16, 40, 3, 1, '#ffffff');
  },
  badehaus(g) {
    wall(g, 3, 27, 26, 18, 'stone', '#e0d4c0');
    for (const x of [6, 13, 20]) { px(g, x, 30, 4, 6, '#3a2a22'); px(g, x, 30, 4, 1, '#b8ae9c'); px(g, x + 1, 31, 2, 5, '#7ab8e0'); }
    door(g, 13, 38, 6, 7, '#6a4224');
    for (let i = 0; i < 12; i++) { const w = Math.round(Math.sqrt(1 - ((11 - i) / 12) ** 2) * 13); px(g, 16 - w, 15 + i, 2 * w, 1, i % 3 === 2 ? '#3a8a7a' : '#4aa090'); px(g, 16, 15 + i, w, 1, i % 3 === 2 ? '#2a6a5e' : '#3a8a7a'); }
    px(g, 15, 12, 2, 3, '#e8c860');
    px(g, 27, 38, 4, 7, '#d8d0c0'); px(g, 27, 39, 4, 1, '#d0453a');
  },
  schule(g) {
    wall(g, 3, 25, 26, 20, 'plaster', '#f0e4c8');
    for (const x of [6, 21]) { win(g, x, 28, 4, 5, false); win(g, x, 37, 4, 5, false); }
    door(g, 14, 36, 5, 9, '#5a6a8a');
    roofT(g, 1, 12, 30, 13, '#8a3a2a');
    px(g, 13, 4, 7, 9, '#d8ccb0'); px(g, 12, 3, 9, 2, '#8a3a2a'); px(g, 15, 7, 3, 4, '#c8a040'); px(g, 16, 6, 1, 1, '#e8c860');
    px(g, 12, 28, 8, 6, '#2a3a2a'); px(g, 13, 29, 6, 4, '#3a4a3a'); px(g, 14, 30, 3, 1, '#e0e0e0'); px(g, 14, 32, 4, 1, '#e0e0e0');
  },
  blumen(g) {
    ell(g, 16, 36, 12, 8, '#6a4a2a'); ell(g, 16, 35, 11, 7, '#4a8a3a');
    const fl = ['#f07aa0', '#ffd040', '#ffffff', '#e04a4a', '#b07ae0', '#ff9a3a'];
    for (let k = 0; k < 16; k++) { const a = k * 2.4, r = (k % 4) * 2.5 + 1; const x = 16 + Math.round(Math.cos(a) * r * 1.4), y = 35 + Math.round(Math.sin(a) * r * 0.8); px(g, x, y, 2, 2, fl[k % fl.length]); px(g, x, y, 1, 1, '#ffffff'); }
  },
  teich(g) {
    ell(g, 16, 35, 14, 9, '#8a857c'); ell(g, 16, 35, 12, 7, '#2a6aa8'); ell(g, 15, 34, 9, 5, '#3a7fc0'); px(g, 9, 31, 6, 1, '#8cc0e8');
    for (const [x, y] of [[11, 36], [20, 33], [18, 38]]) { ell(g, x, y, 2, 1, '#3f8a3a'); px(g, x, y - 1, 1, 1, '#f8b8d0'); }
    for (const x of [3, 5, 28]) { px(g, x, 27, 1, 8, '#4a7a30'); px(g, x, 26, 1, 2, '#7a5030'); }
    for (let k = 4; k < 29; k += 5) px(g, k, 42, 3, 1, '#a9a49a');
  },
  rhaus(g, c) {
    wall(g, 7, 30, 18, 15, 'plaster', '#d8c098');
    door(g, 14, 36, 5, 9); win(g, 9, 34, 3, 4); win(g, 21, 34, 3, 4);
    roofT(g, 4, 18, 24, 12, c);
    chimney(g, 20, 13, 8);
  },
};
const FLAT = new Set(['farm', 'garten', 'blumen', 'teich']); // liegen flach: kein Schlagschatten

const sprites = new Map();
function sprite(key, fn, arg, flat) {
  let s = sprites.get(key);
  if (s) return s;
  s = canvas(SW, SH);
  const g = s.getContext('2d');
  fn(g, arg);
  outline(s);
  if (!flat) {
    g.globalCompositeOperation = 'destination-over';
    g.globalAlpha = 0.3; ell(g, 18, 45, 15, 3, '#10140c'); g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
  sprites.set(key, s);
  return s;
}
function spriteFor(t, lvl) {
  if (t === 'farm') { const sea = season(); return sprite('farm' + sea, SPR.farm, sea, true); }
  if (t === 'weingut') { const sea = season(); return sprite('weingut' + sea, SPR.weingut, sea); }
  if (t === 'haus') return sprite('haus' + lvl, SPR['haus' + lvl]);
  return SPR[t] ? sprite(t, SPR[t], undefined, FLAT.has(t)) : null;
}
function realmSprite(kind, k, color) {
  return sprite(`r${kind}${k}`, kind === 'haus' ? SPR.rhaus : SPR[kind], color);
}

// Schnee auf Dächern und Kanten: die obersten Pixel jeder Spalte werden weiß
const snowCache = new Map();
function snowy(s) {
  let w = snowCache.get(s);
  if (w) return w;
  w = canvas(s.width, s.height);
  const g = w.getContext('2d'); g.drawImage(s, 0, 0);
  const d = g.getImageData(0, 0, s.width, s.height).data;
  for (let x = 0; x < s.width; x++) {
    let n = 0;
    for (let y = 0; y < s.height && n < 4; y++) {
      if (d[(y * s.width + x) * 4 + 3] < 200) continue;
      if (n > 0) px(g, x, y, 1, 1, n < 3 ? '#f2f6fa' : '#d0dbe6');
      n++;
    }
  }
  snowCache.set(s, w);
  return w;
}

// Straßen (flach) und Mauern (mit Höhe), verbinden sich zu Nachbarn: Maske N=1, O=2, S=4, W=8
function roadSprite(mask, sea) {
  return sprite('road' + mask + '_' + sea, (g) => {
    const dirt = sea === 3 ? '#d8d4cc' : '#a8885a', stone = ['#c8b898', '#b8a888', '#d4c6a8'], gap = '#8a7656';
    const area = [[9, 25, 14, 14]];
    if (mask & 1) area.push([9, 16, 14, 10]);
    if (mask & 4) area.push([9, 38, 14, 10]);
    if (mask & 8) area.push([0, 25, 10, 14]);
    if (mask & 2) area.push([22, 25, 10, 14]);
    for (const [x, y, w, h] of area) px(g, x, y, w, h, dirt);
    for (const [x, y, w, h] of area) for (let yy = y; yy < y + h - 1; yy += 3) for (let xx = x + ((yy >> 1) % 2 ? 0 : 2); xx < x + w - 1; xx += 4) {
      px(g, xx, yy, 3, 2, stone[(xx * 7 + yy * 3) % 3]); px(g, xx, yy + 2, 3, 1, gap);
    }
    if (sea === 3) for (const [x, y, w, h] of area) { px(g, x, y, 2, h, '#eef3f8'); px(g, x + w - 2, y, 2, h, '#eef3f8'); }
  }, undefined, true);
}
function wallSprite(mask) {
  return sprite('wall' + mask, (g) => {
    const top = '#c8c2b6', face = '#9a948a';
    const seg = (x, y, w, h, front) => {
      px(g, x, y, w, h, top); px(g, x, y, w, 1, '#ddd8ce');
      if (front) { wall(g, x, y + h, w, 8, 'stone', face); for (let k = x; k < x + w - 1; k += 4) px(g, k, y - 3, 3, 3, top); }
    };
    seg(11, 24, 10, 7, !(mask & 4));
    if (mask & 1) seg(11, 0, 10, 24, false);
    if (mask & 4) seg(11, 31, 10, 17, false);
    if (mask & 8) seg(0, 24, 11, 7, true);
    if (mask & 2) seg(21, 24, 11, 7, true);
  });
}

// Baum-Symbol für das Baumenü
function treeIcon() {
  return sprite('treeicon', (g) => {
    px(g, 0, 20, 32, 28, '#5c9c40');
    drawTree(g, 9, 36, 0.3, 1, false); drawTree(g, 24, 40, 0.6, 1, true); drawTree(g, 15, 46, 0.8, 1, false);
  }, undefined, true);
}

// ---------- Gelände ----------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const GPAL = {
  deep: [['#1f4f86', '#245a94', '#2a649f', '#3170aa'], null, null, ['#1c4678', '#204e84', '#24568e', '#2a5e96']],
  shallow: [['#3a7fc0', '#4289c8', '#4c94d0', '#58a0d8'], null, null, ['#a2c6e2', '#b0d0ea', '#bed9ef', '#cce2f4']],
  sand: [['#d4b878', '#dcc486', '#e4ce94', '#ecd8a4'], null, null, ['#dcd6c8', '#e6e0d4', '#eeeae0', '#f6f4ee']],
  grass: [['#5a9e3e', '#66aa46', '#74b650', '#84c25c'], ['#4f8f3a', '#5a9a40', '#66a648', '#74b252'], ['#8a8a3a', '#989642', '#a6a04a', '#b4ac56'], ['#d4dee8', '#dfe7ef', '#e9eff5', '#f4f8fb']],
  forest: [['#3f7e30', '#488a36', '#52943c', '#5ea044'], ['#36702c', '#3f7a30', '#488536', '#52903c'], ['#6e6a30', '#7a7436', '#86803e', '#928a46'], ['#c8d2dc', '#d4dde6', '#dfe6ee', '#eaf0f5']],
  hill: [['#7e9a4a', '#8aa652', '#98b25c', '#a6be68'], ['#7a944a', '#86a050', '#94ac5a', '#a2b866'], ['#94884a', '#a09452', '#ac9e5a', '#b8aa66'], ['#ccd6e0', '#d8e0e8', '#e3eaf0', '#eef3f7']],
  rock: [['#6a655e', '#77726a', '#848077', '#928d84'], null, null, ['#b4bcc6', '#c4ccd4', '#d4dae2', '#e4e8ee']],
};
const gpal = (k, sea) => GPAL[k][sea] || GPAL[k][1] || GPAL[k][0];
const groundClass = (t) => (t === DEEP ? 0 : t === SHALLOW ? 1 : t === SAND ? 2 : t === MOUNT ? 4 : 3);

const chunks = new Map();
let chunkSea = -1;
let chunkBudget = 0;
function getChunk(cx, cy) {
  const sea = season();
  if (sea !== chunkSea) { chunks.clear(); chunkSea = sea; }
  const key = cx + ',' + cy;
  let c = chunks.get(key);
  if (c) { chunks.delete(key); chunks.set(key, c); return c; } // zuletzt benutzt nach hinten
  if (performance.now() > chunkBudget) return lowChunk(cx, cy, sea); // Zeit für dieses Bild aufgebraucht
  c = renderChunk(cx, cy, sea);
  chunks.set(key, c);
  if (chunks.size > 110) chunks.delete(chunks.keys().next().value);
  return c;
}
function invalidateTile(x, y) {
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const tx = x + dx, ty = y + dy;
    if (inMap(tx, ty)) chunks.delete(((tx / CH) | 0) + ',' + ((ty / CH) | 0));
  }
}
// grobe Vorschau, solange ein Kartenstück noch nicht fertig gezeichnet ist
const lowCache = new Map();
function lowChunk(cx, cy, sea) {
  const key = cx + ',' + cy + ',' + sea;
  let c = lowCache.get(key);
  if (c) return c;
  c = canvas(CH, CH);
  const g = c.getContext('2d');
  const col = [gpal('deep', sea)[1], gpal('shallow', sea)[1], gpal('sand', sea)[1], gpal('grass', sea)[1], gpal('forest', sea)[0], gpal('hill', sea)[1], gpal('hill', sea)[1], gpal('rock', sea)[2]];
  for (let y = 0; y < CH; y++) for (let x = 0; x < CH; x++) px(g, x, y, 1, 1, col[ter(cx * CH + x + (cy * CH + y) * N)]);
  lowCache.set(key, c);
  return c;
}

function renderChunk(cx, cy, sea) {
  const P = CH * T, M = 4, W2 = P + 2 * M, sd = S.seed;
  const ox = cx * P - M, oy = cy * P - M;
  // Verschiebungsfeld (grob, dann weich interpoliert) – macht Ränder organisch
  const G = 4, GW = Math.ceil(W2 / G) + 2;
  const fdx = new Float32Array(GW * GW), fdy = new Float32Array(GW * GW), fn = new Float32Array(GW * GW);
  for (let j = 0; j < GW; j++) for (let i = 0; i < GW; i++) {
    const u = (ox + i * G) / T, v = (oy + j * G) / T;
    fdx[j * GW + i] = (vnoise(u * 1.3, v * 1.3, sd + 11) - 0.5) * 0.8 + (vnoise(u * 4, v * 4, sd + 13) - 0.5) * 0.25;
    fdy[j * GW + i] = (vnoise(u * 1.3 + 40, v * 1.3, sd + 12) - 0.5) * 0.8 + (vnoise(u * 4 + 40, v * 4, sd + 14) - 0.5) * 0.25;
    fn[j * GW + i] = vnoise(u * 0.8, v * 0.8, sd + 21) * 0.6 + vnoise(u * 2.6, v * 2.6, sd + 22) * 0.4;
  }
  const lerpF = (f, x, y) => {
    const gx = x / G, gy = y / G, i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, k = j * GW + i;
    return (f[k] * (1 - fx) + f[k + 1] * fx) * (1 - fy) + (f[k + GW] * (1 - fx) + f[k + GW + 1] * fx) * fy;
  };
  const cls = new Uint8Array(W2 * W2), sub = new Uint8Array(W2 * W2);
  for (let y = 0; y < W2; y++) for (let x = 0; x < W2; x++) {
    const u = (ox + x + 0.5) / T + lerpF(fdx, x, y), v = (oy + y + 0.5) / T + lerpF(fdy, x, y);
    const t = ter(clamp(Math.floor(u), 0, N - 1) + clamp(Math.floor(v), 0, N - 1) * N);
    cls[y * W2 + x] = groundClass(t);
    sub[y * W2 + x] = t === FOREST ? 1 : (t === HILL || t === ORE) ? 2 : 0;
  }
  // Abstand zur nächsten anderen Bodenart (für Schaum und nassen Sand)
  const RING = [];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const d = Math.hypot(dx, dy); if (d > 0 && d <= 3.2) RING.push([dy * W2 + dx, d]); }
  RING.sort((a, b) => a[1] - b[1]);
  const c = canvas(P, P), g = c.getContext('2d'), img = g.createImageData(P, P), D = img.data;
  const pals = [gpal('deep', sea), gpal('shallow', sea), gpal('sand', sea), gpal('grass', sea), gpal('rock', sea)];
  const palF = gpal('forest', sea), palH = gpal('hill', sea), ice = sea === 3;
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
    const k = (y + M) * W2 + (x + M), cl = cls[k];
    let pal = cl === 3 ? (sub[k] === 1 ? palF : sub[k] === 2 ? palH : pals[3]) : pals[cl];
    let n = lerpF(fn, x + M, y + M) * 4.2 - 0.6 + BAYER[(y & 3) * 4 + (x & 3)] - 0.5 + (hash(ox + x, oy + y, sd) - 0.5) * 0.7;
    let col = null;
    if (cl <= 1) { // Wasser: Schaum und hellerer Rand an der Küste
      let d = 9;
      for (const [o, dd] of RING) if (cls[k + o] >= 2) { d = dd; break; }
      if (d <= 1.01) col = ice ? '#8fb6d6' : '#e4f2fb';
      else if (d <= 2.3) col = ice ? '#c4dcf0' : '#7cbbe6';
      else if (d <= 3.2) n += 1.5;
    } else if (cl === 2) { // nasser Sand am Wasser
      for (const [o, dd] of RING) if (cls[k + o] <= 1) { if (dd <= 2.3) n -= 2.5; break; }
    }
    const rgb = hex2rgb(col || pal[clamp(Math.floor(n), 0, 3)]);
    const q = (y * P + x) * 4;
    D[q] = rgb[0]; D[q + 1] = rgb[1]; D[q + 2] = rgb[2]; D[q + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // Kleinkram und hohe Objekte (Bäume, Hügel, Berge) – auch aus Nachbarfeldern, die hineinragen
  g.save(); g.translate(-cx * P, -cy * P);
  const objs = [];
  const x0 = cx * CH - 2, x1 = cx * CH + CH + 1, y0 = cy * CH - 1, y1 = cy * CH + CH + 2;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!inMap(tx, ty)) continue;
    const i = tx + ty * N, t = ter(i), bx = tx * T, by = ty * T;
    const h = (a) => hash(tx, ty, sd + a);
    const free = !occ[i] && !rocc[i];
    const inside = tx >= cx * CH && tx < cx * CH + CH && ty >= cy * CH && ty < cy * CH + CH;
    if (t === GRASS || t === FOREST) {
      if (inside) decalsGrass(g, bx, by, h, sea, t === FOREST);
      if (!free) continue;
      if (t === FOREST) {
        const spots = [[8, 12], [23, 10], [10, 27], [25, 26], [16, 19]];
        for (let s = 0; s < spots.length; s++) {
          if (h(40 + s) < (s === 4 ? 0.55 : 0.18)) continue;
          const x = bx + spots[s][0] + Math.round((h(50 + s) - 0.5) * 8), y = by + spots[s][1] + Math.round((h(55 + s) - 0.5) * 6);
          const v = h(60 + s), pine = h(65 + s) < 0.35;
          objs.push([y, () => drawTree(g, x, y, v, sea, pine)]);
        }
      } else {
        if (h(1) < 0.035) { const x = bx + 8 + ((h(2) * 16) | 0), y = by + 14 + ((h(3) * 14) | 0); objs.push([y, () => drawTree(g, x, y, h(4), sea, h(5) < 0.3)]); }
        else if (h(1) < 0.09) { const x = bx + 6 + ((h(2) * 20) | 0), y = by + 10 + ((h(3) * 18) | 0); objs.push([y, () => bush(g, x, y, h(4), sea)]); }
        else if (h(1) < 0.13) { const x = bx + 6 + ((h(2) * 20) | 0), y = by + 10 + ((h(3) * 18) | 0); objs.push([y, () => stone(g, x, y, h(4), sea)]); }
      }
    } else if (t === HILL || t === ORE) {
      if (!free) continue;
      const nm = h(79) < 0.5 ? 1 : 2;
      for (let s = 0; s < nm; s++) {
        const x = bx + (nm === 1 ? 16 : 9 + s * 14) + Math.round((h(80 + s) - 0.5) * 8), y = by + (nm === 1 ? 18 : 12 + s * 12) + Math.round((h(85 + s) - 0.5) * 6);
        objs.push([y, () => mound(g, x, y, (nm === 1 ? 12 : 8) + ((h(90 + s) * 5) | 0), sea)]);
      }
      if (t === ORE) objs.push([by + 26, () => oreRocks(g, bx, by, h)]);
    } else if (t === MOUNT) {
      if (!free) continue;
      const x = bx + 16 + Math.round((h(1) - 0.5) * 12), y = by + T + 2, w = 36 + ((h(2) * 18) | 0), ht = 28 + ((h(3) * 22) | 0);
      const snow = W.elev[i] > 0.45 ? 0.45 : sea === 3 ? 0.7 : W.elev[i] > 0.2 ? 0.2 : 0;
      objs.push([y, () => peaks(g, x, y, w, ht, h(4), snow, sea)]);
    } else if (t === SAND && inside) {
      if (h(1) < 0.25) px(g, bx + 4 + ((h(2) * 24) | 0), by + 4 + ((h(3) * 24) | 0), 2, 1, sea === 3 ? '#ffffff' : '#f8f0e0');
      if (h(4) < 0.12) { const x = bx + 6 + ((h(5) * 18) | 0), y = by + 8 + ((h(6) * 18) | 0); px(g, x, y, 7, 2, '#8a6a48'); px(g, x, y, 7, 1, '#b08a60'); }
    } else if (t === SHALLOW && inside && sea !== 3) {
      if (h(1) < 0.1) { const x = bx + 8 + ((h(2) * 16) | 0), y = by + 8 + ((h(3) * 16) | 0); ell(g, x, y, 3, 2, '#3f8a3a'); px(g, x + 1, y - 1, 2, 1, '#5aa048'); if (sea <= 1 && h(4) < 0.5) px(g, x, y, 2, 1, '#f8b8d0'); }
    }
  }
  objs.sort((a, b) => a[0] - b[0]);
  for (const o of objs) o[1]();
  g.restore();
  return c;
}

function decalsGrass(g, bx, by, h, sea, forest) {
  const pal = gpal(forest ? 'forest' : 'grass', sea);
  for (let k = 0; k < 6; k++) { // Grasbüschel
    const x = bx + 2 + ((h(10 + k) * 27) | 0), y = by + 3 + ((h(20 + k) * 26) | 0);
    px(g, x, y, 1, 2, pal[0]); px(g, x + 2, y, 1, 2, pal[0]); px(g, x + 1, y - 1, 1, 3, sea === 3 ? '#ffffff' : pal[3]);
  }
  if (forest) return;
  if (sea <= 1 && h(9) < (sea === 0 ? 0.45 : 0.25)) { // Blumen
    const fl = ['#ffffff', '#ffd040', '#f07aa0', '#b07ae0', '#e04a4a'];
    for (let k = 0; k < 3; k++) { const x = bx + 3 + ((h(31 + k) * 25) | 0), y = by + 3 + ((h(34 + k) * 25) | 0), c = fl[(h(37 + k) * fl.length) | 0]; px(g, x, y, 2, 2, c); px(g, x, y + 2, 1, 1, '#3f7a30'); }
  }
  if (sea === 2 && h(9) < 0.5) for (let k = 0; k < 3; k++) px(g, bx + 3 + ((h(31 + k) * 25) | 0), by + 3 + ((h(34 + k) * 25) | 0), 2, 1, ['#c8641e', '#d4a030', '#b8402a'][k]);
}
function drawTree(g, x, y, v, sea, pine) {
  g.globalAlpha = 0.25; ell(g, x + 4, y, 7, 2, '#0a140a'); g.globalAlpha = 1;
  if (pine) {
    const hgt = 20 + Math.round(v * 6), w = 7 + Math.round(v * 2);
    px(g, x - 1, y - 4, 3, 5, '#5a3a22');
    const cols = ['#1f4a30', '#2a5e3c', '#3a7448'];
    for (let l = 0; l < 3; l++) {
      const top = y - hgt + l * 5, lh = 9 + l, lw = w - 2 + l * 2;
      for (let r = 0; r < lh; r++) {
        const half = Math.round(lw * (r + 1) / lh);
        px(g, x - half - 1, top + r, 2 * half + 3, 1, '#16301e');
        px(g, x - half, top + r, 2 * half + 1, 1, cols[1]);
        px(g, x - half, top + r, Math.max(1, half), 1, cols[2]);
        px(g, x + 1, top + r, half, 1, cols[0]);
        if (sea === 3 && r < 3) px(g, x - half, top + r, half + 1, 1, '#f4f8fc');
      }
    }
    return;
  }
  px(g, x - 1, y - 8, 3, 9, '#5a3a22'); px(g, x + 1, y - 8, 1, 9, '#3f2816'); px(g, x - 2, y, 5, 1, '#5a3a22');
  if (sea === 3) { // kahl mit Schnee
    px(g, x, y - 18, 1, 11, '#5a4030'); px(g, x - 5, y - 15, 5, 1, '#5a4030'); px(g, x - 6, y - 17, 1, 2, '#5a4030');
    px(g, x + 1, y - 13, 5, 1, '#5a4030'); px(g, x + 5, y - 16, 1, 3, '#5a4030'); px(g, x - 3, y - 20, 1, 3, '#5a4030'); px(g, x + 2, y - 21, 1, 4, '#5a4030');
    px(g, x - 5, y - 16, 4, 1, '#f4f8fc'); px(g, x + 2, y - 14, 4, 1, '#f4f8fc'); px(g, x - 3, y - 21, 1, 1, '#f4f8fc'); px(g, x + 2, y - 22, 1, 1, '#f4f8fc');
    return;
  }
  let main = '#3a7a34', dk = '#285a28', lt = '#5a9c42';
  if (sea === 0) { main = '#4a923e'; dk = '#346e2e'; lt = '#78bc52'; }
  if (sea === 2) {
    const k = Math.floor(v * 3);
    main = ['#c8641e', '#b8402a', '#d4a030'][k]; dk = ['#8a3a1a', '#7a2a1a', '#a07020'][k]; lt = ['#e8a040', '#d86a40', '#f0c860'][k];
  }
  const r = 6 + Math.round(v * 3), cx = x, cy = y - 9 - r;
  disc(g, cx, cy, r + 1, shade(dk, 0.7));
  disc(g, cx - 3, cy + 2, r - 2, shade(dk, 0.7)); disc(g, cx + 3, cy + 2, r - 2, shade(dk, 0.7));
  disc(g, cx, cy, r, dk);
  disc(g, cx - 3, cy + 2, r - 3, dk); disc(g, cx + 3, cy + 3, r - 3, dk);
  disc(g, cx - 1, cy - 1, r - 2, main); disc(g, cx - 3, cy + 1, r - 4, main);
  disc(g, cx - 3, cy - 3, Math.max(1, r - 5), lt);
  for (let k = 0; k < 5; k++) px(g, cx - r + 2 + ((hash(x, y, k) * (2 * r - 3)) | 0), cy - r + 3 + ((hash(y, x, k) * (2 * r - 4)) | 0), 1, 1, k % 2 ? lt : dk);
  if (sea === 0 && v < 0.35) for (let k = 0; k < 6; k++) px(g, cx - r + 2 + ((hash(x, y, k + 9) * (2 * r - 3)) | 0), cy - r + 2 + ((hash(y, x, k + 9) * (2 * r - 3)) | 0), 1, 1, '#f8c0d8');
}
function bush(g, x, y, v, sea) {
  g.globalAlpha = 0.22; ell(g, x + 2, y + 1, 5, 1, '#0a140a'); g.globalAlpha = 1;
  const c = sea === 3 ? '#9aa8a0' : sea === 2 ? '#8a7a30' : '#3f7a32';
  disc(g, x - 2, y - 2, 3, shade(c, 0.6)); disc(g, x + 2, y - 3, 3, shade(c, 0.6));
  disc(g, x - 2, y - 2, 2, c); disc(g, x + 2, y - 3, 2, c); px(g, x - 3, y - 4, 2, 1, shade(c, 1.3));
  if (sea === 3) px(g, x - 3, y - 5, 7, 1, '#f4f8fc');
  else if (v < 0.3) { px(g, x - 1, y - 3, 1, 1, '#d0453a'); px(g, x + 2, y - 4, 1, 1, '#d0453a'); }
}
function stone(g, x, y, v, sea) {
  ell(g, x, y, 3 + Math.round(v * 2), 2, '#6e685f'); ell(g, x - 1, y - 1, 2 + Math.round(v), 1, '#9a958c');
  px(g, x - 2, y - 2, 2, 1, sea === 3 ? '#ffffff' : '#c0bab0');
}
function mound(g, x, y, r, sea) {
  const p = gpal('hill', sea), ry = Math.round(r * 0.55);
  g.globalAlpha = 0.22; ell(g, x + 2, y + 2, r, ry, '#1a2410'); g.globalAlpha = 1; // Schatten unten rechts
  ell(g, x, y, r, ry, p[1]);
  for (let k = 0; k < ry; k++) { const w = Math.round(r * Math.sqrt(1 - (k * k) / (ry * ry))); px(g, x - w, y + k, Math.max(1, Math.round(w * 0.6)), 1, p[1]); px(g, x + Math.round(w * 0.3), y + k, Math.round(w * 0.7) + 1, 1, p[0]); }
  ell(g, x - Math.round(r * 0.3), y - Math.round(ry * 0.4), Math.max(1, Math.round(r * 0.45)), Math.max(1, Math.round(ry * 0.4)), p[2]);
  px(g, x - Math.round(r * 0.5), y - Math.round(ry * 0.6), Math.max(1, Math.round(r * 0.3)), 1, p[3]);
}
function oreRocks(g, bx, by, h) {
  for (let s = 0; s < 3; s++) {
    const x = bx + 6 + ((h(100 + s) * 20) | 0), y = by + 10 + ((h(110 + s) * 18) | 0);
    ell(g, x, y, 4, 3, '#5e5248'); ell(g, x - 1, y - 1, 3, 2, '#7a6e62');
    px(g, x - 2, y - 1, 2, 1, '#d07a2a'); px(g, x + 1, y, 1, 1, '#f0a040'); px(g, x, y - 2, 1, 1, '#b8642a');
  }
}
function peak(g, x, y, w, h, v, snowFrac, sea) {
  const L = sea === 3 ? '#b8bec6' : '#a8a196', L2 = sea === 3 ? '#a4aab4' : '#958e83', R = sea === 3 ? '#7e848e' : '#6e685f', R2 = sea === 3 ? '#6c727c' : '#5e5850', O = '#3e3a34';
  let lw = 0, rw = 0, ridge = 0; // Zufallswege machen Umriss und Grat zackig
  const snowEnd = snowFrac + (hash(x, y, 3) - 0.5) * 0.1;
  for (let r = 0; r < h; r++) {
    const t = (r + 1) / h;
    lw = clamp(lw + (hash(x, y + r, 7) - 0.5) * 1.6, -3, 3);
    rw = clamp(rw + (hash(x + 1, y + r, 8) - 0.5) * 1.6, -3, 3);
    ridge = clamp(ridge + (hash(x + 2, y + r, 9) - 0.45) * 1.2, -4, 4);
    const halfL = Math.max(1, Math.round((w / 2) * t + lw * t)), halfR = Math.max(1, Math.round((w / 2) * t + rw * t));
    const rx = Math.round(x + (v - 0.5) * 6 * t + ridge * t), yy = y - h + r;
    const xl = x - halfL, xr = x + halfR;
    px(g, xl - 1, yy, xr - xl + 3, 1, O);
    px(g, xl, yy, rx - xl, 1, L);
    px(g, rx, yy, xr - rx + 1, 1, R);
    // Schichtung und Schatten
    if ((r + (hash(x, y, 11) * 5 | 0)) % 6 === 0) { px(g, xl + 2, yy, Math.max(0, Math.round((rx - xl) * 0.5)), 1, L2); px(g, rx + 1, yy, Math.max(0, Math.round((xr - rx) * 0.6)), 1, R2); }
    px(g, rx, yy, 1, 1, shade(L, 1.15));
    const jag = (hash(x, yy, 5) - 0.5) * 0.08;
    if (t < snowEnd + jag) { px(g, xl, yy, rx - xl, 1, '#f4f8fc'); px(g, rx, yy, xr - rx + 1, 1, '#c8d4e2'); }
    else if (t < snowEnd + 0.06 && hash(x, yy, 6) < 0.5) px(g, xl + Math.round((rx - xl) * hash(x, yy, 12)), yy, 3, 1, '#e4ecf4');
  }
  for (let k = 0; k < 5; k++) { // Felsrisse
    const t = 0.35 + hash(x, y, 20 + k) * 0.55, half = (w / 2) * t, yy = Math.round(y - h + t * h);
    const xx = Math.round(x - half + 3 + hash(x, y, 30 + k) * (half * 2 - 6)), len = 3 + ((hash(x, y, 40 + k) * 5) | 0);
    px(g, xx, yy, len, 1, xx < x ? L2 : R2); px(g, xx + 1, yy - 1, len - 2, 1, xx < x ? shade(L, 1.1) : R);
  }
}
function peaks(g, x, y, w, h, v, snowFrac, sea) {
  if (v > 0.45) peak(g, x + (v > 0.72 ? 11 : -11), y - 3, Math.round(w * 0.6), Math.round(h * 0.6), 1 - v, snowFrac * 0.6, sea); // Nebengipfel dahinter
  peak(g, x, y, w, h, v, snowFrac, sea);
}

// ---------- Figuren ----------
function drawWalkerFig(w, p, X, Y, sc) {
  const r = (dx, dy, ww, hh, col) => { ctx.fillStyle = col; const x0 = X(p.x + dx), y0 = Y(p.y + dy); ctx.fillRect(x0, y0, X(p.x + dx + ww) - x0, Y(p.y + dy + hh) - y0); };
  const step = Math.floor(w.dist * 7) % 2, winter = season() === 3, dir = p.dir < 0 ? -1 : 1;
  ctx.globalAlpha = 0.28; r(-4, -1, 8, 2, '#000'); ctx.globalAlpha = 1;
  // Beine
  r(-3, -6, 3, step ? 5 : 6, OUT); r(1, -6, 3, step ? 6 : 5, OUT);
  r(-2, -6, 1, step ? 4 : 5, '#4a3424'); r(2, -6, 1, step ? 5 : 4, '#4a3424');
  // Körper
  r(-4, -14, 9, 9, OUT); r(-3, -13, 7, 7, w.tunic); r(-3, -13, 2, 7, shade(w.tunic, 1.2)); r(-3, -8, 7, 1, shade(w.tunic, 0.6));
  r(dir > 0 ? 3 : -3, -12, 1, 4, w.skin);
  // Kopf
  r(-3, -20, 7, 7, OUT); r(-2, -19, 5, 5, w.skin); r(-2, -19, 5, 2, w.hair); r(dir > 0 ? 1 : -1, -17, 1, 1, '#2a1d16');
  if (winter) { r(-3, -21, 7, 3, OUT); r(-2, -20, 5, 2, '#b5452f'); r(0, -22, 1, 1, '#f4ead5'); }
  if (w.carry) { const sx = dir > 0 ? -7 : 4; r(sx, -15, 5, 6, OUT); r(sx + 1, -14, 3, 4, w.carry); r(sx + 1, -14, 3, 1, shade(w.carry, 1.3)); }
}
