/* لعبة سكرو: ٤ بطاقات لكل واحد، ذاكرة وحدس، واللي يجمع أقل نقط يكسب */
window.Games = window.Games || {};
window.Games.skroo = (function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var MAXP = 6;
  var LABEL = {
    own: 'بص في ورقتك', other: 'بص في ورقة غيرك', eye: 'عين زايغة',
    give: 'خد بس', blind: 'هات و خد', lookswap: 'بص و بدل', basra: 'بصرة'
  };
  var CMD_VAL = 10; /* كروت الأحكام اللي بتفضل في إيدك = ١٠ نقاط */
  var NO_POWER = { n: 1, neg: 1, skrugreen: 1, skrured: 1 };

  function shuffle(a) {
    var x = a.slice(), i, j, t;
    for (i = x.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = x[i]; x[i] = x[j]; x[j] = t; }
    return x;
  }
  function cardName(c) {
    if (!c) return '';
    if (c.k === 'n') return String(c.v);
    if (c.k === 'neg') return '−1';
    if (c.k === 'skrugreen') return 'سكرو درايفر 0';
    if (c.k === 'skrured') return 'سكرو أحمر 25';
    return String(c.v) + ' · ' + (LABEL[c.k] || '');
  }
  /* ألوان الكروت: أخضر حلو · أصفر متوسط · أحمر وحش */
  function tier(v) { return v <= 5 ? 'good' : v <= 15 ? 'mid' : 'bad'; }
  function buildDeck(withLow) {
    var d = [], v, i;
    if (withLow !== false) for (v = 1; v <= 6; v++) for (i = 0; i < 4; i++) d.push({ v: v, k: 'n' });
    for (i = 0; i < 4; i++) d.push({ v: 7, k: 'own' });
    for (i = 0; i < 4; i++) d.push({ v: 8, k: 'own' });
    for (i = 0; i < 4; i++) d.push({ v: 9, k: 'other' });
    for (i = 0; i < 4; i++) d.push({ v: 10, k: 'other' });
    for (i = 0; i < 4; i++) d.push({ v: 20, k: 'n' });
    for (i = 0; i < 2; i++) d.push({ v: -1, k: 'neg' });
    for (i = 0; i < 2; i++) d.push({ v: 0, k: 'skrugreen' });
    for (i = 0; i < 2; i++) d.push({ v: 25, k: 'skrured' });
    for (i = 0; i < 2; i++) d.push({ v: CMD_VAL, k: 'eye' });
    for (i = 0; i < 1; i++) d.push({ v: CMD_VAL, k: 'give' });
    for (i = 0; i < 4; i++) d.push({ v: CMD_VAL, k: 'blind' });
    for (i = 0; i < 1; i++) d.push({ v: CMD_VAL, k: 'lookswap' });
    for (i = 0; i < 2; i++) d.push({ v: CMD_VAL, k: 'basra' });
    return shuffle(d);
  }
  function handLen(d, pid) { return (d && d.counts && d.counts[pid]) || 4; }

  var secret = {
    deck: [], discard: [], hands: {}, know: {}, drawn: null, held: null,
    power: null, powerCard: null, left: 0, skruBy: null, order: [], look: null
  };
  var mine = { know: {}, drawn: null, held: null, power: null, powerCard: null, look: null, sel: null, bound: false };
  var asked = 0;

  /* ---------- إعدادات ---------- */
  function defaultSettings() { return { rounds: 3, numbers: true }; }
  function settingsHTML() {
    return '' +
      '<div class="field">' +
        '<div class="field-label">عدد الجولات</div>' +
        '<div class="stepper"><button class="rnd" data-step="rounds" data-dir="-1">−</button><output id="out-srounds">3</output><button class="rnd" data-step="rounds" data-dir="1">+</button></div>' +
      '</div>' +
      '<div class="field">' +
        '<div class="field-label">الورق الرقمي من ١ لـ ٦</div>' +
        '<div class="seg" style="max-width:240px"><button class="seg-btn" data-num="1">مع</button><button class="seg-btn" data-num="0">بدون</button></div>' +
      '</div>';
  }
  function bindSettings(root, onChange, get) {
    $$('[data-step]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var s = Object.assign({}, get());
        var dir = parseInt(b.getAttribute('data-dir'), 10);
        s.rounds = Math.max(1, Math.min(8, s.rounds + dir));
        onChange(s);
      });
    });
    $$('[data-num]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var s = Object.assign({}, get());
        s.numbers = b.getAttribute('data-num') === '1';
        onChange(s);
      });
    });
  }
  function syncSettings(root, s) {
    $('#out-srounds', root).textContent = s.rounds;
    $$('[data-num]', root).forEach(function (b) {
      b.classList.toggle('is-on', (b.getAttribute('data-num') === '1') === (s.numbers !== false));
    });
  }
  function settingsSummary(s) { return s.rounds + ' جولات · الورق الرقمي من ١ لـ ٦ ' + (s.numbers === false ? 'بدون' : 'مع'); }

  /* ---------- معرفة اللاعبين ---------- */
  function kKey(owner, slot) { return owner + ':' + slot; }
  function remember(pid, owner, slot, card) {
    secret.know[pid] = secret.know[pid] || {};
    secret.know[pid][kKey(owner, slot)] = { v: card.v, k: card.k };
  }
  function forget(pid, owner, slot) {
    if (secret.know[pid]) delete secret.know[pid][kKey(owner, slot)];
  }
  function forgetAll(owner, slot) {
    Object.keys(secret.know).forEach(function (pid) { forget(pid, owner, slot); });
  }

  function sendKnow(h) {
    h.players.forEach(function (p) {
      if (p.connected === false) return;
      var isCur = h.state.data.turnPid === p.pid;
      Core.sendPrivate(p.pid, {
        t: 'know',
        map: secret.know[p.pid] || {},
        drawn: isCur ? secret.drawn : null,
        held: isCur ? secret.held : null,
        power: isCur ? secret.power : null,
        powerCard: isCur ? secret.powerCard : null,
        look: isCur ? secret.look : null
      });
    });
  }

  function log(h, text) {
    var d = h.state.data;
    d.log = d.log || [];
    d.log.push(text);
    if (d.log.length > 30) d.log = d.log.slice(-30);
  }

  /* ---------- توزيع ---------- */
  function startGame(h) {
    h.state.round = 0;
    h.state.data = { turn: 0, total: h.state.settings.rounds, counts: {}, log: [], order: [], turnCount: 0, extra: -1 };
    h.players.forEach(function (p) { p.score = 0; });
    nextRound(h);
  }

  function nextRound(h) {
    var d = h.state.data;
    if (d.turn >= d.total) { endGame(h); return; }
    d.turn++;
    h.state.round = d.turn;
    d.phase = 'turn'; h.state.phase = 'turn';
    d.turnCount = 0;
    d.turnIdx = -1;
    d.skruBy = null;
    d.reveal = null;
    d.log = [];
    secret.deck = buildDeck(!h.state.settings || h.state.settings.numbers !== false);
    secret.discard = [];
    secret.hands = {};
    secret.know = {};
    secret.drawn = null;
    secret.held = null;
    secret.power = null;
    secret.powerCard = null;
    secret.look = null;
    secret.skruBy = null;

    var players = h.players.filter(function (p) { return p.connected !== false; });
    secret.order = shuffle(players.map(function (p) { return p.pid; }));
    d.order = secret.order;
    players.forEach(function (p) {
      secret.hands[p.pid] = [0, 1, 2, 3].map(function () { return secret.deck.pop(); });
      secret.know[p.pid] = {};
    });
    // أول بطاقتين على اليمين مكشوفين لصاحبهم
    players.forEach(function (p) {
      remember(p.pid, p.pid, 0, secret.hands[p.pid][0]);
      remember(p.pid, p.pid, 1, secret.hands[p.pid][1]);
    });
    // أول كارت في النص
    var first = secret.deck.pop();
    secret.discard.push(first);
    d.counts = {};
    players.forEach(function (p) { d.counts[p.pid] = 4; });
    d.extra = -1;
    log(h, 'بدأنا الجولة ' + d.turn + ' · شفت اتنين من بطاقاتك على اليمين');
    nextTurn(h, true);
  }

  function nextTurn(h, first) {
    var d = h.state.data;
    var n = d.order.length;
    if (!first) {
      if (d.skruBy) {
        if (d.extra <= 0) { reveal(h); return; }
        d.extra--;
      }
    }
    d.turnIdx = (d.turnIdx + 1) % n;
    // لو اللي جايّ هو اللي قال سكرو، نعديه
    if (d.skruBy && d.order[d.turnIdx] === d.skruBy) d.turnIdx = (d.turnIdx + 1) % n;
    d.turnPid = d.order[d.turnIdx];
    d.turnCount++;
    d.phase = 'turn'; h.state.phase = 'turn';
    secret.drawn = null;
    secret.held = null;
    secret.power = null;
    secret.powerCard = null;
    secret.look = null;
    d.deckLeft = secret.deck.length;
    d.top = secret.discard.length ? secret.discard[secret.discard.length - 1] : null;
    Core.push();
    sendKnow(h);
  }

  function drawCard() {
    if (!secret.deck.length) {
      var top = secret.discard.pop();
      secret.deck = shuffle(secret.discard);
      secret.discard = top ? [top] : [];
    }
    return secret.deck.pop();
  }

  function reveal(h) {
    var d = h.state.data;
    Core.stopTicker();
    var players = h.players.filter(function (p) { return p.connected !== false; });
    var hands = {}, totals = {}, lowest = Infinity;
    players.forEach(function (p) {
      var hd = secret.hands[p.pid] || [];
      hands[p.pid] = hd.map(function (c) { return { v: c.v, k: c.k }; });
      totals[p.pid] = hd.reduce(function (s, c) { return s + c.v; }, 0);
      if (totals[p.pid] < lowest) lowest = totals[p.pid];
    });
    var lowPids = players.filter(function (p) { return totals[p.pid] === lowest; }).map(function (p) { return p.pid; });
    var gained = {};
    players.forEach(function (p) {
      var g = lowPids.indexOf(p.pid) >= 0 ? 0 : totals[p.pid];
      if (d.skruBy === p.pid && lowPids.indexOf(p.pid) < 0) g = g * 2;
      gained[p.pid] = g;
      p.score = (p.score || 0) + g;
    });
    d.reveal = { hands: hands, totals: totals, gained: gained, low: lowPids, skruBy: d.skruBy || null };
    d.phase = 'roundend'; h.state.phase = 'roundend';
    d.turnPid = null;
    d.top = secret.discard.length ? secret.discard[secret.discard.length - 1] : null;
    Core.push();
  }

  function endGame(h) {
    h.state.phase = 'gameend';
    h.state.data.reveal = null;
    Core.push();
  }

  /* ---------- أدوار ---------- */
  function takeTurnEnd(h) {
    var d = h.state.data;
    d.deckLeft = secret.deck.length;
    d.top = secret.discard.length ? secret.discard[secret.discard.length - 1] : null;
    nextTurn(h, false);
  }

  function placeCard(h, p, slot, card, fromDrawn) {
    var d = h.state.data;
    var hand = secret.hands[p.pid];
    var old = hand[slot];
    hand[slot] = card;
    secret.discard.push(old);
    // اللي حطها عارف قيمتها، والباقي ما يعرفوش الجديدة
    forgetAll(p.pid, slot);
    remember(p.pid, p.pid, slot, card);
    d.counts[p.pid] = hand.length;
    log(h, p.name + (fromDrawn ? ' سحب وحط البطاقة' : ' خد من النص وحطها'));
    takeTurnEnd(h);
  }

  /* شيل كارت من إيد لاعب (خد بس) وعدّل اللي كل واحد عارفه */
  function shiftKnow(owner, fromSlot) {
    Object.keys(secret.know).forEach(function (obs) {
      var m = secret.know[obs]; if (!m) return;
      var moved = {};
      Object.keys(m).forEach(function (k) {
        if (k.indexOf(owner + ':') !== 0) return;
        var sl = parseInt(k.split(':')[1], 10);
        if (sl === fromSlot) { delete m[k]; return; }
        if (sl > fromSlot) { moved[sl - 1] = m[k]; delete m[k]; }
      });
      Object.keys(moved).forEach(function (sl) { m[owner + ':' + sl] = moved[sl]; });
    });
  }
  function removeSlot(pid, slot) {
    var card = secret.hands[pid].splice(slot, 1)[0];
    shiftKnow(pid, slot);
    return card;
  }
  function endPower(h) {
    secret.power = null; secret.powerCard = null; secret.look = null;
    takeTurnEnd(h);
  }

  function onAction(h, msg, p) {
    var d = h.state.data;
    if (msg.t === 'start' && h.state.phase === 'lobby') { startGame(h); return; }
    if (msg.t === 'next' && h.state.phase === 'roundend') {
      if (d.turn >= d.total) { endGame(h); return; }
      nextRound(h); return;
    }
    if (msg.t === 'again' && h.state.phase === 'gameend') { startGame(h); return; }
    if (d.turnPid !== p.pid) return;

    if (msg.t === 'draw' && d.phase === 'turn') {
      secret.drawn = drawCard();
      d.phase = 'drawn'; h.state.phase = 'drawn';
      Core.push(); sendKnow(h);
      return;
    }
    if (msg.t === 'take' && d.phase === 'turn' && secret.discard.length) {
      secret.held = secret.discard.pop();
      d.phase = 'taken'; h.state.phase = 'taken';
      d.top = secret.discard.length ? secret.discard[secret.discard.length - 1] : null;
      Core.push(); sendKnow(h);
      return;
    }
    if (msg.t === 'place' && (d.phase === 'drawn' || d.phase === 'taken')) {
      var slot = parseInt(msg.slot, 10);
      if (!(slot >= 0 && slot <= 3)) return;
      if (d.phase === 'drawn' && secret.drawn) {
        var c = secret.drawn; secret.drawn = null;
        placeCard(h, p, slot, c, true);
      } else if (d.phase === 'taken' && secret.held) {
        var c2 = secret.held; secret.held = null;
        placeCard(h, p, slot, c2, false);
      }
      return;
    }
    if (msg.t === 'throw' && d.phase === 'drawn' && secret.drawn) {
      var card = secret.drawn;
      secret.drawn = null;
      secret.discard.push(card);
      var pw = NO_POWER[card.k] ? null : card.k;
      if (!pw) { log(h, p.name + ' رمى البطاقة'); takeTurnEnd(h); return; }
      secret.power = pw;
      secret.look = null;
      secret.powerCard = card;
      d.phase = 'power'; h.state.phase = 'power';
      Core.push(); sendKnow(h);
      return;
    }
    if (d.phase === 'power') {
      var hl = function (pid) { return handLen(d, pid); };
      if (msg.t === 'peek') {
        var owner = msg.owner;
        if (!secret.hands[owner]) return;
        var sl = parseInt(msg.slot, 10);
        if (!(sl >= 0 && sl < hl(owner))) return;
        if (secret.power === 'own' && owner !== p.pid) return;
        if (secret.power === 'other' && owner === p.pid) return;
        remember(p.pid, owner, sl, secret.hands[owner][sl]);
        log(h, p.name + ' بص على بطاقة' + (owner === p.pid ? ' عنده' : ' عند ' + nameOf(h, owner)));
        endPower(h);
        return;
      }
      if (msg.t === 'eyeall') {
        h.players.forEach(function (o) {
          if (o.connected === false) return;
          var len = hl(o.pid);
          if (!len) return;
          var osl = Math.floor(Math.random() * len);
          remember(p.pid, o.pid, osl, secret.hands[o.pid][osl]);
        });
        log(h, p.name + ' فتح عين زايغة · بطاقة واحدة عند كل واحد');
        endPower(h);
        return;
      }
      if (msg.t === 'eyetwo') {
        var a = parseInt(msg.a, 10), b = parseInt(msg.b, 10);
        if (!(a >= 0 && a < hl(p.pid)) || !(b >= 0 && b < hl(p.pid))) return;
        remember(p.pid, p.pid, a, secret.hands[p.pid][a]);
        remember(p.pid, p.pid, b, secret.hands[p.pid][b]);
        log(h, p.name + ' بص على اتنين من بطاقاته');
        endPower(h);
        return;
      }
      if (msg.t === 'look') {
        var lo = msg.owner, ls = parseInt(msg.slot, 10);
        if (!secret.hands[lo] || lo === p.pid) return;
        if (!(ls >= 0 && ls < hl(lo))) return;
        remember(p.pid, lo, ls, secret.hands[lo][ls]);
        secret.look = { owner: lo, slot: ls };
        log(h, p.name + ' بص على بطاقة عند ' + nameOf(h, lo));
        Core.push(); sendKnow(h);
        return;
      }
      if (msg.t === 'give') {
        var gs = parseInt(msg.slot, 10), to = msg.owner;
        if (!secret.hands[to] || to === p.pid) return;
        if (!(gs >= 0 && gs < hl(p.pid))) return;
        var gcard = removeSlot(p.pid, gs);
        var newIdx = secret.hands[to].length;
        secret.hands[to].push(gcard);
        d.counts[p.pid] = secret.hands[p.pid].length;
        d.counts[to] = secret.hands[to].length;
        remember(p.pid, to, newIdx, gcard);
        log(h, p.name + ' إدى بطاقة لـ ' + nameOf(h, to));
        endPower(h);
        return;
      }
      if (msg.t === 'basra') {
        var bs = parseInt(msg.slot, 10);
        if (!(bs >= 0 && bs < hl(p.pid))) return;
        var tossed = removeSlot(p.pid, bs);
        secret.discard.push(tossed);
        d.counts[p.pid] = secret.hands[p.pid].length;
        d.top = secret.discard[secret.discard.length - 1];
        log(h, p.name + ' رمى بطاقة من إيده بالبصرة');
        endPower(h);
        return;
      }
      if (msg.t === 'cancel') { endPower(h); return; }
      if (msg.t === 'swap') {
        var mySlot = parseInt(msg.mySlot, 10), other = msg.owner, otherSlot = parseInt(msg.slot, 10);
        if (!(mySlot >= 0 && mySlot < hl(p.pid)) || !(otherSlot >= 0 && otherSlot < hl(other))) return;
        if (!secret.hands[other] || other === p.pid) return;
        if (secret.power === 'lookswap') {
          if (!secret.look || secret.look.owner !== other || secret.look.slot !== otherSlot) return;
        }
        var mineC = secret.hands[p.pid][mySlot];
        var theirs = secret.hands[other][otherSlot];
        secret.hands[p.pid][mySlot] = theirs;
        secret.hands[other][otherSlot] = mineC;
        forgetAll(p.pid, mySlot); forgetAll(other, otherSlot);
        if (secret.power === 'lookswap') remember(p.pid, p.pid, mySlot, theirs);
        log(h, p.name + ' عمل مبادلة مع ' + nameOf(h, other));
        endPower(h);
        return;
      }
    }
    if (msg.t === 'skru' && d.phase === 'turn' && d.turnCount > 3 && !d.skruBy) {
      d.skruBy = p.pid;
      secret.skruBy = p.pid;
      d.extra = d.order.length - 1;
      log(h, p.name + ' قال سكرو! · الكل بيلعب دوره الأخير');
      takeTurnEnd(h);
      return;
    }
  }

  function nameOf(h, pid) {
    var p = h.players.filter(function (x) { return x.pid === pid; })[0];
    return p ? p.name : '';
  }

  /* ---------- الرسم ---------- */
  var CARD_ART = {"back": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%0A%3Cdefs%3E%3Cpattern%20id%3D%22p%22%20width%3D%2216%22%20height%3D%2216%22%20patternUnits%3D%22userSpaceOnUse%22%20patternTransform%3D%22rotate%2845%29%22%3E%3Crect%20width%3D%2216%22%20height%3D%2216%22%20fill%3D%22%231d2b52%22%2F%3E%3Crect%20width%3D%228%22%20height%3D%2216%22%20fill%3D%22%23243863%22%2F%3E%3C%2Fpattern%3E%0A%3ClinearGradient%20id%3D%22bg%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%2331477e%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23131b33%22%2F%3E%3C%2FlinearGradient%3E%0A%3ClinearGradient%20id%3D%22sh%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.18%22%2F%3E%3Cstop%20offset%3D%22.55%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%0A%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23bg%29%22%20stroke%3D%22%2393a8db%22%20stroke-width%3D%223%22%2F%3E%0A%3Crect%20x%3D%2210%22%20y%3D%2210%22%20width%3D%22150%22%20height%3D%22224%22%20rx%3D%2211%22%20fill%3D%22url%28%23p%29%22%20stroke%3D%22%23a9bcea%22%20stroke-opacity%3D%22.6%22%20stroke-width%3D%222%22%2F%3E%0A%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23sh%29%22%2F%3E%0A%3Ccircle%20cx%3D%2285%22%20cy%3D%22122%22%20r%3D%2234%22%20fill%3D%22%230e1630%22%20fill-opacity%3D%22.6%22%20stroke%3D%22%23b7c7ef%22%20stroke-width%3D%223%22%2F%3E%0A%3Ccircle%20cx%3D%2285%22%20cy%3D%22122%22%20r%3D%2226%22%20fill%3D%22none%22%20stroke%3D%22%23b7c7ef%22%20stroke-opacity%3D%22.5%22%20stroke-width%3D%221.6%22%2F%3E%0A%3Ctext%20x%3D%2285%22%20y%3D%22134%22%20text-anchor%3D%22middle%22%20font-family%3D%22Tahoma%2CArial%2Csans-serif%22%20font-size%3D%2228%22%20font-weight%3D%22700%22%20fill%3D%22%23dbe5fb%22%3E%D9%85%3C%2Ftext%3E%0A%3Cg%20fill%3D%22%23c9d7f7%22%20fill-opacity%3D%22.7%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "n1": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%232ea86b%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23137a48%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%230b5c35%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.18%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.55%22%20stroke-width%3D%222.5%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22143%22%20text-anchor%3D%22middle%22%20font-family%3D%22Segoe%20UI%2CArial%2Csans-serif%22%20font-size%3D%2272%22%20font-weight%3D%22700%22%20fill%3D%22%23fff%22%20stroke%3D%22%23000%22%20stroke-opacity%3D%22.18%22%20stroke-width%3D%221%22%3E1%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "n2": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%232ea86b%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23137a48%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%230b5c35%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.18%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.55%22%20stroke-width%3D%222.5%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22143%22%20text-anchor%3D%22middle%22%20font-family%3D%22Segoe%20UI%2CArial%2Csans-serif%22%20font-size%3D%2272%22%20font-weight%3D%22700%22%20fill%3D%22%23fff%22%20stroke%3D%22%23000%22%20stroke-opacity%3D%22.18%22%20stroke-width%3D%221%22%3E2%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "n3": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%232ea86b%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23137a48%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%230b5c35%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.18%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.55%22%20stroke-width%3D%222.5%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22143%22%20text-anchor%3D%22middle%22%20font-family%3D%22Segoe%20UI%2CArial%2Csans-serif%22%20font-size%3D%2272%22%20font-weight%3D%22700%22%20fill%3D%22%23fff%22%20stroke%3D%22%23000%22%20stroke-opacity%3D%22.18%22%20stroke-width%3D%221%22%3E3%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "n4": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%232ea86b%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23137a48%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%230b5c35%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.18%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.55%22%20stroke-width%3D%222.5%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22143%22%20text-anchor%3D%22middle%22%20font-family%3D%22Segoe%20UI%2CArial%2Csans-serif%22%20font-size%3D%2272%22%20font-weight%3D%22700%22%20fill%3D%22%23fff%22%20stroke%3D%22%23000%22%20stroke-opacity%3D%22.18%22%20stroke-width%3D%221%22%3E4%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "n5": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23d8a13a%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23a8761f%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%237d5513%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.18%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.55%22%20stroke-width%3D%222.5%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22143%22%20text-anchor%3D%22middle%22%20font-family%3D%22Segoe%20UI%2CArial%2Csans-serif%22%20font-size%3D%2272%22%20font-weight%3D%22700%22%20fill%3D%22%23fff%22%20stroke%3D%22%23000%22%20stroke-opacity%3D%22.18%22%20stroke-width%3D%221%22%3E5%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "n6": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23d8a13a%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23a8761f%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%237d5513%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.18%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.55%22%20stroke-width%3D%222.5%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22143%22%20text-anchor%3D%22middle%22%20font-family%3D%22Segoe%20UI%2CArial%2Csans-serif%22%20font-size%3D%2272%22%20font-weight%3D%22700%22%20fill%3D%22%23fff%22%20stroke%3D%22%23000%22%20stroke-opacity%3D%22.18%22%20stroke-width%3D%221%22%3E6%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "n20": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23c8483a%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%2393291f%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%236d1c15%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.18%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.55%22%20stroke-width%3D%222.5%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22143%22%20text-anchor%3D%22middle%22%20font-family%3D%22Segoe%20UI%2CArial%2Csans-serif%22%20font-size%3D%2272%22%20font-weight%3D%22700%22%20fill%3D%22%23fff%22%20stroke%3D%22%23000%22%20stroke-opacity%3D%22.18%22%20stroke-width%3D%221%22%3E20%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "neg": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%232b9bb5%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23176f86%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%230f4e5f%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.18%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.55%22%20stroke-width%3D%222.5%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22143%22%20text-anchor%3D%22middle%22%20font-family%3D%22Segoe%20UI%2CArial%2Csans-serif%22%20font-size%3D%2272%22%20font-weight%3D%22700%22%20fill%3D%22%23fff%22%20stroke%3D%22%23000%22%20stroke-opacity%3D%22.18%22%20stroke-width%3D%221%22%3E%E2%88%921%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "skrugreen": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%232ea86b%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23137a48%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%230b5c35%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.18%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.55%22%20stroke-width%3D%222.5%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22143%22%20text-anchor%3D%22middle%22%20font-family%3D%22Segoe%20UI%2CArial%2Csans-serif%22%20font-size%3D%2272%22%20font-weight%3D%22700%22%20fill%3D%22%23fff%22%20stroke%3D%22%23000%22%20stroke-opacity%3D%22.18%22%20stroke-width%3D%221%22%3E0%3C%2Ftext%3E%3Crect%20x%3D%2230%22%20y%3D%22196%22%20width%3D%22110%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.28%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22213%22%20text-anchor%3D%22middle%22%20font-family%3D%22Tahoma%2CArial%2Csans-serif%22%20font-size%3D%2214%22%20fill%3D%22%23fff%22%3E%D8%B3%D9%83%D8%B1%D9%88%20%D8%AF%D8%B1%D8%A7%D9%8A%D9%81%D8%B1%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "skrured": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23c8483a%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%2393291f%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%236d1c15%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.18%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22112%22%20r%3D%2252%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.55%22%20stroke-width%3D%222.5%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22143%22%20text-anchor%3D%22middle%22%20font-family%3D%22Segoe%20UI%2CArial%2Csans-serif%22%20font-size%3D%2272%22%20font-weight%3D%22700%22%20fill%3D%22%23fff%22%20stroke%3D%22%23000%22%20stroke-opacity%3D%22.18%22%20stroke-width%3D%221%22%3E25%3C%2Ftext%3E%3Crect%20x%3D%2230%22%20y%3D%22196%22%20width%3D%22110%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.28%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22213%22%20text-anchor%3D%22middle%22%20font-family%3D%22Tahoma%2CArial%2Csans-serif%22%20font-size%3D%2214%22%20fill%3D%22%23fff%22%3E%D8%B3%D9%83%D8%B1%D9%88%20%D8%A3%D8%AD%D9%85%D8%B1%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "own": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%236d5cc0%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23453685%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%232e2460%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22104%22%20r%3D%2244%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.2%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.5%22%20stroke-width%3D%222.5%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%2242%22%20text-anchor%3D%22middle%22%20font-family%3D%22Tahoma%2CArial%2Csans-serif%22%20font-size%3D%2224%22%20font-weight%3D%22700%22%20fill%3D%22%23ffe9a8%22%3E%D9%A7%20%C2%B7%20%D9%A8%3C%2Ftext%3E%3Cg%20transform%3D%22translate%2885%2C104%29%22%3E%3Cpath%20d%3D%22M-30%200c9-15%2019-22%2030-22s21%207%2030%2022c-9%2015-19%2022-30%2022s-21-7-30-22z%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%224.5%22%2F%3E%3Ccircle%20cx%3D%220%22%20cy%3D%220%22%20r%3D%229%22%20fill%3D%22%23fff%22%2F%3E%3C%2Fg%3E%3Crect%20x%3D%2222%22%20y%3D%22176%22%20width%3D%22126%22%20height%3D%2230%22%20rx%3D%2215%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.3%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22197%22%20text-anchor%3D%22middle%22%20font-family%3D%22Tahoma%2CArial%2Csans-serif%22%20font-size%3D%2215%22%20fill%3D%22%23fff%22%3E%D8%A8%D8%B5%20%D9%81%D9%8A%20%D9%88%D8%B1%D9%82%D8%AA%D9%83%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "other": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%236d5cc0%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23453685%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%232e2460%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22104%22%20r%3D%2244%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.2%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.5%22%20stroke-width%3D%222.5%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%2242%22%20text-anchor%3D%22middle%22%20font-family%3D%22Tahoma%2CArial%2Csans-serif%22%20font-size%3D%2224%22%20font-weight%3D%22700%22%20fill%3D%22%23ffe9a8%22%3E%D9%A9%20%C2%B7%20%D9%A1%D9%A0%3C%2Ftext%3E%3Cg%20transform%3D%22translate%2885%2C104%29%22%3E%3Cpath%20d%3D%22M-30%200c9-15%2019-22%2030-22s21%207%2030%2022c-9%2015-19%2022-30%2022s-21-7-30-22z%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%224.5%22%2F%3E%3Ccircle%20cx%3D%220%22%20cy%3D%220%22%20r%3D%229%22%20fill%3D%22%23fff%22%2F%3E%3C%2Fg%3E%3Crect%20x%3D%2222%22%20y%3D%22176%22%20width%3D%22126%22%20height%3D%2230%22%20rx%3D%2215%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.3%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22197%22%20text-anchor%3D%22middle%22%20font-family%3D%22Tahoma%2CArial%2Csans-serif%22%20font-size%3D%2215%22%20fill%3D%22%23fff%22%3E%D8%A8%D8%B5%20%D9%81%D9%8A%20%D9%88%D8%B1%D9%82%D8%A9%20%D8%BA%D9%8A%D8%B1%D9%83%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "eye": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%236d5cc0%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23453685%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%232e2460%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22104%22%20r%3D%2244%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.2%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.5%22%20stroke-width%3D%222.5%22%2F%3E%3Cg%20transform%3D%22translate%2885%2C104%29%22%3E%3Cpath%20d%3D%22M-30%200c9-15%2019-22%2030-22s21%207%2030%2022c-9%2015-19%2022-30%2022s-21-7-30-22z%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%224.5%22%2F%3E%3Ccircle%20cx%3D%220%22%20cy%3D%220%22%20r%3D%229%22%20fill%3D%22%23fff%22%2F%3E%3C%2Fg%3E%3Crect%20x%3D%2222%22%20y%3D%22176%22%20width%3D%22126%22%20height%3D%2230%22%20rx%3D%2215%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.3%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22197%22%20text-anchor%3D%22middle%22%20font-family%3D%22Tahoma%2CArial%2Csans-serif%22%20font-size%3D%2215%22%20fill%3D%22%23fff%22%3E%D8%B9%D9%8A%D9%86%20%D8%B2%D8%A7%D9%8A%D8%BA%D8%A9%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "give": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%236d5cc0%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23453685%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%232e2460%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22104%22%20r%3D%2244%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.2%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.5%22%20stroke-width%3D%222.5%22%2F%3E%3Cg%20transform%3D%22translate%2885%2C104%29%22%3E%3Cpath%20d%3D%22M-16%2022V-12a6%206%200%200112%200V-22a6%206%200%200112%200v10-6a6%206%200%200112%200v22c0%2014-9%2022-21%2022s-21-8-21-22v-8%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%224.5%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fg%3E%3Crect%20x%3D%2222%22%20y%3D%22176%22%20width%3D%22126%22%20height%3D%2230%22%20rx%3D%2215%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.3%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22197%22%20text-anchor%3D%22middle%22%20font-family%3D%22Tahoma%2CArial%2Csans-serif%22%20font-size%3D%2215%22%20fill%3D%22%23fff%22%3E%D8%AE%D8%AF%20%D8%A8%D8%B3%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "blind": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%236d5cc0%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23453685%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%232e2460%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22104%22%20r%3D%2244%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.2%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.5%22%20stroke-width%3D%222.5%22%2F%3E%3Cg%20transform%3D%22translate%2885%2C104%29%22%3E%3Cpath%20d%3D%22M-30%200c9-15%2019-22%2030-22s21%207%2030%2022c-9%2015-19%2022-30%2022s-21-7-30-22z%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%224.5%22%2F%3E%3Cpath%20d%3D%22M-26%2026l52-52%22%20stroke%3D%22%23fff%22%20stroke-width%3D%225%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fg%3E%3Crect%20x%3D%2222%22%20y%3D%22176%22%20width%3D%22126%22%20height%3D%2230%22%20rx%3D%2215%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.3%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22197%22%20text-anchor%3D%22middle%22%20font-family%3D%22Tahoma%2CArial%2Csans-serif%22%20font-size%3D%2215%22%20fill%3D%22%23fff%22%3E%D9%87%D8%A7%D8%AA%20%D9%88%20%D8%AE%D8%AF%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "lookswap": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%236d5cc0%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23453685%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%232e2460%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22104%22%20r%3D%2244%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.2%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.5%22%20stroke-width%3D%222.5%22%2F%3E%3Cg%20transform%3D%22translate%2885%2C104%29%22%3E%3Cpath%20d%3D%22M-30%20-9h50l-9-9M30%209h-50l9%209%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%225%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fg%3E%3Crect%20x%3D%2222%22%20y%3D%22176%22%20width%3D%22126%22%20height%3D%2230%22%20rx%3D%2215%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.3%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22197%22%20text-anchor%3D%22middle%22%20font-family%3D%22Tahoma%2CArial%2Csans-serif%22%20font-size%3D%2215%22%20fill%3D%22%23fff%22%3E%D8%A8%D8%B5%20%D9%88%20%D8%A8%D8%AF%D9%84%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E", "basra": "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20170%20244%22%20width%3D%22170%22%20height%3D%22244%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%236d5cc0%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23453685%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22m%22%20cx%3D%2250%25%22%20cy%3D%2235%25%22%20r%3D%2270%25%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%22.28%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ffffff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.22%22%2F%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23b%29%22%20stroke%3D%22%232e2460%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23m%29%22%2F%3E%3Crect%20x%3D%229%22%20y%3D%229%22%20width%3D%22152%22%20height%3D%22226%22%20rx%3D%2212%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%22.45%22%20stroke-width%3D%221.6%22%2F%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%22166%22%20height%3D%22240%22%20rx%3D%2218%22%20fill%3D%22url%28%23s%29%22%2F%3E%3Ccircle%20cx%3D%2285%22%20cy%3D%22104%22%20r%3D%2244%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.2%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.5%22%20stroke-width%3D%222.5%22%2F%3E%3Cg%20transform%3D%22translate%2885%2C104%29%22%3E%3Cpath%20d%3D%22M-22-12h44l-5%2034h-34zM-28-12h56M-9-12v-9h18v9%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%224.5%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fg%3E%3Crect%20x%3D%2222%22%20y%3D%22176%22%20width%3D%22126%22%20height%3D%2230%22%20rx%3D%2215%22%20fill%3D%22%23000%22%20fill-opacity%3D%22.3%22%2F%3E%3Ctext%20x%3D%2285%22%20y%3D%22197%22%20text-anchor%3D%22middle%22%20font-family%3D%22Tahoma%2CArial%2Csans-serif%22%20font-size%3D%2215%22%20fill%3D%22%23fff%22%3E%D8%A8%D8%B5%D8%B1%D8%A9%3C%2Ftext%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%22.85%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%2220%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3Ccircle%20cx%3D%22150%22%20cy%3D%22224%22%20r%3D%223.4%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E"};

  var lastState = null, lastD = null;
  var prevKnow = {}, flash = {}, flashTimer = null, selSlot = null;

  function faceFor(c) {
    if (!c) return null;
    if (c.k === 'n') return 'n' + c.v;
    return CARD_ART[c.k] ? c.k : 'blind';
  }
  function artUrl(c) { var f = faceFor(c); return f ? CARD_ART[f] : CARD_ART.back; }
  function backUrl() { return CARD_ART.back; }

  function cardImg(card, cls) {
    var img = document.createElement('img');
    img.className = 'sk-cardimg' + (cls ? ' ' + cls : '');
    img.src = card ? artUrl(card) : backUrl();
    img.alt = card ? cardName(card) : '';
    img.draggable = false;
    img.loading = 'eager';
    return img;
  }
  function cardEl(card, opts) {
    var w = document.createElement('div');
    w.className = 'sk-card' + (opts && opts.small ? ' small' : '');
    w.appendChild(cardImg(card));
    return w;
  }

  function myCard(state, slot) { return mine.know[Core.me.pid + ':' + slot] || null; }
  function otherCard(pid, slot) { return mine.know[pid + ':' + slot] || null; }

  function redraw() { if (lastState) render(lastState, { isHost: Core.isHost(), me: Core.me }); }
  function say(t) { if (Core.ui && Core.ui.toast) Core.ui.toast(t); }

  /* البطاقات اللي شفتها بتظهر لحظة وبعدها بتتقفل تاني */
  function trackKnow() {
    var now = Date.now(), changed = false;
    var k = mine.know || {};
    Object.keys(k).forEach(function (key) {
      var sig = JSON.stringify(k[key]);
      if (prevKnow[key] !== sig) { flash[key] = now + 3600; prevKnow[key] = sig; changed = true; }
    });
    Object.keys(prevKnow).forEach(function (key) { if (!(key in k)) delete prevKnow[key]; });
    if (changed) {
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(function () { flashTimer = null; redraw(); }, 3700);
    }
  }
  function shownCard(card, key) {
    if (!card) return null;
    return (flash[key] && flash[key] > Date.now()) ? card : null;
  }

  function bindOnce() {
    if (mine.bound) return;
    mine.bound = true;
    var n = $('#btn-sk-next');
    if (n) n.addEventListener('click', function () { Core.act({ t: 'next' }); });
    var deck = $('#sk-pile-deck');
    if (deck) deck.addEventListener('click', function () { onDeckTap(); });
    var dis = $('#sk-pile-discard');
    if (dis) {
      dis.addEventListener('click', function () { onDiscardTap(); });
      dis.addEventListener('dragover', function (e) { e.preventDefault(); dis.classList.add('drop'); });
      dis.addEventListener('dragleave', function () { dis.classList.remove('drop'); });
      dis.addEventListener('drop', function (e) {
        e.preventDefault(); dis.classList.remove('drop');
        var slot = parseInt(e.dataTransfer.getData('text/plain'), 10);
        if (!isNaN(slot)) onDropSlot(slot);
      });
    }
  }

  function myTurn() { return lastD && lastD.turnPid === Core.me.pid; }

  function onDeckTap() {
    if (!lastD) return;
    if (!myTurn()) { say('استنى دورك يا ' + (Core.me.name || '')); return; }
    if (lastD.phase !== 'turn') { say(lastD.phase === 'power' ? 'كمّل خاصية البطاقة الأول' : 'لسه معاك بطاقة مسحوبة'); return; }
    if (lastD.deckLeft === 0) { say('الكوبس خلص'); return; }
    Core.act({ t: 'draw' });
  }

  function onDiscardTap() {
    if (!lastD) return;
    if (!myTurn()) { say('استنى دورك'); return; }
    if (lastD.phase === 'turn') {
      if (!lastD.top) { say('الأرض فاضية · اسحب من الكوبس'); return; }
      Core.act({ t: 'take' });
      return;
    }
    if (lastD.phase === 'drawn' || lastD.phase === 'taken') {
      if (selSlot != null) { var s = selSlot; selSlot = null; Core.act({ t: 'place', slot: s }); return; }
      if (lastD.phase === 'drawn') { Core.act({ t: 'throw' }); return; }
      say('اختار بطاقة من إيدك الأول (دوس عليها) وبعدين دوس على الأرض');
      return;
    }
  }

  function onDropSlot(slot) {
    if (!lastD || !myTurn()) return;
    if (lastD.phase !== 'drawn' && lastD.phase !== 'taken') { say('مش دلوقتي'); return; }
    selSlot = null;
    Core.act({ t: 'place', slot: slot });
  }

  function actBar(state, d) {
    var box = $('#sk-actions');
    box.innerHTML = '';
    var isMe = d.turnPid === Core.me.pid;
    var add = function (label, fn, cls) {
      var b = document.createElement('button');
      b.className = 'pill' + (cls ? ' ' + cls : '');
      b.textContent = label;
      b.addEventListener('click', fn);
      box.appendChild(b);
      return b;
    };
    if (!isMe) { box.innerHTML = '<span class="sk-wait">مستنيين ' + nameOfState(state, d.turnPid) + '…</span>'; return; }
    if (d.phase === 'turn') {
      var sk = add('سكرو!', function () { Core.act({ t: 'skru' }); }, 'ghost');
      if (d.turnCount <= 3 || d.skruBy) sk.disabled = true;
      return;
    }
    if (d.phase === 'drawn') {
      add('ارمي اللي سحبتها', function () { Core.act({ t: 'throw' }); }, 'ghost');
      return;
    }
    if (d.phase === 'power') {
      if (mine.power === 'eye') {
        add('شوف من كل واحد', function () { Core.act({ t: 'eyeall' }); }, 'primary');
        add('شوف اتنين من عندي', function () { mine.sel = { mode: 'eyetwo', picks: [] }; redraw(); });
        return;
      }
      var tip = '';
      if (mine.power === 'own') tip = 'اضغط على بطاقة من عندك تشوفها';
      else if (mine.power === 'other') tip = 'اضغط على بطاقة عند أي خصم تشوفها';
      else if (mine.power === 'blind') tip = (mine.sel && mine.sel.mine != null) ? 'دلوقتي اضغط على بطاقة عند خصم تبدلها' : 'اختار بطاقة من عندك الأول';
      else if (mine.power === 'give') tip = (mine.sel && mine.sel.give != null) ? 'دلوقتي اضغط على أي بطاقة عند اللي عايز تديله' : 'اختار البطاقة اللي عايز تدّيها';
      else if (mine.power === 'lookswap') tip = mine.look ? 'شفت البطاقة · دوس على بطاقة من عندك تبدلها بيها' : 'اضغط على بطاقة عند خصم تشوفها الأول';
      else if (mine.power === 'basra') tip = 'دوس على بطاقة من عندك ترميها خلاص · هتقلّ عدد كروتك';
      box.innerHTML = '<span class="sk-wait">' + tip + '</span>';
      if (mine.power === 'lookswap' && mine.look) add('خلاص', function () { Core.act({ t: 'cancel' }); }, 'ghost');
      if (mine.power === 'give' && mine.sel && mine.sel.give != null) add('خلاص', function () { mine.sel = null; redraw(); }, 'ghost');
    }
  }

  function nameOfState(state, pid) {
    var p = (state.players || []).filter(function (x) { return x.pid === pid; })[0];
    return p ? p.name : '—';
  }

  function renderHand(state, d) {
    var box = $('#sk-hand');
    box.innerHTML = '';
    for (var i = 0; i < handLen(d, Core.me.pid); i++) {
      (function (slot) {
        var key = Core.me.pid + ':' + slot;
        var face = shownCard(mine.know[key], key);
        var el = document.createElement('button');
        el.type = 'button';
        el.className = 'sk-hcard' + (face ? ' peek' : '') + (selSlot === slot ? ' sel' : '');
        el.setAttribute('data-slot', slot);
        el.draggable = true;
        el.appendChild(cardImg(face));
        el.addEventListener('click', function () { clickMine(state, d, slot); });
        el.addEventListener('dragstart', function (e) {
          if (d.turnPid !== Core.me.pid || (d.phase !== 'drawn' && d.phase !== 'taken')) { e.preventDefault(); return; }
          e.dataTransfer.setData('text/plain', String(slot));
          e.dataTransfer.effectAllowed = 'move';
          el.classList.add('dragging');
        });
        el.addEventListener('dragend', function () { el.classList.remove('dragging'); });
        box.appendChild(el);
      })(i);
    }
  }

  function clickMine(state, d, slot) {
    if (d.turnPid !== Core.me.pid) { say('استنى دورك'); return; }
    if (d.phase === 'drawn' || d.phase === 'taken') {
      selSlot = (selSlot === slot ? null : slot);
      redraw();
      return;
    }
    if (d.phase !== 'power') return;
    var pw = mine.power;
    if (pw === 'own') { Core.act({ t: 'peek', owner: Core.me.pid, slot: slot }); return; }
    if (pw === 'give') { mine.sel = { give: slot }; redraw(); return; }
    if (pw === 'blind') { mine.sel = mine.sel || {}; mine.sel.mine = slot; redraw(); return; }
    if (pw === 'lookswap') {
      if (mine.look) Core.act({ t: 'swap', mySlot: slot, owner: mine.look.owner, slot: mine.look.slot });
      return;
    }
    if (pw === 'basra') { Core.act({ t: 'basra', slot: slot }); return; }
    if (pw === 'eye') {
      mine.sel = mine.sel || { mode: 'eyetwo', picks: [] };
      mine.sel.picks = mine.sel.picks || [];
      if (mine.sel.picks.indexOf(slot) < 0) mine.sel.picks.push(slot);
      if (mine.sel.picks.length >= 2) {
        var pk = mine.sel.picks.slice(0, 2);
        mine.sel = null;
        Core.act({ t: 'eyetwo', a: pk[0], b: pk[1] });
      } else { redraw(); }
    }
  }

  function clickOther(state, d, pid, slot) {
    if (d.turnPid !== Core.me.pid || d.phase !== 'power') return;
    var pw = mine.power;
    if (pw === 'other') { Core.act({ t: 'peek', owner: pid, slot: slot }); return; }
    if (pw === 'give') {
      if (!mine.sel || mine.sel.give == null) return;
      Core.act({ t: 'give', slot: mine.sel.give, owner: pid });
      return;
    }
    if (pw === 'blind') {
      if (mine.sel && mine.sel.mine != null) {
        var my = mine.sel.mine;
        mine.sel = null;
        Core.act({ t: 'swap', mySlot: my, owner: pid, slot: slot });
      }
      return;
    }
    if (pw === 'lookswap') {
      if (mine.look) return;
      Core.act({ t: 'look', owner: pid, slot: slot });
      return;
    }
  }

  function renderOthers(state, d) {
    var box = $('#sk-others');
    box.innerHTML = '';
    (state.players || []).forEach(function (p) {
      if (p.pid === Core.me.pid) return;
      var row = document.createElement('div');
      row.className = 'sk-opp' + (d.turnPid === p.pid ? ' turn' : '');
      var head = document.createElement('div');
      head.className = 'sk-opp-h';
      var av = document.createElement('span');
      av.className = 'sk-av';
      av.textContent = (p.name || '?').trim().charAt(0);
      var nm = document.createElement('b');
      nm.textContent = p.name;
      var sc = document.createElement('span');
      sc.className = 'sk-opp-score';
      sc.textContent = (p.score || 0) + ' نقطة';
      head.appendChild(av); head.appendChild(nm); head.appendChild(sc);
      row.appendChild(head);
      var hand = document.createElement('div');
      hand.className = 'sk-opp-hand';
      for (var i = 0; i < handLen(d, p.pid); i++) {
        (function (slot) {
          var key = p.pid + ':' + slot;
          var face = shownCard(mine.know[key], key);
          var el = document.createElement('button');
          el.type = 'button';
          el.className = 'sk-opp-card';
          el.appendChild(cardImg(face));
          el.addEventListener('click', function () { clickOther(state, d, p.pid, slot); });
          hand.appendChild(el);
        })(i);
      }
      row.appendChild(hand);
      box.appendChild(row);
    });
  }

  function arNum(v) { return (Core.ui && Core.ui.arNum) ? Core.ui.arNum(v) : String(v); }

  function render(state, ctx) {
    var d = state.data || {};
    if (state.phase === 'roundend') { renderReveal(state, d, ctx.isHost); return; }
    if (state.phase === 'gameend') { renderGameEnd(state, ctx.isHost); return; }
    lastState = state; lastD = d;
    Core.ui.show('s-skroo');
    bindOnce();
    if (!mine.know) mine.know = {};
    trackKnow();

    $('#sk-round').textContent = 'جولة ' + arNum(d.turn || 0) + ' من ' + arNum(d.total || 0);
    $('#sk-turn').textContent = d.skruBy ? ('سكرو من ' + nameOfState(state, d.skruBy)) : ('دور ' + nameOfState(state, d.turnPid));
    $('#sk-left').textContent = d.deckLeft != null ? arNum(d.deckLeft) : '—';
    var stackImgs = document.querySelectorAll('#sk-deck-stack .sk-cardimg');
    for (var si = 0; si < stackImgs.length; si++) { if (stackImgs[si].src !== CARD_ART.back) stackImgs[si].src = CARD_ART.back; }
    $('#sk-deck-stack').style.visibility = (d.deckLeft === 0) ? 'hidden' : 'visible';

    var top = $('#sk-top'), empty = $('#sk-top-empty');
    if (d.top) { top.src = artUrl(d.top); top.hidden = false; empty.hidden = true; }
    else { top.hidden = true; empty.hidden = false; }

    var drawn = $('#sk-drawn');
    var held = (d.phase === 'drawn' && mine.drawn) ? mine.drawn : ((d.phase === 'taken' && mine.held) ? mine.held : null);
    drawn.innerHTML = '';
    if (held) {
      drawn.hidden = false;
      drawn.appendChild(cardImg(held));
      var lab = document.createElement('span');
      lab.textContent = (d.phase === 'taken' ? 'خدتها من الأرض · ' : 'سحبتها · ') + cardName(held) + ' — اختار بطاقة من إيدك تحطها مكانها';
      drawn.appendChild(lab);
    } else { drawn.hidden = true; }

    var me = (state.players || []).filter(function (p) { return p.pid === Core.me.pid; })[0] || {};
    $('#sk-my-av').textContent = (Core.me.name || 'أ').trim().charAt(0);
    $('#sk-my-name').textContent = (Core.me.name || 'إنت') + ' (إنت)';
    $('#sk-my-score').textContent = (me.score || 0) + ' نقطة';

    renderOthers(state, d);
    renderHand(state, d);
    actBar(state, d);

    var hint = $('#sk-hint');
    if (d.turnPid !== Core.me.pid) hint.textContent = 'مستنيين ' + nameOfState(state, d.turnPid) + ' يلعب · بص على اللي شفته في الأول';
    else if (d.phase === 'turn') hint.textContent = 'دورك: دوس على الكوبس تسحب، أو دوس على البطاقة اللي على الأرض تاخدها';
    else if (d.phase === 'drawn') hint.textContent = 'اسحب بطاقة من إيدك وحطها على الأرض (أو دوس عليها وبعدين دوس على الأرض)';
    else if (d.phase === 'taken') hint.textContent = 'خدت البطاقة · اختار واحدة من إيدك تحطها مكانها';
    else if (d.phase === 'power') hint.textContent = 'خاصية البطاقة: ' + (mine.powerCard ? cardName(mine.powerCard) : '');
    else hint.textContent = '';

    var logUl = $('#sk-log');
    logUl.innerHTML = '';
    (d.log || []).slice(-6).forEach(function (t) {
      var li = document.createElement('li');
      li.textContent = t;
      logUl.appendChild(li);
    });
    logUl.scrollTop = logUl.scrollHeight;
  }

  function renderReveal(state, d, isHost) {
    Core.ui.show('s-skrooend');
    bindOnce();
    var r = d.reveal || { hands: {}, totals: {}, gained: {}, low: [] };
    var caller = r.skruBy ? nameOfState(state, r.skruBy) : '';
    $('#sk-end-title').textContent = 'جولة ' + (d.turn || 0) + ' خلصت';
    var lowest = (r.low || []).map(function (pid) { return nameOfState(state, pid); }).join(' و ');
    $('#sk-end-sub').textContent = (lowest ? 'أقل مجموع: ' + lowest + ' · صفر نقط' : '') + (caller ? ' · سكرو: ' + caller : '');
    var box = $('#sk-reveal');
    box.innerHTML = '';
    var order = (state.players || []).slice().sort(function (a, b) { return (r.gained[a.pid] || 0) - (r.gained[b.pid] || 0); });
    order.forEach(function (p) {
      var hand = (r.hands || {})[p.pid] || [];
      var row = document.createElement('div');
      row.className = 'sk-rev' + (p.pid === Core.me.pid ? ' me' : '');
      var head = document.createElement('div');
      head.className = 'sk-rev-h';
      var nm = document.createElement('b');
      nm.textContent = p.name + (p.pid === Core.me.pid ? ' (إنت)' : '');
      var tot = document.createElement('span');
      tot.className = 'sk-rev-tot';
      tot.textContent = 'مجموع ' + (r.totals[p.pid] != null ? r.totals[p.pid] : 0) + ' · +' + (r.gained[p.pid] || 0);
      head.appendChild(nm); head.appendChild(tot);
      row.appendChild(head);
      var cards = document.createElement('div');
      cards.className = 'sk-rev-cards';
      hand.forEach(function (c) { cards.appendChild(cardEl(c, { small: true })); });
      row.appendChild(cards);
      box.appendChild(row);
    });
    Core.ui.scoresList($('#sk-end-scores'), state.players);
    $('#btn-sk-next').hidden = !isHost;
    $('#btn-sk-next').textContent = (d.turn >= d.total) ? 'النتيجة النهائية' : 'الجولة اللي بعدها';
    $('#sk-end-wait').hidden = isHost;
  }

  function renderGameEnd(state, isHost) {
    Core.ui.show('s-gameend');
    var sorted = state.players.slice().sort(function (a, b) { return (a.score || 0) - (b.score || 0); });
    var top = sorted[0];
    var tie = sorted.filter(function (p) { return (p.score || 0) === (top ? top.score || 0 : 0); });
    $('#end-title').textContent = !top ? 'خلصت اللعبة' : (tie.length > 1 ? 'تعادل!' : 'كسب ' + top.name);
    $('#end-sub').textContent = top ? 'أقل مجموع: ' + (top.score || 0) + ' نقطة' : '';
    Core.ui.scoresList($('#end-scores'), state.players, top ? top.pid : null);
    $('#btn-end-again').hidden = !isHost;
    $('#end-wait').hidden = isHost;
  }

  function onHello(h, p) {
    var d = h.state.data || {};
    if (d.turnPid === p.pid || d.phase === 'roundend') {
      Core.sendPrivate(p.pid, { t: 'know', map: secret.know[p.pid] || {}, drawn: null, held: null, power: null, powerCard: null });
    }
  }

  function onPrivate(p) {
    if (p.t !== 'know') return;
    mine.know = p.map || {};
    mine.drawn = p.drawn || null;
    mine.held = p.held || null;
    mine.power = p.power || null;
    mine.powerCard = p.powerCard || null;
    mine.look = p.look || null;
    if (p.power !== 'swap' && p.power !== 'eye') mine.sel = null;
    Core.render();
  }

  function rulesHTML() {
    return '<ol>' +
      '<li>٤ بطاقات مقفولة قدام كل واحد، وبتشوف <b>اتنين على يمينك</b> في أول الجولة.</li>' +
      '<li>هدفك إن <b>مجموع بطاقاتك يبقى أقل</b> مجموع على الترابيزة · <b>الأخضر حلو والأحمر وحش</b>.</li>' +
      '<li>في دورك: اسحب من الكوبس وحطها مكان واحدة من بطاقاتك أو ارميها، أو خد بطاقة النص وحطها مكان واحدة.</li>' +
      '<li>القيم: <b>١ لـ ٦</b> بقيمتهم · <b>−1</b> بينقص نقطة · <b>سكرو درايفر 0</b> أحسن حاجة تحتفظ بيها · <b>20</b> و<b>سكرو أحمر 25</b> أسوأ حاجة تفضل في إيدك.</li>' +
      '<li>كروت الأحكام <b>بتشتغل بس لو سحبتها من الكوبس ورميتها على طول</b> · لو فضلت مقلوبة في إيدك بتتحسب <b>١٠ نقاط</b> (أو رقمها لو رقم): <b>٧ و٨</b> تبص في ورقة من عندك · <b>٩ و١٠</b> تبص في ورقة عند غيرك · <b>عين زايغة</b> تبص على بطاقة واحدة عند كل واحد على الترابيزة (وواحدة من عندك) · <b>خد بس</b> تدّي ورقة من عندك لأي حد · <b>هات و خد</b> تبدّل ورقة مع خصم من غير ما تشوف · <b>بص و بدل</b> تبص على ورقة عند خصم وتبدلها بواحدة من عندك · <b>بصرة</b> ترمي ورقة من عندك خلاص (عدد كروتك يقل).</li>' +
      '<li>بعد أول ٣ أدوار تقدر تقول <b>سكرو</b>: مش هتلعب تاني، وكل واحد بيلعب دور واحد كمان وبعدها بنكشف. أقل مجموع بياخد <b>صفر</b>، والباقي بياخد مجموعه، ولو اللي قال سكرو مش من الأقل نقطه بتتضاعف.</li>' +
      '</ol><p class="note">أقل مجموع في آخر الجولات هو اللي يكسب · كل واحد شايف اللي بص عليه بس · الغرفة بتقفل لو صاحبها خرج</p>';
  }

  return {
    id: 'skroo',
    title: 'سكرو',
    minPlayers: 2,
    maxPlayers: MAXP,
    defaultSettings: defaultSettings,
    settingsHTML: settingsHTML,
    bindSettings: bindSettings,
    syncSettings: syncSettings,
    settingsSummary: settingsSummary,
    onAction: onAction,
    onHello: onHello,
    onPrivate: onPrivate,
    render: render,
    rulesHTML: rulesHTML
  };
})();
