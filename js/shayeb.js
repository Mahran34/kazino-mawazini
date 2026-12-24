/* لعبة الشايب (الشايب الأعور) — كوتشينة
   نفس نمط باقي الألعاب: صاحب الغرفة هو الحكم، والورق كله عنده،
   وكل لاعب بيوصله ورقه في رسالة خاصة.
   القواعد: ٥٢ ورقة، بنشيل ٣ شياب ويفضل شايب واحد بدون زوج (٤٩ ورقة)،
   اللي تفرغ إيده يخرج، وآخر واحد معاه ورق معاه الشايب. */
window.Games = window.Games || {};
window.Games.shayeb = (function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- الورق ---------- */
  /* ترتيب الأنواع زي ما هي متعارف عليها في مصر */
  var SUITS = [
    { ch: '♠', name: 'بستوني', red: false },
    { ch: '♥', name: 'كبة', red: true },
    { ch: '♦', name: 'ديناري', red: true },
    { ch: '♣', name: 'سباتي', red: false }
  ];
  function rankName(r) {
    if (r === 1) return 'الآس';
    if (r === 11) return 'الولد';
    if (r === 12) return 'البنت';
    if (r === 13) return 'الشايب';
    return String(r);
  }
  function rankShort(r) { return r === 1 ? 'A' : r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : String(r); }
  function cardText(c) { return rankShort(c.r) + SUITS[c.s].ch; }
  function cardName(c) { return rankName(c.r) + ' ' + SUITS[c.s].name; }
  function rankWord(r) {
    if (r === 11) return 'الولاد';
    if (r === 12) return 'البنات';
    if (r === 13) return 'الشياب';
    return 'الـ' + rankShort(r);
  }
  function shuffle(a) {
    var x = a.slice(), i, j, t;
    for (i = x.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = x[i]; x[i] = x[j]; x[j] = t; }
    return x;
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function pidName(h, pid) {
    var p = h.players.filter(function (x) { return x.pid === pid; })[0];
    return p ? p.name : 'لاعب';
  }
  function livePlayers(h) {
    return h.players.filter(function (p) { return p.connected !== false && !p.kicked; });
  }

  /* ---------- الحالة السرية (عند صاحب الغرفة بس) ---------- */
  var secret = { hands: {}, shayeb: null, order: [], starterPid: null, turnAt: 0, roundKey: '', drawnSeq: 0, endedRound: 0 };

  /* ---------- الإعدادات ---------- */
  function defaultSettings() { return { rounds: 5, shayeb: 'hK', shuffle: false, secs: 10 }; }

  function settingsHTML() {
    return '' +
      '<div class="field">' +
        '<div class="field-label"><svg class="ico"><use href="#i-cards"/></svg> كام جولة</div>' +
        '<div class="chips" id="sy-round-chips">' +
          '<button class="chip" data-rounds="3">٣</button>' +
          '<button class="chip" data-rounds="5">٥</button>' +
          '<button class="chip" data-rounds="7">٧</button>' +
        '</div>' +
      '</div>' +
      '<div class="field wide-field">' +
        '<div class="field-label"><svg class="ico"><use href="#i-spy"/></svg> مين الشايب</div>' +
        '<div class="chips" id="sy-shayeb-chips">' +
          '<button class="chip" data-shayeb="hK">شايب الكبة ♥K</button>' +
          '<button class="chip" data-shayeb="sQ">بنت البستوني ♠Q</button>' +
          '<button class="chip" data-shayeb="rand">ورقة عشوائية كل جولة</button>' +
        '</div>' +
      '</div>' +
      '<div class="field wide-field">' +
        '<div class="field-label"><svg class="ico"><use href="#i-dice"/></svg> قوانين زيادة</div>' +
        '<div class="chips" id="sy-extra-chips">' +
          '<button class="chip" id="sy-shuffle-chip">خلط اليد بعد كل سحبة</button>' +
        '</div>' +
      '</div>' +
      '<div class="field">' +
        '<div class="field-label"><svg class="ico"><use href="#i-clock"/></svg> مهلة السحب</div>' +
        '<div class="chips" id="sy-secs-chips">' +
          '<button class="chip" data-secs="10">١٠ ثواني</button>' +
          '<button class="chip" data-secs="20">٢٠ ثانية</button>' +
        '</div>' +
      '</div>';
  }

  function bindSettings(root, onChange, get) {
    $$('[data-rounds]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var s = Object.assign({}, get());
        s.rounds = parseInt(b.getAttribute('data-rounds'), 10);
        onChange(s);
      });
    });
    $$('[data-shayeb]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var s = Object.assign({}, get());
        s.shayeb = b.getAttribute('data-shayeb');
        onChange(s);
      });
    });
    $$('[data-secs]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var s = Object.assign({}, get());
        s.secs = parseInt(b.getAttribute('data-secs'), 10);
        onChange(s);
      });
    });
    var sh = $('#sy-shuffle-chip', root);
    if (sh) {
      sh.addEventListener('click', function () {
        var s = Object.assign({}, get());
        s.shuffle = !s.shuffle;
        onChange(s);
      });
    }
  }

  function syncSettings(root, s) {
    $$('[data-rounds]', root).forEach(function (b) {
      b.classList.toggle('is-on', parseInt(b.getAttribute('data-rounds'), 10) === s.rounds);
    });
    $$('[data-shayeb]', root).forEach(function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-shayeb') === s.shayeb);
    });
    $$('[data-secs]', root).forEach(function (b) {
      b.classList.toggle('is-on', parseInt(b.getAttribute('data-secs'), 10) === s.secs);
    });
    var sh = $('#sy-shuffle-chip', root);
    if (sh) sh.classList.toggle('is-on', !!s.shuffle);
  }

  function settingsSummary(s) {
    var who = s.shayeb === 'sQ' ? 'بنت البستوني' : s.shayeb === 'rand' ? 'شايب عشوائي' : 'شايب الكبة';
    return s.rounds + ' جولات · ' + who + ' · ' + s.secs + ' ثانية للسحب' + (s.shuffle ? ' · خلط' : '');
  }

  /* ---------- بناء الجولة ---------- */
  function shayebCardFor(s) {
    if (s.shayeb === 'sQ') return { r: 12, s: 0 };          /* بنت البستوني */
    if (s.shayeb === 'rand') return { r: 1 + Math.floor(Math.random() * 13), s: Math.floor(Math.random() * 4) };
    return { r: 13, s: 1 };                                  /* شايب الكبة */
  }

  /* ٤٩ ورقة: الشدّة كلها ما عدا باقي ورق نفس رتبة الشايب، فالورقة دي بتفضل بدون زوج */
  function buildDeck(shayeb) {
    var deck = [], r, s;
    for (s = 0; s < 4; s++) {
      for (r = 1; r <= 13; r++) {
        if (r === shayeb.r && s !== shayeb.s) continue;
        deck.push({ r: r, s: s });
      }
    }
    return shuffle(deck);
  }

  function hasRank(hand, r) {
    for (var i = 0; i < hand.length; i++) if (hand[i].r === r) return true;
    return false;
  }
  /* ينزّل كل الأزواج اللي في اليد ويرجّعها في قايمة الطاولة */
  function layPairs(pid, hand, table) {
    var laid = 0, i, j, k;
    var again = true;
    while (again) {
      again = false;
      for (i = 0; i < hand.length && !again; i++) {
        for (j = i + 1; j < hand.length; j++) {
          if (hand[i].r === hand[j].r) {
            table.push({ pid: pid, r: hand[i].r, a: hand[i], b: hand[j] });
            k = hand.splice(j, 1)[0];
            hand.splice(i, 1);
            laid++;
            again = true;
            break;
          }
        }
      }
    }
    return laid;
  }

  function syncCounts(h) {
    var counts = {};
    secret.order.forEach(function (pid) {
      counts[pid] = (secret.hands[pid] || []).length;
    });
    h.state.data.counts = counts;
  }

  function sendHand(h, pid) {
    if (!secret.hands[pid]) return;
    Core.sendPrivate(pid, { t: 'hand', round: h.state.round, cards: secret.hands[pid] });
  }

  function startGame(h) {
    h.players.forEach(function (p) { p.score = 0; p.ready = false; });
    secret.starterPid = null;
    secret.endedRound = 0;
    h.state.round = 0;
    startRound(h);
  }

  function startRound(h) {
    Core.stopTicker();
    var live = livePlayers(h);
    if (live.length < 2) {
      /* مش بننهي اللعبة: بنرجع اللوبي بالسكور زي ما هو، وأول ما حد يرجع نكمل */
      h.state.phase = 'lobby';
      h.state.data = {};
      h.state.remain = 0;
      Core.push();
      Core.ui.toast('محتاجين لاعبين تانيين نكمل · الغرفة والسكور زي ما هما', 5200);
      return;
    }
    h.state.round = (h.state.round || 0) + 1;
    var shayeb = shayebCardFor(h.state.settings);
    secret.shayeb = shayeb;
    secret.drawnSeq = 0;

    /* الترتيب: اللي بعد الموزّع بياخد الورقة الزيادة وهو اللي يبدأ */
    var order = live.map(function (p) { return p.pid; });
    secret.order = order;
    var startIdx = 0;
    if (secret.starterPid) {
      var at = order.indexOf(secret.starterPid);
      if (at >= 0) startIdx = (at + 1) % order.length;
    }
    secret.starterPid = order[startIdx];

    var deck = buildDeck(shayeb);
    secret.hands = {};
    order.forEach(function (pid) { secret.hands[pid] = []; });
    for (var i = 0; i < deck.length; i++) secret.hands[order[(startIdx + i) % order.length]].push(deck[i]);

    /* المرحلة الأولى: كل واحد ينزّل أزواجه بنفسه في ٦٠ ثانية */
    h.state.phase = 'pairs';
    h.state.data = {
      order: order,
      counts: {},
      pairs: [],
      finished: [],
      turn: null,
      drawn: null,
      lay: null,
      log: ['الجولة ' + h.state.round + ' بدأت · نزّلوا أزواجكم']
    };
    syncCounts(h);
    h.players.forEach(function (p) { if (secret.hands[p.pid]) sendHand(h, p.pid); });
    Core.push();
    Core.startTicker(PAIRS_MS, function () { beginTurns(h); });
  }

  /* ---------- مرحلة الأزواج ---------- */
  var PAIRS_MS = 60000;

  /* أعلى رتبة عند اللاعب ليها زوج في إيده (0 = مفيش) */
  function pairRank(hand) {
    for (var i = 0; i < (hand || []).length; i++) {
      for (var j = i + 1; j < hand.length; j++) {
        if (hand[i].r === hand[j].r) return hand[i].r;
      }
    }
    return 0;
  }
  function anyPairLeft() {
    return secret.order.some(function (pid) { return pairRank(secret.hands[pid]) > 0; });
  }
  /* بينزّل زوج من إيد اللاعب على الطاولة */
  function layFromHand(h, pid, rank) {
    var hand = secret.hands[pid];
    if (!hand || !hand.length) return false;
    var r = rank || pairRank(hand);
    if (!r) return false;
    var idx = [], i;
    for (i = 0; i < hand.length && idx.length < 2; i++) if (hand[i].r === r) idx.push(i);
    if (idx.length < 2) return false;
    var a = hand[idx[0]], b = hand[idx[1]];
    hand.splice(idx[1], 1);
    hand.splice(idx[0], 1);
    h.state.data.pairs.push({ pid: pid, r: r, a: a, b: b });
    h.state.data.log.push(pidName(h, pid) + ' نزّل ' + rankWord(r));
    if (h.state.data.log.length > 40) h.state.data.log.shift();
    syncCounts(h);
    sendHand(h, pid);
    if (!hand.length && h.state.data.finished.indexOf(pid) < 0) h.state.data.finished.push(pid);
    return true;
  }

  /* خلصنا الأزواج؟ نبدأ الأدوار */
  function beginTurns(h) {
    if (h.state.phase !== 'pairs') return;
    Core.stopTicker();
    secret.order.forEach(function (pid) {
      if (!(secret.hands[pid] || []).length && h.state.data.finished.indexOf(pid) < 0) h.state.data.finished.push(pid);
    });
    h.state.phase = 'table';
    h.state.data.log.push('مرحلة الأدوار بدأت');
    syncCounts(h);
    var first = firstWithCards(secret.order, secret.order.indexOf(secret.starterPid) - 1);
    if (!first || leftWithCards() <= 1) { endRound(h); return; }
    beginTurn(h, first);
  }

  function firstWithCards(order, fromIdx) {
    for (var k = 1; k <= order.length; k++) {
      var pid = order[((fromIdx + k) % order.length + order.length) % order.length];
      if ((secret.hands[pid] || []).length) return pid;
    }
    return null;
  }
  function leftWithCards() {
    return secret.order.filter(function (pid) { return (secret.hands[pid] || []).length > 0; }).length;
  }
  function nextTurnPid(fromPid) {
    var order = secret.order;
    var i = order.indexOf(fromPid);
    if (i < 0) return null;
    for (var k = 1; k <= order.length; k++) {
      var q = order[(i + k) % order.length];
      if ((secret.hands[q] || []).length) return q;
    }
    return null;
  }
  /* أقرب لاعب بعده لسه معاه ورق */
  function targetPid(pid) {
    var order = secret.order;
    var i = order.indexOf(pid);
    if (i < 0) return null;
    for (var k = 1; k < order.length; k++) {
      var q = order[(i + k) % order.length];
      if ((secret.hands[q] || []).length) return q;
    }
    return null;
  }

  function beginTurn(h, pid) {
    h.state.data.turn = pid;
    secret.turnAt = Date.now();
    syncCounts(h);
    var ms = Math.max(5, h.state.settings.secs || 10) * 1000;
    Core.startTicker(ms, function () { autoDraw(h, pid); });
    Core.push();
  }

  /* السحب: المضيف هو اللي بيحرّك الورقة */
  function doDraw(h, pid) {
    if (h.state.phase !== 'table') return false;
    if (h.state.data.turn !== pid) return false;
    if (h.state.data.lay) return false;
    var from = targetPid(pid);
    if (!from) return false;
    var fromHand = secret.hands[from];
    var myHand = secret.hands[pid];
    if (!fromHand.length || !myHand) return false;

    var idx = Math.floor(Math.random() * fromHand.length);
    var card = fromHand.splice(idx, 1)[0];
    myHand.push(card);

    secret.drawnSeq++;
    var seq = secret.drawnSeq;
    /* الورقة يشوفها اللي سحب واللي سحب منه بس */
    var drewMsg = { t: 'drew', round: h.state.round, seq: seq, card: card, from: pidName(h, from), by: pidName(h, pid) };
    Core.sendPrivate(pid, drewMsg);
    if (from !== pid) Core.sendPrivate(from, drewMsg);
    h.state.data.drawn = { by: pid, from: from, seq: seq };

    var log = h.state.data.log;
    log.push(pidName(h, pid) + ' سحب ورقة من ' + pidName(h, from));
    if (log.length > 40) log.shift();

    if (!fromHand.length && h.state.data.finished.indexOf(from) < 0) h.state.data.finished.push(from);
    sendHand(h, from);

    if (h.state.settings.shuffle) {
      secret.hands[from] = shuffle(secret.hands[from]);
      secret.hands[pid] = shuffle(secret.hands[pid]);
    }

    syncCounts(h);
    /* الورقة كوّنت زوج؟ عنده ١٠ ثواني ينزّله بنفسه، وبعدها بينزل لوحده */
    var r = pairRank(myHand);
    if (r) {
      h.state.data.lay = { by: pid, r: r };
      Core.startTicker(LAY_MS, function () { finishLay(h, pid, true); });
      Core.push();
      return true;
    }
    sendHand(h, pid);
    advance(h, pid);
    return true;
  }

  var LAY_MS = 10000;

  /* قفل نافذة الزوج وانتقال الدور */
  function finishLay(h, pid, auto) {
    if (h.state.phase !== 'table') return;
    var lay = h.state.data.lay;
    if (!lay || lay.by !== pid) return;
    Core.stopTicker();
    layFromHand(h, pid, lay.r);
    if (auto) h.state.data.log.push(pidName(h, pid) + ' الزوج نزل لوحده');
    h.state.data.lay = null;
    advance(h, pid);
  }

  /* بعد السحب/الزوج: خروج اللاعبين وانتقال الدور أو نهاية الجولة */
  function advance(h, pid) {
    var finished = h.state.data.finished;
    if (!(secret.hands[pid] || []).length && finished.indexOf(pid) < 0) finished.push(pid);
    sendHand(h, pid);
    syncCounts(h);
    if (leftWithCards() <= 1) { endRound(h); return; }
    var nx = nextTurnPid(pid);
    if (!nx) { endRound(h); return; }
    beginTurn(h, nx);
  }

  function autoDraw(h, pid) {
    if (h.state.phase !== 'table' || h.state.data.turn !== pid) return;
    doDraw(h, pid);
  }

  /* ---------- نهاية الجولة ---------- */
  /* الأول ٣٠٠، التاني ١٥٠، التالت ٧٥، والباقي (وآخرهم اللي معاه الشايب) ٢٥ */
  function ladder(place, total) {
    if (place >= total) return 25;
    if (place === 1) return 300;
    if (place === 2) return 150;
    if (place === 3) return 75;
    return 25;
  }

  function endRound(h) {
    /* الجولة بتتحسب مرة واحدة بس مهما اتنادت */
    if (secret.endedRound === h.state.round) return;
    secret.endedRound = h.state.round;
    Core.stopTicker();
    var finished = h.state.data.finished.slice();
    var survivor = null;
    secret.order.forEach(function (pid) {
      if ((secret.hands[pid] || []).length && finished.indexOf(pid) < 0) survivor = pid;
    });
    if (survivor && finished.indexOf(survivor) < 0) finished.push(survivor);

    var total = secret.order.length;
    var results = finished.map(function (pid, i) {
      var pts = ladder(i + 1, total);
      var p = h.players.filter(function (x) { return x.pid === pid; })[0];
      if (p) p.score = (p.score || 0) + pts;
      return { pid: pid, name: pidName(h, pid), place: i + 1, pts: pts, cards: (secret.hands[pid] || []).length };
    });

    var last = results[results.length - 1];
    h.state.data.turn = null;
    h.state.data.results = results;
    h.state.data.shayeb = secret.shayeb;
    h.state.data.log.push((last ? last.name : '—') + ' فضل معاه الشايب');
    h.state.phase = 'roundend';
    h.state.remain = 0;

    if ((h.state.round || 0) >= (h.state.settings.rounds || 5)) {
      h.state.phase = 'gameend';
      h.state.data.winners = topWinners(h);
    }
    Core.push();
  }

  function topWinners(h) {
    var best = -1;
    h.players.forEach(function (p) { if ((p.score || 0) > best) best = p.score || 0; });
    return h.players.filter(function (p) { return (p.score || 0) === best; })
      .map(function (p) { return { pid: p.pid, name: p.name, score: p.score || 0 }; });
  }

  /* ---------- الأحداث ---------- */
  function onAction(h, msg, p) {
    if (msg.t === 'start' && h.state.phase === 'lobby') { startGame(h); return; }
    /* مرحلة الأزواج: اللاعب بينزّل زوجه بنفسه، والهوست يقدر يبدأ الأدوار بدري */
    if (msg.t === 'lay' && h.state.phase === 'pairs') {
      if (layFromHand(h, p.pid, msg.rank)) {
        if (!anyPairLeft()) { beginTurns(h); return; }
        Core.push();
      }
      return;
    }
    if (msg.t === 'go' && h.state.phase === 'pairs') {
      if (p.pid !== h.state.host) return;
      beginTurns(h);
      return;
    }
    /* نافذة الزوج بعد السحب */
    if (msg.t === 'lay' && h.state.phase === 'table') {
      if (h.state.data.lay && h.state.data.lay.by === p.pid) finishLay(h, p.pid, false);
      return;
    }
    if (msg.t === 'draw' && h.state.phase === 'table') {
      if (h.state.data.turn !== p.pid) return;
      doDraw(h, p.pid);
      return;
    }
    if (msg.t === 'next' && h.state.phase === 'roundend') { startRound(h); return; }
    if (msg.t === 'again' && h.state.phase === 'gameend') { startGame(h); return; }
    if (msg.t === 'lobby') { Core.stopTicker(); secret.hands = {}; secret.order = []; return; }
  }

  function onHello(h, p) {
    if (h.state.phase === 'lobby') return;
    if (secret.hands[p.pid]) sendHand(h, p.pid);
    else Core.sendPrivate(p.pid, { t: 'late' });
  }

  function beforePush(h) {
    if (h.state.phase === 'table') syncCounts(h);
  }

  /* ---------- عميل ---------- */
  var my = { round: 0, cards: [], drew: null };
  var bound = false, lastAsk = 0;

  function onPrivate(p) {
    if (p.t === 'hand') { my.round = p.round; my.cards = p.cards || []; Core.render(); }
    else if (p.t === 'drew') { my.drew = p; Core.render(); }
    else if (p.t === 'late') { Core.ui.toast('الجولة شغالة · هتلعب مع الجولة اللي بعدها', 4200); }
  }

  function bind() {
    if (bound) return;
    bound = true;
    var draw = $('#btn-sy-draw');
    if (draw) draw.addEventListener('click', function () { Core.act({ t: 'draw' }); });
    var lay = $('#btn-sy-lay');
    if (lay) lay.addEventListener('click', function () {
      var st = Core.getState();
      var rank = st && st.data && st.data.lay ? st.data.lay.r : 0;
      Core.act({ t: 'lay', rank: rank });
    });
    var go = $('#btn-sy-go');
    if (go) go.addEventListener('click', function () { Core.act({ t: 'go' }); });
    var nx = $('#btn-sy-next');
    if (nx) nx.addEventListener('click', function () { Core.act({ t: 'next' }); });
    var ag = $('#btn-sy-again');
    if (ag) ag.addEventListener('click', function () { Core.act({ t: 'again' }); });
  }

  /* ---------- الورق: وش حقيقي بكل نقطة في مكانها ---------- */
  var PIPS = {
    1: [[2, 4]],
    2: [[2, 1], [2, 7]],
    3: [[2, 1], [2, 4], [2, 7]],
    4: [[1, 1], [3, 1], [1, 7], [3, 7]],
    5: [[1, 1], [3, 1], [2, 4], [1, 7], [3, 7]],
    6: [[1, 1], [3, 1], [1, 4], [3, 4], [1, 7], [3, 7]],
    7: [[1, 1], [3, 1], [2, 2.4], [1, 4], [3, 4], [1, 7], [3, 7]],
    8: [[1, 1], [3, 1], [2, 2.4], [1, 4], [3, 4], [2, 5.6], [1, 7], [3, 7]],
    9: [[1, 1], [3, 1], [1, 3.2], [3, 3.2], [2, 4], [1, 4.8], [3, 4.8], [1, 7], [3, 7]],
    10: [[1, 1], [3, 1], [2, 2.2], [1, 3.1], [3, 3.1], [1, 4.9], [3, 4.9], [2, 5.8], [1, 7], [3, 7]]
  };
  /* رسمة الولد والبنت والشايب: صورة شخصية زي الكوتشينة الحقيقية، مش كلام */
  var CREAM = '#fbf7ee';
  function courtSvg(r) {
    var hat;
    if (r === 13) {
      /* الشايب: تاج بثلاث رؤوس وصليب فوقه */
      hat = '<path d="M10.8 20 L12.2 8.8 L16.3 14.6 L20 5.2 L23.7 14.6 L27.8 8.8 L29.2 20 Z"/>' +
            '<path d="M20 2.4 L20 5 M18.6 3.7 L21.4 3.7" stroke="' + CREAM + '" stroke-width="1.2" stroke-linecap="round" fill="none"/>';
    } else if (r === 12) {
      /* البنت: تاج مدوّر بثلاث لآلئ */
      hat = '<path d="M11.2 20 C11.2 12.2 14.6 8 20 8 C25.4 8 28.8 12.2 28.8 20 Z"/>' +
            '<circle cx="14.6" cy="9.4" r="1.5"/><circle cx="20" cy="6.2" r="1.7"/><circle cx="25.4" cy="9.4" r="1.5"/>';
    } else {
      /* الولد: طاقية بريشة على الشمال */
      hat = '<path d="M11.8 20 C11.8 13.4 15.2 10.6 20 10.6 C24.8 10.6 28.2 13.4 28.2 20 Z"/>' +
            '<path d="M15.6 11.6 C11.6 8.2 9.4 6.2 9.2 4.4 C12.4 5.2 15.4 7.6 17 10.4 Z"/>';
    }
    return '<svg viewBox="0 0 40 60" aria-hidden="true">' +
      '<path d="M7.6 58.6 C7.6 45.8 13.4 39.4 20 39.4 C26.6 39.4 32.4 45.8 32.4 58.6 Z"/>' +
      '<circle cx="20" cy="27.6" r="7.5"/>' +
      '<path d="M12.6 44.8 L20 52 L27.4 44.8" fill="none" stroke="' + CREAM + '" stroke-width="1.7" stroke-linecap="round"/>' +
      '<circle cx="17" cy="26.8" r="1.05" fill="' + CREAM + '"/><circle cx="23" cy="26.8" r="1.05" fill="' + CREAM + '"/>' +
      hat +
      '</svg>';
  }

  function cardEl(c, size) {
    var suit = SUITS[c.s];
    var d = document.createElement('span');
    d.className = 'sy-card' + (suit.red ? ' red' : '') + (c.r >= 11 ? ' court' : '') + (c.r === 1 ? ' ace' : '') + (size ? ' ' + size : '');
    d.setAttribute('data-key', c.r + '-' + c.s);
    ['tl', 'br'].forEach(function (pos) {
      var k = document.createElement('span');
      k.className = 'corner ' + pos;
      var b = document.createElement('b'); b.textContent = rankShort(c.r);
      var i = document.createElement('i'); i.textContent = suit.ch;
      k.appendChild(b); k.appendChild(i);
      d.appendChild(k);
    });
    var body = document.createElement('span');
    body.className = 'body';
    if (c.r === 1) {
      var one = document.createElement('span');
      one.className = 'pip big';
      one.style.left = '50%'; one.style.top = '50%';
      one.textContent = suit.ch;
      body.appendChild(one);
    } else if (c.r <= 10) {
      (PIPS[c.r] || []).forEach(function (pos) {
        var p = document.createElement('span');
        p.className = 'pip' + (pos[1] > 4 ? ' inv' : '');
        p.style.left = (33 + (pos[0] - 1) * 17) + '%';
        p.style.top = (15 + (pos[1] - 1) / 6 * 70) + '%';
        p.textContent = suit.ch;
        body.appendChild(p);
      });
    } else {
      var fig = document.createElement('span');
      fig.className = 'fig';
      fig.innerHTML = courtSvg(c.r);
      body.appendChild(fig);
    }
    d.appendChild(body);
    return d;
  }

  function backEl(cls) {
    var b = document.createElement('span');
    b.className = 'sy-back' + (cls ? ' ' + cls : '');
    return b;
  }

  /* ---------- الحركة ---------- */
  var reduceMotion = false;
  try { reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
  var fxBox = null;
  function fxLayer() {
    if (fxBox && document.body.contains(fxBox)) return fxBox;
    fxBox = document.createElement('div');
    fxBox.className = 'sy-fx';
    document.body.appendChild(fxBox);
    return fxBox;
  }
  function rectOf(el) {
    if (!el || !el.getBoundingClientRect) return null;
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }
  /* ورقة بتطير من يد للطاولة وبتتقلب في النص */
  function flyCard(from, to, card) {
    if (reduceMotion || !from || !to || !card) return;
    var layer = fxLayer();
    var box = document.createElement('div');
    box.className = 'sy-fly';
    box.style.left = from.x + 'px';
    box.style.top = from.y + 'px';
    box.style.width = from.w + 'px';
    box.style.height = from.h + 'px';
    box.style.setProperty('--cw', from.w + 'px');
    var face = cardEl(card);
    face.className += ' fly-face';
    box.appendChild(backEl('fly-back'));
    box.appendChild(face);
    layer.appendChild(box);
    var dx = to.x - from.x, dy = to.y - from.y;
    var sc = Math.max(0.7, Math.min(2.4, to.w / from.w));
    var mid = (1 + sc) / 2;
    var a = box.animate([
      { transform: 'translate(0px,0px) scale(1) rotateY(0deg)' },
      { transform: 'translate(' + (dx * 0.55) + 'px,' + (dy * 0.55 - 30) + 'px) scale(' + mid + ') rotateY(92deg)', offset: 0.55 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sc + ') rotateY(180deg)' }
    ], { duration: 540, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both' });
    var kill = function () { if (box.parentNode) box.parentNode.removeChild(box); };
    a.onfinish = kill;
    a.oncancel = kill;
  }
  /* الكروت اللي فضلت في إيدي بتتحرك لمكانها الجديد */
  function flipMove(el, from) {
    if (reduceMotion || !from) return;
    var to = rectOf(el);
    if (!to) return;
    var dx = from.x - to.x, dy = from.y - to.y;
    if (Math.abs(dx) < 1.5 && Math.abs(dy) < 1.5) return;
    el.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'translate(0,0)' }],
      { duration: 300, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }
  /* الزوج بينزل على الطاولة */
  function dropPair(el, from) {
    if (reduceMotion || !el) return;
    var to = rectOf(el);
    if (!to) return;
    var dx = 0, dy = -20;
    if (from) { dx = from.x + from.w / 2 - (to.x + to.w / 2); dy = from.y + from.h / 2 - (to.y + to.h / 2); }
    el.animate([
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.72) rotate(-7deg)', opacity: 0.15 },
      { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 }
    ], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  /* توزيع أول الجولة */
  function dealIn(els) {
    if (reduceMotion) return;
    els.forEach(function (el, i) {
      el.animate([
        { transform: 'translate(0,-30px) scale(.68) rotateY(72deg)', opacity: 0 },
        { transform: 'translate(0,0) scale(1) rotateY(0deg)', opacity: 1 }
      ], { duration: 340, delay: i * 42, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    });
  }
  function pop(el) {
    if (reduceMotion || !el) return;
    el.animate([
      { transform: 'scale(.7) rotateY(-60deg)', opacity: 0 },
      { transform: 'scale(1.06) rotateY(0deg)', opacity: 1, offset: 0.75 },
      { transform: 'scale(1) rotateY(0deg)', opacity: 1 }
    ], { duration: 420, easing: 'ease-out' });
  }

  /* ---------- رسم ---------- */
  function targetFor(state, pid) {
    var order = (state.data.order || []).slice();
    var counts = state.data.counts || {};
    var i = order.indexOf(pid);
    if (i < 0) return null;
    for (var k = 1; k < order.length; k++) {
      var q = order[(i + k) % order.length];
      if ((counts[q] || 0) > 0) return q;
    }
    return null;
  }
  function nameOf(state, pid) {
    var p = state.players.filter(function (x) { return x.pid === pid; })[0];
    return p ? p.name : 'لاعب';
  }
  function oppBox(pid) { return $('#sy-opps [data-pid="' + pid + '"]'); }

  var prev = { round: 0, pairs: '', turn: null, drawnSeq: 0 };

  /* ---------- المرحلة ١: نزّل أزواجك ---------- */
  function dupRank(hand, r) {
    var n = 0;
    for (var i = 0; i < hand.length; i++) if (hand[i].r === r) n++;
    return n >= 2;
  }
  function firstPair(hand) {
    for (var i = 0; i < hand.length; i++) if (dupRank(hand, hand[i].r)) return hand[i].r;
    return 0;
  }

  function renderPairs(state, ctx) {
    Core.ui.show('s-shayeb');
    var mePid = ctx.me.pid;
    var d = state.data || {};
    var order = d.order || [];
    var counts = d.counts || {};
    var mine = order.indexOf(mePid) >= 0;
    var okHand = my.round === state.round && mine;

    $('#sy-round').textContent = 'المرحلة ١ · نزّل أزواجك';
    var turnEl = $('#sy-turn');
    turnEl.textContent = 'الجولة ' + Core.ui.arNum(state.round) + ' من ' + Core.ui.arNum(state.settings.rounds || 5);
    turnEl.classList.remove('mine');

    var opps = $('#sy-opps');
    opps.innerHTML = '';
    state.players.forEach(function (p) {
      if (p.pid === mePid) return;
      if (order.length && order.indexOf(p.pid) < 0) return;
      var box = document.createElement('div');
      box.className = 'sy-opp' + ((counts[p.pid] || 0) === 0 ? ' out' : '');
      box.setAttribute('data-pid', p.pid);
      var head = document.createElement('div');
      head.className = 'sy-opp-h';
      var av = document.createElement('span'); av.className = 'sk-av'; av.textContent = (p.name || '?').slice(0, 1);
      var nm = document.createElement('b'); nm.textContent = p.name;
      var sc = document.createElement('span'); sc.className = 'sy-opp-score'; sc.textContent = (p.score || 0) + '';
      head.appendChild(av); head.appendChild(nm); head.appendChild(sc);
      box.appendChild(head);
      var hand = document.createElement('div');
      hand.className = 'sy-opp-hand';
      var cn = document.createElement('span'); cn.className = 'sy-cnt';
      cn.textContent = (counts[p.pid] || 0) === 0 ? 'خلص' : Core.ui.arNum(counts[p.pid] || 0) + ' ورقة';
      hand.appendChild(cn);
      box.appendChild(hand);
      opps.appendChild(box);
    });

    var pairs = d.pairs || [];
    var pbox = $('#sy-pairs');
    pbox.innerHTML = '';
    $('#sy-pairs-n').textContent = Core.ui.arNum(pairs.length);
    if (!pairs.length) {
      var e = document.createElement('span'); e.className = 'sy-empty'; e.textContent = 'لسه مفيش أزواج نزلت';
      pbox.appendChild(e);
    } else {
      pairs.slice(-14).forEach(function (t) {
        var g = document.createElement('span');
        g.className = 'sy-pair' + (t.pid === mePid ? ' mine' : '');
        g.appendChild(cardEl(t.a, 'small'));
        g.appendChild(cardEl(t.b, 'small'));
        pbox.appendChild(g);
      });
    }

    $('#sy-drawn').hidden = true;

    $('#sy-my-av').textContent = (nameOf(state, mePid) || '?').slice(0, 1);
    $('#sy-my-name').textContent = nameOf(state, mePid) + ' (إنت)';
    var hand = $('#sy-hand');
    hand.innerHTML = '';
    var r = 0;
    if (!mine) {
      var w = document.createElement('span'); w.className = 'sy-empty'; w.textContent = 'بتتفرج · هتلعب مع الجولة اللي بعدها';
      hand.appendChild(w);
    } else if (!okHand) {
      var w2 = document.createElement('span'); w2.className = 'sy-empty'; w2.textContent = 'بنجهز ورقك…';
      hand.appendChild(w2);
      askHand();
    } else if (!my.cards.length) {
      var w3 = document.createElement('span'); w3.className = 'sy-empty'; w3.textContent = 'خلصت ورقك · نجحت من الجولة 🎉';
      hand.appendChild(w3);
    } else {
      r = firstPair(my.cards);
      my.cards.slice().sort(function (a, b) { return a.r - b.r || a.s - b.s; }).forEach(function (c) {
        var el = cardEl(c);
        if (dupRank(my.cards, c.r)) {
          el.className += ' dup';
          el.addEventListener('click', function () { Core.act({ t: 'lay', rank: c.r }); });
        }
        hand.appendChild(el);
      });
    }
    $('#sy-my-count').textContent = Core.ui.arNum(okHand ? my.cards.length : (counts[mePid] || 0)) + ' ورقة';

    var hint = $('#sy-hint');
    if (!mine) hint.textContent = 'بتتفرج · الجولة اللي بعدها هتلعب فيها';
    else if (!my.cards.length) hint.textContent = 'خلصت أزواجك وورقك · نجحت';
    else if (r) hint.textContent = 'دوس على أي كارت عنده توأم عشان تنزّل الزوج · فاضل ' + Core.ui.arNum(Math.ceil((state.remain || 0) / 1000)) + ' ثانية';
    else hint.textContent = 'مفيش أزواج في إيدك · استنى بداية الأدوار';
    $('#sy-hand').classList.toggle('pairs-mode', !!r);

    var drawBtn = $('#btn-sy-draw');
    if (drawBtn) drawBtn.hidden = true;
    var layBtn = $('#btn-sy-lay');
    if (layBtn) {
      layBtn.hidden = !r;
      layBtn.textContent = r ? 'نزّل زوج ' + rankShort(r) : 'نزّل الزوج';
    }
    var goBtn = $('#btn-sy-go');
    if (goBtn) {
      goBtn.hidden = !ctx.isHost;
      goBtn.textContent = 'يلا نبدأ الأدوار';
    }
    $('#sy-actions').hidden = !(r || ctx.isHost);

    tick(state);

    var log = $('#sy-log');
    log.innerHTML = '';
    (d.log || []).slice(-6).forEach(function (line) {
      var li = document.createElement('li');
      li.textContent = line;
      log.appendChild(li);
    });

    var newCards = $$('#sy-hand .sy-card');
    if (state.round !== prev.round) dealIn(newCards);
    prev.round = state.round;
    prev.pairs = '';
    prev.turn = null;
  }

  function render(state, ctx) {
    bind();
    if (state.phase === 'roundend' || state.phase === 'gameend') { renderEnd(state, ctx); return; }
    if (state.phase === 'pairs') { renderPairs(state, ctx); return; }
    Core.ui.show('s-shayeb');

    var mePid = ctx.me.pid;
    var d = state.data || {};
    var order = d.order || [];
    var counts = d.counts || {};
    var turn = d.turn;
    var mine = order.indexOf(mePid) >= 0;
    var myTurn = turn === mePid;
    var myTarget = myTurn ? targetFor(state, mePid) : null;

    /* مكان الكروت الحالية قبل ما نعيد بناء الشاشة */
    var oldRects = {};
    $$('#sy-hand .sy-card').forEach(function (el) {
      var k = el.getAttribute('data-key');
      if (k) oldRects[k] = rectOf(el);
    });
    var oldPairKeys = prev.pairs ? prev.pairs.split('|') : [];
    var oldOppRects = {};
    $$('#sy-opps [data-pid]').forEach(function (el) { oldOppRects[el.getAttribute('data-pid')] = rectOf(el); });

    $('#sy-round').textContent = 'جولة ' + Core.ui.arNum(state.round || 1) + ' من ' + Core.ui.arNum(state.settings.rounds || 5);
    var turnEl = $('#sy-turn');
    if (!turn) turnEl.textContent = '—';
    else if (myTurn) turnEl.textContent = 'دورك';
    else turnEl.textContent = nameOf(state, turn) + ' بيلعب';
    turnEl.classList.toggle('mine', !!myTurn);

    /* اللي قبالي */
    var opps = $('#sy-opps');
    opps.innerHTML = '';
    state.players.forEach(function (p) {
      if (p.pid === mePid) return;
      if (order.length && order.indexOf(p.pid) < 0) return;
      var box = document.createElement('div');
      box.className = 'sy-opp' + (p.pid === turn ? ' turn' : '') + ((counts[p.pid] || 0) === 0 ? ' out' : '');
      if (myTurn && p.pid === myTarget) box.className += ' target';
      box.setAttribute('data-pid', p.pid);
      var head = document.createElement('div');
      head.className = 'sy-opp-h';
      var av = document.createElement('span'); av.className = 'sk-av'; av.textContent = (p.name || '?').slice(0, 1);
      var nm = document.createElement('b'); nm.textContent = p.name;
      var sc = document.createElement('span'); sc.className = 'sy-opp-score'; sc.textContent = (p.score || 0) + '';
      head.appendChild(av); head.appendChild(nm); head.appendChild(sc);
      box.appendChild(head);
      var hand = document.createElement('div');
      hand.className = 'sy-opp-hand';
      if ((counts[p.pid] || 0) === 0) {
        var out = document.createElement('span'); out.className = 'sy-out'; out.textContent = 'خرج';
        hand.appendChild(out);
      } else {
        var fan = document.createElement('span');
        fan.className = 'sy-fan';
        for (var i = 0; i < Math.min(counts[p.pid] || 0, 9); i++) {
          var bk = backEl('mini');
          bk.style.marginInlineStart = i ? '-11px' : '0';
          bk.style.zIndex = String(i);
          fan.appendChild(bk);
        }
        hand.appendChild(fan);
        var cn = document.createElement('span'); cn.className = 'sy-cnt'; cn.textContent = Core.ui.arNum(counts[p.pid] || 0);
        hand.appendChild(cn);
      }
      box.appendChild(hand);
      if (myTurn && p.pid === myTarget) {
        var t = document.createElement('span'); t.className = 'sy-take'; t.textContent = 'اسحب من هنا';
        box.appendChild(t);
      }
      opps.appendChild(box);
    });

    /* الطاولة */
    var pairs = d.pairs || [];
    var pbox = $('#sy-pairs');
    pbox.innerHTML = '';
    $('#sy-pairs-n').textContent = Core.ui.arNum(pairs.length);
    var pairKeys = [];
    if (!pairs.length) {
      var e = document.createElement('span'); e.className = 'sy-empty'; e.textContent = 'لسه مفيش أزواج نزلت';
      pbox.appendChild(e);
    } else {
      pairs.forEach(function (t) {
        var g = document.createElement('span');
        var key = t.pid + '-' + t.r;
        pairKeys.push(key);
        g.className = 'sy-pair' + (t.pid === mePid ? ' mine' : '');
        g.setAttribute('data-key', key);
        g.appendChild(cardEl(t.a, 'small'));
        g.appendChild(cardEl(t.b, 'small'));
        pbox.appendChild(g);
      });
    }

    /* الورقة اللي اتسحبت */
    var dr = $('#sy-drawn');
    var showDrawn = my.drew && my.drew.round === state.round && d.drawn && my.drew.seq === d.drawn.seq;
    if (showDrawn) {
      dr.hidden = false;
      dr.innerHTML = '';
      dr.appendChild(cardEl(my.drew.card));
      var txt = document.createElement('span');
      txt.className = 'sy-drawn-txt';
      txt.textContent = d.drawn.by === mePid
        ? 'سحبتها من ' + nameOf(state, d.drawn.from)
        : nameOf(state, d.drawn.by) + ' سحب منك ' + cardText(my.drew.card);
      dr.appendChild(txt);
    } else {
      dr.hidden = true;
    }

    /* إيدي */
    var okHand = my.round === state.round && mine;
    $('#sy-my-av').textContent = (nameOf(state, mePid) || '?').slice(0, 1);
    $('#sy-my-name').textContent = nameOf(state, mePid) + ' (إنت)';
    $('#sy-my-count').textContent = Core.ui.arNum(okHand ? my.cards.length : (counts[mePid] || 0)) + ' ورقة';
    var hand = $('#sy-hand');
    hand.innerHTML = '';
    if (!mine) {
      var w = document.createElement('span'); w.className = 'sy-empty'; w.textContent = 'بتتفرج · هتلعب مع الجولة اللي بعدها';
      hand.appendChild(w);
    } else if (!okHand) {
      var w2 = document.createElement('span'); w2.className = 'sy-empty'; w2.textContent = 'بنجهز ورقك…';
      hand.appendChild(w2);
      askHand();
    } else if (!my.cards.length) {
      var w3 = document.createElement('span'); w3.className = 'sy-empty'; w3.textContent = 'خلصت ورقك · نجحت من الجولة 🎉';
      hand.appendChild(w3);
    } else {
      my.cards.slice().sort(function (a, b) { return a.r - b.r || a.s - b.s; }).forEach(function (c) {
        hand.appendChild(cardEl(c));
      });
    }

    /* التلميح */
    var lay = d.lay;
    var myLay = !!(lay && lay.by === mePid);
    var hint = $('#sy-hint');
    if (!mine) hint.textContent = 'الجولة شغالة · استنى لحد ما تخلص';
    else if (myLay) hint.textContent = 'الورقة كوّنت زوج · نزّله على الطاولة (فاضل ' + Core.ui.arNum(Math.ceil((state.remain || 0) / 1000)) + ' ثانية)';
    else if (lay) hint.textContent = 'مستنيين ' + nameOf(state, lay.by) + ' ينزّل الزوج';
    else if (myTurn) {
      hint.textContent = myTarget
        ? 'دورك · اسحب ورقة مخفية من ' + nameOf(state, myTarget)
        : 'دورك · مفيش حد بعدك معاه ورق';
    } else if (turn && targetFor(state, turn) === mePid) {
      hint.textContent = nameOf(state, turn) + ' هيسحب منك · الورقة اللي هياخدها انت وهو بس اللي تشوفوها';
    } else if (turn) {
      hint.textContent = 'مستنيين ' + nameOf(state, turn);
    } else {
      hint.textContent = '—';
    }

    var drawBtn = $('#btn-sy-draw');
    if (drawBtn) {
      drawBtn.hidden = !(myTurn && myTarget && !myLay);
      drawBtn.textContent = myTarget ? 'اسحب من ' + nameOf(state, myTarget) : 'اسحب';
    }
    var layBtn = $('#btn-sy-lay');
    if (layBtn) {
      layBtn.hidden = !myLay;
      layBtn.textContent = myLay ? 'نزّل زوج ' + rankShort(lay.r) : 'نزّل الزوج';
    }
    var goBtn = $('#btn-sy-go');
    if (goBtn) goBtn.hidden = true;
    $('#sy-actions').hidden = !((myTurn && myTarget && !myLay) || myLay);

    tick(state);

    var log = $('#sy-log');
    log.innerHTML = '';
    (d.log || []).slice(-6).forEach(function (line) {
      var li = document.createElement('li');
      li.textContent = line;
      log.appendChild(li);
    });

    /* ---------- الحركة بعد ما الشاشة اتظبطت ---------- */
    var newCards = $$('#sy-hand .sy-card');
    if (state.round !== prev.round) dealIn(newCards);
    else newCards.forEach(function (el) {
      var k = el.getAttribute('data-key');
      if (oldRects[k]) flipMove(el, oldRects[k]);
    });

    /* الزوج الجديد بينزل من يد صاحبه على الطاولة */
    var newPairKeys = pairKeys.filter(function (k) { return oldPairKeys.indexOf(k) < 0; });
    if (oldPairKeys.length || newPairKeys.length) {
      $$('#sy-pairs .sy-pair').forEach(function (el) {
        var k = el.getAttribute('data-key');
        if (newPairKeys.indexOf(k) < 0) return;
        var owner = k.slice(0, k.lastIndexOf('-'));
        var src = owner === mePid ? rectOf($('#sy-hand')) : (oldOppRects[owner] || rectOf(oppBox(owner)));
        dropPair(el, src);
      });
    }

    /* السحب: الورقة بتطير من اللي اتسحبت منه للطاولة وبتتقلب */
    if (d.drawn && d.drawn.seq !== prev.drawnSeq && my.drew && my.drew.seq === d.drawn.seq) {
      var destCard = $('#sy-drawn .sy-card');
      var fromRect = d.drawn.from === mePid
        ? (oldRects[my.drew.card.r + '-' + my.drew.card.s] || rectOf($('#sy-hand')))
        : (oldOppRects[d.drawn.from] || rectOf(oppBox(d.drawn.from)));
      var toRect = rectOf(destCard) || rectOf($('#sy-drawn'));
      if (destCard && fromRect && toRect && !reduceMotion) {
        /* الورقة بتظهر في النص بعد ما تطير وتتقلب، مش قبلها */
        destCard.style.visibility = 'hidden';
        flyCard(fromRect, toRect, my.drew.card);
        (function (el) {
          setTimeout(function () {
            if (!el) return;
            el.style.visibility = '';
            pop(el);
          }, 500);
        })(destCard);
      } else if (destCard) pop(destCard);
    }

    prev.round = state.round;
    prev.pairs = pairKeys.join('|');
    prev.turn = turn;
    prev.drawnSeq = d.drawn ? d.drawn.seq : 0;
  }

  function askHand() {
    if (Date.now() - lastAsk < 2500) return;
    lastAsk = Date.now();
    Core.act({ t: 'hello', pid: Core.me.pid, name: Core.me.name });
  }

  function tick(state) {
    if (!state || state.phase !== 'table') return;
    var el = $('#sy-clock');
    if (el) {
      var s = Math.max(0, Math.ceil((state.remain || 0) / 1000));
      el.textContent = Core.ui.arNum(s);
      el.classList.toggle('urgent', s <= 3);
    }
    /* اللاعب اللي فصل: بنعدّي دوره لوحده بعد ٤ ثواني (مش فورًا) عشان الجولة ما تقفش،
       لكن ببطء كفاية إن اللعب يبان لو حد رجع */
    if (!Core.isHost()) return;
    var d = state.data || {};
    if (!d.turn || d.lay) return;
    var p = state.players.filter(function (x) { return x.pid === d.turn; })[0];
    if (p && p.connected === false && Date.now() - secret.turnAt > 4000) {
      var h = Core.host;
      if (h && h.state && h.state.phase === 'table' && h.state.data.turn === d.turn && !h.state.data.lay) doDraw(h, d.turn);
    }
  }

  function renderEnd(state, ctx) {
    Core.ui.show('s-shayebend');
    var d = state.data || {};
    var gameOver = state.phase === 'gameend';
    var results = d.results || [];
    var last = results[results.length - 1];
    $('#sy-end-title').textContent = gameOver ? 'اللعبة خلصت' : 'الجولة ' + Core.ui.arNum(state.round) + ' خلصت';
    var sub;
    if (gameOver) {
      var ws = (d.winners || []).map(function (w) { return w.name + ' (' + Core.ui.arNum(w.score) + ')'; });
      sub = ws.length > 1 ? 'تعادل: ' + ws.join(' · ') : 'كسب ' + (ws[0] || '—');
    } else {
      sub = last ? last.name + ' فضل معاه الشايب' : '—';
    }
    $('#sy-end-sub').textContent = sub;

    var sh = $('#sy-shayeb-card');
    sh.innerHTML = '';
    if (d.shayeb) {
      sh.hidden = false;
      sh.appendChild(cardEl(d.shayeb));
      var lbl = document.createElement('span');
      lbl.className = 'sy-shayeb-txt';
      lbl.textContent = 'الشايب كان ' + cardText(d.shayeb) + ' · ' + rankName(d.shayeb.r) + ' ' + SUITS[d.shayeb.s].name;
      sh.appendChild(lbl);
      pop($('#sy-shayeb-card .sy-card'));
    } else sh.hidden = true;

    var list = $('#sy-end-scores');
    list.innerHTML = '';
    if (!gameOver) {
      var head = document.createElement('li');
      head.className = 'sy-sep';
      head.textContent = 'ترتيب الخروج من الجولة';
      list.appendChild(head);
      results.forEach(function (r) {
        var li = document.createElement('li');
        if (r.place === 1) li.className = 'win';
        var w = document.createElement('span'); w.className = 'who';
        w.textContent = Core.ui.arNum(r.place) + '. ' + r.name;
        var pts = document.createElement('span'); pts.className = 'pts'; pts.textContent = '+' + Core.ui.arNum(r.pts);
        li.appendChild(w); li.appendChild(pts);
        list.appendChild(li);
      });
    }
    var totals = state.players.slice().sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
    var sep = document.createElement('li');
    sep.className = 'sy-sep';
    sep.textContent = 'المجموع';
    list.appendChild(sep);
    totals.forEach(function (p) {
      var li = document.createElement('li');
      if (gameOver && (d.winners || []).some(function (w) { return w.pid === p.pid; })) li.className = 'win';
      var w = document.createElement('span'); w.className = 'who';
      w.textContent = p.name + (p.pid === ctx.me.pid ? ' (إنت)' : '');
      var pts = document.createElement('span'); pts.className = 'pts'; pts.textContent = Core.ui.arNum(p.score || 0);
      li.appendChild(w); li.appendChild(pts);
      list.appendChild(li);
    });

    $('#btn-sy-next').hidden = gameOver || !ctx.isHost;
    $('#btn-sy-again').hidden = !gameOver || !ctx.isHost;
    $('#sy-end-wait').hidden = ctx.isHost;
  }

  function rulesHTML() {
    return '<ol>' +
      '<li>شدّة ٥٢ ورقة، بنشيل منها ٣ شياب ويفضل <b>شايب الكبة ♥K</b> بدون زوج · ٤٩ ورقة.</li>' +
      '<li>التوزيع ورقة ورقة، فاللي بعد الموزّع بياخد ورقة زيادة وهو اللي يبدأ.</li>' +
      '<li><b>المرحلة ١ (٦٠ ثانية):</b> كل واحد ينزّل أزواجه بنفسه بالضغط على الكروت المتشابهة (أي نوع مع أي نوع، المهم نفس الرقم). صاحب الغرفة يقدر يبدأ الأدوار بدري لو الكل خلص.</li>' +
      '<li><b>المرحلة ٢:</b> كل لاعب في دوره يسحب ورقة مخفية من اللاعب اللي بعده اللي لسه معاه ورق · الورقة انت وهو بس اللي تشوفوها.</li>' +
      '<li>الورقة كوّنت زوج؟ عندك ١٠ ثواني تنزّله، وبعدها بينزل لوحده. اللي تفرغ إيده يخرج من الجولة.</li>' +
      '<li>الجولة تخلص لما يفضل لاعب واحد معاه ورق · ده اللي معاه الشايب.</li>' +
      '<li>النقط: الأول ٣٠٠، التاني ١٥٠، التالت ٧٥، والباقي ٢٥ · ٥ جولات والأعلى مجموع يكسب.</li>' +
      '<li>مهلة السحب ١٠ ثواني · لو عدت، اللعبة بتسحب لك لوحدها عشان الجولة متقفش.</li>' +
      '</ol><p class="note">اللي عمل الغرفة لازم يفضل فاتح الصفحة · لو حد قفل في نص الجولة، اللعبة بتلعب عنه وتكمّل.</p>';
  }

  return {
    id: 'shayeb',
    title: 'الشايب',
    minPlayers: 3,
    defaultSettings: defaultSettings,
    settingsHTML: settingsHTML,
    bindSettings: bindSettings,
    syncSettings: syncSettings,
    settingsSummary: settingsSummary,
    onAction: onAction,
    onHello: onHello,
    onPrivate: onPrivate,
    beforePush: beforePush,
    render: render,
    tick: tick,
    rulesHTML: rulesHTML
  };
})();
