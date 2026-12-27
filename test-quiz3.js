/* اختبار الحكم الآلي + تصحيح السكور في كازينو الألعاب (node، من غير متصفح) */
const fs = require('fs'), vm = require('vm');
global.window = { Games: {} };
global.document = {
  querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, setAttribute() {}, style: {}, addEventListener() {} }),
  addEventListener() {}, body: {}
};
global.navigator = {};
global.Core = {
  push() {}, act() {}, stopTicker() {}, setRemain() {}, startTicker() {},
  ui: { show() {}, toast() {}, scoresList() {} },
  me: { pid: 'a' }, render() {}
};
vm.runInThisContext(fs.readFileSync(__dirname + '/js/quiz.js', 'utf8'), { filename: 'quiz.js' });
const G = window.Games.quiz;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL  ' + m); } else console.log('ok    ' + m); }

function makeRoom(pids) {
  const h = {
    players: pids.map(p => ({ pid: p, name: p.toUpperCase(), score: 0 })),
    state: { phase: 'lobby', host: pids[0], round: 0, remain: 0, settings: { count: 0, answerSecs: 15 }, data: {} }
  };
  G.onAction(h, { t: 'start' }, { pid: pids[0] });
  return h;
}
const card = () => G._t.card();
const ansOf = c => String(c.a).split('|')[0];
const scoreOf = (h, pid) => (h.players.find(p => p.pid === pid).score || 0);
const lastLog = h => { const l = h.state.data.log || []; return l.length ? l[l.length - 1] : ''; };
async function ready(h, pid) {   /* استنى الكلمة الأولى تظهر وبعدين دق الجرس */
  await sleep(900);
  G.onAction(h, { t: 'buzz' }, { pid });
}

(async () => {
  /* ---------- ١) ٣ لاعبين: حكم آلي فوري صح ---------- */
  let h = makeRoom(['a', 'b', 'c']);
  await ready(h, 'b');
  ok(h.state.phase === 'buzz', 'b دق الجرس');
  G.onAction(h, { t: 'answer', text: ansOf(card()) }, { pid: 'b' });
  ok(h.state.phase === 'revealed', 'إجابة صح: النتيجة طلعت فورًا (مفيش استنى هوست)');
  ok(scoreOf(h, 'b') === 1, 'النقطة اتحسبت على طول +١');
  ok(lastLog(h).indexOf('حكم آلي') >= 0, 'اللوج بيقول إنه حكم آلي');
  ok(!!h.state.data.last && h.state.data.last.ok === 1, 'الحكم محفوظ عشان التصحيح');

  /* صاحب الغرفة يصحح: كانت غلط */
  G.onAction(h, { t: 'fix', ok: 0 }, { pid: 'a' });
  ok(scoreOf(h, 'b') === -1, 'التصحيح ظبط السكور: من +١ لـ −١ (مش زوّد فوقها)');
  ok(lastLog(h).indexOf('صحح الحكم') >= 0, 'التصحيح باين في اللوج للكل');
  ok(h.state.data.last.fixed === 1, 'الحكم اتسجل إنه اتصحح');

  /* لاعب عادي ميقدرش يصحح */
  G.onAction(h, { t: 'fix', ok: 1 }, { pid: 'c' });
  ok(scoreOf(h, 'b') === -1, 'لاعب عادي ميقدرش يصحح السكور');

  /* ---------- ٢) ٣ لاعبين: حكم آلي غلط ثم تصحيح لصح ---------- */
  h = makeRoom(['a', 'b', 'c']);
  await ready(h, 'b');
  G.onAction(h, { t: 'answer', text: 'زززززز' }, { pid: 'b' });
  ok(h.state.phase === 'read' && scoreOf(h, 'b') === -1, 'إجابة غلط: −١ فورًا والسؤال بيكمل');
  G.onAction(h, { t: 'fix', ok: 1 }, { pid: 'a' });
  ok(scoreOf(h, 'b') === 1, 'التصحيح لصح: من −١ لـ +١');
  ok(h.state.phase === 'revealed', 'السؤال اتقفل بالإجابة الصح بعد التصحيح');
  ok((h.state.data.locked || []).indexOf('b') < 0, 'اللاعب اتشال من قايمة المقفولين بعد التصحيح');

  /* ---------- ٣) من غير تصحيح: اللعب بيكمل ---------- */
  h = makeRoom(['a', 'b', 'c']);
  await ready(h, 'b');
  G.onAction(h, { t: 'answer', text: 'زززززز' }, { pid: 'b' });
  ok(h.state.phase === 'read', 'السؤال فضل مفتوح من غير ما حد يصحح');
  await sleep(900);
  G.onAction(h, { t: 'buzz' }, { pid: 'c' });
  ok(h.state.phase === 'buzz' && h.state.data.buzzBy === 'c', 'لاعب تاني قدر يدق الجرس عادي بعد الحكم الآلي');

  /* ---------- ٤) روم ٢ لاعبين: اللاعب التاني كمان بيصحح ---------- */
  h = makeRoom(['a', 'b']);
  await ready(h, 'b');
  G.onAction(h, { t: 'answer', text: 'زززززز' }, { pid: 'b' });
  ok(h.state.data.corrector === 'a', 'روم ٢: اللاعب التاني (a) هو المصحح');
  ok(scoreOf(h, 'b') === -1, 'روم ٢: الحكم الآلي حسب −١ فورًا');
  G.onAction(h, { t: 'fix', ok: 1 }, { pid: 'a' });
  ok(scoreOf(h, 'b') === 1 && h.state.phase === 'revealed', 'روم ٢: اللاعب التاني صحح السكور لـ +١');

  /* ---------- ٥) مهلة الإجابة لسه −١ ---------- */
  h = makeRoom(['a', 'b', 'c']);
  await ready(h, 'b');
  ok(h.state.phase === 'buzz', 'دق الجرس ومستني إجابة');
  ok(G.minPlayers === 2, 'أقل عدد لاعبين لسه ٢');

  console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
