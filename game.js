'use strict';
/*
 * KRONLAND – offenes mittelalterliches Aufbauspiel (Prototyp)
 * Eine große, zufällig erzeugte Welt. Kein Ziel, kein Zeitlimit.
 * Baue frei, verknüpfe Produktionsketten, erweitere dein Land,
 * erkunde den Nebel und handle mit den Nachbarreichen.
 */

// ---------- Grundwerte ----------
const N = 160;               // Kartengröße in Feldern
const T = 32;                // Feldgröße in Pixeln
const CH = 8, CHPX = CH * T; // Kartenstücke für schnelles Zeichnen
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
  fleisch:  { n: 'Fleisch',  i: '🍖', p: 4 },
  honig:    { n: 'Honig',    i: '🍯', p: 6 },
  wolle:    { n: 'Wolle',    i: '🐑', p: 3 },
  stoff:    { n: 'Stoff',    i: '🧵', p: 7 },
  bier:     { n: 'Bier',     i: '🍺', p: 5 },
  wein:     { n: 'Wein',     i: '🍷', p: 9 },
  ziegel:   { n: 'Ziegel',   i: '🧱', p: 4 },
};
const TRADE = Object.keys(GOODS).filter((k) => k !== 'gold');
const HUD_GOODS = ['gold', 'holz', 'bretter', 'stein', 'ziegel', 'werkzeug', 'fisch', 'brot', 'fleisch'];
const FOODS = ['fisch', 'brot', 'fleisch', 'honig'];
// Ertrag je Jahreszeit (Frühling, Sommer, Herbst, Winter)
const SEASONAL = { farm: [1, 1.25, 1.5, 0], weingut: [0.5, 1, 1.5, 0], imkerei: [1, 1.5, 0.5, 0], schaeferei: [1.5, 1, 1, 0.5], fischer: [1, 1, 1, 0.5] };

const HOUSE = [
  { n: 'Hütte',         cap: 4,  tax: 0.3 },
  { n: 'Bürgerhaus',    cap: 8,  tax: 0.5, cost: { bretter: 4, stein: 4 }, need: 55 },
  { n: 'Patrizierhaus', cap: 12, tax: 0.8, cost: { bretter: 4, stein: 4, ziegel: 6, werkzeug: 2, gold: 25 }, need: 75 },
];

const CATS = [
  ['wohnen', '🏠 Wohnen'], ['roh', '🪓 Rohstoffe'], ['verarb', '⚙️ Verarbeitung'],
  ['vers', '⛪ Versorgung'], ['gebiet', '🚩 Land'], ['deko', '🌷 Gestalten'],
];

// w = Arbeiter, good = Rohstoff, in/out = Verarbeitung pro Tag
const B = {
  burg:        { n: 'Burg', cost: {}, w: 0, terr: 9, see: 15, d: 'Der Sitz deiner Herrschaft.' },
  haus:        { n: 'Hütte', cat: 'wohnen', cost: { holz: 4 }, w: 0, d: 'Wohnraum für 4 Bewohner. Zufriedene Bewohner zahlen Steuern und ziehen später in größere Häuser. Im Winter heizen sie mit Holz.' },
  holzfaeller: { n: 'Holzfäller', cat: 'roh', cost: { holz: 3 }, w: 1, good: 'holz', d: 'Fällt Holz. Je mehr Wald im Umkreis, desto mehr (bis 3 am Tag).' },
  steinbruch:  { n: 'Steinbruch', cat: 'roh', cost: { holz: 4 }, w: 1, good: 'stein', d: 'Bricht Stein. Braucht Hügel oder Berge in der Nähe.' },
  fischer:     { n: 'Fischerhütte', cat: 'roh', cost: { holz: 4 }, w: 1, good: 'fisch', d: 'Fängt Fisch. Braucht Wasser in der Nähe. Im Winter nur halber Fang (Eis).' },
  farm:        { n: 'Getreidefarm', cat: 'roh', cost: { holz: 5 }, w: 2, good: 'getreide', d: 'Nur auf Wiese, braucht freie Wiesen drumherum. Ernte: im Sommer mehr, im Herbst am meisten, im Winter nichts.' },
  mine:        { n: 'Erzmine', cat: 'roh', cost: { bretter: 4, stein: 2, werkzeug: 1 }, w: 2, good: 'erz', d: 'Muss auf einer Erzader stehen (rostbraune Hügel). 2 Erz am Tag.' },
  saege:       { n: 'Sägewerk', cat: 'verarb', cost: { holz: 6, stein: 2 }, w: 1, in: { holz: 2 }, out: { bretter: 2 } },
  koehler:     { n: 'Köhlerei', cat: 'verarb', cost: { holz: 4 }, w: 1, in: { holz: 2 }, out: { kohle: 2 } },
  muehle:      { n: 'Mühle', cat: 'verarb', cost: { holz: 4, bretter: 4, stein: 2 }, w: 1, in: { getreide: 3 }, out: { mehl: 3 } },
  baecker:     { n: 'Bäckerei', cat: 'verarb', cost: { bretter: 3, stein: 4 }, w: 1, in: { mehl: 2 }, out: { brot: 4 } },
  schmelze:    { n: 'Eisenhütte', cat: 'verarb', cost: { stein: 8, bretter: 2 }, w: 2, in: { erz: 2, kohle: 2 }, out: { eisen: 2 } },
  schmiede:    { n: 'Schmiede', cat: 'verarb', cost: { stein: 4, bretter: 4 }, w: 1, in: { eisen: 1, holz: 1 }, out: { werkzeug: 1 } },
  jaeger:      { n: 'Jägerhütte', cat: 'roh', cost: { holz: 4 }, w: 1, good: 'fleisch', d: 'Jagt im Wald: Fleisch ist ein drittes Essen. Braucht Wald in der Nähe (bis 2 am Tag).' },
  schaeferei:  { n: 'Schäferei', cat: 'roh', cost: { holz: 5, bretter: 2 }, w: 1, good: 'wolle', d: 'Nur auf Wiese, braucht Weideland drumherum. Im Frühling Schur (mehr Wolle), im Winter weniger.' },
  imkerei:     { n: 'Imkerei', cat: 'roh', cost: { holz: 4 }, w: 1, good: 'honig', d: 'Nur auf Wiese. Gärten und Blumenbeete in der Nähe bringen mehr Honig. Im Sommer am meisten, im Winter ruhen die Bienen.' },
  weingut:     { n: 'Weingut', cat: 'roh', cost: { holz: 6, bretter: 4, stein: 2 }, w: 2, good: 'wein', d: 'Nur auf Hügeln. Weinlese im Herbst, im Winter ruht der Weinberg.' },
  ziegelei:    { n: 'Ziegelei', cat: 'verarb', cost: { holz: 4, stein: 4 }, w: 2, in: { kohle: 1 }, out: { ziegel: 3 }, d: 'Brennt Lehm zu Ziegeln. Braucht Wasser in der Nähe.' },
  brauerei:    { n: 'Brauerei', cat: 'verarb', cost: { bretter: 4, stein: 4 }, w: 1, in: { getreide: 2 }, out: { bier: 3 }, d: 'Bier für deine Tavernen.' },
  weberei:     { n: 'Weberei', cat: 'verarb', cost: { bretter: 4, stein: 2 }, w: 1, in: { wolle: 2 }, out: { stoff: 2 }, d: 'Stoff für Kleidung. Bewohner freuen sich darüber.' },
  markt:       { n: 'Marktplatz', cat: 'vers', cost: { bretter: 6, stein: 4 }, w: 1, d: 'Ermöglicht Handel mit anderen Reichen. Bewohner in der Nähe sind zufriedener.' },
  taverne:     { n: 'Taverne', cat: 'vers', cost: { bretter: 6, stein: 2 }, w: 1, in: { bier: 1 }, out: {}, d: 'Schenkt 1 Bier am Tag aus (aus der Brauerei). Macht Bewohner im Umkreis froh.' },
  kirche:      { n: 'Kirche', cat: 'vers', cost: { stein: 12, bretter: 6, werkzeug: 2 }, w: 2, d: 'Großer Zufriedenheits-Bonus für Häuser im Umkreis.' },
  badehaus:    { n: 'Badehaus', cat: 'vers', cost: { ziegel: 6, bretter: 4 }, w: 1, in: { holz: 1 }, out: {}, d: 'Heizt Badewasser mit 1 Holz am Tag. Bewohner im Umkreis sind zufriedener.' },
  schule:      { n: 'Schule', cat: 'vers', cost: { ziegel: 8, bretter: 6, werkzeug: 2 }, w: 1, d: 'Bildung macht Bewohner im Umkreis zufriedener.' },
  turm:        { n: 'Wachturm', cat: 'gebiet', cost: { stein: 6, bretter: 2 }, w: 0, terr: 6, see: 11, d: 'Erweitert dein Land und lässt dich weiter sehen.' },
  bergfried:   { n: 'Bergfried', cat: 'gebiet', cost: { stein: 20, bretter: 10, werkzeug: 4, gold: 40 }, w: 0, terr: 10, see: 16, d: 'Großer Turm: erweitert dein Land sehr weit.' },
  strasse:     { n: 'Straße', cat: 'deko', cost: { stein: 1 }, w: 0, quick: true, beauty: 1, d: 'Pflasterstraße. Ein bisschen schöner.' },
  mauer:       { n: 'Mauer', cat: 'deko', cost: { stein: 2 }, w: 0, quick: true, d: 'Steinmauer, verbindet sich von selbst.' },
  garten:      { n: 'Garten', cat: 'deko', cost: { holz: 2 }, w: 0, quick: true, beauty: 4, d: 'Blumen und Hecken. Häuser in der Nähe werden schöner.' },
  brunnen:     { n: 'Brunnen', cat: 'deko', cost: { stein: 4 }, w: 0, quick: true, beauty: 6, d: 'Ein Treffpunkt. Häuser in der Nähe werden schöner.' },
  blumen:      { n: 'Blumenbeet', cat: 'deko', cost: { holz: 1 }, w: 0, quick: true, beauty: 2, d: 'Bunte Blumen. Etwas Schönheit, und Bienen lieben sie.' },
  teich:       { n: 'Teich', cat: 'deko', cost: { stein: 3 }, w: 0, quick: true, beauty: 5, d: 'Ein Zierteich mit Seerosen.' },
  statue:      { n: 'Statue', cat: 'deko', cost: { stein: 10, gold: 20 }, w: 0, beauty: 10, d: 'Ein Denkmal deiner Herrschaft. Viel Schönheit.' },
  wald:        { n: 'Bäume pflanzen', cat: 'deko', cost: { holz: 1 }, w: 0, quick: true, action: true, d: 'Macht aus Wiese Wald. Gut für Holzfäller.' },
  abriss:      { n: 'Abreißen', cat: 'deko', cost: {}, w: 0, quick: true, action: true, d: 'Tippe auf Gebäude, um sie abzureißen (Hälfte zurück).' },
};
const ORDER = ['holzfaeller', 'steinbruch', 'fischer', 'jaeger', 'farm', 'schaeferei', 'imkerei', 'weingut', 'mine', 'saege', 'koehler', 'ziegelei', 'muehle', 'baecker',
  'brauerei', 'weberei', 'schmelze', 'schmiede', 'taverne', 'badehaus', 'markt', 'kirche', 'schule'];

const REALM_PRESETS = [
  { name: 'Königreich Eschenfels', ruler: 'König Aldric', color: '#d0453a' },
  { name: 'Herzogtum Rabenmark', ruler: 'Herzogin Ysolde', color: '#3f6fd8' },
  { name: 'Grafschaft Silberau', ruler: 'Graf Bertram', color: '#a45ad8' },
  { name: 'Fürstentum Dornhall', ruler: 'Fürstin Mechthild', color: '#e07a2a' },
];

// ---------- Jahreszeiten ----------
const SEASON_DAYS = 6; // Tage pro Jahreszeit, ein Jahr = 24 Tage
const SEASONS = [
  { n: 'Frühling', i: '🌸', farm: 1, fish: 1, msg: '🌸 Der Frühling beginnt. Die Felder werden bestellt.' },
  { n: 'Sommer', i: '☀️', farm: 1.25, fish: 1, msg: '☀️ Der Sommer ist da. Das Getreide wächst prächtig.' },
  { n: 'Herbst', i: '🍂', farm: 1.5, fish: 1, msg: '🍂 Herbst! Erntezeit: Die Farmen bringen jetzt am meisten ein.' },
  { n: 'Winter', i: '❄️', farm: 0, fish: 0.5, msg: '❄️ Der Winter beginnt. Felder ruhen, Seen frieren zu, Häuser brauchen Holz zum Heizen.' },
];
const seasonOf = (day) => Math.floor((day - 1) / SEASON_DAYS) % 4;
const season = () => seasonOf(S.day);
const yearOf = (day) => Math.floor((day - 1) / (SEASON_DAYS * 4)) + 1;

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
    res: { ...Object.fromEntries(Object.keys(GOODS).map((k) => [k, 0])), gold: 60, holz: 30, bretter: 12, stein: 16, werkzeug: 3, fisch: 12, brot: 6 },
    b: [], mod: {}, rev: new Uint8Array(N * N), own: new Uint8Array(N * N), realms: [],
    last: {}, happy: 50, pop: 0, cap: 0, workNeed: 0, tax: 0, cam: null, intro: true,
  };
  occ = new Int32Array(N * N); rocc = new Uint8Array(N * N);
  chunks.clear(); walkers = [];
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
  S.cam = { x: st.x * T + T / 2, y: st.y * T + T / 2, z: 1.4 };
  S.art = 2;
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
    if (o.art !== 2) { o.cam.x *= 2; o.cam.y *= 2; o.cam.z = clamp(o.cam.z / 2, 0.4, 3.5); o.art = 2; }
    for (const k of Object.keys(GOODS)) if (typeof o.res[k] !== 'number') o.res[k] = 0; // neue Waren in alten Spielständen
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
    if (t !== GRASS && t !== SAND && t !== HILL) continue;
    R.houses.push([x, y, Math.random() < 0.3 && t === GRASS ? 1 : 0]);
    rocc[i] = 1;
    if (typeof invalidateTile === 'function') invalidateTile(x, y);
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
        invalidateTile(x, y);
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
  if (t === 'weingut') return g === HILL ? '' : 'Nur auf Hügeln';
  if (t === 'farm' || t === 'wald' || t === 'schaeferei' || t === 'imkerei') return g === GRASS ? '' : 'Nur auf Wiese';
  if (t === 'jaeger' && !countR(x, y, 3, (j) => ter(j) === FOREST)) return 'Kein Wald in der Nähe';
  if (t === 'ziegelei' && !countR(x, y, 2, isWater)) return 'Kein Wasser (Lehm) in der Nähe';
  if (t === 'fischer' && !countR(x, y, 2, isWater)) return 'Kein Wasser in der Nähe';
  if (t === 'steinbruch' && !countR(x, y, 2, (j) => { const k = ter(j); return k === HILL || k === ORE || k === MOUNT; })) return 'Keine Felsen in der Nähe';
  return '';
}

function yieldOf(t, x, y, sea = season()) {
  const m = SEASONAL[t] ? SEASONAL[t][sea] : 1;
  const freeGrass = () => countR(x, y, 2, (i) => ter(i) === GRASS && !occ[i]);
  let v = 0;
  switch (t) {
    case 'holzfaeller': v = Math.min(3, Math.floor(countR(x, y, 3, (i) => ter(i) === FOREST) / 4)); break;
    case 'steinbruch': {
      const n = countR(x, y, 2, (i) => { const g = ter(i); return g === MOUNT ? 2 : (g === HILL || g === ORE) ? 1 : 0; });
      v = n ? clamp(Math.floor(n / 3), 1, 3) : 0; break;
    }
    case 'fischer': { const n = countR(x, y, 2, isWater); v = n ? clamp(Math.floor(n / 4), 1, 3) : 0; break; }
    case 'jaeger': v = Math.min(2, Math.floor(countR(x, y, 3, (i) => ter(i) === FOREST) / 6)); break;
    case 'farm': v = Math.min(4, Math.floor(freeGrass() / 3)); break;
    case 'schaeferei': { const n = freeGrass(); v = n >= 6 ? 2 : n >= 3 ? 1 : 0; break; }
    case 'imkerei': {
      const flowers = S.b.some((b) => (b.t === 'garten' || b.t === 'blumen') && (b.x - x) ** 2 + (b.y - y) ** 2 <= 9);
      v = freeGrass() >= 4 ? 1 + (flowers ? 1 : 0) : 0; break;
    }
    case 'weingut': v = 2; break;
    case 'mine': v = 2; break;
  }
  return Math.round(v * m);
}

function prodText(t, x, y) {
  const d = B[t];
  if (d.good) {
    const y0 = yieldOf(t, x, y);
    if (SEASONAL[t] && !SEASONAL[t][season()]) { const ys = yieldOf(t, x, y, 1); return ys ? `❄️ ruht im Winter (Sommer: +${ys} ${GOODS[d.good].i} am Tag)` : `<span class="bad">kein Ertrag hier</span>`; }
    return y0 ? `+${y0} ${GOODS[d.good].i} am Tag` : `<span class="bad">kein Ertrag hier</span>`;
  }
  if (d.in) {
    const a = Object.entries(d.in).map(([k, v]) => `${v}${GOODS[k].i}`).join(' + ');
    const b = Object.entries(d.out).map(([k, v]) => `${v}${GOODS[k].i}`).join(' + ');
    return b ? `${a} → ${b} am Tag` : `verbraucht ${a} am Tag`;
  }
  return '';
}

function setTile(i, t) {
  S.mod[i] = t;
  invalidateTile(i % N, (i / N) | 0);
}

function addBuilding(t, x, y) {
  const i = x + y * N;
  if (ter(i) === FOREST) setTile(i, GRASS);
  const b = { t, x, y, on: true, lvl: 0, res: 0, st: '', h: 50 };
  S.b.push(b);
  occ[i] = S.b.length;
  invalidateTile(x, y);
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
  invalidateTile(b.x, b.y);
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
  const sea = season();
  if (sea !== seasonOf(S.day - 1)) {
    log(SEASONS[sea].msg, sea === 3 ? 'bad' : 'info');
    if (sea === 0) log(`📅 Jahr ${yearOf(S.day)} deines Reiches beginnt.`, 'good');
  } else if (sea === 2 && (S.day - 1) % SEASON_DAYS === SEASON_DAYS - 1) log('🍂 Der Winter naht. Lagere Holz, Fisch und Brot ein!', 'info');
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
    if (SEASONAL[t] && !SEASONAL[t][sea]) { b.st = 'winter'; continue; }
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
  // Essen: jede Person isst 0,2 am Tag, verteilt auf alle vorhandenen Speisen
  const need = S.pop * 0.2, eat = Object.fromEntries(FOODS.map((f) => [f, 0]));
  let remain = need;
  for (let pass = 0; pass < FOODS.length && remain > 1e-9; pass++) {
    const avail = FOODS.filter((f) => r[f] - eat[f] > 1e-9);
    if (!avail.length) break;
    const share = remain / avail.length;
    for (const f of avail) { const take = Math.min(share, r[f] - eat[f]); eat[f] += take; remain -= take; }
  }
  for (const f of FOODS) r[f] -= eat[f];
  const foodRatio = need > 0 ? (need - remain) / need : 1;
  const kinds = need > 0 ? FOODS.filter((f) => eat[f] >= need * 0.15).length : 0;
  const variety = [0, 0, 5, 8, 10][kinds];
  // Luxus: Kleidung (Stoff) und Wein
  const lux = (g, per) => { const n = S.pop * per; if (n <= 0) return 0; const take = Math.min(r[g], n); r[g] -= take; return take / n; };
  const luxury = Math.round(lux('stoff', 0.03) * 8 + lux('wein', 0.02) * 7);
  // Heizen im Winter: 0,1 Holz pro Person und Tag
  let warm = 1;
  if (sea === 3 && S.pop > 0) {
    const needW = S.pop * 0.1, take = Math.min(r.holz, needW);
    r.holz -= take; warm = take / needW;
    if (warm < 0.75) log('🥶 Deinen Bewohnern ist kalt! Sie brauchen Holz zum Heizen.', 'bad');
  }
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
        else if (b.t === 'badehaus') serv += 8;
        else if (b.t === 'schule') serv += 6;
      }
    }
    h.why = { food: Math.round(foodRatio * 35), variety, luxury, beauty: Math.min(beauty, 20), serv: Math.min(serv, 30), cold: Math.round((1 - warm) * 25) };
    h.h = clamp(Math.round(20 + h.why.food + h.why.variety + h.why.luxury + h.why.beauty + h.why.serv - h.why.cold), 0, 100);
    const cap = HOUSE[h.lvl].cap;
    if (h.h >= 40 && foodRatio >= 0.75 && h.res < cap) h.res = Math.min(cap, h.res + (h.h >= 70 ? 2 : 1));
    else if ((h.h < 25 || foodRatio < 0.3) && h.res > 0) h.res--;
    tax += h.res * HOUSE[h.lvl].tax * h.h / 100;
    hsum += h.h * Math.max(1, h.res); hn += Math.max(1, h.res);
  }
  r.gold += tax;
  S.tax = tax;
  S.happy = hn ? Math.round(hsum / hn) : 0;
  if (need > 0 && foodRatio < 0.75) log('🍽 Deine Bewohner hungern! Baue Fischer, Jäger oder Bäckereien.', 'bad');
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

// Pixel-Art (Gebäude, Gelände, Figuren) steht in art.js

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
  c.z = clamp(c.z, 0.4, 3.5);
  c.x = clamp(c.x, 0, N * T); c.y = clamp(c.y, 0, N * T);
}

function draw(now, dt) {
  const c = S.cam, sc = c.z * dpr;
  const left = c.x - vw / 2 / c.z, top = c.y - vh / 2 / c.z;
  const X = (wx) => Math.round((wx - left) * sc), Y = (wy) => Math.round((wy - top) * sc);
  const blit = (spr, wx, wy, ww, wh) => { const x0 = X(wx), y0 = Y(wy); ctx.drawImage(spr, x0, y0, X(wx + ww) - x0, Y(wy + wh) - y0); };
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#245a94'; ctx.fillRect(0, 0, cv.width, cv.height);

  // Gelände (neue Kartenstücke nur, solange Zeit für dieses Bild übrig ist)
  chunkBudget = performance.now() + (firstFrame ? 3000 : 12);
  firstFrame = false;
  const nC = N / CH;
  const c0x = clamp(Math.floor(left / CHPX), 0, nC - 1), c1x = clamp(Math.floor((left + vw / c.z) / CHPX), 0, nC - 1);
  const c0y = clamp(Math.floor(top / CHPX), 0, nC - 1), c1y = clamp(Math.floor((top + vh / c.z) / CHPX), 0, nC - 1);
  for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) blit(getChunk(cx, cy), cx * CHPX, cy * CHPX, CHPX, CHPX);
  const tx0 = clamp(Math.floor(left / T) - 1, 0, N - 1), tx1 = clamp(Math.floor((left + vw / c.z) / T) + 1, 0, N - 1);
  const ty0 = clamp(Math.floor(top / T) - 1, 0, N - 1), ty1 = clamp(Math.floor((top + vh / c.z) / T) + 2, 0, N - 1);
  const ts = T * sc, px1 = Math.max(1, Math.round(sc));
  const sea = season();

  // Wellen und Glitzern auf dem Wasser
  if (sea !== 3) {
    const ph = Math.floor(now / 900);
    for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
      if (ter(x + y * N) > SHALLOW) continue;
      const hv = hash(x, y, ph);
      if (hv < 0.12) {
        const wx = x * T + 4 + ((hash(x, y, ph + 1) * 20) | 0), wy = y * T + 6 + ((hash(x, y, ph + 2) * 20) | 0);
        ctx.fillStyle = hv < 0.04 ? '#e8f4fc' : 'rgba(200,230,250,.55)';
        ctx.fillRect(X(wx), Y(wy), X(wx + 5) - X(wx), px1); ctx.fillRect(X(wx + 1), Y(wy - 1), X(wx + 3) - X(wx + 1), px1);
      }
    }
  }

  // Landesgrenzen
  const bw = Math.max(1, Math.round(sc * 2));
  for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
    const i = x + y * N, o = S.own[i];
    if (!o || !S.rev[i]) continue;
    const col = ownerColor(o), sx = X(x * T), sy = Y(y * T), sw = X(x * T + T) - sx, sh = Y(y * T + T) - sy;
    ctx.globalAlpha = 0.07; ctx.fillStyle = col; ctx.fillRect(sx, sy, sw, sh);
    const n = y > 0 && S.own[i - N] === o, s2 = y < N - 1 && S.own[i + N] === o, w = x > 0 && S.own[i - 1] === o, e = x < N - 1 && S.own[i + 1] === o;
    if (n && s2 && w && e) continue;
    ctx.globalAlpha = 0.85;
    const dash = (x0, y0, ww, hh, horiz) => { for (let k = 0; k < 4; k++) if ((k + x + y) % 2 === 0) horiz ? ctx.fillRect(x0 + (k * ww) / 4, y0, ww / 4, hh) : ctx.fillRect(x0, y0 + (k * hh) / 4, ww, hh / 4); };
    ctx.fillStyle = col;
    if (!n) dash(sx, sy, sw, bw, true);
    if (!s2) dash(sx, sy + sh - bw, sw, bw, true);
    if (!w) dash(sx, sy, bw, sh, false);
    if (!e) dash(sx + sw - bw, sy, bw, sh, false);
  }
  ctx.globalAlpha = 1;

  // gültige Bauplätze
  if (mode && valid) {
    ctx.fillStyle = mode.t === 'abriss' ? 'rgba(255,90,70,.28)' : 'rgba(140,255,120,.25)';
    for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
      if (!valid[x + y * N]) continue;
      const sx = X(x * T), sy = Y(y * T);
      ctx.fillRect(sx + 2 * px1, sy + 2 * px1, X(x * T + T) - sx - 4 * px1, Y(y * T + T) - sy - 4 * px1);
    }
  }

  // Straßen liegen flach, alles andere wird von hinten nach vorn sortiert
  const typeAt = (x, y) => (inMap(x, y) && occ[x + y * N] ? S.b[occ[x + y * N] - 1].t : '');
  const maskOf = (b, t) => (typeAt(b.x, b.y - 1) === t ? 1 : 0) | (typeAt(b.x + 1, b.y) === t ? 2 : 0) | (typeAt(b.x, b.y + 1) === t ? 4 : 0) | (typeAt(b.x - 1, b.y) === t ? 8 : 0);
  const items = [];
  for (const b of S.b) {
    if (b.x < tx0 || b.x > tx1 || b.y < ty0 || b.y > ty1) continue;
    if (b.t === 'strasse') { blit(roadSprite(maskOf(b, 'strasse'), sea), b.x * T, b.y * T - OVER, SW, SH); continue; }
    items.push({ y: b.y, b, spr: b.t === 'mauer' ? wallSprite(maskOf(b, 'mauer')) : null });
  }
  // fremde Reiche
  S.realms.forEach((R, k) => {
    const vis = (x, y) => x >= tx0 && x <= tx1 && y >= ty0 && y <= ty1 && S.rev[x + y * N];
    if (vis(R.cx, R.cy)) items.push({ y: R.cy, spr: realmSprite('burg', k, R.color), x: R.cx });
    for (const v of R.villages) if (vis(v[0], v[1])) items.push({ y: v[1], spr: realmSprite('turm', k, R.color), x: v[0] });
    for (const [x, y, f] of R.houses) if (vis(x, y)) items.push({ y, x, spr: f ? spriteFor('farm') : realmSprite('haus', k, R.color) });
  });
  // Dorfbewohner
  if (c.z >= 0.6) for (const w of walkers) {
    const p = walkerPos(w), tx = Math.floor(p.x / T), ty = Math.floor(p.y / T);
    if (tx < tx0 || tx > tx1 || ty < ty0 || ty > ty1 || !S.rev[tx + ty * N]) continue;
    items.push({ z: p.y / T, w, p });
  }
  items.sort((a, b) => (a.z ?? a.y + 1) - (b.z ?? b.y + 1));
  for (const it of items) {
    if (it.w) { drawWalkerFig(it.w, it.p, X, Y, sc); continue; }
    const x = it.b ? it.b.x : it.x, y = it.y;
    let spr = it.spr || spriteFor(it.b.t, it.b.lvl);
    if (sea === 3) spr = snowy(spr);
    blit(spr, x * T, y * T - OVER, SW, SH);
    if (!it.b) continue;
    const b = it.b;
    if (b.t === 'muehle') { // Windmühlenflügel
      const a = b.st === 'ok' ? now / 600 : 0.4;
      ctx.save(); ctx.translate(X(x * T + MILL_HUB[0]), Y(y * T - OVER + MILL_HUB[1]));
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = OUT; ctx.fillRect(-sc, -sc, 18 * sc, 2 * sc);
        ctx.fillRect(4 * sc, -sc, 14 * sc, 6 * sc);
        ctx.fillStyle = '#eadfc6'; ctx.fillRect(5 * sc, 0, 12 * sc, 4 * sc);
        ctx.fillStyle = '#8a5a2a'; ctx.fillRect(0, -0.5 * sc, 17 * sc, sc);
        ctx.fillRect(9 * sc, 0, sc, 4 * sc); ctx.fillRect(13 * sc, 0, sc, 4 * sc);
      }
      ctx.restore();
      ctx.fillStyle = OUT; ctx.fillRect(X(x * T + 15), Y(y * T - OVER + 16), X(x * T + 18) - X(x * T + 15), Y(y * T - OVER + 19) - Y(y * T - OVER + 16));
    }
    // Rauch
    const sm = SMOKE[b.t === 'haus' ? 'haus' + b.lvl : b.t];
    if (sm && (b.t === 'haus' ? b.res > 0 : b.st === 'ok') && Math.random() < dt * 0.0025) {
      particles.push({ x: x * T + sm[0], y: y * T - OVER + sm[1], life: 1, vx: (Math.random() - 0.3) * 0.008 });
    }
    if (b.st === 'noworker' || b.st === 'noinput' || b.st === 'noyield' || b.st === 'paused') {
      const r = Math.round(5 * sc), bx = X(x * T + 26), by = Y(y * T - 12);
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(bx, by, r + px1, 0, 7); ctx.fill();
      ctx.fillStyle = b.st === 'paused' ? '#888' : b.st === 'noworker' ? '#e0503a' : '#e0a03a';
      ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(7 * sc)}px monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(b.st === 'paused' ? 'z' : b.st === 'noworker' ? '!' : '?', bx, by + sc * 0.5);
    }
  }

  // Rauchpartikel
  for (const p of particles) {
    p.life -= dt * 0.0004; p.y -= dt * 0.012; p.x += p.vx * dt;
    const s = 2 + (1 - p.life) * 5;
    ctx.globalAlpha = Math.max(0, p.life) * 0.55; ctx.fillStyle = '#e4e0d8';
    ctx.fillRect(X(p.x - s / 2), Y(p.y - s / 2), Math.round(s * sc), Math.round(s * sc));
  }
  ctx.globalAlpha = 1;
  particles = particles.filter((p) => p.life > 0);
  if (particles.length > 200) particles.splice(0, particles.length - 200);

  // Nebel
  if (fogDirty) updateFog();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(fogCv, X(0), Y(0), Math.round(N * ts), Math.round(N * ts));
  ctx.imageSmoothingEnabled = false;

  drawWeather(now, dt, sea);

  // Auswahl
  if (mode && mode.sel) {
    const { x, y } = mode.sel, ok = !canPlace(mode.t, x, y);
    const spr = mode.t === 'mauer' ? wallSprite(0) : mode.t === 'strasse' ? roadSprite(0, sea) : spriteFor(mode.t, 0);
    if (spr && ok && mode.t !== 'abriss') {
      ctx.globalAlpha = 0.75 + 0.2 * Math.sin(now / 200);
      blit(spr, x * T, y * T - OVER, SW, SH);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = ok ? '#ffffff' : '#ff5a46'; ctx.lineWidth = Math.max(2, sc * 1.5);
    ctx.strokeRect(X(x * T), Y(y * T), ts, ts);
  }
  if (inspect) {
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = Math.max(2, sc * 1.5);
    ctx.strokeRect(X(inspect.x * T), Y(inspect.y * T), ts, ts);
  }
}
let firstFrame = true;

// ---------- Eingabe: ziehen, zoomen, tippen ----------
const ptrs = new Map();
let drag = null, pinch = null, inspect = null;
function screenToWorld(sx, sy) { const c = S.cam; return { x: c.x + (sx - vw / 2) / c.z, y: c.y + (sy - vh / 2) / c.z }; }
function zoomAt(sx, sy, z) {
  const w = screenToWorld(sx, sy);
  S.cam.z = clamp(z, 0.4, 3.5);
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
    if (s) g.drawImage(s, 0, 0); else { g.font = '22px sans-serif'; g.fillText('💥', 4, 34); }
  });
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
    h += `<p><canvas width="32" height="48" data-spr="${b.t}:${b.lvl}" style="float:left;margin:0 10px 4px 0;width:48px;height:72px;image-rendering:pixelated"></canvas>`;
    if (b.t === 'haus') {
      const H = HOUSE[b.lvl];
      h += `Bewohner: <b>${b.res}/${H.cap}</b><br>Zufriedenheit: <b>${b.h}%</b><br>Steuern: ${(b.res * H.tax * b.h / 100).toFixed(1)} 🪙 am Tag</p>`;
      if (b.why) h += `<div class="bars" style="clear:both"><div><span>Grundstimmung</span><span>20</span></div><div><span>Essen</span><span>${b.why.food}/35</span></div>
        <div><span>Abwechslung (Fisch, Brot, Fleisch, Honig)</span><span>${b.why.variety}/10</span></div><div><span>Luxus (Kleidung, Wein)</span><span>${b.why.luxury || 0}/15</span></div>
        <div><span>Schönheit (Gärten, Brunnen, Teiche …)</span><span>${b.why.beauty}/20</span></div>
        <div><span>Kirche, Taverne, Markt, Bad, Schule</span><span>${b.why.serv}/30</span></div>${b.why.cold ? `<div><span>Kälte (Holz zum Heizen fehlt)</span><span class="down">−${b.why.cold}</span></div>` : ''}</div>`;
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
        noyield: '❓ Hier gibt es nichts zu holen', winter: '❄️ Winterruhe', paused: '💤 pausiert', '': '🕐 startet am nächsten Tag' }[b.st] || '';
      if (d.w || d.in) h += `<span class="muted">${st}</span>`;
      h += '</p><div style="clear:both"></div>';
      if (d.w) h += `<button class="btn" data-act="pause">${b.on ? '⏸ Pausieren' : '▶ Fortsetzen'}</button>`;
    }
    if (b.t !== 'burg') h += `<button class="btn danger" data-act="demolish">Abreißen</button>`;
    else h += `<p class="muted" style="clear:both">Dein Reich: ${S.pop} Bewohner, ${S.b.length} Bauwerke, ${S.realms.filter((R) => R.met).length} bekannte Reiche.</p>`;
    return [title, h];
  },
  store() {
    const sea = season();
    let h = `<p>📅 Jahr ${yearOf(S.day)}, ${SEASONS[sea].i} ${SEASONS[sea].n} (noch ${SEASON_DAYS - (S.day - 1) % SEASON_DAYS} Tage)${sea === 3 ? '<br>❄️ Felder ruhen, Fischer fangen die Hälfte, Häuser heizen mit Holz.' : sea === 2 ? '<br>🍂 Erntezeit: Farmen bringen 50 % mehr.' : ''}</p><p>👥 ${S.pop} Bewohner · Wohnraum ${S.cap} · ⚒ ${S.workNeed} Arbeitsplätze<br>😊 Zufriedenheit ${S.happy}% · Steuern ${S.tax.toFixed(1)} 🪙 am Tag</p><table class="store">`;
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
  goto(k) { const R = S.realms[k]; S.cam.x = R.cx * T + T / 2; S.cam.y = R.cy * T + T / 2; closeSheet(); },
  scout(x, y) {
    if (S.res.gold < SCOUT_COST) return;
    S.res.gold -= SCOUT_COST;
    reveal(+x, +y, 7);
    log('🔭 Deine Späher kehren mit neuen Karten zurück.', 'good');
    closeSheet(); updateHud(); saveSoon();
  },
  help() { closeSheet(); showIntro(); },
  home() { const b = S.b.find((q) => q.t === 'burg'); S.cam.x = b.x * T + T / 2; S.cam.y = b.y * T + T / 2; closeSheet(); },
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
  const sea = season();
  $('day').textContent = `${SEASONS[sea].i} Tag ${S.day}`;
  $('day').title = `Jahr ${yearOf(S.day)}, ${SEASONS[sea].n}`;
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
<p>👥 <b>Bewohner</b> essen Fisch, Brot, Fleisch und Honig und arbeiten in deinen Betrieben. Je mehr verschiedene Speisen, desto besser. Kleidung und Wein sind Luxus. Zufriedene Bewohner zahlen Steuern und ziehen in größere Häuser. Gärten, Teiche, Taverne, Badehaus, Schule und Kirche machen sie glücklich.</p>
<p>🍂 <b>Jahreszeiten:</b> Im Herbst ist Erntezeit. Im Winter ruhen die Felder, Seen frieren zu und deine Bewohner heizen mit Holz. Lege Vorräte an!</p>
<p>🚩 <b>Wachtürme</b> vergrößern dein Land. Tippe in den <b>Nebel</b>, um Späher auszusenden.</p>
<p>👑 Irgendwo leben <b>andere Reiche</b>. Mit einem Marktplatz kannst du mit ihnen handeln.</p>`;
function showIntro() {
  $('ov-title').textContent = 'KRONLAND';
  $('ov-text').innerHTML = INTRO;
  $('ov-btn').textContent = 'Los geht\'s';
  $('ov-btn').onclick = () => { $('overlay').classList.add('hidden'); S.intro = false; saveSoon(); };
  $('overlay').classList.remove('hidden');
}

// ---------- Dorfbewohner ----------
// Rein zur Ansicht: Bewohner laufen zur Arbeit, tragen Waren zur Burg oder gehen spazieren.
let walkers = [], spawnT = 0;
const pathSeen = new Int32Array(N * N), pathPrev = new Int32Array(N * N);
let pathGen = 0;
const TUNICS = ['#b5452f', '#3f6fd8', '#5a8a3a', '#a8762a', '#7a4a8a', '#c8b89a', '#4a8a8a'];
const SKIN = ['#f0c090', '#d8a070', '#a87048', '#f4d0b0'];
const GOOD_COL = { fleisch: '#c0504a', honig: '#e8a830', wolle: '#f0ece4', stoff: '#5a7ad0', bier: '#d8a040', wein: '#8a2a4a', ziegel: '#b8583a', holz: '#8a5a2a', bretter: '#d9a860', stein: '#a9a49a', fisch: '#7ab0d0', getreide: '#e8c860', mehl: '#f0ece0',
  brot: '#c88a40', erz: '#b8642a', kohle: '#2a2a2a', eisen: '#7a7f8a', werkzeug: '#5a5a60' };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function walkable(i, a, b) {
  if (i === a || i === b) return true;
  const t = ter(i);
  if (t <= SHALLOW || t === MOUNT) return false;
  if (occ[i]) return S.b[occ[i] - 1].t === 'strasse';
  return !rocc[i];
}
function findPath(sx, sy, tx, ty) {
  const a = sx + sy * N, b = tx + ty * N, R = 22;
  pathGen++;
  const q = [a];
  pathSeen[a] = pathGen; pathPrev[a] = -1;
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    if (i === b) break;
    const x = i % N, y = (i / N) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (!inMap(nx, ny) || Math.abs(nx - sx) > R || Math.abs(ny - sy) > R) continue;
      const j = nx + ny * N;
      if (pathSeen[j] === pathGen || !walkable(j, a, b)) continue;
      if (dx && dy && (!walkable(nx + y * N, a, b) || !walkable(x + ny * N, a, b))) continue; // keine Ecken abschneiden
      pathSeen[j] = pathGen; pathPrev[j] = i; q.push(j);
    }
  }
  if (pathSeen[b] !== pathGen) return null;
  const path = [];
  for (let i = b; i !== -1; i = pathPrev[i]) path.push(i);
  return path.reverse();
}
function nearOf(list, x, y, r) {
  const c = list.filter((b) => (b.x - x) ** 2 + (b.y - y) ** 2 <= r * r && (b.x !== x || b.y !== y));
  return c.length ? pick(c) : null;
}
function addWalker(from, to, o) {
  const path = findPath(from.x, from.y, to.x, to.y);
  if (!path || path.length < 3) return;
  walkers.push({ path, k: 0, f: 0, dist: 0, ox: Math.round((Math.random() - 0.5) * 12), oy: Math.round((Math.random() - 0.5) * 8),
    skin: pick(SKIN), hair: pick(['#3a2a1a', '#5a3a22', '#c8a050', '#2a2a2a', '#8a4a2a']), ...o });
}
function spawnWalkers() {
  const sea = season();
  const want = Math.min(45, Math.round(S.pop * (sea === 3 ? 0.3 : 0.5)));
  for (let tries = 0; tries < 3 && walkers.filter((w) => !w.realm).length < want; tries++) {
    const houses = S.b.filter((b) => b.t === 'haus' && b.res > 0);
    const r = Math.random(), tunic = pick(TUNICS);
    if (r < 0.4 && houses.length) { // zur Arbeit
      const h = pick(houses), w = nearOf(S.b.filter((b) => B[b.t].w && b.st === 'ok'), h.x, h.y, 18);
      if (w) addWalker(h, w, { tunic });
    } else if (r < 0.75) { // Waren ins Lager tragen
      const src = S.b.filter((b) => b.st === 'ok' && (B[b.t].good || (B[b.t].out && Object.keys(B[b.t].out).length)));
      if (src.length) {
        const s = pick(src), g = B[s.t].good || Object.keys(B[s.t].out)[0];
        const dst = nearOf(S.b.filter((b) => b.t === 'burg' || b.t === 'markt'), s.x, s.y, 22);
        if (dst) addWalker(s, dst, { tunic, carry: GOOD_COL[g] });
      }
    } else if (houses.length) { // Spaziergang
      const h = pick(houses);
      const dst = nearOf(S.b.filter((b) => b.t === 'haus' || B[b.t].beauty || ['markt', 'taverne', 'kirche', 'burg'].includes(b.t)), h.x, h.y, 12);
      if (dst) addWalker(h, dst, { tunic });
    }
  }
  // Leute in fremden Reichen (nur wenn sie in der Nähe sichtbar sind)
  S.realms.forEach((R, k) => {
    if (!S.rev[R.cx + R.cy * N] || Math.hypot(R.cx * T - S.cam.x, R.cy * T - S.cam.y) > 45 * T) return;
    if (walkers.filter((w) => w.realm === k + 1).length >= 10 || Math.random() < 0.5) return;
    const spots = [[R.cx, R.cy], ...R.houses];
    const a = pick(spots), b = pick(spots);
    if (a !== b && Math.hypot(a[0] - b[0], a[1] - b[1]) <= 14) addWalker({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, { tunic: R.color, realm: k + 1 });
  });
}
function updateWalkers(gdt) {
  if (gdt <= 0) return;
  spawnT -= gdt;
  if (spawnT <= 0) { spawnT = 250; spawnWalkers(); }
  for (const w of walkers) {
    const i = w.path[w.k], j = w.path[w.k + 1];
    const road = occ[i] && S.b[occ[i] - 1].t === 'strasse';
    const len = (i % N !== j % N) && (((i / N) | 0) !== ((j / N) | 0)) ? 1.41 : 1;
    const step = gdt / 1000 * (road ? 2.2 : 1.3);
    w.f += step / len; w.dist += step;
    while (w.f >= 1 && w.k < w.path.length - 1) { w.f -= 1; w.k++; }
    if (w.k >= w.path.length - 1) w.done = true;
  }
  walkers = walkers.filter((w) => !w.done);
}
function walkerPos(w) {
  const a = w.path[w.k], b = w.path[Math.min(w.k + 1, w.path.length - 1)];
  const ax = a % N, ay = (a / N) | 0, bx = b % N, by = (b / N) | 0;
  // Am Anfang und Ende genau an der Tür, unterwegs leicht versetzt
  const edge = Math.min(1, (w.k + w.f) / 1, (w.path.length - 1 - w.k - w.f) / 1);
  return { x: (ax + (bx - ax) * w.f) * T + T / 2 + w.ox * edge, y: (ay + (by - ay) * w.f) * T + T * 0.72 + w.oy * edge, dir: bx - ax };
}
// ---------- Wetter ----------
let flakes = [];
function drawWeather(now, dt, sea) {
  if (sea !== 3 && sea !== 2) { flakes.length = 0; return; }
  const want = sea === 3 ? 90 : 16;
  if (flakes.length && flakes[0].sea !== sea) flakes.length = 0;
  while (flakes.length < want) flakes.push({ sea, x: Math.random() * vw, y: Math.random() * vh, s: 0.6 + Math.random() * 0.8, p: Math.random() * 6,
    c: sea === 3 ? '#ffffff' : pick(['#d07a2a', '#b84a2a', '#d8b040']) });
  if (flakes.length > want) flakes.length = want;
  const k = dt / 16;
  for (const f of flakes) {
    f.y += (sea === 3 ? 0.7 : 0.9) * f.s * k;
    f.x += (Math.sin(now / 700 + f.p) * 0.5 + (sea === 2 ? 0.6 : 0.15)) * k;
    if (f.y > vh + 4) { f.y = -4; f.x = Math.random() * vw; }
    if (f.x > vw + 4) f.x = -4;
    ctx.globalAlpha = sea === 3 ? 0.85 : 0.95; ctx.fillStyle = f.c;
    const sz = Math.round((sea === 3 ? 2 : 3) * f.s * dpr);
    ctx.fillRect(Math.round(f.x * dpr), Math.round(f.y * dpr), sz, sea === 3 ? sz : Math.max(1, sz - dpr));
  }
  ctx.globalAlpha = 1;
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
  updateWalkers(paused ? 0 : dt * S.speed);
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
