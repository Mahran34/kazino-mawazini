/* اختبار منطق الشايب في نود: بنشغّل الجولات كلها من غير متصفح */
const fs = require('fs');

global.window = {};
global.document = { querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, classList: { toggle() {}, add() {}, contains() { return false; } }, appendChild() {}, setAttribute() {} }) };
let sent = [];
global.Core = {
  me: { pid: 'p0', name: 'مهران' },
  host: null,
  isHost: () => true,
  push: () => {},
  sendPrivate: (pid, obj) => { sent.push({ pid, obj }); },
  startTicker: (ms, cb) => { Core._cb = cb; Core._ms = ms; },
  stopTicker: () => { Core._cb = null; },
  setRemain: () => {},
  ui: { toast: () => {}, arNum: (n) => String(n), fmt: (n) => String(n), show: () => {}, playerRow: () => null, scoresList: () => {} },
};

const src = fs.readFileSync('/tmp/kzm/js/shayeb.js', 'utf8');
eval(src);
const G = window.Games.shayeb;

function makeHost(n, settings) {
  const players = [];
  for (let i = 0; i < n; i++) players.push({ pid: 'p' + i, name: 'لاعب' + i, connected: true, ready: false, score: 0 });
  return { players, state: { phase: 'lobby', settings: Object.assign(G.defaultSettings(), settings || {}), round: 0, remain: 0, data: {} } };
}

function check(h, tag) {
  const d = h.state.data;
  let cards = 0;
  const counts = d.counts || {};
  for (const pid in counts) cards += counts[pid];
  const total = cards + (d.pairs || []).length * 2;
  if (total !== 49) throw new Error(tag + ': مجموع الورق ' + total + ' مش ٤٩');
  for (const t of d.pairs || []) {
    if (d.shayeb && t.r === d.shayeb.r) throw new Error(tag + ': زوج من رتبة الشايب نزل');
  }
  if (h.state.phase === 'table' && d.turn && (counts[d.turn] || 0) === 0) throw new Error(tag + ': الدور على لاعب من غير ورق');
}

function layAll(h) {
  // كل لاعب ينزّل أزواجه بنفسه
  let guard = 0;
  while (h.state.phase === 'pairs') {
    if (++guard > 200) throw new Error('مرحلة الأزواج معلقة');
    check(h, 'pairs');
    let acted = false;
    for (const p of h.players) {
      const before = JSON.stringify(h.state.data.pairs.length);
      G.onAction(h, { t: 'lay', pid: p.pid }, p);
      if (h.state.phase !== 'pairs') break;
      if (JSON.stringify(h.state.data.pairs.length) !== before) acted = true;
    }
    if (!acted) { G.onAction(h, { t: 'go', pid: 'p0' }, h.players[0]); break; }
  }
  if (h.state.phase === 'pairs') G.onAction(h, { t: 'go', pid: 'p0' }, h.players[0]);
  if (h.state.phase !== 'table' && h.state.phase !== 'roundend' && h.state.phase !== 'gameend') throw new Error('مرحلة الأزواج مخلصتش: ' + h.state.phase);
}

let rounds = 0, draws = 0, games = 0;
const configs = [
  { n: 4, s: {} }, { n: 3, s: { rounds: 3 } }, { n: 6, s: { rounds: 5, shuffle: true } },
  { n: 4, s: { shayeb: 'sQ' } }, { n: 5, s: { shayeb: 'rand', shuffle: true, secs: 20 } }, { n: 2, s: {} },
];

for (const cfg of configs) {
  for (let trial = 0; trial < 25; trial++) {
    sent = [];
    const h = makeHost(cfg.n, cfg.s);
    Core.host = h;
    G.onAction(h, { t: 'start', pid: 'p0' }, h.players[0]);
    if (h.state.phase !== 'pairs') throw new Error('المرحلة ١ مش بدأت: ' + h.state.phase);
    check(h, 'start');
    layAll(h);
    let guard = 0;
    while (h.state.phase === 'table') {
      if (++guard > 6000) throw new Error('الجولة معلقة');
      check(h, 'table');
      const d = h.state.data;
      if (d.lay) { G.onAction(h, { t: 'lay', pid: d.lay.by }, h.players.find((p) => p.pid === d.lay.by)); continue; }
      const cur = d.turn;
      G.onAction(h, { t: 'draw', pid: cur }, h.players.find((p) => p.pid === cur));
      draws++;
    }
    if (h.state.phase !== 'roundend' && h.state.phase !== 'gameend') throw new Error('مرحلة غلط: ' + h.state.phase);
    const res = h.state.data.results || [];
    if (res.length !== cfg.n) throw new Error('النتايج ' + res.length + ' مش ' + cfg.n);
    if (res.map((r) => r.place).join(',') !== res.map((_, i) => i + 1).join(',')) throw new Error('الترتيب غلط');
    if (res[res.length - 1].pts !== 25) throw new Error('الأخير أخد ' + res[res.length - 1].pts);
    if (res[0].pts !== 300) throw new Error('الأول أخد ' + res[0].pts);
    if (res[res.length - 1].cards !== 1) throw new Error('الأخير معاه ' + res[res.length - 1].cards + ' ورقة');
    rounds++;
    let g2 = 0;
    while (h.state.phase !== 'gameend') {
      if (++g2 > 20000) throw new Error('اللعبة معلقة');
      if (h.state.phase === 'roundend') G.onAction(h, { t: 'next', pid: 'p0' }, h.players[0]);
      else if (h.state.phase === 'pairs') layAll(h);
      else if (h.state.phase === 'table') {
        const d = h.state.data;
        if (d.lay) G.onAction(h, { t: 'lay', pid: d.lay.by }, h.players.find((p) => p.pid === d.lay.by));
        else G.onAction(h, { t: 'draw', pid: d.turn }, h.players.find((p) => p.pid === d.turn));
        draws++;
      } else throw new Error('مرحلة مش معروفة: ' + h.state.phase);
    }
    const maxScore = Math.max(...h.players.map((p) => p.score));
    if (!h.state.data.winners || h.state.data.winners[0].score !== maxScore) throw new Error('الفايز مش الأعلى');
    if (h.state.round !== (cfg.s.rounds || 5)) throw new Error('عدد الجولات ' + h.state.round);
    games++;
    G.onAction(h, { t: 'again', pid: 'p0' }, h.players[0]);
    if (h.state.round !== 1 || h.state.phase !== 'pairs') throw new Error('إعادة اللعب مش شغالة: ' + h.state.phase);
    if (h.players.some((p) => p.score !== 0)) throw new Error('السكور ماتصفّرش');
  }
}

/* التايمرات: نهاية مرحلة الأزواج وبعدها السحب التلقائي */
{
  sent = [];
  const h = makeHost(3, {});
  Core.host = h;
  G.onAction(h, { t: 'start', pid: 'p0' }, h.players[0]);
  const t0 = Core._cb;
  if (!t0) throw new Error('مفيش تايمر لمرحلة الأزواج');
  t0();                                     // خلصت الـ٦٠ ثانية
  if (h.state.phase !== 'table') throw new Error('مرحلة الأزواج مخلصتش بالتوقيت');
  const pid = h.state.data.turn;
  const t1 = Core._cb;
  if (!t1) throw new Error('مفيش تايمر سحب');
  t1();                                     // ١٠ ثواني عدت → سحب تلقائي
  if (h.state.data.turn === pid && !h.state.data.lay) throw new Error('السحب التلقائي مشتغلش');
}

/* الهوست بس اللي ينقل بدري */
{
  sent = [];
  const h = makeHost(3, {});
  Core.host = h;
  G.onAction(h, { t: 'start', pid: 'p0' }, h.players[0]);
  const p2 = h.players[2];
  G.onAction(h, { t: 'go', pid: p2.pid }, p2);
  if (h.state.phase !== 'pairs') throw new Error('لاعب عادي قدر ينقل المرحلة');
}

console.log('تمام · جولات: ' + rounds + ' · ألعاب كاملة: ' + games + ' · سحبات: ' + draws);
