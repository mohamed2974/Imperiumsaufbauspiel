'use strict';
/*
 * KRONLAND – offenes mittelalterliches Aufbauspiel (Prototyp)
 * Eine große, zufällig erzeugte Welt. Kein Ziel, kein Zeitlimit.
 * Baue frei, verknüpfe Produktionsketten, erweitere dein Land,
 * erkunde den Nebel und handle mit den Nachbarreichen.
 */

// ---------- Grundwerte ----------
const N = 160;               // Kartengröße in Feldern
const T = 16;                // Feldgröße in Pixeln
const CH = 16, CHPX = CH * T; // Kartenstücke für schnelles Zeichnen
const SAVE_KEY = 'kronland-v1';
const DAY_MS = 8000;         // ein Tag dauert 8 Sekunden (bei normaler Geschwindigkeit)
const PLAYER_COLOR = '#ffd23f';
const SCOUT_COST = 20;

const DEEP = 0, SHALLOW = 1, SAND = 2, GRASS = 3, FOREST = 4, HILL = 5, ORE = 6, MOUNT = 7;
const TER_NAME = ['Tiefes Meer', 'Seichtes Wasser', 'Strand', 'Wiese', 'Wald', 'Hügel', 'Erzader', 'Gebirge'];

const GOODS = {
  gold:     { n: 'Gold',     i: '🪙', p: 1 },
  holz:     { n: 'Holz',     i: '🪵', p: 2 },
  bretter:  { n: 'Bretter',  i: '🪚', p: 4 },
  stein:    { n: 'Stein',    i: '🪨', p: 3 },
  werkzeug: { n: 'Werkzeug', i: '🔨', p: 12 },
  fisch:    { n: 'Fisch',    i: '🐟', p: 3 },
  getreide: { n: 'Getreide', i: '🌾', p: 2 },
  mehl:     { n: 'Mehl',     i: '🥣', p: 3 },
  brot:     { n: 'Brot',     i: '🍞', p: 5 },
  erz:      { n: 'Eisenerz', i: '🟤', p: 4 },
  kohle:    { n: 'Kohle',    i: '⚫', p: 3 },
  eisen:    { n: 'Eisen',    i: '🔩', p: 7 },
};
const TRADE = Object.keys(GOODS).filter((k) => k !== 'gold');
const HUD_GOODS = ['gold', 'holz', 'bretter', 'stein', 'werkzeug', 'fisch', 'brot'];

const HOUSE = [
  { n: 'Hütte',         cap: 4,  tax: 0.3 },
  { n: 'Bürgerhaus',    cap: 8,  tax: 0.5, cost: { bretter: 4, stein: 4 }, need: 55 },
  { n: 'Patrizierhaus', cap: 12, tax: 0.8, cost: { bretter: 4, stein: 8, werkzeug: 2, gold: 25 }, need: 75 },
];

const CATS = [
  ['wohnen', '🏠 Wohnen'], ['roh', '🪓 Rohstoffe'], ['verarb', '⚙️ Verarbeitung'],
  ['vers', '⛪ Versorgung'], ['gebiet', '🚩 Land'], ['deko', '🌷 Gestalten'],
];

// w = Arbeiter, good = Rohstoff, in/out = Verarbeitung pro Tag
const B = {
  burg:        { n: 'Burg', cost: {}, w: 0, terr: 9, see: 15, d: 'Der Sitz deiner Herrschaft.' },
  haus:        { n: 'Hütte', cat: 'wohnen', cost: { holz: 4 }, w: 0, d: 'Wohnraum für 4 Bewohner. Zufriedene Bewohner zahlen Steuern und ziehen später in größere Häuser.' },
  holzfaeller: { n: 'Holzfäller', cat: 'roh', cost: { holz: 3 }, w: 1, good: 'holz', d: 'Fällt Holz. Je mehr Wald im Umkreis, desto mehr (bis 3 am Tag).' },
  steinbruch:  { n: 'Steinbruch', cat: 'roh', cost: { holz: 4 }, w: 1, good: 'stein', d: 'Bricht Stein. Braucht Hügel oder Berge in der Nähe.' },
  fischer:     { n: 'Fischerhütte', cat: 'roh', cost: { holz: 4 }, w: 1, good: 'fisch', d: 'Fängt Fisch. Braucht Wasser in der Nähe.' },
  farm:        { n: 'Getreidefarm', cat: 'roh', cost: { holz: 5 }, w: 2, good: 'getreide', d: 'Nur auf Wiese. Braucht freie Wiesen drumherum für die Felder.' },
  mine:        { n: 'Erzmine', cat: 'roh', cost: { bretter: 4, stein: 2, werkzeug: 1 }, w: 2, good: 'erz', d: 'Muss auf einer Erzader stehen (rostbraune Hügel). 2 Erz am Tag.' },
  saege:       { n: 'Sägewerk', cat: 'verarb', cost: { holz: 6, stein: 2 }, w: 1, in: { holz: 2 }, out: { bretter: 2 } },
  koehler:     { n: 'Köhlerei', cat: 'verarb', cost: { holz: 4 }, w: 1, in: { holz: 2 }, out: { kohle: 2 } },
  muehle:      { n: 'Mühle', cat: 'verarb', cost: { holz: 4, bretter: 4, stein: 2 }, w: 1, in: { getreide: 3 }, out: { mehl: 3 } },
  baecker:     { n: 'Bäckerei', cat: 'verarb', cost: { bretter: 3, stein: 4 }, w: 1, in: { mehl: 2 }, out: { brot: 4 } },
  schmelze:    { n: 'Eisenhütte', cat: 'verarb', cost: { stein: 8, bretter: 2 }, w: 2, in: { erz: 2, kohle: 2 }, out: { eisen: 2 } },
  schmiede:    { n: 'Schmiede', cat: 'verarb', cost: { stein: 4, bretter: 4 }, w: 1, in: { eisen: 1, holz: 1 }, out: { werkzeug: 1 } },
  markt:       { n: 'Marktplatz', cat: 'vers', cost: { bretter: 6, stein: 4 }, w: 1, d: 'Ermöglicht Handel mit anderen Reichen. Bewohner in der Nähe sind zufriedener.' },
  taverne:     { n: 'Taverne', cat: 'vers', cost: { bretter: 6, stein: 2 }, w: 1, in: { getreide: 1 }, out: {}, d: 'Braut Bier aus 1 Getreide am Tag. Macht Bewohner im Umkreis froh.' },
  kirche:      { n: 'Kirche', cat: 'vers', cost: { stein: 12, bretter: 6, werkzeug: 2 }, w: 2, d: 'Großer Zufriedenheits-Bonus für Häuser im Umkreis.' },
  turm:        { n: 'Wachturm', cat: 'gebiet', cost: { stein: 6, bretter: 2 }, w: 0, terr: 6, see: 11, d: 'Erweitert dein Land und lässt dich weiter sehen.' },
  bergfried:   { n: 'Bergfried', cat: 'gebiet', cost: { stein: 20, bretter: 10, werkzeug: 4, gold: 40 }, w: 0, terr: 10, see: 16, d: 'Großer Turm: erweitert dein Land sehr weit.' },
  strasse:     { n: 'Straße', cat: 'deko', cost: { stein: 1 }, w: 0, quick: true, beauty: 1, d: 'Pflasterstraße. Ein bisschen schöner.' },
  mauer:       { n: 'Mauer', cat: 'deko', cost: { stein: 2 }, w: 0, quick: true, d: 'Steinmauer, verbindet sich von selbst.' },
  garten:      { n: 'Garten', cat: 'deko', cost: { holz: 2 }, w: 0, quick: true, beauty: 4, d: 'Blumen und Hecken. Häuser in der Nähe werden schöner.' },
  brunnen:     { n: 'Brunnen', cat: 'deko', cost: { stein: 4 }, w: 0, quick: true, beauty: 6, d: 'Ein Treffpunkt. Häuser in der Nähe werden schöner.' },
  statue:      { n: 'Statue', cat: 'deko', cost: { stein: 10, gold: 20 }, w: 0, beauty: 10, d: 'Ein Denkmal deiner Herrschaft. Viel Schönheit.' },
  wald:        { n: 'Bäume pflanzen', cat: 'deko', cost: { holz: 1 }, w: 0, quick: true, action: true, d: 'Macht aus Wiese Wald. Gut für Holzfäller.' },
  abriss:      { n: 'Abreißen', cat: 'deko', cost: {}, w: 0, quick: true, action: true, d: 'Tippe auf Gebäude, um sie abzureißen (Hälfte zurück).' },
};
const ORDER = ['holzfaeller', 'steinbruch', 'fischer', 'farm', 'mine', 'saege', 'koehler', 'muehle', 'baecker', 'schmelze', 'schmiede', 'taverne', 'markt', 'kirche'];

const REALM_PRESETS = [
  { name: 'Königreich Eschenfels', ruler: 'König Aldric', color: '#d0453a' },
  { name: 'Herzogtum Rabenmark', ruler: 'Herzogin Ysolde', color: '#3f6fd8' },
  { name: 'Grafschaft Silberau', ruler: 'Graf Bertram', color: '#a45ad8' },
  { name: 'Fürstentum Dornhall', ruler: 'Fürstin Mechthild', color: '#e07a2a' },
];

// ---------- Hilfen ----------
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const inMap = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
function hash(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s) {
  let t = 0, amp = 1, f = 1, norm = 0;
  for (let o = 0; o < 5; o++) { t += vnoise(x * f, y * f, s + o * 17) * amp; norm += amp; amp *= 0.5; f *= 2; }
  return t / norm;
}
function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function costText(cost) { return Object.entries(cost).map(([k, v]) => `${v}${GOODS[k].i}`).join(' ') || 'kostenlos'; }
function canAfford(cost) { return Object.entries(cost).every(([k, v]) => S.res[k] >= v); }
function pay(cost) { for (const [k, v] of Object.entries(cost)) S.res[k] -= v; }
function circle(cx, cy, r, fn) {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r + r) continue;
    const x = cx + dx, y = cy + dy;
    if (inMap(x, y)) fn(x + y * N, x, y, dx, dy);
  }
}
function countR(cx, cy, r, f) { let n = 0; circle(cx, cy, r, (i, x, y, dx, dy) => { if (dx || dy) n += +f(i); }); return n; }

// ---------- Welt erzeugen ----------
let W = null;          // { base, elev } – aus dem Seed reproduzierbar
let S = null;          // Spielstand
let occ, rocc;         // belegte Felder (eigene Gebäude / fremde Reiche)

function genWorld(seed) {
  const base = new Uint8Array(N * N), elev = new Float32Array(N * N), moist = new Float32Array(N * N), rock = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const nx = x / N - 0.5, ny = y / N - 0.5, d = Math.sqrt(nx * nx + ny * ny) * 2;
    const i = x + y * N;
    elev[i] = fbm(x / 34, y / 34, seed) + 0.3 * fbm(x / 10, y / 10, seed + 7) - 0.55 * d * d;
    moist[i] = fbm(x / 20, y / 20, seed + 99);
    // Gebirgszüge: gefaltetes Rauschen ergibt lange Grate
    rock[i] = (1 - Math.abs(2 * fbm(x / 26, y / 26, seed + 333) - 1)) * 0.8 + 0.2 * fbm(x / 6, y / 6, seed + 444);
  }
  const q = (arr, p) => { const s = Float32Array.from(arr).sort(); return s[Math.floor(p * (s.length - 1))]; };
  const eDeep = q(elev, 0.36), eShal = q(elev, 0.42), eSand = q(elev, 0.455);
  const landM = [], landR = [];
  for (let i = 0; i < N * N; i++) if (elev[i] >= eSand) { landM.push(moist[i]); landR.push(rock[i]); }
  const mF = q(landM, 0.6), rHill = q(landR, 0.84), rMount = q(landR, 0.935), rMax = q(landR, 1);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = x + y * N, e = elev[i], r = rock[i];
    let t = e < eDeep ? DEEP : e < eShal ? SHALLOW : e < eSand ? SAND : r >= rMount ? MOUNT : r >= rHill ? HILL : moist[i] > mF ? FOREST : GRASS;
    if (t === MOUNT && e < eSand + 0.03) t = HILL; // keine Berge direkt am Strand
    if (t === HILL && vnoise(x / 3.5, y / 3.5, seed + 55) > 0.7) t = ORE;
    if (x < 2 || y < 2 || x >= N - 2 || y >= N - 2) t = DEEP;
    base[i] = t;
    elev[i] = (r - rMount) / (rMax - rMount); // > 0.45: Schnee auf Bergen
  }
  return { base, elev };
}

function findStart(base) {
  let best = -1e9, bx = N >> 1, by = N >> 1;
  for (let y = 20; y < N - 20; y += 2) for (let x = 20; x < N - 20; x += 2) {
    if (base[x + y * N] !== GRASS) continue;
    let f = 0, w = 0, h = 0, land = 0, ore = 0;
    circle(x, y, 7, (i) => {
      const t = base[i];
      if (t === FOREST) f++; else if (t <= SHALLOW) w++; else if (t === HILL || t === MOUNT) h++; else if (t === ORE) ore++;
      if (t >= SAND && t !== MOUNT) land++;
    });
    if (land < 90) continue;
    let oreNear = 0;
    for (let k = 0; k < 40 && !oreNear; k++) {
      const a = k * 0.6, r = 6 + (k % 8);
      const ox = Math.round(x + Math.cos(a) * r), oy = Math.round(y + Math.sin(a) * r);
      if (inMap(ox, oy) && base[ox + oy * N] === ORE) oreNear = 1;
    }
    const dc = Math.hypot(x - N / 2, y - N / 2);
    const score = Math.min(f, 25) + Math.min(w, 14) * 1.3 + Math.min(h, 10) * 1.5 + (ore ? 6 : 0) + oreNear * 10 - dc * 0.15;
    if (score > best) { best = score; bx = x; by = y; }
  }
  return { x: bx, y: by };
}

const ter = (i) => { const m = S.mod[i]; return m === undefined ? W.base[i] : m; };
const isWater = (i) => ter(i) <= SHALLOW;

// ---------- Neues Spiel / Laden ----------
function newGame(seed) {
  seed = seed ?? ((Math.random() * 1e9) | 0);
  W = genWorld(seed);
  S = {
    v: 1, seed, day: 1, t: 0, speed: 1,
    res: { gold: 60, holz: 30, bretter: 12, stein: 16, werkzeug: 3, fisch: 12, getreide: 0, mehl: 0, brot: 6, erz: 0, kohle: 0, eisen: 0 },
    b: [], mod: {}, rev: new Uint8Array(N * N), own: new Uint8Array(N * N), realms: [],
    last: {}, happy: 50, pop: 0, cap: 0, workNeed: 0, tax: 0, cam: null, intro: true,
  };
  occ = new Int32Array(N * N); rocc = new Uint8Array(N * N);
  chunks.clear();
  const st = findStart(W.base);
  addBuilding('burg', st.x, st.y);
  // zwei Starthütten neben der Burg
  let huts = 0;
  for (const [dx, dy] of [[-2, 1], [2, 1], [-1, 2], [1, 2], [-2, -1], [2, -1], [0, 2], [-3, 0], [3, 0]]) {
    if (huts >= 2) break;
    if (canPlace('haus', st.x + dx, st.y + dy) === '') { const h = addBuilding('haus', st.x + dx, st.y + dy); h.res = 3; huts++; }
  }
  // Nachbarreiche
  const rng = mulberry(seed ^ 0x5bd1e995);
  const presets = REALM_PRESETS.slice().sort(() => rng() - 0.5);
  const centers = [[st.x, st.y]];
  for (const p of presets) {
    for (let tries = 0; tries < 600; tries++) {
      const x = 8 + Math.floor(rng() * (N - 16)), y = 8 + Math.floor(rng() * (N - 16));
      if (W.base[x + y * N] !== GRASS) continue;
      if (centers.some(([cx, cy], k) => Math.hypot(cx - x, cy - y) < (k === 0 ? 40 : 32))) continue;
      if (countR(x, y, 5, (i) => W.base[i] >= SAND && W.base[i] !== MOUNT) < 55) continue;
      const goods = TRADE.slice().sort(() => rng() - 0.5);
      const R = { ...p, cx: x, cy: y, r: 6, maxR: 11 + Math.floor(rng() * 4), villages: [], houses: [], met: false, rel: 0,
        sells: goods.slice(0, 3), buys: goods.slice(3, 6), req: null };
      S.realms.push(R);
      centers.push([x, y]);
      const k = S.realms.length - 1;
      rocc[x + y * N] = 2;
      claim(k + 2, x, y, R.r);
      for (let h = 0; h < 8; h++) addRealmHouse(R, k, x, y, R.r);
      break;
    }
  }
  S.cam = { x: st.x * T + 8, y: st.y * T + 8, z: 2.6 };
  simStats();
}

function rebuildOcc() {
  occ = new Int32Array(N * N);
  S.b.forEach((b, k) => { occ[b.x + b.y * N] = k + 1; });
}
function rebuildRocc() {
  rocc = new Uint8Array(N * N);
  for (const R of S.realms) {
    rocc[R.cx + R.cy * N] = 2;
    for (const [x, y] of R.villages) rocc[x + y * N] = 3;
    for (const [x, y] of R.houses) rocc[x + y * N] = 1;
  }
}

const enc = (a) => { let s = ''; for (let i = 0; i < a.length; i++) s += String.fromCharCode(48 + a[i]); return s; };
const dec = (s) => { const a = new Uint8Array(N * N); for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i) - 48; return a; };
let saveTimer = 0;
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...S, rev: enc(S.rev), own: enc(S.own) })); } catch (e) {}
}
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); }
function load() {
  try {
    const o = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!o || o.v !== 1) return false;
    o.rev = dec(o.rev); o.own = dec(o.own);
    S = o; W = genWorld(S.seed);
    rebuildOcc(); rebuildRocc(); chunks.clear();
    return true;
  } catch (e) { return false; }
}

// ---------- Land, Nebel, Reiche ----------
let fogDirty = true;
function reveal(cx, cy, r) {
  circle(cx, cy, r, (i) => {
    if (S.rev[i]) return;
    S.rev[i] = 1; fogDirty = true;
    if (S.own[i] >= 2) meet(S.own[i] - 2);
  });
}
function claim(id, cx, cy, r) {
  circle(cx, cy, r, (i) => {
    if (S.own[i]) return;
    S.own[i] = id;
    if (id >= 2 && S.rev[i]) meet(id - 2);
  });
}
function meet(k) {
  const R = S.realms[k];
  if (!R || R.met) return;
  R.met = true; R.rel = 10;
  log(`👑 Du hast ${R.name} entdeckt. ${R.ruler} grüßt dich.`, 'good');
  updateBadge();
}
function addRealmHouse(R, k, cx, cy, r) {
  for (let tries = 0; tries < 30; tries++) {
    const a = Math.random() * Math.PI * 2, d = 1 + Math.random() * Math.max(1, r - 1.5);
    const x = Math.round(cx + Math.cos(a) * d), y = Math.round(cy + Math.sin(a) * d);
    if (!inMap(x, y)) continue;
    const i = x + y * N;
    if (S.own[i] !== k + 2 || rocc[i]) continue;
    const t = W.base[i];
    if (t !== GRASS && t !== SAND && t !== HILL && t !== FOREST) continue;
    R.houses.push([x, y, Math.random() < 0.3 && t === GRASS ? 1 : 0]);
    rocc[i] = 1;
    return;
  }
}
function realmsDay() {
  S.realms.forEach((R, k) => {
    if (S.day % 3 === k % 3 && R.r < R.maxR) { R.r++; claim(k + 2, R.cx, R.cy, R.r); }
    for (const v of R.villages) if (v[2] < 5 && S.day % 4 === k % 4) { v[2]++; claim(k + 2, v[0], v[1], v[2]); }
    if (S.day % 2 === k % 2 && R.houses.length < 45) {
      const spots = [[R.cx, R.cy, R.r], ...R.villages];
      const s = spots[Math.floor(Math.random() * spots.length)];
      addRealmHouse(R, k, s[0], s[1], s[2]);
    }
    if (S.day > 12 && R.villages.length < 2 && Math.random() < 0.04) {
      for (let tries = 0; tries < 40; tries++) {
        const a = Math.random() * Math.PI * 2, d = 12 + Math.random() * 8;
        const x = Math.round(R.cx + Math.cos(a) * d), y = Math.round(R.cy + Math.sin(a) * d);
        if (!inMap(x, y) || W.base[x + y * N] !== GRASS) continue;
        const o = S.own[x + y * N];
        if ((o && o !== k + 2) || rocc[x + y * N]) continue;
        R.villages.push([x, y, 3]);
        rocc[x + y * N] = 3;
        claim(k + 2, x, y, 3);
        if (R.met) log(`${R.name} gründet ein neues Dorf.`, 'info');
        break;
      }
    }
    if (!R.met) return;
    // Anfragen
    if (R.req && S.day > R.req.until) {
      R.rel = Math.max(-50, R.rel - 5);
      log(`${R.ruler} ist enttäuscht: Die Lieferung kam nicht.`, 'bad');
      R.req = null; updateBadge();
    }
    if (!R.req && Math.random() < 0.07) {
      const g = R.buys[Math.floor(Math.random() * R.buys.length)];
      const n = 5 + Math.floor(Math.random() * 4) * 5;
      R.req = { g, n, until: S.day + 8, reward: Math.round(n * GOODS[g].p * 1.6) };
      log(`📜 ${R.ruler} bittet um ${n} ${GOODS[g].n}.`, 'info');
      updateBadge();
    }
  });
}

// ---------- Bauen ----------
function canPlace(t, x, y) {
  if (!inMap(x, y)) return 'Außerhalb der Welt';
  const i = x + y * N;
  if (!S.rev[i]) return 'Noch unerforscht';
  if (t === 'abriss') return occ[i] && S.b[occ[i] - 1].t !== 'burg' ? '' : 'Hier gibt es nichts abzureißen';
  if (S.own[i] !== 1) return S.own[i] ? 'Gehört einem anderen Reich' : 'Nicht dein Land – baue einen Wachturm';
  if (occ[i]) return 'Hier steht schon etwas';
  const g = ter(i);
  if (g <= SHALLOW) return 'Das ist Wasser';
  if (g === MOUNT) return 'Zu steil zum Bauen';
  if (t === 'mine') return g === ORE ? '' : 'Nur auf Erzadern (rostbraune Hügel)';
  if (g === ORE) return 'Erzader: hier passt nur eine Mine';
  if (t === 'farm' || t === 'wald') return g === GRASS ? '' : 'Nur auf Wiese';
  if (t === 'fischer' && !countR(x, y, 2, isWater)) return 'Kein Wasser in der Nähe';
  if (t === 'steinbruch' && !countR(x, y, 2, (j) => { const k = ter(j); return k === HILL || k === ORE || k === MOUNT; })) return 'Keine Felsen in der Nähe';
  return '';
}

function yieldOf(t, x, y) {
  switch (t) {
    case 'holzfaeller': return Math.min(3, Math.floor(countR(x, y, 3, (i) => ter(i) === FOREST) / 4));
    case 'steinbruch': {
      const n = countR(x, y, 2, (i) => { const g = ter(i); return g === MOUNT ? 2 : (g === HILL || g === ORE) ? 1 : 0; });
      return n ? clamp(Math.floor(n / 3), 1, 3) : 0;
    }
    case 'fischer': { const n = countR(x, y, 2, isWater); return n ? clamp(Math.floor(n / 4), 1, 3) : 0; }
    case 'farm': return Math.min(4, Math.floor(countR(x, y, 2, (i) => ter(i) === GRASS && !occ[i]) / 3));
    case 'mine': return 2;
  }
  return 0;
}

function prodText(t, x, y) {
  const d = B[t];
  if (d.good) { const y0 = yieldOf(t, x, y); return y0 ? `+${y0} ${GOODS[d.good].i} am Tag` : `<span class="bad">kein Ertrag hier</span>`; }
  if (d.in) {
    const a = Object.entries(d.in).map(([k, v]) => `${v}${GOODS[k].i}`).join(' + ');
    const b = Object.entries(d.out).map(([k, v]) => `${v}${GOODS[k].i}`).join(' + ');
    return b ? `${a} → ${b} am Tag` : `verbraucht ${a} am Tag`;
  }
  return '';
}

function setTile(i, t) {
  S.mod[i] = t;
  const x = i % N, y = (i / N) | 0;
  chunks.delete(((x / CH) | 0) + ',' + ((y / CH) | 0));
}

function addBuilding(t, x, y) {
  const i = x + y * N;
  if (ter(i) === FOREST) setTile(i, GRASS);
  const b = { t, x, y, on: true, lvl: 0, res: 0, st: '', h: 50 };
  S.b.push(b);
  occ[i] = S.b.length;
  const d = B[t];
  if (d.terr) { claim(1, x, y, d.terr); reveal(x, y, d.see); }
  return b;
}

function removeBuilding(b) {
  const k = S.b.indexOf(b);
  if (k < 0 || b.t === 'burg') return;
  const d = B[b.t];
  for (const [g, v] of Object.entries(d.cost)) S.res[g] += Math.floor(v / 2);
  S.b.splice(k, 1);
  rebuildOcc();
  simStats();
}

function tryBuild(t, x, y) {
  const d = B[t];
  const why = canPlace(t, x, y);
  if (why) { bbInfo(`<b>${d.n}</b>: <span class="bad">${why}</span>`); return false; }
  if (t === 'abriss') {
    const b = S.b[occ[x + y * N] - 1];
    removeBuilding(b);
    bbInfo(`<b>${B[b.t].n === 'Hütte' ? HOUSE[b.lvl].n : B[b.t].n}</b> abgerissen.`);
  } else {
    if (!canAfford(d.cost)) { bbInfo(`<b>${d.n}</b>: <span class="bad">Nicht genug Rohstoffe (${costText(d.cost)})</span>`); return false; }
    pay(d.cost);
    if (t === 'wald') setTile(x + y * N, FOREST);
    else addBuilding(t, x, y);
    if (!d.quick) log(`${d.n} gebaut.`, 'good');
    else bbInfo(`<b>${d.n}</b> · ${costText(d.cost)} – tippe weiter, um mehr zu bauen.`);
  }
  simStats(); updateHud(); computeValid(t); saveSoon();
  return true;
}

// ---------- Simulation: ein Tag ----------
function simStats() {
  let pop = 0, cap = 0, need = 0;
  for (const b of S.b) {
    if (b.t === 'haus') { pop += b.res; cap += HOUSE[b.lvl].cap; }
    else if (b.on) need += B[b.t].w;
  }
  S.pop = pop; S.cap = cap; S.workNeed = need;
}

function simDay() {
  const r = S.res, before = { ...r };
  S.day++;
  simStats();
  // Arbeiter verteilen (in Bau-Reihenfolge)
  let free = S.pop;
  for (const b of S.b) {
    const w = B[b.t].w;
    if (!w) { b.st = 'ok'; continue; }
    if (!b.on) { b.st = 'paused'; continue; }
    if (free >= w) { free -= w; b.st = 'ok'; } else b.st = 'noworker';
  }
  // Produktion
  for (const t of ORDER) for (const b of S.b) {
    if (b.t !== t || b.st !== 'ok') continue;
    const d = B[t];
    if (d.good) {
      const y = yieldOf(t, b.x, b.y);
      if (y <= 0) { b.st = 'noyield'; continue; }
      r[d.good] += y;
    } else if (d.in) {
      const miss = Object.keys(d.in).find((k) => r[k] < d.in[k]);
      if (miss) { b.st = 'noinput'; b.miss = miss; continue; }
      for (const [k, v] of Object.entries(d.in)) r[k] -= v;
      for (const [k, v] of Object.entries(d.out)) r[k] += v;
    }
  }
  // Essen: jede Person isst 0,2 am Tag, am liebsten abwechslungsreich
  const need = S.pop * 0.2;
  let fish = Math.min(r.fisch, need / 2), bread = Math.min(r.brot, need / 2);
  fish = Math.min(r.fisch, fish + (need / 2 - bread));
  bread = Math.min(r.brot, bread + (need - fish - bread));
  r.fisch -= fish; r.brot -= bread;
  const foodRatio = need > 0 ? (fish + bread) / need : 1;
  const variety = need > 0 && fish >= need * 0.25 && bread >= need * 0.25;
  // Zufriedenheit, Wachstum, Steuern
  let tax = 0, hsum = 0, hn = 0;
  const houses = S.b.filter((b) => b.t === 'haus');
  for (const h of houses) {
    let beauty = 0, serv = 0;
    for (const b of S.b) {
      const dd = (b.x - h.x) ** 2 + (b.y - h.y) ** 2;
      if (dd <= 9 && B[b.t].beauty) beauty += B[b.t].beauty;
      if (dd <= 49 && b.st === 'ok') {
        if (b.t === 'kirche') serv += 12;
        else if (b.t === 'taverne') serv += 10;
        else if (b.t === 'markt') serv += 5;
      }
    }
    h.why = { food: Math.round(foodRatio * 35), variety: variety ? 10 : 0, beauty: Math.min(beauty, 20), serv: Math.min(serv, 25) };
    h.h = clamp(Math.round(20 + h.why.food + h.why.variety + h.why.beauty + h.why.serv), 0, 100);
    const cap = HOUSE[h.lvl].cap;
    if (h.h >= 40 && foodRatio >= 0.75 && h.res < cap) h.res = Math.min(cap, h.res + (h.h >= 70 ? 2 : 1));
    else if ((h.h < 25 || foodRatio < 0.3) && h.res > 0) h.res--;
    tax += h.res * HOUSE[h.lvl].tax * h.h / 100;
    hsum += h.h * Math.max(1, h.res); hn += Math.max(1, h.res);
  }
  r.gold += tax;
  S.tax = tax;
  S.happy = hn ? Math.round(hsum / hn) : 0;
  if (need > 0 && foodRatio < 0.75) log('🍽 Deine Bewohner hungern! Baue Fischer oder Bäckereien.', 'bad');
  realmsDay();
  simStats();
  S.last = {};
  for (const k of Object.keys(GOODS)) S.last[k] = r[k] - before[k];
  updateHud();
  if (sheetKind && sheetKind !== 'map') refreshSheet();
  computeValid(mode && mode.t);
  save();
}

// ---------- Handel ----------
const LOT = 5;
function hasMarket() { return S.b.some((b) => b.t === 'markt' && b.st !== 'noworker' && b.st !== 'paused'); }
function buyPrice(R, g) { return Math.ceil(GOODS[g].p * LOT * (1.35 - R.rel * 0.0035)); }
function sellPrice(R, g) { return Math.max(1, Math.floor(GOODS[g].p * LOT * (0.85 + R.rel * 0.003))); }

// ---------- Pixel-Art ----------
const OUT = '#24170f';
function rect(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
function box(g, x, y, w, h, c) { rect(g, x - 1, y - 1, w + 2, h + 2, OUT); rect(g, x, y, w, h, c); }
function tri(g, x, y, w, h, c) {
  for (let i = 0; i < h; i++) { const ins = Math.floor((h - 1 - i) * (w / 2) / h); rect(g, x + ins, y + i, w - 2 * ins, 1, c); }
}
function roof(g, x, y, w, h, c, cd) {
  tri(g, x - 1, y - 1, w + 2, h + 1, OUT);
  tri(g, x, y, w, h, c);
  if (cd) {
    for (let i = 0; i < h; i++) {
      const ins = Math.floor((h - 1 - i) * (w / 2) / h), mid = x + (w >> 1), right = x + w - ins;
      if (right > mid) rect(g, mid, y + i, right - mid, 1, cd);
    }
    rect(g, x, y + h - 1, w, 1, cd);
  }
}
function flag(g, x, y, c) { rect(g, x, y, 1, 7, '#4a3a2a'); rect(g, x + 1, y, 5, 3, c); rect(g, x + 1, y + 3, 3, 1, c); }

const SPR = {
  haus0(g) { box(g, 3, 15, 10, 8, '#c89a5b'); rect(g, 7, 18, 2, 5, '#5a3a22'); rect(g, 4, 17, 2, 2, '#ffe08a'); rect(g, 10, 17, 2, 2, '#ffe08a');
    rect(g, 10, 8, 2, 4, '#7a4a3a'); roof(g, 2, 9, 12, 6, '#b5452f', '#8a2f20'); },
  haus1(g) { box(g, 2, 11, 12, 12, '#eadfc6'); rect(g, 2, 16, 12, 1, '#6b4a2e'); rect(g, 2, 11, 1, 12, '#6b4a2e'); rect(g, 13, 11, 1, 12, '#6b4a2e'); rect(g, 7, 11, 1, 5, '#6b4a2e');
    for (const [x, y] of [[4, 13], [10, 13], [4, 18], [10, 18]]) rect(g, x, y, 2, 2, '#ffe08a');
    rect(g, 7, 19, 2, 4, '#5a3a22'); rect(g, 11, 2, 2, 5, '#7a4a3a'); roof(g, 1, 4, 14, 7, '#4a5f8f', '#38496e'); },
  haus2(g) { box(g, 1, 10, 14, 13, '#cfc8ba'); rect(g, 1, 15, 14, 1, '#a49d8f');
    for (const x of [3, 7, 11]) { rect(g, x, 12, 2, 2, '#ffe08a'); rect(g, x, 17, 2, 2, '#ffe08a'); }
    rect(g, 7, 19, 2, 4, '#5a3a22'); rect(g, 6, 18, 4, 1, '#a49d8f'); roof(g, 0, 3, 16, 7, '#6f3f8f', '#552f6e'); rect(g, 7, 1, 2, 2, '#ffd23f'); },
  burg(g, c = PLAYER_COLOR) {
    box(g, 2, 12, 12, 11, '#a9a49a'); for (const x of [2, 5, 8, 11]) rect(g, x, 10, 2, 2, '#a9a49a');
    box(g, 0, 7, 4, 16, '#8f8a80'); box(g, 12, 7, 4, 16, '#8f8a80');
    for (const x of [0, 2, 12, 14]) rect(g, x, 5, 1, 2, '#8f8a80');
    rect(g, 6, 16, 4, 7, '#3a2a1a'); rect(g, 7, 15, 2, 1, '#3a2a1a'); rect(g, 1, 11, 2, 2, '#2a2a30'); rect(g, 13, 11, 2, 2, '#2a2a30');
    rect(g, 4, 14, 1, 2, '#2a2a30'); rect(g, 11, 14, 1, 2, '#2a2a30');
    flag(g, 7, 2, c); },
  turm(g, c = PLAYER_COLOR) { box(g, 5, 7, 6, 16, '#a9a49a'); for (const x of [4, 7, 10]) rect(g, x, 5, 2, 2, '#a9a49a'); rect(g, 4, 7, 8, 1, '#8f8a80');
    rect(g, 7, 11, 2, 3, '#2a2a30'); rect(g, 7, 18, 2, 5, '#3a2a1a'); flag(g, 7, 0, c); },
  bergfried(g) { box(g, 3, 5, 10, 18, '#a9a49a'); for (const x of [2, 5, 8, 11, 13]) rect(g, x, 3, 2, 2, '#a9a49a'); rect(g, 2, 5, 12, 1, '#8f8a80');
    rect(g, 5, 9, 2, 3, '#2a2a30'); rect(g, 9, 9, 2, 3, '#2a2a30'); rect(g, 6, 17, 4, 6, '#3a2a1a'); flag(g, 7, 0, PLAYER_COLOR); flag(g, 3, 0, PLAYER_COLOR); },
  holzfaeller(g) { box(g, 2, 15, 8, 8, '#9a6a3a'); rect(g, 5, 18, 2, 5, '#4a2a18'); roof(g, 1, 10, 10, 5, '#5f7f34', '#4a6628');
    for (const [x, y] of [[10, 20], [13, 20], [11, 17]]) { box(g, x, y, 3, 3, '#7a4a24'); rect(g, x + 1, y + 1, 1, 1, '#d9a860'); }
    rect(g, 14, 14, 1, 3, '#6b4524'); rect(g, 13, 14, 2, 1, '#c8ccd0'); },
  saege(g) { box(g, 1, 14, 10, 9, '#c08850'); roof(g, 0, 9, 12, 5, '#8a5a2a', '#6b4524'); rect(g, 4, 17, 3, 3, '#ffe08a');
    box(g, 11, 15, 4, 4, '#c8ccd0'); rect(g, 12, 16, 2, 2, '#8a8e94'); rect(g, 9, 21, 7, 2, '#d9a860'); rect(g, 9, 21, 7, 1, '#b8884a'); },
  steinbruch(g) { box(g, 1, 17, 5, 5, '#b8b3a8'); box(g, 6, 19, 4, 3, '#a9a49a'); box(g, 3, 13, 4, 4, '#c9c4b8'); box(g, 11, 20, 4, 2, '#9a958a');
    rect(g, 12, 7, 1, 13, '#6b4524'); rect(g, 8, 7, 6, 1, '#6b4524'); rect(g, 9, 8, 1, 5, '#cfc8ba'); box(g, 8, 13, 3, 2, '#b8b3a8'); },
  fischer(g) { rect(g, 0, 19, 16, 4, '#3f82c4'); rect(g, 1, 20, 3, 1, '#8cbde8'); rect(g, 10, 21, 4, 1, '#8cbde8');
    rect(g, 4, 18, 1, 5, '#5a3a22'); rect(g, 10, 18, 1, 5, '#5a3a22'); box(g, 3, 13, 9, 5, '#c08850'); rect(g, 6, 14, 2, 4, '#4a2a18');
    roof(g, 2, 8, 11, 5, '#3f6f8f', '#2f5470'); for (let k = 0; k < 4; k++) { rect(g, 12 + (k % 2), 10 + k * 2, 3, 1, '#d8d0b0'); }
    rect(g, 13, 10, 1, 8, '#d8d0b0'); },
  farm(g) { rect(g, 0, 11, 16, 12, '#8a6a3a'); for (let y = 12; y < 23; y += 2) { rect(g, 1, y, 14, 1, '#e8c860'); for (let x = 1; x < 15; x += 3) rect(g, x, y, 1, 1, '#c8a040'); }
    box(g, 10, 7, 5, 5, '#b5452f'); roof(g, 9, 4, 7, 3, '#7a2a1a'); rect(g, 12, 9, 1, 3, '#4a2a18'); },
  muehle(g) { box(g, 4, 11, 8, 12, '#eadfc6'); rect(g, 7, 18, 2, 5, '#5a3a22'); rect(g, 7, 13, 2, 2, '#ffe08a'); roof(g, 3, 6, 10, 5, '#8a5a2a', '#6b4524'); },
  baecker(g) { box(g, 2, 14, 12, 9, '#d8b080'); rect(g, 11, 4, 3, 8, '#8a4a3a'); roof(g, 1, 8, 14, 6, '#a8502a', '#843d20');
    rect(g, 4, 18, 3, 3, '#ff9a3a'); rect(g, 5, 19, 1, 1, '#ffd040'); rect(g, 9, 17, 2, 6, '#5a3a22'); box(g, 12, 16, 2, 2, '#e0b060'); },
  mine(g) { tri(g, 0, 8, 16, 15, '#7a7060'); tri(g, 2, 10, 12, 13, '#8f8470'); rect(g, 5, 15, 6, 8, '#1a1410');
    rect(g, 4, 14, 1, 9, '#6b4524'); rect(g, 11, 14, 1, 9, '#6b4524'); rect(g, 4, 14, 8, 1, '#6b4524');
    box(g, 12, 20, 4, 2, '#5a5a60'); rect(g, 12, 19, 1, 1, '#b8642a'); rect(g, 14, 19, 1, 1, '#b8642a'); },
  koehler(g) { tri(g, 1, 12, 14, 11, OUT); tri(g, 2, 13, 12, 10, '#3a3330'); rect(g, 5, 18, 1, 1, '#ff7a2a'); rect(g, 9, 20, 1, 1, '#ff7a2a'); rect(g, 7, 15, 1, 1, '#ff9a3a');
    rect(g, 11, 17, 1, 1, '#ff7a2a'); rect(g, 0, 21, 3, 2, '#7a4a24'); },
  schmelze(g) { box(g, 2, 12, 11, 11, '#7a7569'); rect(g, 10, 3, 3, 9, '#6a655a'); rect(g, 9, 3, 5, 1, '#5a554a');
    rect(g, 5, 16, 5, 5, '#ff8a2a'); rect(g, 6, 17, 3, 3, '#ffd040'); rect(g, 2, 12, 11, 1, '#9a958a'); },
  schmiede(g) { rect(g, 2, 12, 1, 11, '#5a3a22'); rect(g, 13, 12, 1, 11, '#5a3a22'); roof(g, 1, 7, 14, 5, '#5a4a3a', '#46392c');
    box(g, 3, 18, 3, 5, '#6a655a'); rect(g, 4, 19, 1, 2, '#ff7a2a'); box(g, 8, 19, 5, 2, '#3a3a40'); rect(g, 9, 21, 3, 2, '#3a3a40'); },
  markt(g) { for (const [x, c] of [[0, '#d0453a'], [8, '#3f6fd8']]) {
      rect(g, x, 11, 8, 3, OUT); for (let k = 0; k < 8; k += 2) { rect(g, x + k, 11, 1, 3, c); rect(g, x + k + 1, 11, 1, 3, '#f4ead5'); }
      rect(g, x + 1, 14, 1, 8, '#5a3a22'); rect(g, x + 6, 14, 1, 8, '#5a3a22'); box(g, x + 1, 18, 6, 2, '#9a6a3a'); }
    rect(g, 2, 17, 1, 1, '#e8c860'); rect(g, 4, 17, 2, 1, '#d0453a'); rect(g, 10, 17, 2, 1, '#6fcf6a'); rect(g, 13, 17, 1, 1, '#ffd040'); },
  taverne(g) { box(g, 2, 13, 12, 10, '#eadfc6'); rect(g, 2, 17, 12, 1, '#6b4a2e'); rect(g, 4, 15, 2, 2, '#ffc060'); rect(g, 10, 15, 2, 2, '#ffc060');
    rect(g, 7, 19, 2, 4, '#5a3a22'); roof(g, 1, 7, 14, 6, '#7a3a2a', '#5e2c20'); rect(g, 13, 13, 3, 1, '#5a3a22'); box(g, 14, 15, 2, 3, '#c8a050'); },
  kirche(g) { box(g, 1, 13, 10, 10, '#cfc8ba'); roof(g, 0, 8, 12, 5, '#5a5a7a', '#46465e'); box(g, 11, 6, 4, 17, '#cfc8ba');
    roof(g, 10, 0, 6, 6, '#5a5a7a', '#46465e'); rect(g, 12, 9, 2, 2, '#2a2a30'); rect(g, 4, 16, 3, 3, '#7ab0e0'); rect(g, 5, 15, 1, 1, '#7ab0e0'); rect(g, 5, 19, 2, 4, '#5a3a22'); },
  garten(g) { box(g, 1, 13, 14, 10, '#3f7a32'); rect(g, 2, 14, 12, 8, '#5aa048'); rect(g, 7, 14, 2, 8, '#d8c090');
    for (const [x, y, c] of [[3, 15, '#f07aa0'], [5, 17, '#ffd040'], [3, 19, '#ffffff'], [5, 20, '#d0453a'], [10, 15, '#ffd040'], [12, 17, '#f07aa0'], [10, 19, '#d0453a'], [12, 20, '#ffffff']]) rect(g, x, y, 1, 1, c); },
  brunnen(g) { rect(g, 4, 10, 1, 8, '#5a3a22'); rect(g, 11, 10, 1, 8, '#5a3a22'); roof(g, 2, 6, 12, 4, '#8a5a2a', '#6b4524');
    box(g, 3, 17, 10, 5, '#a9a49a'); rect(g, 4, 17, 8, 2, '#4a8ad0'); rect(g, 7, 12, 2, 4, '#6b4524'); },
  statue(g) { box(g, 4, 17, 8, 6, '#cfc8ba'); rect(g, 4, 17, 8, 1, '#e8e2d6'); rect(g, 7, 8, 2, 9, '#d4b040'); rect(g, 7, 5, 2, 3, '#e0c060');
    rect(g, 5, 10, 2, 1, '#d4b040'); rect(g, 9, 9, 2, 1, '#d4b040'); rect(g, 10, 6, 1, 3, '#c8ccd0'); rect(g, 6, 4, 4, 1, '#ffd23f'); },
  rhaus(g, c) { box(g, 3, 15, 10, 8, '#c8a878'); rect(g, 7, 18, 2, 5, '#5a3a22'); rect(g, 4, 17, 2, 2, '#ffe08a'); roof(g, 2, 9, 12, 6, c, shade(c)); },
};
function shade(c) { const n = parseInt(c.slice(1), 16); const f = (v) => Math.floor(v * 0.72); return '#' + ((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0'); }

const sprites = new Map();
function sprite(key, fn, arg) {
  let s = sprites.get(key);
  if (!s) {
    s = document.createElement('canvas'); s.width = 16; s.height = 24;
    const g = s.getContext('2d'); fn(g, arg);
    sprites.set(key, s);
  }
  return s;
}
function spriteFor(t, lvl) {
  if (t === 'haus') return sprite('haus' + lvl, SPR['haus' + lvl]);
  return SPR[t] ? sprite(t, SPR[t]) : null;
}

// ---------- Gelände zeichnen ----------
const chunks = new Map();
function drawTree(g, x, y, pine, s) {
  if (pine) {
    rect(g, x + 2, y + 6, 1, 2, '#5a3a22');
    tri(g, x, y, 5, 7, '#2a5e34'); rect(g, x + 2, y + 1, 1, 2, '#3f7a46');
  } else {
    rect(g, x + 2, y + 5, 1, 2, '#5a3a22');
    rect(g, x, y + 1, 5, 4, '#2f6a2e'); rect(g, x + 1, y, 3, 6, '#2f6a2e');
    rect(g, x + 1, y + 1, 2, 1, s ? '#5a9a42' : '#4a8a3a'); rect(g, x + 1, y + 4, 3, 1, '#24552a');
  }
}
function drawTile(g, tx, ty, ox, oy) {
  const i = tx + ty * N, t = ter(i), sd = S.seed;
  const h = (a) => hash(tx, ty, sd + a);
  const dots = (n, cols, a) => { for (let k = 0; k < n; k++) rect(g, ox + ((h(a + k) * 15) | 0), oy + ((h(a + 20 + k) * 15) | 0), 1, 1, cols[k % cols.length]); };
  const land = (j) => j >= 0 && ter(j) >= SAND;
  switch (t) {
    case DEEP:
      rect(g, ox, oy, T, T, '#2a5a92');
      if (h(1) < 0.5) rect(g, ox + ((h(2) * 12) | 0), oy + ((h(3) * 14) | 0), 3, 1, '#3a6ca6');
      break;
    case SHALLOW:
      rect(g, ox, oy, T, T, '#3f82c4'); dots(3, ['#5a9ad6'], 1);
      if (ty > 0 && land(i - N)) for (let x = 0; x < T; x += 2) rect(g, ox + x, oy, 1 + (h(x) < 0.5), 1, '#9cc8ee');
      if (ty < N - 1 && land(i + N)) for (let x = 0; x < T; x += 2) rect(g, ox + x, oy + T - 1, 1 + (h(x + 30) < 0.5), 1, '#9cc8ee');
      if (tx > 0 && land(i - 1)) for (let y = 0; y < T; y += 2) rect(g, ox, oy + y, 1, 1 + (h(y + 60) < 0.5), '#9cc8ee');
      if (tx < N - 1 && land(i + 1)) for (let y = 0; y < T; y += 2) rect(g, ox + T - 1, oy + y, 1, 1 + (h(y + 90) < 0.5), '#9cc8ee');
      break;
    case SAND:
      rect(g, ox, oy, T, T, '#e2cc8c'); dots(6, ['#cdb372', '#f0dca0'], 1);
      break;
    case GRASS: case FOREST: {
      const v = h(5);
      rect(g, ox, oy, T, T, t === FOREST ? '#5a9640' : v < 0.33 ? '#6aa84a' : v < 0.66 ? '#70ae4e' : '#66a346');
      for (let k = 0; k < 5; k++) rect(g, ox + ((h(10 + k) * 15) | 0), oy + ((h(20 + k) * 14) | 0), 1, 2, k % 2 ? '#5a9440' : '#84c25e');
      if (t === GRASS && h(9) < 0.1) { rect(g, ox + 3 + ((h(31) * 10) | 0), oy + 3 + ((h(32) * 10) | 0), 1, 1, ['#ffffff', '#ffd040', '#f07aa0'][(h(33) * 3) | 0]); }
      if (t === FOREST) {
        const spots = [[1, 1], [8, 0], [4, 6], [10, 7], [1, 9], [7, 10]];
        for (let k = 0; k < spots.length; k++) {
          if (h(40 + k) < 0.35) continue;
          drawTree(g, ox + spots[k][0] + ((h(50 + k) * 2) | 0), oy + spots[k][1], h(60 + k) < 0.3, h(70 + k) < 0.5);
        }
      }
      break;
    }
    case HILL: case ORE:
      rect(g, ox, oy, T, T, '#93a25c');
      for (let k = 0; k < 2; k++) {
        const x = ox + 1 + ((h(80 + k) * 8) | 0), y = oy + 3 + k * 6 + ((h(85 + k) * 2) | 0);
        rect(g, x + 1, y, 5, 1, '#aab86e'); rect(g, x, y + 1, 7, 1, '#aab86e'); rect(g, x, y + 2, 7, 1, '#7a8a48'); rect(g, x + 1, y + 3, 5, 1, '#6f7e40');
      }
      if (t === ORE) { dots(7, ['#b8642a', '#7a3a1a', '#d07a3a'], 100); rect(g, ox + 6, oy + 7, 3, 2, '#5a4a40'); rect(g, ox + 7, oy + 7, 1, 1, '#b8642a'); }
      break;
    case MOUNT: {
      rect(g, ox, oy, T, T, '#7f7a72');
      const snow = W.elev[i] > 0.45;
      for (let r = 0; r < 12; r++) {
        const w = 2 + r, x = ox + 8 - (w >> 1), y = oy + 2 + r;
        rect(g, x, y, w >> 1, 1, '#a8a39c'); rect(g, x + (w >> 1), y, w - (w >> 1), 1, '#625e58');
        if (snow && r < 4) { rect(g, x, y, w, 1, r < 3 ? '#f0f0f4' : '#d0d0dc'); }
      }
      dots(3, ['#6e6a64'], 120);
      break;
    }
  }
}
function getChunk(cx, cy) {
  const key = cx + ',' + cy;
  let c = chunks.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = CHPX; c.height = CHPX;
    const g = c.getContext('2d');
    for (let y = 0; y < CH; y++) for (let x = 0; x < CH; x++) drawTile(g, cx * CH + x, cy * CH + y, x * T, y * T);
    chunks.set(key, c);
  }
  return c;
}

// Nebel: 1 Pixel pro Feld, weich hochskaliert
const fogCv = document.createElement('canvas'); fogCv.width = N; fogCv.height = N;
const fogG = fogCv.getContext('2d');
function updateFog() {
  const img = fogG.createImageData(N, N);
  for (let i = 0; i < N * N; i++) { img.data[i * 4] = 14; img.data[i * 4 + 1] = 13; img.data[i * 4 + 2] = 26; img.data[i * 4 + 3] = S.rev[i] ? 0 : 255; }
  fogG.putImageData(img, 0, 0);
  fogDirty = false;
}

// ---------- Darstellung ----------
const cv = $('cv'), ctx = cv.getContext('2d');
let dpr = 1, vw = 0, vh = 0; // vw/vh in CSS-Pixeln
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  const r = $('stage').getBoundingClientRect();
  vw = r.width; vh = r.height;
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
}
window.addEventListener('resize', resize);

const ownerColor = (o) => o === 1 ? PLAYER_COLOR : (S.realms[o - 2] ? S.realms[o - 2].color : '#888');
let particles = [];
let valid = null;
let mode = null; // { t, sel: {x,y} }

function clampCam() {
  const c = S.cam;
  c.z = clamp(c.z, 0.8, 7);
  c.x = clamp(c.x, 0, N * T); c.y = clamp(c.y, 0, N * T);
}

function draw(now, dt) {
  const c = S.cam, sc = c.z * dpr;
  const left = c.x - vw / 2 / c.z, top = c.y - vh / 2 / c.z;
  const X = (wx) => Math.round((wx - left) * sc), Y = (wy) => Math.round((wy - top) * sc);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#2a5a92'; ctx.fillRect(0, 0, cv.width, cv.height);

  // Gelände
  const nC = N / CH;
  const c0x = clamp(Math.floor(left / CHPX), 0, nC - 1), c1x = clamp(Math.floor((left + vw / c.z) / CHPX), 0, nC - 1);
  const c0y = clamp(Math.floor(top / CHPX), 0, nC - 1), c1y = clamp(Math.floor((top + vh / c.z) / CHPX), 0, nC - 1);
  for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
    const x0 = X(cx * CHPX), y0 = Y(cy * CHPX);
    ctx.drawImage(getChunk(cx, cy), x0, y0, X((cx + 1) * CHPX) - x0, Y((cy + 1) * CHPX) - y0);
  }
  const tx0 = clamp(Math.floor(left / T) - 1, 0, N - 1), tx1 = clamp(Math.floor((left + vw / c.z) / T) + 1, 0, N - 1);
  const ty0 = clamp(Math.floor(top / T) - 1, 0, N - 1), ty1 = clamp(Math.floor((top + vh / c.z) / T) + 2, 0, N - 1);
  const ts = T * sc, px1 = Math.max(1, Math.round(sc));

  // Glitzern auf dem Wasser
  const ph = Math.floor(now / 700);
  ctx.fillStyle = '#b8dcf8';
  for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
    const i = x + y * N;
    if (ter(i) <= SHALLOW && hash(x, y, ph) < 0.06) ctx.fillRect(X(x * T + 4 + ((hash(x, y, ph + 1) * 8) | 0)), Y(y * T + 6 + ((hash(x, y, ph + 2) * 6) | 0)), px1 * 3, px1);
  }

  // Landesgrenzen
  for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
    const i = x + y * N, o = S.own[i];
    if (!o || !S.rev[i]) continue;
    const col = ownerColor(o), sx = X(x * T), sy = Y(y * T), sw = X(x * T + T) - sx, sh = Y(y * T + T) - sy;
    ctx.globalAlpha = 0.08; ctx.fillStyle = col; ctx.fillRect(sx, sy, sw, sh);
    ctx.globalAlpha = 0.9;
    const bw = Math.max(1, Math.round(sc * 1.2));
    if (y === 0 || S.own[i - N] !== o) ctx.fillRect(sx, sy, sw, bw);
    if (y === N - 1 || S.own[i + N] !== o) ctx.fillRect(sx, sy + sh - bw, sw, bw);
    if (x === 0 || S.own[i - 1] !== o) ctx.fillRect(sx, sy, bw, sh);
    if (x === N - 1 || S.own[i + 1] !== o) ctx.fillRect(sx + sw - bw, sy, bw, sh);
  }
  ctx.globalAlpha = 1;

  // gültige Bauplätze
  if (mode && valid) {
    ctx.fillStyle = mode.t === 'abriss' ? 'rgba(255,90,70,.28)' : 'rgba(120,255,120,.22)';
    for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
      if (!valid[x + y * N]) continue;
      const sx = X(x * T), sy = Y(y * T);
      ctx.fillRect(sx + px1, sy + px1, X(x * T + T) - sx - 2 * px1, Y(y * T + T) - sy - 2 * px1);
    }
  }

  // Straßen und Mauern (flach, verbinden sich)
  const roadAt = (x, y, t) => inMap(x, y) && occ[x + y * N] && S.b[occ[x + y * N] - 1].t === t;
  const items = [];
  for (const b of S.b) {
    if (b.x < tx0 || b.x > tx1 || b.y < ty0 || b.y > ty1) continue;
    if (b.t === 'strasse' || b.t === 'mauer') {
      const flat = b.t === 'strasse', col = flat ? '#b99a6a' : '#9a958a', dark = flat ? '#9a7a4a' : '#6a655a';
      const sx = b.x * T, sy = b.y * T, u = (v) => v * sc;
      const seg = (x, y, w, h) => { ctx.fillStyle = dark; ctx.fillRect(X(sx + x) - px1, Y(sy + y) - px1, Math.round(u(w)) + 2 * px1, Math.round(u(h)) + 2 * px1); ctx.fillStyle = col; ctx.fillRect(X(sx + x), Y(sy + y), Math.round(u(w)), Math.round(u(h))); };
      const a = flat ? 5 : 6, w = flat ? 6 : 4;
      seg(a, a, w, w);
      if (roadAt(b.x, b.y - 1, b.t)) seg(a, 0, w, a);
      if (roadAt(b.x, b.y + 1, b.t)) seg(a, a + w, w, T - a - w);
      if (roadAt(b.x - 1, b.y, b.t)) seg(0, a, a, w);
      if (roadAt(b.x + 1, b.y, b.t)) seg(a + w, a, T - a - w, w);
      if (!flat) { ctx.fillStyle = '#b8b3a8'; ctx.fillRect(X(sx + a), Y(sy + a), Math.round(u(w)), px1); }
      continue;
    }
    items.push({ y: b.y, b });
  }
  // fremde Reiche
  S.realms.forEach((R, k) => {
    const vis = (x, y) => x >= tx0 && x <= tx1 && y >= ty0 && y <= ty1 && S.rev[x + y * N];
    if (vis(R.cx, R.cy)) items.push({ y: R.cy, spr: sprite('rburg' + k, SPR.burg, R.color), x: R.cx });
    for (const v of R.villages) if (vis(v[0], v[1])) items.push({ y: v[1], spr: sprite('rturm' + k, SPR.turm, R.color), x: v[0] });
    for (const [x, y, f] of R.houses) if (vis(x, y)) items.push({ y, x, spr: f ? sprite('farm', SPR.farm) : sprite('rhaus' + k, SPR.rhaus, R.color) });
  });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) {
    const x = it.b ? it.b.x : it.x, y = it.y;
    const spr = it.spr || spriteFor(it.b.t, it.b.lvl);
    const sx = X(x * T), sy = Y(y * T - 8);
    ctx.drawImage(spr, sx, sy, X(x * T + T) - sx, Y(y * T + T) - sy);
    if (!it.b) continue;
    const b = it.b;
    if (b.t === 'muehle') {
      const a = b.st === 'ok' ? now / 500 : 0.4;
      ctx.save(); ctx.translate(X(x * T + 8), Y(y * T - 8 + 10));
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = OUT; ctx.fillRect(0, -1.5 * sc, 9 * sc, 3 * sc);
        ctx.fillStyle = '#eadfc6'; ctx.fillRect(sc, -sc, 7.5 * sc, 2 * sc);
        ctx.fillStyle = '#8a5a2a'; ctx.fillRect(0, -0.5 * sc, 8 * sc, sc);
      }
      ctx.restore();
    }
    // Rauch
    const sm = SMOKE[b.t];
    if (sm && (b.t === 'haus' ? b.res > 0 : b.st === 'ok') && Math.random() < dt * 0.0025) {
      const [ox, oy] = b.t === 'haus' ? SMOKE['haus' + b.lvl] : sm;
      particles.push({ x: x * T + ox, y: y * T - 8 + oy, life: 1, vx: (Math.random() - 0.3) * 0.004 });
    }
    if (b.st === 'noworker' || b.st === 'noinput' || b.st === 'noyield' || b.st === 'paused') {
      const r = 3 * sc, bx = X(x * T + 13), by = Y(y * T - 7);
      ctx.fillStyle = OUT; ctx.fillRect(bx - r - px1, by - r - px1, 2 * r + 2 * px1, 2 * r + 2 * px1);
      ctx.fillStyle = b.st === 'paused' ? '#888' : b.st === 'noworker' ? '#e0503a' : '#e0a03a';
      ctx.fillRect(bx - r, by - r, 2 * r, 2 * r);
      ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(5 * sc)}px monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(b.st === 'paused' ? 'z' : b.st === 'noworker' ? '!' : '?', bx, by + sc * 0.3);
    }
  }

  // Rauchpartikel
  for (const p of particles) {
    p.life -= dt * 0.0005; p.y -= dt * 0.006; p.x += p.vx * dt;
    ctx.globalAlpha = Math.max(0, p.life) * 0.6; ctx.fillStyle = '#d8d4cc';
    const s = Math.round((2 + (1 - p.life) * 2) * sc);
    ctx.fillRect(X(p.x), Y(p.y), s, s);
  }
  ctx.globalAlpha = 1;
  particles = particles.filter((p) => p.life > 0);
  if (particles.length > 200) particles.splice(0, particles.length - 200);

  // Nebel
  if (fogDirty) updateFog();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(fogCv, X(0), Y(0), Math.round(N * ts), Math.round(N * ts));
  ctx.imageSmoothingEnabled = false;

  // Auswahl
  if (mode && mode.sel) {
    const { x, y } = mode.sel, ok = !canPlace(mode.t, x, y);
    const spr = spriteFor(mode.t, 0);
    if (spr && ok && mode.t !== 'abriss') {
      ctx.globalAlpha = 0.75 + 0.2 * Math.sin(now / 200);
      const sx = X(x * T), sy = Y(y * T - 8);
      ctx.drawImage(spr, sx, sy, X(x * T + T) - sx, Y(y * T + T) - sy);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = ok ? '#ffffff' : '#ff5a46'; ctx.lineWidth = Math.max(2, sc);
    ctx.strokeRect(X(x * T), Y(y * T), ts, ts);
  }
  if (inspect) {
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = Math.max(2, sc);
    ctx.strokeRect(X(inspect.x * T), Y(inspect.y * T), ts, ts);
  }
}
const SMOKE = { haus: 1, haus0: [11, 7], haus1: [12, 1], haus2: [8, 2], baecker: [12, 3], koehler: [8, 11], schmelze: [11, 2], schmiede: [4, 17] };

// ---------- Eingabe: ziehen, zoomen, tippen ----------
const ptrs = new Map();
let drag = null, pinch = null, inspect = null;
function screenToWorld(sx, sy) { const c = S.cam; return { x: c.x + (sx - vw / 2) / c.z, y: c.y + (sy - vh / 2) / c.z }; }
function zoomAt(sx, sy, z) {
  const w = screenToWorld(sx, sy);
  S.cam.z = clamp(z, 0.8, 7);
  S.cam.x = w.x - (sx - vw / 2) / S.cam.z; S.cam.y = w.y - (sy - vh / 2) / S.cam.z;
  clampCam();
}
const rel = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
cv.addEventListener('pointerdown', (e) => {
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, rel(e));
  if (ptrs.size === 1) { const p = rel(e); drag = { sx: p.x, sy: p.y, cx: S.cam.x, cy: S.cam.y, moved: false }; }
  else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: S.cam.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    if (drag) drag.moved = true;
  }
});
cv.addEventListener('pointermove', (e) => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, rel(e));
  if (pinch && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    S.cam.x -= (mx - pinch.mx) / S.cam.z; S.cam.y -= (my - pinch.my) / S.cam.z;
    zoomAt(mx, my, pinch.z * d / pinch.d);
    pinch.mx = mx; pinch.my = my;
  } else if (drag) {
    const p = rel(e), dx = p.x - drag.sx, dy = p.y - drag.sy;
    if (Math.abs(dx) + Math.abs(dy) > 8) drag.moved = true;
    if (drag.moved) { S.cam.x = drag.cx - dx / S.cam.z; S.cam.y = drag.cy - dy / S.cam.z; clampCam(); }
  }
});
function endPtr(e) {
  if (!ptrs.has(e.pointerId)) return;
  const p = rel(e);
  ptrs.delete(e.pointerId);
  if (ptrs.size === 0) {
    if (drag && !drag.moved && !pinch) onTap(p.x, p.y);
    drag = null; pinch = null; saveSoon();
  } else if (ptrs.size === 1) {
    pinch = null;
    const q = [...ptrs.values()][0];
    drag = { sx: q.x, sy: q.y, cx: S.cam.x, cy: S.cam.y, moved: true };
  }
}
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('wheel', (e) => { e.preventDefault(); const p = rel(e); zoomAt(p.x, p.y, S.cam.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });

function onTap(sx, sy) {
  const w = screenToWorld(sx, sy);
  let x = Math.floor(w.x / T), y = Math.floor(w.y / T);
  if (!inMap(x, y)) return;
  if (mode) {
    if (B[mode.t].quick) { tryBuild(mode.t, x, y); mode.sel = { x, y }; return; }
    mode.sel = { x, y };
    showSel();
    return;
  }
  // Dach eines Gebäudes darunter angetippt?
  const yIn = w.y / T - y;
  if (!occ[x + y * N] && y + 1 < N && occ[x + (y + 1) * N] && yIn > 0.5) y++;
  const i = x + y * N;
  if (!S.rev[i]) { openScout(x, y); return; }
  if (occ[i]) { inspect = { x, y }; openBuilding(S.b[occ[i] - 1]); return; }
  if (S.own[i] >= 2) { openRealm(S.own[i] - 2); return; }
  log(`${TER_NAME[ter(i)]} · ${S.own[i] === 1 ? 'dein Land' : 'herrenlos'}`, 'info');
}

// ---------- Baumodus ----------
function computeValid(t) {
  if (!t) { valid = null; return; }
  valid = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) {
    if (t === 'abriss') { if (occ[i] && S.b[occ[i] - 1].t !== 'burg') valid[i] = 1; continue; }
    if (S.own[i] === 1 && !occ[i] && S.rev[i]) valid[i] = canPlace(t, i % N, (i / N) | 0) === '' ? 1 : 0;
  }
}
function enterBuild(t) {
  closeSheet();
  inspect = null;
  mode = { t, sel: null };
  computeValid(t);
  $('tools').classList.add('hidden'); $('buildbar').classList.remove('hidden');
  const d = B[t];
  $('bb-ok').classList.toggle('hidden', !!d.quick);
  bbInfo(`<b>${d.n}</b> · ${costText(d.cost)}<br>${d.quick ? 'Tippe auf Felder zum Bauen.' : 'Tippe auf ein grünes Feld.'}`);
  $('bb-ok').disabled = true;
}
function exitBuild() {
  mode = null; valid = null;
  $('tools').classList.remove('hidden'); $('buildbar').classList.add('hidden');
}
function bbInfo(html) { $('bb-info').innerHTML = html; }
function showSel() {
  const { t, sel: { x, y } } = mode, d = B[t];
  const why = canPlace(t, x, y);
  const afford = canAfford(d.cost);
  let html = `<b>${d.n}</b> · ${costText(d.cost)}<br>`;
  if (why) html += `<span class="bad">${why}</span>`;
  else html += (prodText(t, x, y) || 'Hier bauen?') + (afford ? '' : ' <span class="bad">· zu wenig Rohstoffe</span>');
  bbInfo(html);
  $('bb-ok').disabled = !!why || !afford;
}
$('bb-ok').onclick = () => { if (mode && mode.sel && tryBuild(mode.t, mode.sel.x, mode.sel.y)) exitBuild(); };
$('bb-x').onclick = exitBuild;

// ---------- Fenster (Sheets) ----------
let sheetKind = null, sheetArg = null;
function openSheet(kind, arg) { sheetKind = kind; sheetArg = arg; refreshSheet(); $('sheet').classList.remove('hidden'); }
function closeSheet() { sheetKind = null; inspect = null; $('sheet').classList.add('hidden'); }
function refreshSheet() {
  const [title, html] = SHEETS[sheetKind](sheetArg);
  if (title == null) { closeSheet(); return; }
  const body = $('sheet-body'), scroll = body.parentElement.scrollTop;
  $('sheet-title').textContent = title;
  body.innerHTML = html;
  body.parentElement.scrollTop = scroll;
  body.querySelectorAll('canvas[data-spr]').forEach((c) => {
    const [t, l] = c.dataset.spr.split(':');
    const s = t === 'wald' ? treeIcon() : t === 'abriss' ? null : spriteFor(t, +l || 0);
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    if (s) g.drawImage(s, 0, 0, 32, 48); else { g.font = '22px sans-serif'; g.fillText('💥', 4, 34); }
  });
}
function treeIcon() {
  return sprite('treeicon', (g) => { rect(g, 0, 8, 16, 16, '#5a9640'); drawTree(g, 1, 9, false, true); drawTree(g, 9, 11, true); drawTree(g, 5, 15, false); });
}
$('sheet-close').onclick = closeSheet;
$('sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
$('sheet-body').addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  ACTS[el.dataset.act](el.dataset.a, el.dataset.b);
});

let buildTab = 'wohnen';
const SHEETS = {
  build() {
    const tabs = CATS.map(([k, n]) => `<button data-act="tab" data-a="${k}" class="${k === buildTab ? 'on' : ''}">${n}</button>`).join('');
    const list = Object.entries(B).filter(([, d]) => d.cat === buildTab).map(([t, d]) => {
      let desc = d.d || '';
      if (d.in) desc = prodText(t) + (d.d ? '. ' + d.d : '');
      const w = d.w ? ` · ⚒${d.w}` : '';
      return `<button class="bopt" data-act="pick" data-a="${t}" ${canAfford(d.cost) ? '' : 'disabled'}>
        <canvas width="32" height="48" data-spr="${t}"></canvas>
        <div><div class="bt">${d.n}</div><div class="bc">${costText(d.cost)}${w}</div><div class="bd">${desc}</div></div></button>`;
    }).join('');
    return ['Bauen', `<div class="tabs">${tabs}</div>${list}`];
  },
  building(b) {
    if (!S.b.includes(b)) return [null];
    const d = B[b.t];
    let title = b.t === 'haus' ? HOUSE[b.lvl].n : d.n, h = '';
    h += `<p><canvas width="32" height="48" data-spr="${b.t}:${b.lvl}" style="float:left;margin:0 10px 4px 0;width:32px;height:48px;image-rendering:pixelated"></canvas>`;
    if (b.t === 'haus') {
      const H = HOUSE[b.lvl];
      h += `Bewohner: <b>${b.res}/${H.cap}</b><br>Zufriedenheit: <b>${b.h}%</b><br>Steuern: ${(b.res * H.tax * b.h / 100).toFixed(1)} 🪙 am Tag</p>`;
      if (b.why) h += `<div class="bars" style="clear:both"><div><span>Grundstimmung</span><span>20</span></div><div><span>Essen</span><span>${b.why.food}/35</span></div>
        <div><span>Abwechslung (Fisch + Brot)</span><span>${b.why.variety}/10</span></div><div><span>Schönheit (Gärten, Brunnen, Statuen)</span><span>${b.why.beauty}/20</span></div>
        <div><span>Kirche, Taverne, Markt</span><span>${b.why.serv}/25</span></div></div>`;
      const nx = HOUSE[b.lvl + 1];
      if (nx) {
        const ok = b.h >= nx.need && b.res >= H.cap && canAfford(nx.cost);
        h += `<p style="margin-top:8px">Ausbau zum <b>${nx.n}</b> (${nx.cap} Bewohner): ${costText(nx.cost)}<br><span class="muted">Braucht ${nx.need}% Zufriedenheit und ein volles Haus.</span></p>
          <button class="btn main" data-act="upgrade" ${ok ? '' : 'disabled'}>Ausbauen</button>`;
      }
    } else {
      if (d.d) h += d.d + '<br>';
      const pt = prodText(b.t, b.x, b.y);
      if (pt) h += `<b>${pt}</b><br>`;
      if (d.w) h += `Arbeiter: ${d.w}<br>`;
      const st = { ok: '✅ arbeitet', noworker: '❗ Es fehlen Arbeiter – baue mehr Häuser', noinput: `❓ Es fehlt ${b.miss ? GOODS[b.miss].n : 'Nachschub'}`,
        noyield: '❓ Hier gibt es nichts zu holen', paused: '💤 pausiert', '': '🕐 startet am nächsten Tag' }[b.st] || '';
      if (d.w || d.in) h += `<span class="muted">${st}</span>`;
      h += '</p><div style="clear:both"></div>';
      if (d.w) h += `<button class="btn" data-act="pause">${b.on ? '⏸ Pausieren' : '▶ Fortsetzen'}</button>`;
    }
    if (b.t !== 'burg') h += `<button class="btn danger" data-act="demolish">Abreißen</button>`;
    else h += `<p class="muted" style="clear:both">Dein Reich: ${S.pop} Bewohner, ${S.b.length} Bauwerke, ${S.realms.filter((R) => R.met).length} bekannte Reiche.</p>`;
    return [title, h];
  },
  store() {
    let h = `<p>👥 ${S.pop} Bewohner · Wohnraum ${S.cap} · ⚒ ${S.workNeed} Arbeitsplätze<br>😊 Zufriedenheit ${S.happy}% · Steuern ${S.tax.toFixed(1)} 🪙 am Tag</p><table class="store">`;
    for (const [k, g] of Object.entries(GOODS)) {
      const dl = S.last[k] || 0;
      h += `<tr><td>${g.i} ${g.n}</td><td class="n">${Math.floor(S.res[k])}</td><td class="n ${dl > 0.05 ? 'up' : dl < -0.05 ? 'down' : 'muted'}">${dl > 0 ? '+' : ''}${Math.round(dl * 10) / 10}</td></tr>`;
    }
    return ['Lager', h + '</table><p class="muted" style="margin-top:8px">Rechts: Veränderung am letzten Tag.</p>'];
  },
  realms() {
    const met = S.realms.map((R, k) => [R, k]).filter(([R]) => R.met);
    let h = hasMarket() ? '' : '<p>🛒 Für Handel brauchst du einen besetzten <b>Marktplatz</b> (Bauen → Versorgung).</p>';
    if (!met.length) h += '<p>Du kennst noch kein anderes Reich. Erweitere dein Land oder tippe in den Nebel, um Späher auszusenden.</p>';
    for (const [R, k] of met) h += realmCard(R, k);
    const unknown = S.realms.length - met.length;
    if (unknown) h += `<p class="muted">Irgendwo im Nebel ${unknown === 1 ? 'liegt noch ein Reich' : `liegen noch ${unknown} Reiche`}.</p>`;
    return ['Reiche', h];
  },
  realm(k) { return [S.realms[k].name, (hasMarket() ? '' : '<p>🛒 Für Handel brauchst du einen besetzten <b>Marktplatz</b>.</p>') + realmCard(S.realms[k], k)]; },
  map() {
    return ['Weltkarte', `<canvas id="minimap" width="${N}" height="${N}"></canvas><p class="muted" style="margin-top:6px">Tippe auf die Karte, um dorthin zu springen.</p>`];
  },
  scout({ x, y }) {
    let near = false;
    circle(x, y, 18, (i) => { if (S.rev[i]) near = true; });
    let h = '<p>Dichter Nebel. Niemand weiß, was hier liegt.</p>';
    if (near) h += `<button class="btn main" data-act="scout" data-a="${x}" data-b="${y}" ${S.res.gold >= SCOUT_COST ? '' : 'disabled'}>🔭 Späher aussenden (${SCOUT_COST} 🪙)</button>`;
    else h += '<p class="muted">Zu weit weg für Späher. Erkunde zuerst näher gelegenes Land.</p>';
    return ['Unerforscht', h];
  },
  menu() {
    return ['Menü', `<button class="btn" data-act="help">❔ Spielanleitung</button>
      <button class="btn" data-act="home">🏰 Zur Burg</button>
      <button class="btn danger" data-act="newgame">🌍 Neue Welt erschaffen</button>
      <p class="muted" style="margin-top:10px">Der Spielstand wird automatisch gespeichert. Welt-Nr. ${S.seed}</p>`];
  },
};
function realmCard(R, k) {
  const relCol = R.rel >= 50 ? '#6fcf6a' : R.rel >= 0 ? '#ffd76a' : '#e0503a';
  const relTxt = R.rel >= 60 ? 'befreundet' : R.rel >= 25 ? 'freundlich' : R.rel >= 0 ? 'neutral' : 'misstrauisch';
  const m = hasMarket();
  let h = `<div class="realm"><h3><span class="sw" style="background:${R.color}"></span>${R.name}</h3>
    <div class="muted" style="font-size:12px">${R.ruler} · ${R.villages.length + 1} Siedlung${R.villages.length ? 'en' : ''} · ${relTxt}</div>
    <div class="rel"><div style="width:${clamp((R.rel + 50) / 1.5, 0, 100)}%;background:${relCol}"></div></div>`;
  if (R.req) {
    const ok = S.res[R.req.g] >= R.req.n;
    h += `<div class="req">📜 ${R.ruler} bittet um <b>${R.req.n} ${GOODS[R.req.g].i} ${GOODS[R.req.g].n}</b> (noch ${R.req.until - S.day + 1} Tage).<br>Belohnung: ${R.req.reward} 🪙 und Ansehen.<br>
      <button class="btn main" data-act="req" data-a="${k}" ${ok ? '' : 'disabled'} style="margin-top:4px">Liefern</button></div>`;
  }
  h += '<div style="font-size:12px;margin-top:4px"><b>Verkauft dir</b> (je 5 Stück):</div>';
  for (const g of R.sells) {
    const p = buyPrice(R, g);
    h += `<div class="trow"><span class="g">${GOODS[g].i} ${GOODS[g].n}</span><button class="btn" data-act="buy" data-a="${k}" data-b="${g}" ${m && S.res.gold >= p ? '' : 'disabled'}>Kaufen ${p}🪙</button></div>`;
  }
  h += '<div style="font-size:12px;margin-top:6px"><b>Kauft von dir</b> (je 5 Stück):</div>';
  for (const g of R.buys) {
    const p = sellPrice(R, g);
    h += `<div class="trow"><span class="g">${GOODS[g].i} ${GOODS[g].n} <span class="muted">(${Math.floor(S.res[g])})</span></span><button class="btn" data-act="sell" data-a="${k}" data-b="${g}" ${m && S.res[g] >= LOT ? '' : 'disabled'}>Verkaufen ${p}🪙</button></div>`;
  }
  h += `<div style="margin-top:6px"><button class="btn" data-act="gift" data-a="${k}" ${S.res.gold >= 25 ? '' : 'disabled'}>🎁 Geschenk (25🪙)</button>
    <button class="btn" data-act="goto" data-a="${k}">📍 Zeigen</button></div></div>`;
  return h;
}

const ACTS = {
  tab(k) { buildTab = k; refreshSheet(); },
  pick(t) { enterBuild(t); },
  pause() { sheetArg.on = !sheetArg.on; sheetArg.st = sheetArg.on ? '' : 'paused'; simStats(); updateHud(); refreshSheet(); saveSoon(); },
  upgrade() {
    const b = sheetArg, nx = HOUSE[b.lvl + 1];
    if (!nx || !canAfford(nx.cost)) return;
    pay(nx.cost); b.lvl++;
    log(`🏠 Ein Haus wurde zum ${nx.n} ausgebaut.`, 'good');
    simStats(); updateHud(); refreshSheet(); saveSoon();
  },
  demolish() { removeBuilding(sheetArg); closeSheet(); updateHud(); saveSoon(); },
  buy(k, g) {
    const R = S.realms[k], p = buyPrice(R, g);
    if (!hasMarket() || S.res.gold < p) return;
    S.res.gold -= p; S.res[g] += LOT; R.rel = Math.min(100, R.rel + 1);
    updateHud(); refreshSheet(); saveSoon();
  },
  sell(k, g) {
    const R = S.realms[k], p = sellPrice(R, g);
    if (!hasMarket() || S.res[g] < LOT) return;
    S.res[g] -= LOT; S.res.gold += p; R.rel = Math.min(100, R.rel + 1);
    updateHud(); refreshSheet(); saveSoon();
  },
  gift(k) {
    const R = S.realms[k];
    if (S.res.gold < 25) return;
    S.res.gold -= 25; R.rel = Math.min(100, R.rel + 6);
    log(`${R.ruler} freut sich über dein Geschenk.`, 'good');
    updateHud(); refreshSheet(); saveSoon();
  },
  req(k) {
    const R = S.realms[k], q = R.req;
    if (!q || S.res[q.g] < q.n) return;
    S.res[q.g] -= q.n; S.res.gold += q.reward; R.rel = Math.min(100, R.rel + 10); R.req = null;
    log(`${R.ruler} dankt dir: +${q.reward} 🪙`, 'good');
    updateBadge(); updateHud(); refreshSheet(); saveSoon();
  },
  goto(k) { const R = S.realms[k]; S.cam.x = R.cx * T + 8; S.cam.y = R.cy * T + 8; closeSheet(); },
  scout(x, y) {
    if (S.res.gold < SCOUT_COST) return;
    S.res.gold -= SCOUT_COST;
    reveal(+x, +y, 7);
    log('🔭 Deine Späher kehren mit neuen Karten zurück.', 'good');
    closeSheet(); updateHud(); saveSoon();
  },
  help() { closeSheet(); showIntro(); },
  home() { const b = S.b.find((q) => q.t === 'burg'); S.cam.x = b.x * T + 8; S.cam.y = b.y * T + 8; closeSheet(); },
  newgame() {
    if (!confirm('Wirklich eine neue Welt erschaffen? Dein jetziges Reich geht verloren.')) return;
    closeSheet(); exitBuild(); newGame(); showIntro(); save(); updateHud();
  },
};

function openBuilding(b) { openSheet('building', b); }
function openRealm(k) { if (S.realms[k].met) openSheet('realm', k); }
function openScout(x, y) { openSheet('scout', { x, y }); }
function openMap() {
  openSheet('map');
  const mm = $('minimap'), g = mm.getContext('2d'), img = g.createImageData(N, N);
  const COL = [[42, 90, 146], [63, 130, 196], [226, 204, 140], [106, 168, 74], [47, 106, 46], [147, 162, 92], [184, 100, 42], [150, 145, 138]];
  for (let i = 0; i < N * N; i++) {
    let c = COL[ter(i)];
    if (!S.rev[i]) c = [20, 19, 34];
    else if (S.own[i]) {
      const oc = parseInt(ownerColor(S.own[i]).slice(1), 16);
      const k = occ[i] || rocc[i] ? 0.8 : 0.4;
      c = [c[0] * (1 - k) + (oc >> 16) * k, c[1] * (1 - k) + ((oc >> 8) & 255) * k, c[2] * (1 - k) + (oc & 255) * k];
    }
    img.data.set([c[0], c[1], c[2], 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  // Sichtfenster
  const c = S.cam;
  g.strokeStyle = '#fff'; g.lineWidth = 1;
  g.strokeRect((c.x - vw / 2 / c.z) / T, (c.y - vh / 2 / c.z) / T, vw / c.z / T, vh / c.z / T);
  mm.onclick = (e) => {
    const r = mm.getBoundingClientRect();
    S.cam.x = ((e.clientX - r.left) / r.width) * N * T; S.cam.y = ((e.clientY - r.top) / r.height) * N * T;
    clampCam(); closeSheet();
  };
}

document.querySelectorAll('.tool').forEach((el) => el.addEventListener('click', () => {
  const t = el.dataset.tool;
  if (t === 'build') openSheet('build');
  else if (t === 'map') openMap();
  else if (t === 'realms') openSheet('realms');
  else if (t === 'store') openSheet('store');
}));
$('row2').onclick = () => openSheet('store');
$('menu-btn').onclick = () => openSheet('menu');
document.querySelectorAll('#speed button').forEach((el) => el.addEventListener('click', () => { S.speed = +el.dataset.sp; updateHud(); saveSoon(); }));

// ---------- Anzeige ----------
function log(msg, cls = '') {
  const el = document.createElement('div');
  el.textContent = msg; el.className = cls;
  const box = $('log');
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), 7000);
}
function updateBadge() {
  $('realm-badge').classList.toggle('hidden', !S.realms.some((R) => R.met && R.req));
}
function updateHud() {
  $('day').textContent = 'Tag ' + S.day;
  $('h-happy').textContent = `😊 ${S.happy}%`;
  $('h-happy').classList.toggle('bad', S.happy < 40);
  $('h-pop').textContent = `👥 ${S.pop}/${S.cap}`;
  $('h-work').textContent = `⚒ ${S.workNeed}`;
  $('h-work').classList.toggle('bad', S.workNeed > S.pop);
  $('row2').innerHTML = HUD_GOODS.map((k) => `<span title="${GOODS[k].n}">${GOODS[k].i}<b>${Math.floor(S.res[k])}</b></span>`).join('');
  document.querySelectorAll('#speed button').forEach((el) => el.classList.toggle('on', +el.dataset.sp === S.speed));
  updateBadge();
}

const INTRO = `
<p>Vor dir liegt eine weite, unerforschte Welt. <b>Kein Ziel, kein Zeitlimit</b>: Du entscheidest, was aus deinem Reich wird.</p>
<p>✋ <b>Ziehe</b> über die Karte, um dich umzusehen. <b>Zoome</b> mit zwei Fingern (oder dem Mausrad).</p>
<p>🔨 <b>Bauen:</b> Wo du baust, zählt. Holzfäller brauchen Wald, Fischer Wasser, Steinbrüche Felsen, Minen Erzadern. Verknüpfe Betriebe zu Ketten: Getreide → Mühle → Bäckerei.</p>
<p>👥 <b>Bewohner</b> essen Fisch und Brot und arbeiten in deinen Betrieben. Sind sie zufrieden, zahlen sie Steuern und ziehen in größere Häuser. Gärten, Brunnen, Taverne und Kirche machen sie glücklich.</p>
<p>🚩 <b>Wachtürme</b> vergrößern dein Land. Tippe in den <b>Nebel</b>, um Späher auszusenden.</p>
<p>👑 Irgendwo leben <b>andere Reiche</b>. Mit einem Marktplatz kannst du mit ihnen handeln.</p>`;
function showIntro() {
  $('ov-title').textContent = 'KRONLAND';
  $('ov-text').innerHTML = INTRO;
  $('ov-btn').textContent = 'Los geht\'s';
  $('ov-btn').onclick = () => { $('overlay').classList.add('hidden'); S.intro = false; saveSoon(); };
  $('overlay').classList.remove('hidden');
}

// ---------- Hauptschleife ----------
let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(100, now - lastNow);
  lastNow = now;
  const paused = !$('overlay').classList.contains('hidden');
  if (!paused && S.speed > 0) {
    S.t += dt * S.speed;
    if (S.t >= DAY_MS) { S.t -= DAY_MS; simDay(); }
  }
  $('daybar-fill').style.width = (S.t / DAY_MS * 100).toFixed(1) + '%';
  draw(now, dt);
  requestAnimationFrame(frame);
}

function boot() {
  resize();
  if (!load()) newGame();
  simStats();
  updateHud();
  if (S.intro) showIntro();
  else log(`Willkommen zurück in deinem Reich. Tag ${S.day}.`, 'good');
  requestAnimationFrame(frame);
}
boot();
