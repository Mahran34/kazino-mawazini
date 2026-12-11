/* لعبة الجاسوس */
window.Games = window.Games || {};
window.Games.gasoos = (function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var WORDS = {
    places: ['الأهرامات','خان الخليلي','سيتي ستارز','مول مصر','كورنيش المعادي','المتحف المصري','برج القاهرة','قلعة صلاح الدين','شارع المعز','ميدان التحرير','محطة المترو','مطار القاهرة','الزمالك','المعادي','مدينة نصر','مكتبة الإسكندرية','قلعة قايتباي','شرم الشيخ','الغردقة','دهب','أسوان','الأقصر','معبد الكرنك','السد العالي','بورسعيد','السويس','الإسماعيلية','الفيوم','واحة سيوة','رأس البر','مرسى مطروح','العين السخنة','الرحاب','مدينتي','الشيخ زايد','التجمع الخامس','المنصورة','طنطا','أسيوط','المنيا','الغورية','بيت السحيمي','حديقة الأزهر','المقطم','العبور'],
    food: ['كشري','ملوخية','بامية','مسقعة','فتة','محشي','بشاميل','كبدة إسكندراني','حواوشي','شاورما','فطير مشلتت','رقاق','كوارع','فسيخ','رنجة','سمك مشوي','جمبري','كباب وكفتة','حمام محشي','بانيه','برجر','بيتزا','عصير قصب','كنافة','بسبوسة','أم علي','بطة محمرة','شكشوكة','كبيبة','سمبوسك','سجق','ممبار','ترمس','فول مدمس','طعمية','بطاطس مقلية','رز بلبن','لسان عصفور','مكرونة بالصلصة','لوبيا','فاصوليا بيضاء','سبانخ','كوسة باللحمة','قلقاس','قرنبيط','بسلة بالجزر','شوربة عدس','بابا غنوج','سلطة بلدي','بيض بالبسطرمة','عجة بالخضار','جبنة رومي','جبنة قريش','فرخة مشوية','شيش طاووق','ريش ضاني','سبيط مقلي','صيادية','حمص الشام','كريب','كابوريا','لحمة بصلصة','ذرة مشوية','فشار','لقمة القاضي','كحك','قطايف','كريم كراميل','حلاوة طحينية','آيس كريم','تورتة','شوكولاتة','بلاليط','عرقسوس','تمر هندي','كركديه','سحلب','قمر الدين','سوبيا','خشاف','عصير ليمون','بطيخ','مانجا','عنب','فراولة','جوافة','تين شوكي','رمان','بلح','موز','برتقان','مشمش','خوخ','شمام','تفاح','كمثرى','مهلبية','زبادي','أناناس','كيوي'],
    mixed: ['السينما','المدرسة','الجامعة','الشغل','العيادة','الجيم','القهوة','السوبر ماركت','فرح','مولد','الأتوبيس','التاكسي','المصيف','الشاطئ','المكتبة','المستشفى','الصيدلية','محطة بنزين','الحديقة','الملعب','المسجد','السوق','المول','المطار','محطة القطر','الكوبري','النادي','الحلاق','المغسلة','بيت جدتك','سطح البيت','الأسانسير','البنك','المخبز','الجراج']
  };

  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) {
    var x = a.slice(), i, j, t;
    for (i = x.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = x[i]; x[i] = x[j]; x[j] = t; }
    return x;
  }

  var secret = { place: null, spies: [], roles: {} };
  var myRole = null;
  var holding = false, revealedOnce = false, revealedRound = -1;
  var accuseOpen = false, guessOpen = false, pickedPlace = null;
  var myVote = null, voteKey = null;

  var RING = 553;

  /* ---------- إعدادات ---------- */
  function defaultSettings() { return { spies: 1, surprise: false, minutes: 5, cat: 'places' }; }

  function settingsHTML() {
    return '' +
      '<div class="field">' +
        '<div class="field-label"><svg class="ico"><use href="#i-spy"/></svg> كام جاسوس</div>' +
        '<div class="stepper"><button class="rnd" data-step="spies" data-dir="-1">−</button><output id="out-spies">1</output><button class="rnd" data-step="spies" data-dir="1">+</button></div>' +
        '<button class="surprise" id="btn-surprise" aria-pressed="false"><span class="dot"></span> مفاجأة</button>' +
      '</div>' +
      '<div class="field">' +
        '<div class="field-label"><svg class="ico"><use href="#i-clock"/></svg> كام دقيقة</div>' +
        '<div class="stepper"><button class="rnd" data-step="minutes" data-dir="-1">−</button><output id="out-minutes">5</output><button class="rnd" data-step="minutes" data-dir="1">+</button></div>' +
      '</div>' +
      '<div class="field wide-field">' +
        '<div class="field-label"><svg class="ico"><use href="#i-grid"/></svg> نلعب في إيه</div>' +
        '<div class="chips" id="cat-chips">' +
          '<button class="chip is-on" data-cat="places"><svg class="ico"><use href="#i-pin"/></svg> أماكن</button>' +
          '<button class="chip" data-cat="food"><svg class="ico"><use href="#i-food"/></svg> أكل</button>' +
          '<button class="chip" data-cat="mixed"><svg class="ico"><use href="#i-dice"/></svg> منوعات</button>' +
        '</div>' +
      '</div>';
  }

  function bindSettings(root, onChange, get) {
    $$('[data-step]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var s = Object.assign({}, get());
        var kind = b.getAttribute('data-step');
        var dir = parseInt(b.getAttribute('data-dir'), 10);
        if (kind === 'spies') s.spies = Math.max(1, Math.min(3, s.spies + dir));
        else s.minutes = Math.max(1, Math.min(15, s.minutes + dir));
        onChange(s);
      });
    });
    $('#btn-surprise', root).addEventListener('click', function () {
      var s = Object.assign({}, get());
      s.surprise = !s.surprise;
      onChange(s);
    });
    $$('#cat-chips .chip', root).forEach(function (c) {
      c.addEventListener('click', function () {
        var s = Object.assign({}, get());
        s.cat = c.getAttribute('data-cat');
        onChange(s);
      });
    });
  }

  function syncSettings(root, s) {
    $('#out-spies', root).textContent = s.spies;
    $('#out-minutes', root).textContent = s.minutes;
    $('#btn-surprise', root).setAttribute('aria-pressed', s.surprise ? 'true' : 'false');
    $$('#cat-chips .chip', root).forEach(function (c) {
      c.classList.toggle('is-on', c.getAttribute('data-cat') === s.cat);
    });
  }

  function settingsSummary(s) {
    var cats = { places: 'أماكن', food: 'أكل', mixed: 'منوعات' };
    return s.spies + ' جاسوس · ' + s.minutes + ' دقايق · ' + (cats[s.cat] || 'أماكن');
  }

  /* ---------- منطق المضيف ---------- */
  function deal(h) {
    var pids = h.players.filter(function (p) { return p.connected !== false; }).map(function (p) { return p.pid; });
    var n = h.state.settings.spies;
    if (h.state.settings.surprise) n = 1 + Math.floor(Math.random() * 2);
    n = Math.max(1, Math.min(n, Math.max(1, pids.length - 1)));
    secret.spies = shuffle(pids).slice(0, n);
    secret.place = pick(WORDS[h.state.settings.cat] || WORDS.places);
    secret.roles = {};
    pids.forEach(function (pid) {
      var spy = secret.spies.indexOf(pid) >= 0;
      secret.roles[pid] = { spy: spy, place: spy ? null : secret.place, cat: h.state.settings.cat };
    });
    h.players.forEach(function (p) { p.ready = false; });
    pids.forEach(function (pid) {
      Core.sendPrivate(pid, { t: 'role', round: h.state.round, spy: secret.roles[pid].spy, place: secret.roles[pid].place, cat: secret.roles[pid].cat });
    });
    var mine = secret.roles[Core.me.pid];
    myRole = mine ? { t: 'role', round: h.state.round, spy: mine.spy, place: mine.place, cat: mine.cat } : null;
  }

  function startRound(h) {
    h.state.phase = 'reveal';
    h.state.round++;
    h.state.data = { result: null, vote: null };
    revealedOnce = false; revealedRound = -1; myVote = null; voteKey = null;
    deal(h);
    Core.push();
  }

  function startTimer(h) {
    h.state.phase = 'round';
    h.state.data.vote = null;
    Core.setRemain(h.state.settings.minutes * 60000);
    Core.push();
    Core.startTicker(h.state.settings.minutes * 60000, function () { finish(h, 'time', {}); });
  }

  function finish(h, reason, extra) {
    Core.stopTicker();
    var map = { time: 'spies', guess: 'spies', wrongguess: 'team', accuse: 'team', wrongaccuse: 'spies' };
    var winner = map[reason] || 'spies';
    var names = h.players.filter(function (p) { return secret.spies.indexOf(p.pid) >= 0; }).map(function (p) { return p.name; });
    var res = { winner: winner, reason: reason, spies: names, place: secret.place };
    Object.keys(extra || {}).forEach(function (k) { res[k] = extra[k]; });
    h.players.forEach(function (p) {
      var isSpy = secret.spies.indexOf(p.pid) >= 0;
      if ((winner === 'spies' && isSpy) || (winner === 'team' && !isSpy)) p.score = (p.score || 0) + 1;
    });
    h.state.phase = 'result';
    h.state.data = { result: res, vote: null };
    Core.push();
  }

  function openVote(h, by, targetPid) {
    var t = h.players.filter(function (p) { return p.pid === targetPid; })[0];
    if (!t || t.pid === by.pid) return;
    h.state.data.vote = { byName: by.name, targetPid: targetPid, targetName: t.name, votes: {}, count: 0 };
    h.state.phase = 'vote';
    Core.push();
    setTimeout(function () {
      if (h.state.phase === 'vote') {
        h.state.data.vote = null;
        h.state.phase = 'round';
        Core.push();
      }
    }, 20000);
  }

  function checkVote(h) {
    var v = h.state.data.vote;
    var votes = v.votes;
    var keys = Object.keys(votes);
    var yes = keys.filter(function (k) { return votes[k]; }).length;
    var no = keys.length - yes;
    var need = Math.floor(h.players.length / 2) + 1;
    var targetIsSpy = !!(secret.roles[v.targetPid] && secret.roles[v.targetPid].spy);
    if (yes >= need) { finish(h, targetIsSpy ? 'accuse' : 'wrongaccuse', { target: v.targetName }); return; }
    if (no >= need) { h.state.data.vote = null; h.state.phase = 'round'; Core.push(); return; }
    if (keys.length >= h.players.length) {
      if (yes > no) finish(h, targetIsSpy ? 'accuse' : 'wrongaccuse', { target: v.targetName });
      else { h.state.data.vote = null; h.state.phase = 'round'; Core.push(); }
      return;
    }
    v.count = keys.length;
    Core.push();
  }

  function onAction(h, msg, p) {
    if (msg.t === 'start' && h.state.phase === 'lobby') { startRound(h); return; }
    if (msg.t === 'ready' && h.state.phase === 'reveal') {
      p.ready = true;
      var live = h.players.filter(function (x) { return x.connected !== false; });
      if (live.length && live.every(function (x) { return x.ready; })) startTimer(h);
      else Core.push();
      return;
    }
    if (msg.t === 'accuse' && h.state.phase === 'round') { openVote(h, p, msg.target); return; }
    if (msg.t === 'vote' && h.state.phase === 'vote' && h.state.data.vote) {
      h.state.data.vote.votes[p.pid] = !!msg.yes;
      checkVote(h);
      return;
    }
    if (msg.t === 'spyguess' && h.state.phase === 'round') {
      var r = secret.roles[p.pid];
      var right = r && r.spy && msg.place === secret.place;
      finish(h, right ? 'guess' : 'wrongguess', { guesser: p.name, placeGuess: msg.place });
      return;
    }
    if (msg.t === 'next' && h.state.phase === 'result') { startRound(h); return; }
  }

  function onHello(h, p) {
    if (h.state.phase === 'lobby') return;
    if (secret.roles[p.pid]) {
      var r = secret.roles[p.pid];
      Core.sendPrivate(p.pid, { t: 'role', round: h.state.round, spy: r.spy, place: r.place, cat: r.cat });
    } else {
      Core.sendPrivate(p.pid, { t: 'late' });
    }
  }

  /* ---------- العميل ---------- */
  function onPrivate(p) {
    if (p.t === 'role') { myRole = p; Core.render(); }
    else if (p.t === 'late') { Core.ui.toast('الجولة شغالة · هتدخل مع الجولة اللي بعدها', 4000); }
  }

  /* ---------- بصمة الدور ---------- */
  var fingerEl, ringEl, ringRaf = null, ringStart = 0;
  function startRing() {
    ringStart = performance.now();
    cancelAnimationFrame(ringRaf);
    var step = function (t) {
      var k = Math.min(1, (t - ringStart) / 550);
      ringEl.style.opacity = '1';
      ringEl.style.strokeDashoffset = String(RING * (1 - k));
      if (k < 1) ringRaf = requestAnimationFrame(step);
    };
    ringRaf = requestAnimationFrame(step);
  }
  function stopRing() {
    cancelAnimationFrame(ringRaf);
    ringEl.style.opacity = '0';
    ringEl.style.strokeDashoffset = String(RING);
  }
  function beginHold(e) {
    if (e && e.cancelable) e.preventDefault();
    if (holding || !myRole) return;
    holding = true; revealedOnce = true;
    fingerEl.classList.add('holding');
    startRing();
    Core.render();
  }
  function endHold() {
    if (!holding) return;
    holding = false;
    fingerEl.classList.remove('holding');
    stopRing();
    Core.render();
  }
  function bindFinger() {
    if (fingerEl) return;
    fingerEl = $('#finger'); ringEl = $('#finger-ring');
    fingerEl.addEventListener('pointerdown', beginHold);
    fingerEl.addEventListener('pointerup', endHold);
    fingerEl.addEventListener('pointercancel', endHold);
    fingerEl.addEventListener('pointerleave', endHold);
    document.addEventListener('keydown', function (e) {
      if (e.code === 'Space' && $('#s-role').classList.contains('is-active')) { if (!e.repeat) beginHold(e); e.preventDefault(); }
    });
    document.addEventListener('keyup', function (e) { if (e.code === 'Space') endHold(); });

    $('#btn-ready').addEventListener('click', function () { Core.act({ t: 'ready' }); });
    $('#btn-accuse').addEventListener('click', function () { accuseOpen = true; Core.render(); });
    $('#btn-accuse-cancel').addEventListener('click', function () { accuseOpen = false; Core.render(); });
    $('#btn-guess').addEventListener('click', function () { guessOpen = true; pickedPlace = null; Core.render(); });
    $('#btn-guess-cancel').addEventListener('click', function () { guessOpen = false; Core.render(); });
    $('#btn-guess-send').addEventListener('click', function () {
      if (!pickedPlace) return;
      Core.act({ t: 'spyguess', place: pickedPlace });
      guessOpen = false;
      Core.render();
    });
    $('#btn-vote-yes').addEventListener('click', function () { myVote = true; Core.act({ t: 'vote', yes: true }); Core.render(); });
    $('#btn-vote-no').addEventListener('click', function () { myVote = false; Core.act({ t: 'vote', yes: false }); Core.render(); });
    $('#btn-next').addEventListener('click', function () { Core.act({ t: 'next' }); });
  }

  /* ---------- الرسم ---------- */
  /* اسم اللي بنخمنه بيتغير حسب القسم: أماكن = المكان · أكل = الأكلة */
  function nounOf(cat) { return cat === 'food' ? 'الأكلة' : 'المكان'; }
  function reasonText(r, cat) {
    if (!r) return '';
    var n = nounOf(cat);
    if (r.reason === 'time') return 'الوقت خلص ومحدش عرف مين الجاسوس';
    if (r.reason === 'guess') return (r.guesser || 'الجاسوس') + ' عرف ' + n + ' صح: ' + (r.placeGuess || '');
    if (r.reason === 'wrongguess') return (r.guesser || 'الجاسوس') + ' قال ' + (r.placeGuess || '') + ' وده غلط';
    if (r.reason === 'accuse') return 'الفريق مسك الجاسوس: ' + (r.target || '');
    if (r.reason === 'wrongaccuse') return 'الفريق اتهم ' + (r.target || '') + ' وده مش الجاسوس';
    return '';
  }

  function render(state, ctx) {
    bindFinger();
    var me = state.players.filter(function (p) { return p.pid === ctx.me.pid; })[0];
    var isHost = ctx.isHost;

    if (state.round !== revealedRound && state.phase === 'reveal') {
      // لسه بنستقبل الدور
    }
    if (myRole && myRole.round < state.round) myRole = null;
    if (state.phase !== 'round') { accuseOpen = false; guessOpen = false; }
    var vk = state.data.vote ? (state.data.vote.byName + '|' + state.data.vote.targetName + '|' + state.round) : null;
    if (vk !== voteKey) { voteKey = vk; myVote = null; }

    if (state.phase === 'reveal') { renderRole(state, me); return; }
    if (state.phase === 'round') {
      if (accuseOpen) { renderAccuse(state); return; }
      if (guessOpen) { renderGuess(state); return; }
      renderRound(state); return;
    }
    if (state.phase === 'vote') { renderVote(state); return; }
    if (state.phase === 'result') { renderResult(state, isHost); return; }
  }

  var lastAsk = 0;
  /* لو رسالة الدور الخاصة ضاعت في الشبكة، بنطلبها من صاحب الغرفة من تاني */
  function askRole() {
    if (Date.now() - lastAsk < 2500) return;
    lastAsk = Date.now();
    Core.act({ t: 'hello', pid: Core.me.pid, name: Core.me.name });
  }

  function renderRole(state, me) {
    Core.ui.show('s-role');
    var card = $('#role-card');
    var readyBtn = $('#btn-ready');
    var waitEl = $('#ready-count');
    var roleOk = myRole && myRole.round === state.round;
    $('#role-title').textContent = 'دورك يا ' + (me ? me.name : '');
    card.hidden = !holding || !roleOk;
    readyBtn.hidden = !revealedOnce || !roleOk || (me && me.ready);
    if (me && me.ready) {
      var done = state.players.filter(function (p) { return p.ready; }).length;
      waitEl.hidden = false;
      waitEl.textContent = 'شفت دورك · ' + done + '/' + state.players.length + ' جاهزين';
    } else waitEl.hidden = true;

    if (roleOk) {
      var cat = (myRole && myRole.cat) || state.settings.cat;
      var noun = nounOf(cat);
      card.className = 'rolecard ' + (myRole.spy ? 'spy' : 'player');
      if (myRole.spy) {
        $('#role-kind').textContent = 'من غير ' + noun;
        $('#role-main').textContent = 'انت جاسوس';
        $('#role-note').textContent = 'اعمل كأنك فاهم · اسمع كلام اللاعبين وحاول تعرف ' + noun;
      } else {
        $('#role-kind').textContent = noun;
        $('#role-main').textContent = myRole.place;
        $('#role-note').textContent = 'متقولوش بصوت عالي · الجاسوس مش شايفه';
      }
    } else {
      card.className = 'rolecard';
      $('#role-kind').textContent = '';
      $('#role-main').textContent = 'بنجهز دورك…';
      $('#role-note').textContent = 'لو مطول، استنى ثانية';
      askRole();
    }
  }

  function renderRound(state) {
    Core.ui.show('s-round');
    tick(state);
    var list = $('#round-players');
    list.innerHTML = '';
    state.players.forEach(function (p) { list.appendChild(Core.ui.playerRow(p, { ready: true })); });
    var roleOk = myRole && myRole.round === state.round;
    $('#btn-guess').hidden = !(roleOk && myRole.spy);
    var gLbl = $('#btn-guess-lbl');
    if (gLbl) gLbl.textContent = 'عرفت ' + nounOf((myRole && myRole.cat) || state.settings.cat);
  }

  function tick(state) {
    if (!state || state.phase !== 'round') return;
    var total = (state.settings.minutes || 5) * 60000;
    var remain = Math.max(0, state.remain || 0);
    var el = $('#clock-text');
    if (el) el.textContent = Core.ui.fmt(remain);
    var ring = $('#clock-ring');
    if (ring) {
      var frac = total > 0 ? Math.min(1, remain / total) : 0;
      ring.style.strokeDashoffset = String(RING * (1 - frac));
      var c = document.querySelector('.clock');
      if (c) c.classList.toggle('urgent', remain <= 30000);
    }
  }

  function renderAccuse(state) {
    Core.ui.show('s-accuse');
    var list = $('#accuse-list');
    list.innerHTML = '';
    state.players.forEach(function (p) {
      if (p.pid === Core.me.pid) return;
      var li = Core.ui.playerRow(p);
      li.addEventListener('click', function () {
        Core.act({ t: 'accuse', target: p.pid });
        accuseOpen = false;
        Core.render();
      });
      list.appendChild(li);
    });
  }

  function renderGuess(state) {
    Core.ui.show('s-guess');
    var list = $('#guess-list');
    list.innerHTML = '';
    var cat = (myRole && myRole.cat) || state.settings.cat;
    var noun = nounOf(cat);
    var gt = $('#guess-title');
    if (gt) gt.textContent = noun + ' إيه؟';
    var words = WORDS[cat] || WORDS.places;
    words.forEach(function (w) {
      var b = document.createElement('button');
      b.className = 'chip' + (pickedPlace === w ? ' is-on' : '');
      b.textContent = w;
      b.addEventListener('click', function () { pickedPlace = w; renderGuess(state); });
      list.appendChild(b);
    });
    $('#btn-guess-send').disabled = !pickedPlace;
    $('#btn-guess-send').textContent = 'قول ' + noun;
  }

  function renderVote(state) {
    Core.ui.show('s-vote');
    var v = state.data.vote || {};
    $('#vote-title').textContent = (v.byName || '') + ' بيقول إن ' + (v.targetName || '') + ' هو الجاسوس';
    var mine = v.targetPid === Core.me.pid;
    $('#vote-sub').textContent = mine ? 'دافع عن نفسك · الباقي هيصوّتوا' : 'صوّت: هو الجاسوس فعلاً؟';
    var canVote = myVote === null;
    $('#btn-vote-yes').disabled = !canVote;
    $('#btn-vote-no').disabled = !canVote;
    $('#vote-tally').textContent = myVote === null ? (v.count || 0) + '/' + state.players.length + ' صوّتوا' : 'صوتك وصل · مستنيين الباقي';
  }

  function renderResult(state, isHost) {
    Core.ui.show('s-result');
    var r = state.data.result || {};
    $('#result-title').textContent = r.winner === 'spies' ? 'الجواسيس كسبوا' : 'الفريق كسب';
    $('#result-sub').textContent = reasonText(r, state.settings.cat);
    $('#result-spies').textContent = (r.spies || []).join(' · ') || '—';
    var rk = $('#result-place-k');
    if (rk) rk.textContent = nounOf(state.settings.cat);
    $('#result-place').textContent = r.place || '—';
    Core.ui.scoresList($('#result-scores'), state.players);
    $('#btn-next').hidden = !isHost;
    $('#result-wait').hidden = isHost;
  }

  function rulesHTML() {
    return '<ol>' +
      '<li>واحد يعمل غرفة، ويبعت الكود لباقي الشباب.</li>' +
      '<li>كل واحد يفتح من جهازه، وتظهر قايمة اللاعبين لصاحب الغرفة.</li>' +
      '<li>صاحب الغرفة يختار عدد الجواسيس والوقت والقسم، ويبدأ.</li>' +
      '<li>كل واحد يشوف دوره <b>على شاشته لوحده</b>: يا جاسوس، يا إما المكان ظاهر له.</li>' +
      '<li>الجاسوس عرف المكان؟ يدوس <b>«عرفت المكان»</b>: صح = الجواسيس كسبوا، غلط = الفريق كسب.</li>' +
      '<li>الفريق شاكك في حد؟ يدوس <b>«مسكنا الجاسوس»</b> والباقي يصوّتوا.</li>' +
      '<li>الوقت خلص من غير ما حد يتكشف؟ الجواسيس كسبوا. كل جولة كسبانها بتاخد نقطة.</li>' +
      '</ol><p class="note">اللي عمل الغرفة لازم يفضل فاتح الصفحة · الرسايل مشفرة بمفتاح مشتق من كود الغرفة</p>';
  }

  return {
    id: 'gasoos',
    title: 'الجاسوس',
    minPlayers: 3,
    defaultSettings: defaultSettings,
    settingsHTML: settingsHTML,
    bindSettings: bindSettings,
    syncSettings: syncSettings,
    settingsSummary: settingsSummary,
    onAction: onAction,
    onHello: onHello,
    onPrivate: onPrivate,
    render: render,
    tick: tick,
    rulesHTML: rulesHTML
  };
})();
