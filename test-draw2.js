/* اختبار منطق لعبة الرسم مع ٢ لاعبين (node، من غير متصفح) */
const fs = require('fs'), vm = require('vm');
global.window = { Games: {} };
global.document = {
  querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, setAttribute() {}, style: {}, addEventListener() {} }),
  addEventListener() {}, body: {}
};
global.navigator = {};
const priv = [], evs = [];
let ticker = null;
global.Core = {
  push() {}, act() {}, stopTicker() {}, setRemain() {},
  startTicker(ms, cb) { ticker = cb; },
  sendPrivate(pid, msg) { priv.push({ pid, msg }); },
  event(m) { evs.push(m); },
  ui: { show() {}, toast() {}, scoresList() {}, fmt: n => String(n) },
  me: { pid: 'a' }, render() {}, _options: null
};
vm.runInThisContext(fs.readFileSync(__dirname + '/js/draw.js', 'utf8'), { filename: 'draw.js' });
const G = window.Games.draw;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL  ' + m); } else console.log('ok    ' + m); }
function wordFor(pid) {
  const m = priv.filter(x => x.pid === pid && x.msg.t === 'word');
  return m.length ? m[m.length - 1].msg.word : null;
}
function makeRoom(rounds) {
  const h = {
    players: [{ pid: 'a', name: 'سيد', score: 0 }, { pid: 'b', name: 'كريم', score: 0 }],
    state: { phase: 'lobby', host: 'a', round: 0, remain: 0, settings: { rounds: rounds || 1, seconds: 80 }, data: {} }
  };
  G.onAction(h, { t: 'start' }, { pid: 'a' });
  return h;
}

(async () => {
  /* ---------- ١) لعبة كاملة ٢ لاعبين ---------- */
  let h = makeRoom(1);
  let d = h.state.data;
  ok(G.minPlayers === 2, 'أقل عدد لاعبين بقى ٢');
  ok(h.state.phase === 'pick', 'اللعبة بدأت بـ٢ لاعبين ووصلت لاختيار الكلمة');
  ok(d.total === 2, 'عدد الأدوار = ٢ لاعب × ١ لفّة = ٢');
  let drawer = d.drawerPid, guesser = drawer === 'a' ? 'b' : 'a';
  const opts = priv.filter(x => x.pid === drawer && x.msg.t === 'options')[0];
  ok(!!opts && opts.msg.options.length === 3, 'الرسام عنده ٣ كلمات يختار منهم');

  G.onAction(h, { t: 'pick', idx: 1 }, { pid: drawer });
  ok(h.state.phase === 'draw', 'الرسام اختار والرسم بدأ');
  const word = wordFor(drawer);
  ok(!!word && word === opts.msg.options[1], 'الرسام استلم الكلمة اللي اختارها');

  G.onAction(h, { t: 'chat', text: 'حاجة غلط خالص' }, h.players.find(x => x.pid === guesser));
  ok(h.state.phase === 'draw' && (h.players.find(p => p.pid === guesser).score || 0) === 0, 'التخمين الغلط مش بيوقف الدور ولا بيدي نقط');

  G.onAction(h, { t: 'chat', text: word }, h.players.find(x => x.pid === guesser));
  const gs = h.players.find(p => p.pid === guesser).score;
  const ds = h.players.find(p => p.pid === drawer).score;
  ok(gs === 10, 'اللي خمّن صح خد +10 (أول واحد)');
  ok(ds === 5, 'الرسام خد +5 على التخمين الصح');
  ok(h.state.phase === 'turnend', 'الدور خلص لما اللي بيخمّن خمّن صح');

  G.onAction(h, { t: 'next' }, { pid: 'a' });
  ok(h.state.phase === 'pick' && h.state.data.drawerPid === guesser, 'الدور اتبدل: اللي كان بيخمّن بقى هو الرسام');

  /* الدور التاني */
  let drawer2 = h.state.data.drawerPid, guesser2 = drawer2 === 'a' ? 'b' : 'a';
  G.onAction(h, { t: 'pick', idx: 0 }, { pid: drawer2 });
  const w2 = wordFor(drawer2);
  G.onAction(h, { t: 'chat', text: w2 }, h.players.find(x => x.pid === guesser2));
  ok(h.state.phase === 'turnend', 'الدور التاني خلص كمان');
  G.onAction(h, { t: 'next' }, { pid: 'a' });
  ok(h.state.phase === 'gameend', 'بعد آخر دور اللعبة خلصت');
  ok(h.players.find(p => p.pid === 'a').score + h.players.find(p => p.pid === 'b').score === 30, 'مجموع النقط ٣٠ (١٠+٥ + ١٠+٥)');

  /* ---------- ٢) الرسام مش بيختار: اللعبة تختار لوحدها ---------- */
  h = makeRoom(1);
  d = h.state.data;
  ok(h.state.phase === 'pick', 'روم جديد مستني اختيار الكلمة');
  await sleep(21000);
  ok(h.state.phase === 'draw', 'بعد ٢٠ ثانية اللعبة اختارت الكلمة لوحدها');
  const w3 = wordFor(d.drawerPid);
  ok(!!w3, 'الرسام استلم الكلمة اللي اللعبة اختارتها');

  /* ---------- ٣) ٣ لاعبين زي الأول ---------- */
  h = {
    players: [{ pid: 'a', name: 'A', score: 0 }, { pid: 'b', name: 'B', score: 0 }, { pid: 'c', name: 'C', score: 0 }],
    state: { phase: 'lobby', host: 'a', round: 0, remain: 0, settings: { rounds: 1, seconds: 80 }, data: {} }
  };
  G.onAction(h, { t: 'start' }, { pid: 'a' });
  ok(h.state.data.total === 3, '٣ لاعبين: ٣ أدوار زي الأول');
  ok(h.state.phase === 'pick', '٣ لاعبين: اللعبة بدأت');

  console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
