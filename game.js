'use strict';
/*
 * TITANENREICH – Prototyp
 * Dein Imperium wächst auf dem Rücken eines wandernden Titanen.
 * Du baust nicht nur, du steuerst: Jeden Tag wählst du, durch welche Landschaft
 * der Titan zieht. Die Landschaft bestimmt, was deine Gebäude ernten.
 * Halte den Titan satt, gut gelaunt und im Gleichgewicht.
 */

// ---------- Grundwerte ----------
const W = 144, H = 208, T = 16;           // logische Canvasgröße, Kachelgröße
const GX = 16, GY = 32, COLS = 7, ROWS = 9; // Raster auf dem Panzer
const SAVE_KEY = 'titanenreich-v1';

const BIOMES = {
  wiese:  { name: 'Wiese',   icon: '🌾', color: '#7fc25a', desc: 'Farmen ernten doppelt.' },
  wald:   { name: 'Wald',    icon: '🌲', color: '#4f9a45', desc: 'Sammler holen Holz.' },
  berge:  { name: 'Gebirge', icon: '⛰️', color: '#a59d92', desc: 'Sammler brechen Stein. Farmen ernten wenig.' },
  ruinen: { name: 'Ruinen',  icon: '🏛️', color: '#c7bf86', desc: 'Sammler finden Gold.' },
  see:    { name: 'See',     icon: '💧', color: '#5a9bd8', desc: 'Der Titan trinkt: Laune steigt. Sammler fischen.' },
  wueste: { name: 'Wüste',   icon: '🏜️', color: '#e6c77a', desc: 'Keine Ernte, Räuber, Titan wird hungrig.' },
};

// Sammler-Ertrag je Landschaft, Farm-Multiplikator je Landschaft
const GATHER = {
  wiese: { wood: 1 }, wald: { wood: 3 }, berge: { stone: 3 },
  ruinen: { gold: 2 }, see: { food: 2 }, wueste: { gold: 1, stone: 1 },
};
const FARM = { wiese: 2, wald: 1, berge: 0.5, ruinen: 1, see: 1.5, wueste: 0 };

const BUILDINGS = {
  huette:   { name: 'Hütte',       cost: { wood: 5 },                     w: 1, jobs: 0, desc: '+4 Platz für Bewohner.' },
  farm:     { name: 'Farm',        cost: { wood: 4 },                     w: 1, jobs: 1, desc: '+2 Nahrung (je nach Landschaft).' },
  sammler:  { name: 'Sammler',     cost: { wood: 3, stone: 1 },           w: 1, jobs: 1, desc: 'Erntet, was die Landschaft hergibt.' },
  trog:     { name: 'Futtertrog',  cost: { wood: 3, stone: 3 },           w: 2, jobs: 1, desc: 'Füttert den Titan: 3 Nahrung → Hunger −15.' },
  schrein:  { name: 'Schrein',     cost: { stone: 5, gold: 2 },           w: 2, jobs: 1, desc: 'Singt für den Titan: Laune +5 pro Tag.' },
  turm:     { name: 'Wachturm',    cost: { stone: 6, wood: 2 },           w: 3, jobs: 1, desc: 'Wehrt Räuber in der Wüste ab.' },
  stern:    { name: 'Sternenturm', cost: { wood: 25, stone: 25, gold: 15 }, w: 4, jobs: 0, desc: 'Das Wunder. Wer ihn baut, gewinnt.' },
};
const RES_ICON = { food: '🍖', wood: '🪵', stone: '🪨', gold: '🪙' };

// ---------- Hilfen ----------
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const rnd = Math.random;
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

// Panzer-Maske: welche Rasterfelder liegen auf dem Titanen?
const MASK = [];
for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
  const dx = (x - 3) / 3.6, dy = (y - 4) / 4.6;
  MASK.push(dx * dx + dy * dy <= 1);
}
const onShell = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && MASK[y * COLS + x];

// ---------- Spielzustand ----------
let S;
function newGame() {
  S = {
    day: 1,
    res: { food: 14, wood: 16, stone: 6, gold: 0 },
    pop: 4,
    hunger: 20, mood: 70,
    grid: Array(COLS * ROWS).fill(null),
    biome: 'wiese',
    options: null,
    over: false, won: false,
    seen: false,
    segs: [{ start: -1000, biome: 'wiese' }],
    camY: 0,
  };
  S.grid[4 * COLS + 3] = 'huette';
  S.grid[5 * COLS + 2] = 'farm';
  S.grid[5 * COLS + 4] = 'farm';
  S.options = rollOptions();
  log('Der Titan erwacht. Dein Volk lebt auf seinem Rücken.', 'good');
}

function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
function load() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.grid) { S = s; return true; } } catch (e) {}
  return false;
}

function count(type) { return S.grid.filter((b) => b === type).length; }
function cap() { return 2 + count('huette') * 4; }
function jobs() { return S.grid.reduce((n, b) => n + (b ? BUILDINGS[b].jobs : 0), 0); }
function balance() {
  let b = 0;
  S.grid.forEach((t, i) => { if (t) b += BUILDINGS[t].w * ((i % COLS) - 3); });
  return b;
}
const BAL_LIMIT = 6;

function canAfford(cost) { return Object.entries(cost).every(([k, v]) => S.res[k] >= v); }
function costText(cost) { return Object.entries(cost).map(([k, v]) => `${v}${RES_ICON[k]}`).join(' '); }

function rollOptions() {
  const keys = Object.keys(BIOMES);
  const weights = { wiese: 3, wald: 3, berge: 3, ruinen: 2, see: 2, wueste: 1 + Math.min(3, S.day / 8) };
  const draw = (exclude) => {
    const pool = keys.filter((k) => k !== exclude);
    let total = pool.reduce((n, k) => n + weights[k], 0), r = rnd() * total;
    for (const k of pool) { r -= weights[k]; if (r <= 0) return k; }
    return pool[0];
  };
  const a = draw(null), b = draw(a);
  return [a, b];
}

// ---------- Ein Tag vergeht ----------
let logLines = [];
function log(msg, cls = '') { logLines.unshift({ msg, cls }); logLines = logLines.slice(0, 3); renderLog(); }

function advance(choice) {
  if (S.over || anim.walking) return;
  const biome = S.options[choice];
  // Landschaft im Weltbild vorbereiten und Laufanimation starten
  const topRow = Math.floor((S.camY + H) / T) + 1;
  S.segs.push({ start: topRow, biome });
  if (S.segs.length > 6) S.segs.shift();
  anim.walking = true; anim.walkFrom = S.camY; anim.walkTo = S.camY + (topRow * T - S.camY) + 4; anim.walkT = 0;
  setButtons(false);
  setTimeout(() => resolveDay(biome), 900);
}

function resolveDay(biome) {
  S.biome = biome;
  logLines = [];
  const out = [];
  const r = S.res;
  const workforce = jobs() === 0 ? 1 : Math.min(1, S.pop / jobs());
  const moodBonus = S.mood >= 75 ? 1.25 : 1;
  const mult = workforce * moodBonus;

  // Produktion
  const gain = { food: 0, wood: 0, stone: 0, gold: 0 };
  gain.food += count('farm') * 2 * FARM[biome];
  for (const [k, v] of Object.entries(GATHER[biome])) gain[k] += count('sammler') * v;
  for (const k in gain) { gain[k] = Math.floor(gain[k] * mult); r[k] += gain[k]; }
  const gainTxt = Object.entries(gain).filter(([, v]) => v > 0).map(([k, v]) => `+${v}${RES_ICON[k]}`).join(' ');
  if (gainTxt) out.push([`${BIOMES[biome].icon} ${BIOMES[biome].name}: ${gainTxt}`, 'good']);
  if (workforce < 1) out.push(['Zu wenig Bewohner für alle Gebäude.', 'bad']);

  // Volk isst
  const eat = Math.ceil(S.pop / 2);
  r.food -= eat;
  if (r.food < 0) { r.food = 0; S.pop = Math.max(0, S.pop - 1); out.push(['Hungersnot! Ein Bewohner verlässt den Titanen.', 'bad']); }
  else if (S.pop < cap() && r.food >= S.pop) { S.pop += 1; }

  // Titan füttern
  S.hunger += biome === 'wueste' ? 14 : 8;
  let fed = 0;
  for (let i = 0; i < count('trog'); i++) {
    if (r.food >= 3 && workforce > 0) { r.food -= 3; S.hunger -= 15; fed++; }
  }
  if (count('trog') && fed < count('trog')) out.push(['Futtertröge leer: zu wenig Nahrung.', 'bad']);
  S.hunger = clamp(S.hunger, 0, 100);

  // Laune
  let dm = -2;
  if (biome === 'see') { dm += 12; out.push(['Der Titan trinkt genüsslich.', 'good']); }
  dm += Math.floor(count('schrein') * 5 * workforce);
  if (S.hunger >= 70) { dm -= 8; out.push(['Der Titan knurrt vor Hunger.', 'bad']); }
  if (S.hunger >= 100) dm -= 10;
  if (Math.abs(balance()) > BAL_LIMIT) { dm -= 7; out.push(['Schieflage! Der Titan humpelt.', 'bad']); }
  S.mood = clamp(S.mood + dm, 0, 100);

  // Räuber
  if (biome === 'wueste') {
    const t = count('turm');
    if (t >= 2) { r.gold += 3; out.push(['Räuber abgewehrt! Beute: +3🪙', 'good']); }
    else {
      const loss = t === 1 ? 0.15 : 0.4;
      const lf = Math.floor(r.food * loss), lg = Math.floor(r.gold * loss), lw = Math.floor(r.wood * loss);
      r.food -= lf; r.gold -= lg; r.wood -= lw;
      out.push([`Räuber plündern: −${lf}🍖 −${lw}🪵 −${lg}🪙`, 'bad']);
    }
  }

  // Beben bei schlechter Laune
  if (S.mood < 30 && rnd() < 0.4) {
    const idx = S.grid.map((b, i) => (b && b !== 'stern' ? i : -1)).filter((i) => i >= 0);
    if (idx.length) {
      const i = pick(idx);
      out.push([`Der Titan schüttelt sich! ${BUILDINGS[S.grid[i]].name} stürzt ein.`, 'bad']);
      S.grid[i] = null; anim.shake = 1;
    }
  }

  // Zufallsereignisse
  if (rnd() < 0.12) {
    const ev = pick([
      () => { r.gold += 4; return ['Fliegende Händler zahlen Wegzoll: +4🪙', 'good']; },
      () => { if (S.pop < cap()) { S.pop = Math.min(cap(), S.pop + 2); return ['Nomaden klettern an Bord: +2👥', 'good']; } return null; },
      () => { r.wood += 5; return ['Ein Baum blieb im Panzer hängen: +5🪵', 'good']; },
      () => { S.mood = clamp(S.mood + 8, 0, 100); return ['Ein Schwarm Vögel krault den Titanen: Laune +8', 'good']; },
    ])();
    if (ev) out.push(ev);
  }

  S.day += 1;
  out.reverse().forEach(([m, c]) => log(m, c));

  if (S.mood <= 0) return gameOver('Der Titan legt sich nieder und schläft für immer. Dein Reich ist verloren.');
  if (S.pop <= 0) return gameOver('Der letzte Bewohner ist gegangen. Der Titan zieht allein weiter.');

  S.options = rollOptions();
  save();
  render();
}

function gameOver(text) {
  S.over = true; save(); render();
  showOverlay('ENDE', `<p>${text}</p><p>Du hast ${S.day - 1} Tage durchgehalten.</p>`, 'Neues Spiel', () => { newGame(); save(); render(); });
}

// ---------- Bauen ----------
let selected = -1;
function tapTile(i) {
  if (S.over || anim.walking) return;
  selected = i;
  const b = S.grid[i];
  const body = $('sheet-body');
  body.innerHTML = '';
  if (b) {
    const def = BUILDINGS[b];
    $('sheet-title').textContent = def.name;
    const info = document.createElement('p');
    info.style.fontSize = '13px';
    info.textContent = def.desc + ` Gewicht: ${def.w}.` + (def.jobs ? ' Braucht 1 Bewohner.' : '');
    body.appendChild(info);
    if (b !== 'stern') {
      const refund = {};
      for (const [k, v] of Object.entries(def.cost)) refund[k] = Math.floor(v / 2);
      body.appendChild(optionButton(null, 'Abreißen', `Zurück: ${costText(refund) || 'nichts'}`, 'Ändert die Balance des Titanen.', true, () => {
        for (const [k, v] of Object.entries(refund)) S.res[k] += v;
        S.grid[i] = null; closeSheet(); save(); render();
      }, true));
    }
  } else {
    $('sheet-title').textContent = 'Bauen';
    for (const [key, def] of Object.entries(BUILDINGS)) {
      const ok = canAfford(def.cost);
      const x = i % COLS;
      const nb = balance() + def.w * (x - 3);
      const warn = Math.abs(nb) > BAL_LIMIT ? ' ⚠ Schieflage!' : '';
      body.appendChild(optionButton(key, def.name, costText(def.cost) + `  ·  ⚖${def.w}` + warn, def.desc, ok, () => build(i, key)));
    }
  }
  $('sheet').classList.remove('hidden');
  render();
}

function optionButton(key, title, cost, desc, enabled, fn, danger) {
  const btn = document.createElement('button');
  btn.className = 'bopt' + (danger ? ' danger' : '');
  btn.disabled = !enabled;
  if (key) {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const g = c.getContext('2d');
    drawBuilding(g, key, 0, 0, 0);
    btn.appendChild(c);
  }
  const d = document.createElement('div');
  d.innerHTML = `<div class="bt">${title}</div><div class="bc">${cost}</div><div class="bd">${desc}</div>`;
  btn.appendChild(d);
  btn.onclick = fn;
  return btn;
}

function build(i, key) {
  const def = BUILDINGS[key];
  if (!canAfford(def.cost)) return;
  for (const [k, v] of Object.entries(def.cost)) S.res[k] -= v;
  S.grid[i] = key;
  anim.pop[i] = 1;
  closeSheet();
  if (key === 'stern') {
    S.over = true; S.won = true; save(); render();
    setTimeout(() => showOverlay('SIEG!', `<p>Der Sternenturm leuchtet auf dem Rücken des Titanen. Er hebt den Kopf und folgt dem Licht.</p><p>Du hast es in <b>${S.day} Tagen</b> geschafft. Schaffst du es schneller?</p>`, 'Neues Spiel', () => { newGame(); save(); render(); }), 700);
    return;
  }
  save(); render();
}
function closeSheet() { $('sheet').classList.add('hidden'); selected = -1; }

// ---------- UI ----------
function renderLog() {
  $('log').innerHTML = logLines.map((l) => `<div class="${l.cls}">${l.msg}</div>`).join('');
}
function setButtons(on) { [0, 1].forEach((i) => ($('path-' + i).disabled = !on)); }

function render() {
  const r = S.res;
  $('r-food').textContent = r.food; $('r-wood').textContent = r.wood; $('r-stone').textContent = r.stone; $('r-gold').textContent = r.gold;
  $('r-pop').textContent = S.pop; $('r-cap').textContent = cap();
  $('b-hunger').style.width = S.hunger + '%';
  $('b-mood').style.width = S.mood + '%';
  $('b-mood').classList.toggle('low', S.mood < 30);
  const bal = balance();
  $('b-bal').style.left = clamp(50 + (bal / (BAL_LIMIT * 2)) * 50, 2, 98) + '%';
  $('day').textContent = 'Tag ' + S.day;
  $('biome').textContent = BIOMES[S.biome].icon + ' ' + BIOMES[S.biome].name;
  S.options.forEach((b, i) => {
    const el = $('path-' + i), def = BIOMES[b];
    el.style.background = def.color;
    el.innerHTML = `<span class="dir">${i ? 'rechts ▶' : '◀ links'}</span><span class="pn">${def.icon} ${def.name}</span><span class="pd">${def.desc}</span>`;
  });
  setButtons(!S.over && !anim.walking);
}

function showOverlay(title, html, btn, fn, btn2, fn2) {
  $('ov-title').textContent = title;
  $('ov-text').innerHTML = html;
  $('ov-btn').textContent = btn;
  $('ov-btn').onclick = () => { $('overlay').classList.add('hidden'); fn && fn(); };
  const b2 = $('ov-btn2');
  if (btn2) { b2.textContent = btn2; b2.classList.remove('hidden'); b2.onclick = () => { $('overlay').classList.add('hidden'); fn2 && fn2(); }; }
  else b2.classList.add('hidden');
  $('overlay').classList.remove('hidden');
}

const INTRO = `
<p>Dein Volk lebt auf dem Rücken eines riesigen, wandernden <b>Titanen</b>. Er zieht durch die Welt, und dein Reich zieht mit.</p>
<p>🧭 <b>Jeden Tag wählst du den Weg.</b> Die Landschaft bestimmt, was deine Gebäude ernten: Holz im Wald, Stein im Gebirge, Gold in Ruinen.</p>
<p>🍖 <b>Halte den Titan satt</b> mit Futtertrögen und <b>gut gelaunt</b> mit Schreinen und Seen. Schlechte Laune heißt: er schüttelt sich, Gebäude stürzen ein.</p>
<p>⚖ <b>Achte auf die Balance.</b> Schwere Gebäude auf einer Seite bringen ihn in Schieflage.</p>
<p>🌟 <b>Ziel:</b> Baue den Sternenturm. Tippe auf ein Feld des Panzers, um zu bauen.</p>`;

// ---------- Zeichnen (Pixel Art) ----------
const cv = $('cv'), ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;
const anim = { t: 0, walking: false, walkT: 0, walkFrom: 0, walkTo: 0, shake: 0, pop: {}, blink: 0 };

function px(g, c, x, y, w = 1, h = 1) { g.fillStyle = c; g.fillRect(x | 0, y | 0, w, h); }

function biomeAtRow(row) {
  let b = S.segs[0].biome;
  for (const s of S.segs) if (row >= s.start) b = s.biome;
  return b;
}

const GROUND = {
  wiese: ['#6cae48', '#5c9a3c', '#86c65e'],
  wald: ['#3d7a34', '#2f632a', '#4f8f42'],
  berge: ['#8e877d', '#77706a', '#a8a197'],
  ruinen: ['#a9a26c', '#918a5a', '#c3bc86'],
  see: ['#3b7fc4', '#2f6aa8', '#6aa8e0'],
  wueste: ['#dcbb6c', '#c9a659', '#ecd18f'],
};

function drawGroundTile(g, biome, tx, wy, sx, sy) {
  const [base, dark, light] = GROUND[biome];
  px(g, base, sx, sy, T, T);
  const h1 = hash(tx, wy, 1), h2 = hash(tx, wy, 2), h3 = hash(tx, wy, 3);
  switch (biome) {
    case 'wiese':
      for (let k = 0; k < 4; k++) { const a = hash(tx, wy, 10 + k); px(g, dark, sx + (a * 14 | 0), sy + (hash(tx, wy, 20 + k) * 14 | 0), 1, 2); }
      if (h1 < 0.25) { px(g, '#f2e86b', sx + (h2 * 12 | 0) + 2, sy + (h3 * 12 | 0) + 2); px(g, '#ffffff', sx + (h3 * 12 | 0) + 1, sy + (h2 * 12 | 0) + 1); }
      break;
    case 'wald':
      if (h1 < 0.8) {
        const x = sx + 2 + (h2 * 4 | 0), y = sy + 1 + (h3 * 3 | 0);
        px(g, '#5a3a22', x + 5, y + 9, 2, 4);
        px(g, '#1f4a1f', x + 1, y + 3, 10, 7); px(g, '#1f4a1f', x + 3, y + 1, 6, 10);
        px(g, light, x + 3, y + 3, 4, 3); px(g, '#7fbf5f', x + 4, y + 3, 2, 1);
      }
      break;
    case 'berge':
      if (h1 < 0.55) {
        const x = sx + 1 + (h2 * 3 | 0), y = sy + 2 + (h3 * 3 | 0);
        px(g, '#5e5852', x, y + 6, 13, 5); px(g, '#6e6862', x + 2, y + 3, 9, 4); px(g, '#6e6862', x + 4, y + 1, 5, 2);
        px(g, '#f2f2f2', x + 5, y, 3, 2); px(g, light, x + 3, y + 4, 2, 4);
      } else { px(g, dark, sx + (h2 * 12 | 0), sy + (h3 * 12 | 0), 3, 2); }
      break;
    case 'ruinen':
      if (h1 < 0.35) {
        const x = sx + 4 + (h2 * 4 | 0), y = sy + 2;
        px(g, '#e8e2c4', x, y, 5, 11); px(g, '#b8b294', x + 4, y, 1, 11); px(g, '#e8e2c4', x - 1, y + 10, 7, 2);
        px(g, '#7a9a4a', x + 1, y + 6, 2, 2);
      } else if (h1 < 0.6) { px(g, '#d4ceb0', sx + 2, sy + 4 + (h2 * 6 | 0), 12, 4); px(g, dark, sx + 6, sy + 4 + (h2 * 6 | 0), 1, 4); }
      else px(g, dark, sx + (h2 * 12 | 0), sy + (h3 * 12 | 0), 4, 1);
      break;
    case 'see': {
      const ph = Math.floor(anim.t * 2 + tx + wy) % 4;
      px(g, light, sx + 2 + ph, sy + 4 + (h2 * 8 | 0), 4, 1);
      px(g, light, sx + 8 + ((ph + 2) % 4), sy + 2 + (h3 * 10 | 0), 3, 1);
      if (h1 < 0.08) { px(g, '#3f8f3f', sx + 5, sy + 5, 6, 5); px(g, '#f29ad0', sx + 7, sy + 6, 2, 2); }
      break;
    }
    case 'wueste':
      px(g, dark, sx + (h2 * 8 | 0), sy + 4 + (h3 * 8 | 0), 7, 1);
      px(g, light, sx + 1 + (h3 * 8 | 0), sy + 3 + (h2 * 8 | 0), 6, 1);
      if (h1 < 0.12) { const x = sx + 6, y = sy + 3; px(g, '#3f7a3a', x, y, 3, 10); px(g, '#3f7a3a', x - 3, y + 4, 3, 2); px(g, '#3f7a3a', x - 3, y + 2, 1, 3); px(g, '#3f7a3a', x + 3, y + 3, 2, 2); px(g, '#3f7a3a', x + 4, y + 1, 1, 3); }
      else if (h1 < 0.18) { px(g, '#e8e0d0', sx + 4, sy + 8, 6, 2); px(g, '#e8e0d0', sx + 3, sy + 6, 2, 2); }
      break;
  }
}

function drawGround(g, camY) {
  const first = Math.floor(camY / T), last = Math.floor((camY + H) / T) + 1;
  for (let wy = first; wy <= last; wy++) {
    const sy = H - (wy * T + T - camY);
    for (let tx = 0; tx < W / T; tx++) {
      let b = biomeAtRow(wy);
      // weicher Übergang: an der Grenze gemischte Kacheln
      const prev = biomeAtRow(wy - 1);
      if (prev !== b && hash(tx, wy, 9) < 0.5) b = prev;
      drawGroundTile(g, b, tx, wy, tx * T, sy);
    }
  }
}

// Titan-Körper (vorgerendert)
const bodyCv = document.createElement('canvas');
bodyCv.width = W; bodyCv.height = H;
(function prerenderBody() {
  const g = bodyCv.getContext('2d');
  const cx = 72, cy = 104, rx = 64, ry = 84;
  for (let y = cy - ry - 2; y <= cy + ry + 2; y++) for (let x = cx - rx - 2; x <= cx + rx + 2; x++) {
    const d = ((x - cx + 0.5) / rx) ** 2 + ((y - cy + 0.5) / ry) ** 2;
    if (d <= 1) {
      const shade = d > 0.86 ? '#3c4a3a' : (y > cy + 40 ? '#56664e' : '#62735a');
      px(g, shade, x, y);
    } else if (d <= 1.06) px(g, '#1d241c', x, y);
  }
  // Panzerplatten
  for (let gy = 0; gy < ROWS; gy++) for (let gx = 0; gx < COLS; gx++) {
    if (!onShell(gx, gy)) continue;
    const x = GX + gx * T, y = GY + gy * T;
    const alt = (gx + gy) % 2;
    px(g, alt ? '#8a7d5a' : '#94875f', x + 1, y + 1, T - 2, T - 2);
    px(g, '#a99c70', x + 1, y + 1, T - 2, 1); px(g, '#a99c70', x + 1, y + 1, 1, T - 2);
    px(g, '#6a5f42', x + 1, y + T - 2, T - 2, 1); px(g, '#6a5f42', x + T - 2, y + 1, 1, T - 2);
    for (let k = 0; k < 3; k++) {
      const a = hash(gx, gy, 40 + k), b = hash(gx, gy, 50 + k);
      if (a < 0.6) px(g, '#6f8f45', x + 2 + (a * 10 | 0), y + 2 + (b * 10 | 0), 2, 1);
    }
  }
})();

function drawTitan(g, t, walking) {
  const step = walking ? Math.sin(t * 10) : 0;
  const sh = anim.shake > 0 ? Math.round((rnd() - 0.5) * 4 * anim.shake) : 0;
  g.save(); g.translate(sh, 0);
  // Beine
  const legs = [[2, 50, 1], [126, 50, -1], [2, 140, -1], [126, 140, 1]];
  for (const [x, y, ph] of legs) {
    const o = Math.round(step * 4 * ph);
    px(g, '#1d241c', x - 1, y - 1 + o, 18, 22);
    px(g, '#4a5a44', x, y + o, 16, 20);
    px(g, '#3c4a3a', x, y + 14 + o, 16, 6);
    px(g, '#d8d0b0', x + 2, y + 18 + o, 3, 2); px(g, '#d8d0b0', x + 7, y + 18 + o, 3, 2); px(g, '#d8d0b0', x + 12, y + 18 + o, 3, 2);
  }
  // Schwanz
  const tw = Math.round(Math.sin(t * 2) * 3);
  px(g, '#1d241c', 63 + tw, 186, 18, 16); px(g, '#4a5a44', 64 + tw, 186, 16, 12); px(g, '#4a5a44', 68 + tw * 2, 196, 8, 8); px(g, '#4a5a44', 70 + tw * 2, 203, 4, 5);
  // Körper
  g.drawImage(bodyCv, 0, 0);
  // Kopf
  const hy = Math.round(walking ? Math.sin(t * 5) * 1.5 : Math.sin(t * 1.2));
  px(g, '#1d241c', 49, 1 + hy, 46, 30);
  px(g, '#56664e', 50, 2 + hy, 44, 28);
  px(g, '#62735a', 54, 2 + hy, 36, 6);
  px(g, '#3c4a3a', 50, 24 + hy, 44, 6);
  // Hörner
  px(g, '#d8d0b0', 52, hy - 2, 4, 6); px(g, '#d8d0b0', 88, hy - 2, 4, 6);
  // Augen: Farbe zeigt Laune
  const eye = S.mood >= 60 ? '#7ff0a0' : S.mood >= 30 ? '#ffd76a' : '#ff5a4a';
  const blink = anim.blink > 0;
  for (const ex of [56, 82]) {
    px(g, '#1d241c', ex, 10 + hy, 7, blink ? 2 : 6);
    if (!blink) { px(g, eye, ex + 1, 11 + hy, 5, 4); px(g, '#ffffff', ex + 1, 11 + hy, 2, 1); }
  }
  // Nüstern
  px(g, '#1d241c', 66, 4 + hy, 2, 2); px(g, '#1d241c', 76, 4 + hy, 2, 2);
  g.restore();
}

function drawBuilding(g, type, x, y, t) {
  switch (type) {
    case 'huette':
      px(g, '#8b5a2b', x + 3, y + 7, 10, 7); px(g, '#6b4220', x + 3, y + 12, 10, 2);
      px(g, '#c0392b', x + 2, y + 5, 12, 3); px(g, '#c0392b', x + 4, y + 3, 8, 2); px(g, '#e05a48', x + 6, y + 2, 4, 1);
      px(g, '#3a2210', x + 7, y + 10, 2, 4); px(g, '#ffd76a', x + 4, y + 9, 2, 2);
      if (t !== null && Math.floor(t * 2) % 2) px(g, '#cfcfcf', x + 11, y + 1, 2, 2);
      break;
    case 'farm':
      px(g, '#6b4a2a', x + 2, y + 2, 12, 12);
      for (let k = 0; k < 4; k++) { px(g, '#d9b23b', x + 3 + k * 3, y + 3, 2, 10); px(g, '#f0d060', x + 3 + k * 3, y + 3, 2, 2); }
      break;
    case 'sammler':
      px(g, '#7a5a3a', x + 3, y + 9, 10, 5); px(g, '#5a3a22', x + 3, y + 13, 10, 1);
      px(g, '#c9a66b', x + 2, y + 8, 12, 2);
      px(g, '#9a9a9a', x + 6, y + 3, 2, 6); px(g, '#cfcfcf', x + 4, y + 2, 6, 2);
      px(g, '#4f9a45', x + 10, y + 5, 3, 3);
      break;
    case 'trog':
      px(g, '#5a3a22', x + 2, y + 7, 12, 7); px(g, '#8b5a2b', x + 3, y + 8, 10, 5);
      px(g, '#d9b23b', x + 4, y + 7, 8, 2); px(g, '#c0392b', x + 6, y + 6, 3, 2);
      px(g, '#6b4220', x + 2, y + 13, 2, 2); px(g, '#6b4220', x + 12, y + 13, 2, 2);
      break;
    case 'schrein': {
      px(g, '#d8d0b0', x + 3, y + 11, 10, 3); px(g, '#b8b094', x + 4, y + 5, 2, 6); px(g, '#b8b094', x + 10, y + 5, 2, 6);
      px(g, '#d8d0b0', x + 2, y + 3, 12, 2);
      const glow = t === null ? 1 : 0.5 + Math.sin(t * 3) * 0.5;
      px(g, glow > 0.5 ? '#9ff0ff' : '#5ac8e0', x + 7, y + 6, 2, 3);
      break;
    }
    case 'turm':
      px(g, '#7a7268', x + 4, y + 3, 8, 11); px(g, '#5e5852', x + 4, y + 12, 8, 2);
      px(g, '#8e877d', x + 3, y + 1, 10, 3); px(g, '#5e5852', x + 4, y + 1, 2, 1); px(g, '#5e5852', x + 8, y + 1, 2, 1);
      px(g, '#1d1d2e', x + 7, y + 6, 2, 3);
      px(g, '#c0392b', x + 12, y - 2, 3, 2); px(g, '#3a2210', x + 12, y - 2, 1, 4);
      break;
    case 'stern': {
      px(g, '#3a3a5a', x + 4, y + 4, 8, 10); px(g, '#5a5a8a', x + 5, y + 4, 3, 10); px(g, '#2a2a40', x + 3, y + 13, 10, 2);
      px(g, '#4a4a70', x + 6, y, 4, 4);
      const tw = t === null ? 1 : Math.floor(t * 4) % 2;
      px(g, '#ffd76a', x + 7, y - 4, 2, 4); px(g, '#ffd76a', x + 5, y - 3, 6, 2);
      if (tw) { px(g, '#fff6c0', x + 7, y - 6, 2, 2); px(g, '#fff6c0', x + 3, y - 2, 2, 1); px(g, '#fff6c0', x + 11, y - 2, 2, 1); }
      break;
    }
  }
}

function frame(ts) {
  const t = ts / 1000;
  const dt = Math.min(0.05, t - (anim.t || t));
  anim.t = t;
  if (anim.walking) {
    anim.walkT += dt / 1.6;
    const e = anim.walkT < 1 ? 1 - Math.pow(1 - anim.walkT, 2) : 1;
    S.camY = anim.walkFrom + (anim.walkTo - anim.walkFrom) * e;
    if (anim.walkT >= 1) { anim.walking = false; render(); }
  }
  if (anim.shake > 0) anim.shake = Math.max(0, anim.shake - dt * 1.5);
  if (anim.blink > 0) anim.blink -= dt; else if (rnd() < 0.006) anim.blink = 0.15;

  drawGround(ctx, S.camY);
  drawTitan(ctx, t, anim.walking);

  // Gebäude
  for (let gy = 0; gy < ROWS; gy++) for (let gx = 0; gx < COLS; gx++) {
    const i = gy * COLS + gx, b = S.grid[i];
    const sh = anim.shake > 0 ? Math.round((rnd() - 0.5) * 3 * anim.shake) : 0;
    if (b) {
      let oy = 0;
      if (anim.pop[i] > 0) { oy = -Math.round(anim.pop[i] * 4); anim.pop[i] -= dt * 3; }
      drawBuilding(ctx, b, GX + gx * T + sh, GY + gy * T + oy, t + i);
    }
    if (i === selected && Math.floor(t * 4) % 2) {
      ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 1; ctx.strokeRect(GX + gx * T + 0.5, GY + gy * T + 0.5, T - 1, T - 1);
    }
  }
  requestAnimationFrame(frame);
}

// ---------- Skalierung & Eingabe ----------
function fit() {
  const st = $('stage');
  const aw = st.clientWidth, ah = st.clientHeight;
  let s = Math.min(aw / W, ah / H);
  if (s >= 2) s = Math.floor(s * 2) / 2; // halbwegs ganzzahlig für scharfe Pixel
  cv.style.width = Math.floor(W * s) + 'px';
  cv.style.height = Math.floor(H * s) + 'px';
}
window.addEventListener('resize', fit);

cv.addEventListener('click', (e) => {
  const rect = cv.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width * W, y = (e.clientY - rect.top) / rect.height * H;
  const gx = Math.floor((x - GX) / T), gy = Math.floor((y - GY) / T);
  if (onShell(gx, gy)) tapTile(gy * COLS + gx);
});
$('path-0').onclick = () => advance(0);
$('path-1').onclick = () => advance(1);
$('sheet-close').onclick = closeSheet;
$('sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
$('menu-btn').onclick = () => showOverlay('MENÜ', INTRO, 'Weiterspielen', null, 'Neues Spiel', () => { newGame(); save(); render(); });

// ---------- Start ----------
if (!load()) newGame();
anim.walking = false;
render(); renderLog(); fit();
requestAnimationFrame(frame);
if (!S.seen) { S.seen = true; save(); showOverlay('TITANENREICH', INTRO, "Los geht's"); }
