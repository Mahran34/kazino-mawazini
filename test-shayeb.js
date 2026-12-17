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
  const h = {
    players,
    state: { phase: 'lobby', settings: Object.assign(G.defaultSettings(), settings || {}), round: 0, remain: 0, data: {} },
  };
  return h;
}

function check(h, tag) {
  const d = h.state.data;
  if (h.state.phase !== 'table') return;
  const counts = d.counts || {};
  let cards = 0;
  for (const pid in counts) cards += counts[pid];
  const pairs = (d.pairs || []).length;
  const total = cards + pairs * 2;
  if (total !== 49) throw new Error(tag + ': مجموع الورق ' + total + ' مش ٤٩');
  // الشايب مبيبقاش في زوج
  for (const t of d.pairs || []) {
    if (d.shayeb && t.r === d.shayeb.r) throw new Error(tag + ': زوج من رتبة الشايب نزل');
  }
  // الدور لازم يكون لاعب معاه ورق
  if (d.turn && (counts[d.turn] || 0) === 0) throw new Error(tag + ': الدور على لاعب من غير ورق');
}

let rounds = 0, draws = 0, ended = 0, games = 0;
const configs = [
  { n: 4, s: {} },
  { n: 3, s: { rounds: 3 } },
  { n: 6, s: { rounds: 5, shuffle: true } },
  { n: 4, s: { shayeb: 'sQ' } },
  { n: 5, s: { shayeb: 'rand', shuffle: true, secs: 20 } },
  { n: 2, s: {} },
];

for (const cfg of configs) {
  for (let trial = 0; trial < 25; trial++) {
    sent = [];
    const h = makeHost(cfg.n, cfg.s);
    Core.host = h;
    G.onAction(h, { t: 'start', pid: 'p0' }, h.players[0]);
    if (h.state.phase === 'gameend') throw new Error('اللعبة خلصت فورًا مع ' + cfg.n + ' لاعبين');
    let guard = 0;
    while (h.state.phase === 'table') {
      if (++guard > 5000) throw new Error('الجولة معلّقة');
      check(h, 'c' + cfg.n);
      const cur = h.state.data.turn;
      const pl = h.players.find((p) => p.pid === cur);
      G.onAction(h, { t: 'draw', pid: cur }, pl);
      draws++;
    }
    // كل لاعب لازم يكون وصله ورقه مرة على الأقل
    if (!sent.some((m) => m.obj.t === 'hand')) throw new Error('مفيش أوراق اتبعتت للاعبين');
    if (h.state.phase === 'roundend' || h.state.phase === 'gameend') {
      const res = h.state.data.results || [];
      if (res.length !== cfg.n) throw new Error('النتايج ' + res.length + ' مش ' + cfg.n);
      const places = res.map((r) => r.place).join(',');
      if (places !== res.map((_, i) => i + 1).join(',')) throw new Error('الترتيب غلط: ' + places);
      const lastP = res[res.length - 1];
      if (lastP.pts !== 25) throw new Error('الأخير أخد ' + lastP.pts);
      if (res[0].pts !== 300) throw new Error('الأول أخد ' + res[0].pts);
      // اللي معاه الشايب هو الأخير
      if (lastP.cards !== 1) throw new Error('الأخير معاه ' + lastP.cards + ' ورقة');
      rounds++;
      if (h.state.phase === 'roundend') G.onAction(h, { t: 'next', pid: 'p0' }, h.players[0]);
    }
    // كمّل لحد آخر جولة
    let g2 = 0;
    while (h.state.phase !== 'gameend') {
      if (++g2 > 5000) throw new Error('اللعبة معلّقة');
      if (h.state.phase === 'table') {
        const cur = h.state.data.turn;
        G.onAction(h, { t: 'draw', pid: cur }, h.players.find((p) => p.pid === cur));
        draws++;
      } else if (h.state.phase === 'roundend') {
        G.onAction(h, { t: 'next', pid: 'p0' }, h.players[0]);
      } else break;
    }
    if (h.state.phase !== 'gameend') throw new Error('اللعبة مخلصتش');
    if (!h.state.data.winners || !h.state.data.winners.length) throw new Error('مفيش فايز');
    const maxScore = Math.max(...h.players.map((p) => p.score));
    if (h.state.data.winners[0].score !== maxScore) throw new Error('الفايز مش الأعلى');
    if (h.state.round !== (cfg.s.rounds || 5)) throw new Error('عدد الجولات ' + h.state.round);
    ended++;
    games++;
    // إعادة اللعب
    G.onAction(h, { t: 'again', pid: 'p0' }, h.players[0]);
    if (h.state.round !== 1 || h.state.phase !== 'table') throw new Error('إعادة اللعب مش شغالة');
    if (h.players.some((p) => p.score !== 0)) throw new Error('السكور ماتصفّرش');
  }
}

/* لاعب بيقفل الصفحة في نص الجولة */
{
  sent = [];
  const h = makeHost(4, {});
  Core.host = h;
  G.onAction(h, { t: 'start', pid: 'p0' }, h.players[0]);
  const away = h.state.data.turn;
  h.players.find((p) => p.pid === away).connected = false;
  // السحب التلقائي: بنستدعي tick بالميلي ثانية اللي عدت
  const realNow = Date.now;
  Date.now = () => realNow() + 5000;
  let guard = 0;
  while (h.state.phase === 'table') {
    if (++guard > 3000) throw new Error('اللاعب اللي قفل وقّف الجولة');
    const cur = h.state.data.turn;
    const pl = h.players.find((p) => p.pid === cur);
    if (pl.connected === false) {
      G.tick(Object.assign({ players: h.players }, h.state));           // المضيف بيسحب عنه
      if (h.state.data.turn === cur) G.onAction(h, { t: 'draw', pid: cur }, pl);
    } else {
      G.onAction(h, { t: 'draw', pid: cur }, pl);
    }
  }
  Date.now = realNow;
  if (!h.state.data.results) throw new Error('الجولة مخلصتش');
  if (h.state.phase !== 'roundend') throw new Error('مرحلة غلط بعد الجولة: ' + h.state.phase);
}

/* طلب سحب من لاعب مش دوره بيترفض */
{
  sent = [];
  const h = makeHost(3, {});
  Core.host = h;
  G.onAction(h, { t: 'start', pid: 'p0' }, h.players[0]);
  const cur = h.state.data.turn;
  const other = h.players.find((p) => p.pid !== cur);
  const before = JSON.stringify(h.state.data.counts);
  G.onAction(h, { t: 'draw', pid: other.pid }, other);
  if (JSON.stringify(h.state.data.counts) !== before) throw new Error('سحب من لاعب مش دوره اتقبل');
}

console.log('تمام · جولات: ' + rounds + ' · ألعاب كاملة: ' + games + ' · سحبات: ' + draws);
