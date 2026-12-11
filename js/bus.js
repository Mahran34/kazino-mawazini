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

  /* answers = اللي اتبعت بـ«خلصت» · draft = اللي اللاعب لسه بيكتبه (بيتحدّث أول بأول) */
  var secret = { answers: {}, draft: {}, submitted: {}, at: {}, used: [] };
  var myRid = 0, myDone = false, bound = false, formBound = false;
  var draftTimer = null, lastDraft = '', closingTimer = null;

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
  function pickLetter(used) {
    var pool = LETTERS.filter(function (l) { return used.indexOf(l) < 0; });
    if (!pool.length) { used.length = 0; pool = LETTERS.slice(); }
    var l = pool[Math.floor(Math.random() * pool.length)];
    used.push(l);
    return l;
  }
  function cleanAnswers(a) {
    var clean = {};
    CATS.forEach(function (c) { clean[c.k] = String((a || {})[c.k] || '').slice(0, 24).trim(); });
    return clean;
  }

  /* ---------- قاموس الكلمات العربي ----------
     ملف لكل حرف في assets/words/<الحرف>.txt (كلمات من قوايم مفتوحة: ترددات الترجمة
     + كلمات ويكيپيديا + بنك أسئلة اللعبة). بيتحمّل وقت الجولة، ولو مش موجود بنرجع لفحص الشكل بس. */
  var dict = { letter: null, text: '', ready: false, failed: false, loading: false, cbs: [] };

  function dictUrl(l) { return 'assets/words/' + encodeURIComponent(l) + '.txt'; }

  function loadDict(letter, cb) {
    if (!letter) { if (cb) { try { cb(); } catch (e) {} } return; }
    if (dict.letter === letter && !dict.loading) { if (cb) { try { cb(); } catch (e) {} } return; }
    if (dict.letter === letter && dict.loading) { if (cb) dict.cbs.push(cb); return; }
    dict.letter = letter;
    dict.text = '';
    dict.ready = false;
    dict.failed = false;
    dict.loading = true;
    dict.cbs = cb ? [cb] : [];
    var finish = function (txt) {
      dict.loading = false;
      if (txt) { dict.text = '\n' + txt.replace(/\r/g, '') + '\n'; dict.ready = true; }
      else { dict.failed = true; }
      var cbs = dict.cbs;
      dict.cbs = [];
      cbs.forEach(function (f) { try { f(); } catch (e) {} });
    };
    try {
      if (typeof fetch !== 'function') { finish(null); return; }
      fetch(dictUrl(letter), { cache: 'force-cache' }).then(function (r) {
        if (!r || !r.ok) throw new Error('http');
        return r.text();
      }).then(finish).catch(function () { finish(null); });
    } catch (e) { finish(null); }
  }

  /* true = موجودة · false = مش موجودة · null = القاموس لسه مجاش */
  function inDict(word) {
    if (!dict.ready) return null;
    var t = dict.text;
    if (!word || word.length < 3) return false;
    if (t.indexOf('\n' + word + '\n') >= 0) return true;
    var parts = word.split(' ');
    if (parts.length > 1) {
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].length >= 3 && t.indexOf('\n' + parts[i] + '\n') >= 0) return true;
      }
    }
    return false;
  }

  var AR_ONLY = /^[\u0621-\u064A ]+$/;
  var WHY = {
    empty: '',
    letters: 'اكتب حروف عربي بس',
    letter: 'لازم تبدأ بحرف الجولة',
    short: '٣ حروف على الأقل',
    junk: 'دي مش كلمة',
    unknown: 'الكلمة مش معروفة'
  };

  /* حكم على إجابة واحدة: الشكل الأول، وبعدين القاموس */
  function judge(value, cat, letter) {
    var raw = String(value || '').trim();
    var v = norm(raw);
    if (!v) return { ok: false, why: 'empty' };
    if (!AR_ONLY.test(v)) return { ok: false, why: 'letters' };
    var key = bare(v);
    var letters = v.replace(/ /g, '');
    if (!key || key.charAt(0) !== norm(letter).charAt(0)) return { ok: false, why: 'letter' };
    if (letters.length < 3) return { ok: false, why: 'short' };
    if (letters.length > 20) return { ok: false, why: 'junk' };
    var counts = {}, maxc = 0, distinct = 0, i, ch;
    for (i = 0; i < letters.length; i++) {
      ch = letters.charAt(i);
      if (!counts[ch]) { counts[ch] = 1; distinct++; } else { counts[ch]++; }
      if (counts[ch] > maxc) maxc = counts[ch];
    }
    if (distinct < 2) return { ok: false, why: 'junk' };
    if (maxc >= 3) return { ok: false, why: 'junk' };
    if (distinct <= 2 && /(.)\1/.test(letters)) return { ok: false, why: 'junk' };
    var known = inDict(key);
    if (known === null) known = inDict(letters);
    if (known === true) return { ok: true };
    if (/^(.{2,3})\1+$/.test(letters)) return { ok: false, why: 'junk' };
    if (cat === 'name') return { ok: true, unlisted: true };
    if (known === null) return { ok: true, unchecked: true };
    return { ok: false, why: 'unknown' };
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
    clearClosing();
    h.state.round = 0;
    h.state.data = { turn: 0, total: h.state.settings.rounds, letter: null, result: null, done: 0, count: 0, rid: 0 };
    h.players.forEach(function (p) { p.score = 0; });
    secret.used = [];
    resetRoundSecret();
    nextRound(h);
  }

  function resetRoundSecret() {
    secret.answers = {};
    secret.draft = {};
    secret.submitted = {};
    secret.at = {};
  }

  function nextRound(h) {
    var d = h.state.data;
    if (d.turn >= d.total) { endGame(h); return; }
    clearClosing();
    d.turn++;
    d.rid = (d.rid || 0) + 1;
    d.letter = pickLetter(secret.used);
    d.result = null;
    d.done = 0;
    d.count = h.players.filter(function (p) { return p.connected !== false; }).length;
    resetRoundSecret();
    loadDict(d.letter);
    h.state.round = d.turn;
    h.state.phase = 'fill';
    Core.stopTicker();
    Core.setRemain(h.state.settings.seconds * 1000);
    Core.push();
    Core.startTicker(h.state.settings.seconds * 1000, function () { endRound(h, 'time'); });
  }

  function clearClosing() {
    if (closingTimer) { clearTimeout(closingTimer); closingTimer = null; }
  }

  /* قفل الجولة: بنسأل اللي لسه بيكتب يبعت اللي كتبه، وبعدها بنحسب */
  function endRound(h, reason) {
    if (h.state.phase !== 'fill') return;
    Core.stopTicker();
    var pending = h.players.filter(function (p) { return p.connected !== false && !secret.submitted[p.pid]; });
    if (!pending.length) { computeRound(h, reason); return; }
    h.state.phase = 'closing';
    h.state.remain = 0;
    Core.event({ t: 'flush' });
    Core.push();
    clearClosing();
    closingTimer = setTimeout(function () { closingTimer = null; computeRound(h, reason); }, 900);
  }

  /* الحساب بيدخل فيه أي حد كتب حاجة، سواء داس «خلصت» أو لأ */
  function computeRound(h, reason, tries) {
    var d = h.state.data;
    if (h.state.phase !== 'fill' && h.state.phase !== 'closing') return;
    tries = tries || 0;
    if (dict.letter === d.letter && !dict.ready && !dict.failed && tries < 40) {
      setTimeout(function () { computeRound(h, reason, tries + 1); }, 200);
      return;
    }
    clearClosing();
    var players = h.players.slice();
    function ansOf(pid) { return secret.answers[pid] || secret.draft[pid] || {}; }
    var res = {};
    CATS.forEach(function (c) {
      var groups = {};
      players.forEach(function (p) {
        var v = String((ansOf(p.pid) || {})[c.k] || '').trim();
        var j = judge(v, c.k, d.letter);
        if (!j.ok) return;
        var n = bare(v);
        groups[n] = groups[n] || [];
        groups[n].push(p.pid);
      });
      players.forEach(function (p) {
        var v = String((ansOf(p.pid) || {})[c.k] || '').trim();
        var j = judge(v, c.k, d.letter);
        var shared = j.ok ? (groups[bare(v)] || []).length : 0;
        var pts = !j.ok ? 0 : (shared > 1 ? 5 : 10);
        res[p.pid] = res[p.pid] || { cats: {}, total: 0, auto: !secret.submitted[p.pid] };
        res[p.pid].cats[c.k] = { v: v, pts: pts, ok: j.ok, why: j.ok ? '' : j.why };
        res[p.pid].total += pts;
      });
    });
    var fastest = null, best = Infinity;
    players.forEach(function (p) {
      if (secret.submitted[p.pid] && secret.at[p.pid] < best) { best = secret.at[p.pid]; fastest = p.pid; }
    });
    if (fastest && res[fastest] && res[fastest].total > 0) { res[fastest].total += 5; res[fastest].bonus = 5; res[fastest].auto = false; }
    players.forEach(function (p) {
      if (res[p.pid]) p.score = (p.score || 0) + res[p.pid].total;
    });
    d.done = players.filter(function (p) { return secret.submitted[p.pid]; }).length;
    d.result = { letter: d.letter, res: res, fastest: fastest, reason: reason };
    h.state.phase = 'reveal';
    h.state.remain = 0;
    Core.push();
  }

  function endGame(h) {
    clearClosing();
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
    if (msg.t === 'draft') {
      if (h.state.phase !== 'fill' && h.state.phase !== 'closing') return;
      if (secret.submitted[p.pid]) return;
      secret.draft[p.pid] = cleanAnswers(msg.a);
      return;
    }
    if (msg.t !== 'answers') return;
    if (h.state.phase !== 'fill' && h.state.phase !== 'closing') return;
    if (secret.submitted[p.pid]) return;
    secret.answers[p.pid] = cleanAnswers(msg.a);
    secret.submitted[p.pid] = true;
    secret.at[p.pid] = Date.now();
    var conn = h.players.filter(function (x) { return x.connected !== false; });
    d.count = conn.length;
    d.done = conn.filter(function (x) { return secret.submitted[x.pid]; }).length;
    if (h.state.phase === 'closing') return;
    var allDone = conn.length > 0 && conn.every(function (x) { return secret.submitted[x.pid]; });
    if (allDone) { endRound(h, 'all'); return; }
    Core.push();
  }

  /* عدّاد «مستنيين الباقي» بيتظبط قبل أي push */
  function beforePush(h) {
    var st = h.state, d = st && st.data;
    if (!d || (st.phase !== 'fill' && st.phase !== 'closing')) return;
    var conn = h.players.filter(function (p) { return p.connected !== false; });
    d.count = conn.length;
    d.done = conn.filter(function (p) { return secret.submitted[p.pid]; }).length;
  }

  /* ---------- ناحية اللاعب ---------- */
  function readForm(f) {
    var a = {};
    CATS.forEach(function (c) {
      var inp = f.querySelector('input[data-cat="' + c.k + '"]');
      a[c.k] = inp ? String(inp.value || '').slice(0, 24).trim() : '';
    });
    return a;
  }
  function sigOf(a) { return CATS.map(function (c) { return a[c.k] || ''; }).join('\u0001'); }

  /* بنبعت اللي بيتكتب أول بأول عشان الوقت لو خلص أو حد تاني خلّص، المجموع يتحفظ */
  function sendDraft() {
    if (myDone) return;
    var f = $('#bus-form');
    if (!f) return;
    var a = readForm(f);
    var sig = sigOf(a);
    if (sig === lastDraft) return;
    lastDraft = sig;
    Core.act({ t: 'draft', a: a });
  }
  function queueDraft() {
    if (draftTimer) clearTimeout(draftTimer);
    draftTimer = setTimeout(function () { draftTimer = null; sendDraft(); }, 180);
  }
  function flushDraft() {
    if (draftTimer) { clearTimeout(draftTimer); draftTimer = null; }
    sendDraft();
  }
  function onEvent(e) {
    if (!e || e.t !== 'flush') return;
    flushDraft();
  }

  /* ---------- الرسم ---------- */
  function clearInputs() {
    var f = $('#bus-form');
    if (!f) return;
    Array.prototype.forEach.call(f.querySelectorAll('input'), function (inp) { inp.value = ''; });
    Array.prototype.forEach.call(f.querySelectorAll('.bus-field'), function (fl) { fl.classList.remove('bad'); });
    Array.prototype.forEach.call(f.querySelectorAll('.bus-hint'), function (h) { h.textContent = ''; });
    delete f.dataset.focused;
  }

  function ensureHints() {
    var f = $('#bus-form');
    if (!f) return;
    Array.prototype.forEach.call(f.querySelectorAll('input'), function (inp) {
      var field = inp.parentNode;
      if (!field || field.querySelector('.bus-hint')) return;
      var h = document.createElement('span');
      h.className = 'bus-hint';
      field.appendChild(h);
    });
  }

  function paintHints(letter) {
    var f = $('#bus-form');
    if (!f) return;
    Array.prototype.forEach.call(f.querySelectorAll('input'), function (inp) {
      var field = inp.parentNode;
      var hint = field ? field.querySelector('.bus-hint') : null;
      if (!hint) return;
      var val = String(inp.value || '').trim();
      if (!val) { field.classList.remove('bad'); hint.textContent = ''; return; }
      var j = judge(val, inp.getAttribute('data-cat'), letter);
      if (j.ok) { field.classList.remove('bad'); hint.textContent = ''; return; }
      field.classList.add('bad');
      hint.textContent = (WHY[j.why] || '') + (j.why === 'letter' ? ' «' + (letter || '') + '»' : '');
    });
  }

  function bindForm() {
    if (formBound) return;
    var f = $('#bus-form');
    if (!f) return;
    formBound = true;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (myDone) return;
      var a = readForm(f);
      myDone = true;
      if (draftTimer) { clearTimeout(draftTimer); draftTimer = null; }
      Core.act({ t: 'answers', a: a });
      paintSent();
    });
    f.addEventListener('input', function () {
      queueDraft();
      var st = Core.getState();
      paintHints(st && st.data ? st.data.letter : null);
    });
    f.addEventListener('change', function () { flushDraft(); });
    f.addEventListener('blur', function () { flushDraft(); }, true);
  }

  function paintSent() {
    var f = $('#bus-form');
    if (!f) return;
    Array.prototype.forEach.call(f.querySelectorAll('input'), function (inp) { inp.disabled = myDone; });
    var btn = $('#bus-send');
    if (btn) { btn.disabled = myDone; btn.textContent = myDone ? 'تم' : 'خلصت'; }
    var wait = $('#bus-wait');
    if (wait && myDone) {
      var st = Core.getState();
      var d = st && st.data ? st.data : {};
      wait.hidden = false;
      wait.textContent = 'استلمنا إجاباتك · مستنيين الباقي (' + (d.done || 0) + ' من ' + (d.count || 0) + ')';
    }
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
    ensureHints();
    var closing = state.phase === 'closing';
    if (myRid !== d.rid) {
      myRid = d.rid;
      myDone = false;
      lastDraft = '';
      if (draftTimer) { clearTimeout(draftTimer); draftTimer = null; }
      clearInputs();
      loadDict(d.letter, function () { paintHints(d.letter); });
    }
    $('#bus-letter').textContent = d.letter || '—';
    $('#bus-turn').textContent = 'جولة ' + (d.turn || 0) + ' من ' + (d.total || 0);
    var t = $('#bus-timer');
    t.textContent = Core.ui.fmt(state.remain || 0);
    t.classList.toggle('urgent', !closing && (state.remain || 0) <= 15000);

    var form = $('#bus-form');
    Array.prototype.forEach.call(form.querySelectorAll('input'), function (inp) {
      inp.disabled = myDone || closing;
    });
    var btn = $('#bus-send');
    btn.disabled = myDone || closing;
    btn.textContent = closing ? 'بنجمع الإجابات…' : (myDone ? 'تم' : 'خلصت');
    var wait = $('#bus-wait');
    var doneN = Math.min(d.done || 0, d.count || 0);
    wait.hidden = !(myDone || closing);
    wait.textContent = closing
      ? 'خلص الوقت · بنجمع الإجابات اللي كل واحد كتبها'
      : (myDone ? 'استلمنا إجاباتك · مستنيين الباقي (' + doneN + ' من ' + (d.count || 0) + ')' : '');
    if (!myDone && !closing) {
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
    var sub = 'جولة ' + (d.turn || 1) + ' من ' + (d.total || 1) + ' · ' + (r.reason === 'time' ? 'خلص الوقت' : 'الكل خلّص');
    if (fastName) sub += ' · أسرع واحد: ' + fastName + ' +٥';
    $('#bus-end-sub').textContent = sub;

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
      var wrap = document.createElement('div');
      wrap.className = 'bus-card-name';
      var nm = document.createElement('b');
      nm.textContent = p.name + (p.pid === Core.me.pid ? ' (إنت)' : '') + (p.pid === r.fastest ? ' ⚡' : '');
      wrap.appendChild(nm);
      if (rr.auto && (rr.total || 0) > 0) {
        var tag = document.createElement('span');
        tag.className = 'bus-auto';
        tag.textContent = 'اتحسبت من اللي كتبه';
        wrap.appendChild(tag);
      }
      head.appendChild(wrap);
      var tot = document.createElement('span');
      tot.className = 'bus-tot';
      tot.textContent = '+' + (rr.total || 0);
      head.appendChild(tot);
      card.appendChild(head);
      var ul = document.createElement('ul');
      CATS.forEach(function (c) {
        var cell = rr.cats[c.k] || { v: '', pts: 0, ok: false };
        var li = document.createElement('li');
        li.className = cell.ok ? (cell.pts === 10 ? 'ok' : 'half') : 'no';
        var k = document.createElement('span'); k.className = 'k'; k.textContent = c.label;
        var v = document.createElement('span'); v.className = 'v'; v.textContent = cell.v || '—';
        li.appendChild(k); li.appendChild(v);
        if (cell.ok) {
          var pts = document.createElement('span'); pts.className = 'p'; pts.textContent = cell.pts ? '+' + cell.pts : '';
          li.appendChild(pts);
        } else if (cell.v && cell.why && WHY[cell.why]) {
          var why = document.createElement('span'); why.className = 'why'; why.textContent = WHY[cell.why];
          li.appendChild(why);
        }
        ul.appendChild(li);
      });
      card.appendChild(ul);
      box.appendChild(card);
    });
    Core.ui.scoresList($('#bus-end-scores'), state.players);
    $('#btn-bus-next').hidden = !isHost;
    $('#btn-bus-next').textContent = (d.turn >= d.total) ? 'النتيجة النهائية' : 'الجولة اللي بعدها';
    $('#bus-end-wait').hidden = isHost;
    $('#bus-end-wait').textContent = 'مستنيين اللي عمل الغرفة يبدأ الجولة اللي بعدها';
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
    if (state.phase === 'fill' || state.phase === 'closing') { renderFill(state, d, ctx); return; }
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
      '<li>اللي بتكتبه بيتحفظ أول بأول، فلو الوقت خلص أو حد تاني خلّص، إجاباتك بتتحسب زي ما كتبتها.</li>' +
      '<li>الإجابة لازم تبدأ بحرف الجولة وتبقى كلمة حقيقية ٣ حروف على الأقل (مفيش «خ» ولا «خقق»).</li>' +
      '<li>بعد ما الوقت يخلص، الإجابات بتتفتح للكل: إجابة محدش كتبها = <b>١٠ نقط</b>، إجابة كتبها حد معاك = <b>٥ نقط</b>.</li>' +
      '<li>بعد الجولات اللي اتحددت، اللي عنده أعلى مجموع يكسب.</li>' +
      '</ol><p class="note">الإجابات مش بتتبعت لباقي اللاعبين غير في الآخر · الغرفة بتقفل لو صاحبها خرج</p>';
  }

  return {
    id: 'bus',
    title: 'اتوبيس',
    debug: (window.__KZ_DEBUG__ ? { judge: judge, dict: dict, inDict: inDict, loadDict: loadDict } : undefined),
    minPlayers: 2,
    defaultSettings: defaultSettings,
    settingsHTML: settingsHTML,
    bindSettings: bindSettings,
    syncSettings: syncSettings,
    settingsSummary: settingsSummary,
    onAction: onAction,
    onEvent: onEvent,
    beforePush: beforePush,
    render: render,
    tick: tick,
    rulesHTML: rulesHTML
  };
})();
