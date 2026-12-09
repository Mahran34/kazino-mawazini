/* لعبة اتوبيس: حرف + اسم/حيوان/نبات/جماد/بلاد */
window.Games = window.Games || {};
window.Games.bus = (function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var CATS = [
    { k: 'name', label: 'اسم' },
    { k: 'animal', label: 'حيوان' },
    { k: 'plant', label: 'نبات' },
    { k: 'object', label: 'جماد' },
    { k: 'place', label: 'بلاد' }
  ];
  var LETTERS = ['ب', 'ت', 'ج', 'ح', 'خ', 'د', 'ر', 'ز', 'س', 'ش', 'ص', 'ط', 'ع', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'];

  var secret = { answers: {}, submitted: {}, at: {}, used: [] };
  var myTurn = 0, myDone = false, bound = false;

  function norm(s) {
    return String(s || '')
      .replace(/[\u064B-\u0652\u0640\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function bare(s) { return norm(s).replace(/^ال/, ''); }
  function letterOk(val, letter) {
    var v = bare(val);
    return !!v && v.charAt(0) === norm(letter).charAt(0);
  }
  function pickLetter(used) {
    var pool = LETTERS.filter(function (l) { return used.indexOf(l) < 0; });
    if (!pool.length) { used.length = 0; pool = LETTERS.slice(); }
    var l = pool[Math.floor(Math.random() * pool.length)];
    used.push(l);
    return l;
  }

  /* ---------- إعدادات ---------- */
  function defaultSettings() { return { rounds: 3, seconds: 75 }; }
  function settingsHTML() {
    return '' +
      '<div class="field">' +
        '<div class="field-label">عدد الجولات</div>' +
        '<div class="stepper"><button class="rnd" data-step="rounds" data-dir="-1">−</button><output id="out-brounds">3</output><button class="rnd" data-step="rounds" data-dir="1">+</button></div>' +
      '</div>' +
      '<div class="field">' +
        '<div class="field-label">وقت الجولة</div>' +
        '<div class="stepper"><button class="rnd" data-step="seconds" data-dir="-1">−</button><output id="out-bseconds">75</output><button class="rnd" data-step="seconds" data-dir="1">+</button></div>' +
      '</div>';
  }
  function bindSettings(root, onChange, get) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-step]'), function (b) {
      b.addEventListener('click', function () {
        var s = Object.assign({}, get());
        var kind = b.getAttribute('data-step');
        var dir = parseInt(b.getAttribute('data-dir'), 10);
        if (kind === 'rounds') s.rounds = Math.max(1, Math.min(6, s.rounds + dir));
        else s.seconds = Math.max(30, Math.min(150, s.seconds + dir * 15));
        onChange(s);
      });
    });
  }
  function syncSettings(root, s) {
    $('#out-brounds', root).textContent = s.rounds;
    $('#out-bseconds', root).textContent = s.seconds;
  }
  function settingsSummary(s) { return s.rounds + ' جولة · ' + s.seconds + ' ثانية للجولة'; }

  /* ---------- منطق المضيف ---------- */
  function startGame(h) {
    h.state.round = 0;
    h.state.data = { turn: 0, total: h.state.settings.rounds, letter: null, result: null, done: 0, count: 0 };
    h.players.forEach(function (p) { p.score = 0; });
    secret.used = [];
    nextRound(h);
  }

  function nextRound(h) {
    var d = h.state.data;
    if (d.turn >= d.total) { endGame(h); return; }
    d.turn++;
    d.letter = pickLetter(secret.used);
    d.result = null;
    d.done = 0;
    d.count = h.players.filter(function (p) { return p.connected !== false; }).length;
    secret.answers = {};
    secret.submitted = {};
    secret.at = {};
    h.state.round = d.turn;
    h.state.phase = 'fill';
    Core.stopTicker();
    Core.setRemain(h.state.settings.seconds * 1000);
    Core.push();
    Core.startTicker(h.state.settings.seconds * 1000, function () { endRound(h, 'time'); });
  }

  function endRound(h, reason) {
    Core.stopTicker();
    var d = h.state.data;
    var players = h.players.filter(function (p) { return p.connected !== false; });
    var res = {};
    CATS.forEach(function (c) {
      var groups = {};
      players.forEach(function (p) {
        var v = String(((secret.answers[p.pid] || {})[c.k]) || '').trim();
        if (!v || !letterOk(v, d.letter)) return;
        var n = bare(v);
        groups[n] = groups[n] || [];
        groups[n].push(p.pid);
      });
      players.forEach(function (p) {
        var v = String(((secret.answers[p.pid] || {})[c.k]) || '').trim();
        var ok = !!v && letterOk(v, d.letter);
        var shared = ok ? (groups[bare(v)] || []).length : 0;
        var pts = !ok ? 0 : (shared > 1 ? 5 : 10);
        res[p.pid] = res[p.pid] || { cats: {}, total: 0 };
        res[p.pid].cats[c.k] = { v: v, pts: pts, ok: ok };
        res[p.pid].total += pts;
      });
    });
    var fastest = null, best = Infinity;
    players.forEach(function (p) {
      if (secret.submitted[p.pid] && secret.at[p.pid] < best) { best = secret.at[p.pid]; fastest = p.pid; }
    });
    if (fastest && res[fastest]) { res[fastest].total += 5; res[fastest].bonus = 5; }
    players.forEach(function (p) {
      if (res[p.pid]) p.score = (p.score || 0) + res[p.pid].total;
    });
    d.result = { letter: d.letter, res: res, fastest: fastest, reason: reason };
    h.state.phase = 'reveal';
    Core.push();
  }

  function endGame(h) {
    Core.stopTicker();
    h.state.phase = 'gameend';
    h.state.data.result = null;
    Core.push();
  }

  function onAction(h, msg, p) {
    var d = h.state.data;
    if (msg.t === 'start' && h.state.phase === 'lobby') { startGame(h); return; }
    if (msg.t === 'next' && h.state.phase === 'reveal') { nextRound(h); return; }
    if (msg.t === 'again' && h.state.phase === 'gameend') { startGame(h); return; }
    if (msg.t !== 'answers' || h.state.phase !== 'fill') return;
    if (secret.submitted[p.pid]) return;
    var a = msg.a || {};
    var clean = {};
    CATS.forEach(function (c) { clean[c.k] = String(a[c.k] || '').slice(0, 24).trim(); });
    secret.answers[p.pid] = clean;
    secret.submitted[p.pid] = true;
    secret.at[p.pid] = Date.now();
    d.done = Object.keys(secret.submitted).length;
    var players = h.players.filter(function (x) { return x.connected !== false; });
    var allDone = players.every(function (x) { return secret.submitted[x.pid]; });
    if (allDone) { endRound(h, 'all'); return; }
    Core.push();
  }

  /* ---------- الرسم ---------- */
  var formBound = false;
  function bindForm() {
    if (formBound) return;
    formBound = true;
    var f = $('#bus-form');
    if (!f) return;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (myDone) return;
      var a = {};
      Array.prototype.forEach.call(f.querySelectorAll('input'), function (inp) {
        a[inp.getAttribute('data-cat')] = inp.value;
      });
      myDone = true;
      Core.act({ t: 'answers', a: a });
    });
  }

  function bindNext() {
    if (bound) return;
    bound = true;
    var b = $('#btn-bus-next');
    if (b) b.addEventListener('click', function () { Core.act({ t: 'next' }); });
  }

  function renderFill(state, d, ctx) {
    Core.ui.show('s-bus');
    bindNext();
    bindForm();
    if (myTurn !== d.turn) { myTurn = d.turn; myDone = false; }
    $('#bus-letter').textContent = d.letter || '—';
    $('#bus-turn').textContent = 'جولة ' + (d.turn || 0) + ' من ' + (d.total || 0);
    var t = $('#bus-timer');
    t.textContent = Core.ui.fmt(state.remain || 0);
    t.classList.toggle('urgent', (state.remain || 0) <= 15000);

    var form = $('#bus-form');
    Array.prototype.forEach.call(form.querySelectorAll('input'), function (inp) {
      inp.disabled = myDone;
    });
    $('#bus-send').disabled = myDone;
    $('#bus-send').textContent = myDone ? 'تم' : 'خلصت';
    $('#bus-wait').hidden = !myDone;
    $('#bus-wait').textContent = myDone
      ? 'استلمنا إجاباتك · مستنيين الباقي (' + (d.done || 0) + ' من ' + (d.count || 0) + ')'
      : '';
    if (!myDone) {
      var first = form.querySelector('input');
      if (first && document.activeElement !== first && !form.dataset.focused) { form.dataset.focused = '1'; try { first.focus(); } catch (e) {} }
    }
  }

  function renderReveal(state, d, isHost) {
    Core.ui.show('s-busend');
    bindNext();
    var r = d.result || { res: {} };
    $('#bus-end-title').textContent = 'حرف ' + (r.letter || '—');
    var fastName = '';
    (state.players || []).forEach(function (p) { if (p.pid === r.fastest) fastName = p.name; });
    $('#bus-end-sub').textContent = r.reason === 'all' ? 'الكل خلّص بسرعة' : 'خلص الوقت'
      + (fastName ? ' · أسرع واحد: ' + fastName + ' +٥' : '');
    if (r.reason === 'all' && fastName) $('#bus-end-sub').textContent = 'أسرع واحد: ' + fastName + ' +٥';

    var box = $('#bus-reveal');
    box.innerHTML = '';
    var order = (state.players || []).slice().sort(function (a, b) {
      var ra = (r.res[a.pid] || {}).total || 0, rb = (r.res[b.pid] || {}).total || 0;
      return rb - ra;
    });
    order.forEach(function (p) {
      var rr = r.res[p.pid] || { cats: {}, total: 0 };
      var card = document.createElement('div');
      card.className = 'bus-card' + (p.pid === Core.me.pid ? ' me' : '');
      var head = document.createElement('div');
      head.className = 'bus-card-h';
      var nm = document.createElement('b');
      nm.textContent = p.name + (p.pid === Core.me.pid ? ' (إنت)' : '') + (p.pid === r.fastest ? ' ⚡' : '');
      var tot = document.createElement('span');
      tot.className = 'bus-tot';
      tot.textContent = '+' + (rr.total || 0);
      head.appendChild(nm); head.appendChild(tot);
      card.appendChild(head);
      var ul = document.createElement('ul');
      CATS.forEach(function (c) {
        var cell = rr.cats[c.k] || { v: '', pts: 0, ok: false };
        var li = document.createElement('li');
        li.className = cell.ok ? (cell.pts === 10 ? 'ok' : 'half') : 'no';
        var k = document.createElement('span'); k.className = 'k'; k.textContent = c.label;
        var v = document.createElement('span'); v.className = 'v'; v.textContent = cell.v || '—';
        var pts = document.createElement('span'); pts.className = 'p'; pts.textContent = cell.pts ? '+' + cell.pts : '';
        li.appendChild(k); li.appendChild(v); li.appendChild(pts);
        ul.appendChild(li);
      });
      card.appendChild(ul);
      box.appendChild(card);
    });
    Core.ui.scoresList($('#bus-end-scores'), state.players);
    $('#btn-bus-next').hidden = !isHost;
    $('#btn-bus-next').textContent = (d.turn >= d.total) ? 'النتيجة النهائية' : 'الجولة اللي بعدها';
    $('#bus-end-wait').hidden = isHost;
  }

  function renderGameEnd(state, isHost) {
    Core.ui.show('s-gameend');
    var sorted = state.players.slice().sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
    var top = sorted[0];
    var tie = sorted.filter(function (p) { return (p.score || 0) === (top ? top.score || 0 : 0); });
    $('#end-title').textContent = !top ? 'خلصت اللعبة' : (tie.length > 1 ? 'تعادل!' : 'كسب ' + top.name);
    $('#end-sub').textContent = top ? (top.score || 0) + ' نقطة' : '';
    Core.ui.scoresList($('#end-scores'), state.players, top ? top.pid : null);
    $('#btn-end-again').hidden = !isHost;
    $('#end-wait').hidden = isHost;
  }

  function render(state, ctx) {
    var d = state.data || {};
    if (state.phase === 'fill') { renderFill(state, d, ctx); return; }
    if (state.phase === 'reveal') { renderReveal(state, d, ctx.isHost); return; }
    if (state.phase === 'gameend') { renderGameEnd(state, ctx.isHost); return; }
  }

  function tick(state) {
    if (!state || state.phase !== 'fill') return;
    var t = $('#bus-timer');
    if (t) {
      t.textContent = Core.ui.fmt(state.remain || 0);
      t.classList.toggle('urgent', (state.remain || 0) <= 15000);
    }
  }

  function rulesHTML() {
    return '<ol>' +
      '<li>كل جولة بيطلع <b>حرف</b>، وكل واحد يكتب: اسم، حيوان، نبات، جماد، بلاد كلهم بنفس الحرف.</li>' +
      '<li>اللي يخلص الأول يدوس <b>«خلصت»</b> وياخد ٥ نقط زيادة.</li>' +
      '<li>بعد ما الوقت يخلص، الإجابات بتتفتح للكل: إجابة محدش كتبها = <b>١٠ نقط</b>، إجابة كتبها حد معاك = <b>٥ نقط</b>.</li>' +
      '<li>إجابة مش بادئة بالحرف = صفر.</li>' +
      '<li>بعد الجولات اللي اتحددت، اللي عنده أعلى مجموع يكسب.</li>' +
      '</ol><p class="note">الإجابات مش بتتبعت لباقي اللاعبين غير في الآخر · الغرفة بتقفل لو صاحبها خرج</p>';
  }

  return {
    id: 'bus',
    title: 'اتوبيس',
    minPlayers: 2,
    defaultSettings: defaultSettings,
    settingsHTML: settingsHTML,
    bindSettings: bindSettings,
    syncSettings: syncSettings,
    settingsSummary: settingsSummary,
    onAction: onAction,
    render: render,
    tick: tick,
    rulesHTML: rulesHTML
  };
})();
