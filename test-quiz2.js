/* اختبار منطق الحكم في كازينو الألعاب مع ٢ لاعبين (node، من غير متصفح) */
const fs = require('fs'), vm = require('vm');
global.window = { Games: {} };
global.document = {
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => ({ classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, setAttribute() {}, style: {}, addEventListener() {} }),
  addEventListener() {}, body: {}
};
global.navigator = {};
let ticker = null;
global.Core = {
  push() {}, act() {}, stopTicker() {}, setRemain() {},
  startTicker(ms, cb) { ticker = cb; },
  ui: { show() {}, toast() {}, scoresList() {} },
  me: { pid: 'a' }, render() {}
};
vm.runInThisContext(fs.readFileSync(__dirname + '/js/quiz.js', 'utf8'), { filename: 'quiz.js' });
const G = window.Games.quiz;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
function ok(cond, msg) { if (!cond) { fails++; console.log('FAIL  ' + msg); } else console.log('ok    ' + msg); }

function makeRoom(pids) {
  const h = {
    players: pids.map(p => ({ pid: p, name: p.toUpperCase(), score: 0 })),
    state: { phase: 'lobby', host: pids[0], round: 0, remain: 0, settings: { count: 0, answerSecs: 15 }, data: {} }
  };
  G.onAction(h, { t: 'start' }, { pid: pids[0] });
  return h;
}
function cardOf() { return G._t.card(); }

(async () => {
  /* ---------- ١) روم ٢ لاعبين: حكم آلي غلط ---------- */
  let h = makeRoom(['a', 'b']);
  let d = h.state.data;
  await sleep(1000);
  ok(h.state.phase === 'read' && d.shown >= 1, '٢ لاعبين: السؤال بيفتح والكلمة الأولى ظاهرة');
  G.onAction(h, { t: 'buzz' }, { pid: 'b' });
  ok(h.state.phase === 'buzz' && d.buzzBy === 'b', '٢ لاعبين: b دق الجرس');
  G.onAction(h, { t: 'answer', text: 'زززززز' }, { pid: 'b' });
  ok(h.state.phase === 'judged', '٢ لاعبين: الإجابة وصلت ومستنيين الحكم');
  ok(d.autoJudge === 1 && d.corrector === 'a', '٢ لاعبين: حكم آلي + المصحح هو اللي مش بيجاوب (a)');
  G.onAction(h, { t: 'right' }, { pid: 'b' });   /* اللي جاوب يحاول يحكم لنفسه */
  ok(h.state.phase === 'judged' && (h.players[1].score || 0) === 0, '٢ لاعبين: اللي جاوب ميقدرش يحكم لنفسه');
  await sleep(8500);
  ok(h.state.phase === 'read' && h.players[1].score === -1, '٢ لاعبين: الحكم الآلي اتثبت لوحده (غلط −١ والسؤال بيكمل)');

  /* ---------- ٢) روم ٢ لاعبين: تصحيح من اللاعب التاني ---------- */
  h = makeRoom(['a', 'b']);
  d = h.state.data;
  await sleep(1000);
  G.onAction(h, { t: 'buzz' }, { pid: 'b' });
  G.onAction(h, { t: 'answer', text: 'زززززز' }, { pid: 'b' });
  G.onAction(h, { t: 'right' }, { pid: 'a' });   /* a هو المصحح */
  ok(h.state.phase === 'revealed' && h.players[1].score === 1, '٢ لاعبين: اللاعب التاني صحح الحكم (صح +١)');
  ok(d.autoJudge === 0, '٢ لاعبين: الحكم اليدوي بيلغي الحكم الآلي');
  await sleep(8500);
  ok(h.players[1].score === 1 && h.state.phase === 'revealed', '٢ لاعبين: مفيش حكم آلي تاني بعد التصحيح');

  /* ---------- ٣) روم ٢ لاعبين: إجابة صح بتتحكم آلي صح ---------- */
  h = makeRoom(['a', 'b']);
  d = h.state.data;
  await sleep(1000);
  const c3 = cardOf(d);
  ok(!!c3, '٢ لاعبين: عرفنا كارت السؤال من البنك');
  G.onAction(h, { t: 'buzz' }, { pid: 'b' });
  G.onAction(h, { t: 'answer', text: String(c3.a).split('|')[0] }, { pid: 'b' });
  ok(d.autoOk === 1, '٢ لاعبين: اللعبة شايفاها صح');
  await sleep(8500);
  ok(h.players[1].score === 1 && h.state.phase === 'revealed', '٢ لاعبين: الإجابة الصح خدت +١ آلي');

  /* ---------- ٤) روم ٣ لاعبين: التحكيم زي ما هو (يدوي) ---------- */
  h = makeRoom(['a', 'b', 'c']);
  d = h.state.data;
  await sleep(1000);
  G.onAction(h, { t: 'buzz' }, { pid: 'b' });
  G.onAction(h, { t: 'answer', text: 'زززززز' }, { pid: 'b' });
  ok(d.autoJudge === 0 && !d.corrector, '٣ لاعبين: مفيش حكم آلي ولا مصحح');
  await sleep(9000);
  ok(h.state.phase === 'judged', '٣ لاعبين: الحكم مستني صاحب الغرفة (مفيش حكم آلي)');
  G.onAction(h, { t: 'right' }, { pid: 'c' });   /* لاعب عادي مش صاحب الغرفة */
  ok(h.state.phase === 'judged', '٣ لاعبين: لاعب عادي ميقدرش يحكم');
  G.onAction(h, { t: 'right' }, { pid: 'a' });
  ok(h.state.phase === 'revealed' && h.players[1].score === 1, '٣ لاعبين: صاحب الغرفة حكم صح +١');

  /* ---------- ٥) أقل عدد لاعبين ---------- */
  ok(G.minPlayers === 2, 'أقل عدد لاعبين بقى ٢');

  console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
