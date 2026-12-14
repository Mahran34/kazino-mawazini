/* القلب: الجلسة، الغرفة، المضيف، والرسم العام للشاشات */
window.Core = (function () {
  'use strict';

  var ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function rid(n) {
    var a = new Uint8Array(n), s = '', i;
    (window.crypto || window.msCrypto).getRandomValues(a);
    for (i = 0; i < n; i++) s += ALPHA[a[i] % ALPHA.length];
    return s;
  }

  var me = {
    pid: (function () { try { return sessionStorage.getItem('kzm_pid') || rid(8); } catch (e) { return rid(8); } })(),
    name: (function () { try { return localStorage.getItem('kzm_name') || ''; } catch (e) { return ''; } })(),
    /* بصمة الجهاز: ثابتة في المتصفح حتى لو الاسم اتغير · التوتال بيتجمع عليها */
    did: (window.Device && window.Device.did) || ''
  };
  try { sessionStorage.setItem('kzm_pid', me.pid); } catch (e) {}

  var S = { game: null, code: null, isHost: false, joined: false };
  var state = null;
  var hello = null, ping = null, prune = null, beat = null;
  var lost = false;

  var host = {
    players: [], state: null, rev: 0, run: 0, timer: null, deadline: 0, remain: 0,
    blocked: {}, banned: {}
  };
  /* اللي اتشال من الغرفة: رسائله بتترمي، واسمه مبيتقبلش تاني في نفس الغرفة */
  function normName(n) { return String(n || '').trim().replace(/\s+/g, ' ').toLowerCase(); }

  function game() { return window.Games[S.game]; }

  /* ---------- واجهة ---------- */
  function showScreen(id) {
    $$('.screen').forEach(function (s) { s.classList.toggle('is-active', s.id === id); });
    document.body.setAttribute('data-screen', id);
  }
  function setNet(text) {
    var n = $('#net');
    if (!text) { n.hidden = true; return; }
    $('#net-text').textContent = text;
    n.hidden = false;
  }
  function toast(text, ms) {
    setNet(text);
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { setNet(null); }, ms || 2600);
  }
  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  function arNum(n) {
    return String(n).replace(/[0-9]/g, function (d) { return AR_DIGITS.charAt(+d); });
  }
  function fmt(ms) {
    var t = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2);
  }
  function playerRow(p, opts) {
    opts = opts || {};
    var li = document.createElement('li');
    if (p.pid === me.pid) li.className = 'me';
    if (p.connected === false) li.className += ' stale';
    var who = document.createElement('span');
    who.className = 'who';
    who.textContent = p.name + (p.pid === me.pid ? ' (إنت)' : '');
    li.appendChild(who);
    if (opts.host && state && p.pid === state.host) {
      var b = document.createElement('span'); b.className = 'badge host'; b.textContent = 'صاحب الغرفة';
      li.appendChild(b);
    }
    if (opts.ready && p.ready) {
      var r = document.createElement('span'); r.className = 'badge ok'; r.textContent = 'جاهز';
      li.appendChild(r);
    }
    if (opts.points && typeof p.score === 'number' && p.score > 0) {
      var s = document.createElement('span'); s.className = 'badge pts'; s.textContent = p.score + ' نقطة';
      li.appendChild(s);
    }
    if (opts.kick && S.isHost && p.pid !== me.pid) {
      var k = document.createElement('button');
      k.type = 'button';
      k.className = 'kick';
      k.setAttribute('aria-label', 'شيل ' + p.name + ' من الغرفة');
      k.title = 'شيل من الغرفة';
      k.textContent = '×';
      k.addEventListener('click', function (e) { e.stopPropagation(); askKick(p); });
      li.appendChild(k);
    }
    return li;
  }
  function scoresList(el, players, highlight) {
    if (!el) return;
    el.innerHTML = '';
    var sorted = players.slice().sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
    sorted.forEach(function (p) {
      var li = document.createElement('li');
      if (p.pid === highlight) li.className = 'win';
      var who = document.createElement('span');
      who.className = 'who';
      who.textContent = p.name + (p.pid === me.pid ? ' (إنت)' : '');
      var pts = document.createElement('span');
      pts.className = 'pts';
      pts.textContent = (p.score || 0) + '';
      li.appendChild(who); li.appendChild(pts);
      el.appendChild(li);
    });
  }

  function link() {
    return location.origin + location.pathname + '?g=' + S.game + '&r=' + S.code;
  }
  function copyLink() {
    var url = link();
    var done = function () { toast('اتنسخ اللينك', 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { prompt('انسخ اللينك:', url); });
    else prompt('انسخ اللينك:', url);
  }
  function shareLink() {
    var txt = 'تعالى نلعب ' + (game() ? game().title : '') + ' على كازينو الموازيني: ' + link();
    window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
  }

  /* ---------- حالة عامة ---------- */
  function push() {
    if (!S.isHost || !host.state) return;
    var g0 = game();
    if (g0 && g0.beforePush) { try { g0.beforePush(host); } catch (e) {} }
    host.rev++;
    /* «جلسة» جديدة كل ما نخرج من اللوبي أو من شاشة النهاية ونبدأ لعب.
       التوتال بيستخدم الرقم ده عشان يفرّق بين جلسة وجلسة من غير ما يعدّل أي لعبة. */
    var prevPhase = host.lastPhase, nowPhase = host.state.phase;
    if (prevPhase && prevPhase !== nowPhase &&
        (prevPhase === 'lobby' || prevPhase === 'gameend') &&
        nowPhase !== 'lobby' && nowPhase !== 'gameend') {
      host.run = (host.run || 0) + 1;
    }
    host.lastPhase = nowPhase;
    var s = {
      game: S.game, phase: host.state.phase, host: me.pid, rev: host.rev, run: host.run,
      players: host.players.filter(function (p) { return !p.kicked; }).map(function (p) {
        return { pid: p.pid, name: p.name, ready: !!p.ready, score: p.score || 0, connected: p.connected !== false };
      }),
      settings: host.state.settings, round: host.state.round,
      remain: host.state.remain || 0, data: host.state.data || {}
    };
    host.state = s;
    state = s;
    Net.send(Net.topicBase() + '/s', { t: 'state', s: s });
    render();
  }
  function event(obj) {
    if (!S.isHost) return;
    Net.send(Net.topicBase() + '/s', { t: 'event', e: obj });
    var g = game();
    if (g && g.onEvent) g.onEvent(obj, true);
  }
  function sendPrivate(pid, obj) {
    if (!S.isHost) return;
    if (pid === me.pid) {
      var g = game();
      if (g && g.onPrivate) g.onPrivate(obj);
      return;
    }
    Net.send(Net.topicBase() + '/p/' + pid, { t: 'private', p: obj });
  }
  function act(obj) {
    obj.pid = me.pid;
    if (S.isHost) hostAction(obj);
    else Net.send(Net.topicBase() + '/a', { t: 'act', a: obj });
  }

  /* ---------- المضيف ---------- */
  function hostAction(msg) {
    if (!S.isHost) return;
    /* أي رسالة من لاعب اتشال بتترمي، ومفيش أي تأثير على باقي اللاعبين */
    if (msg.pid && host.blocked[msg.pid]) {
      if (msg.t === 'hello') sendPrivate(msg.pid, { t: 'kicked', banned: true });
      return;
    }
    var p = host.players.filter(function (x) { return x.pid === msg.pid; })[0];
    if (msg.t === 'hello') {
      var gh = game();
      /* الاسم اللي اتشال مبيتقبلش يرجع تاني في نفس الغرفة */
      if (host.banned[normName(msg.name)]) {
        host.blocked[msg.pid] = 1;
        sendPrivate(msg.pid, { t: 'kicked', banned: true });
        return;
      }
      if (!p) {
        p = { pid: msg.pid, name: (msg.name || 'لاعب').slice(0, 14), ready: false, score: 0, connected: true, lastSeen: Date.now() };
        host.players.push(p);
      } else {
        p.name = (msg.name || p.name).slice(0, 14);
        p.connected = true;
      }
      /* بصمة الجهاز والـIP: بيتسجلوا عند صاحب الغرفة للمراجعة، ومش بيتوزعوا على باقي اللاعبين */
      if (msg.did) p.did = String(msg.did).slice(0, 40);
      if (msg.ip) p.ip = String(msg.ip).slice(0, 45);
      p.lastSeen = Date.now();
      sendPrivate(msg.pid, { t: 'you', pid: msg.pid, game: S.game, code: S.code });
      /* بنبعت تاني أي حاجة خاصة اللاعب محتاجها (كلمة الرسم، كارت الكلمة المخفية، الدور...)
         عشان لو رسالة خاصة ضاعت في الشبكة، اللاعب يطلبها من تاني واللعبة تكمّل بدل ما تعلّق */
      if (gh && gh.onHello) { try { gh.onHello(host, p); } catch (e) { /* ignore */ } }
      push();
      return;
    }
    if (!p) return;
    p.lastSeen = Date.now();
    p.connected = true;
    if (msg.t === 'ping') return;
    if (msg.t === 'bye') { p.connected = false; push(); return; }
    if (msg.t === 'setgame') { if (msg.pid === me.pid) setGame(msg.game); return; }
    if (msg.t === 'lobby') { if (msg.pid === me.pid) toLobby(); return; }
    var g = game();
    if (g && g.onAction) g.onAction(host, msg, p);
  }

  /* شيل لاعب من الغرفة · صاحب الغرفة بس */
  function kick(pid) {
    if (!S.isHost || !pid || pid === me.pid) return;
    var p = host.players.filter(function (x) { return x.pid === pid; })[0];
    if (!p || p.kicked) return;
    host.blocked[pid] = 1;
    host.banned[normName(p.name)] = 1;
    p.kicked = true;
    p.connected = false;
    p.ready = false;
    sendPrivate(pid, { t: 'kicked' });
    push();
    render();
  }
  function askKick(p) {
    if (!S.isHost || !p || p.pid === me.pid) return;
    if (!window.confirm('تشيل «' + p.name + '» من الغرفة؟ مش هيقدر يرجع بنفس الاسم.')) return;
    kick(p.pid);
  }

  function startTicker(totalMs, onEnd) {
    stopTicker();
    host.deadline = Date.now() + totalMs;
    host.remain = totalMs;
    host.state.remain = totalMs;
    host.timer = setInterval(function () {
      var left = host.deadline - Date.now();
      host.remain = Math.max(0, left);
      host.state.remain = host.remain;
      Net.send(Net.topicBase() + '/s', { t: 'tick', remain: host.remain });
      if (state) state.remain = host.remain;
      renderTimerOnly();
      if (left <= 0) { stopTicker(); if (onEnd) onEnd(); }
    }, 1000);
  }
  function stopTicker() {
    if (host.timer) { clearInterval(host.timer); host.timer = null; }
  }
  function setRemain(ms) {
    if (!S.isHost) return;
    host.deadline = Date.now() + ms;
    host.remain = ms;
    host.state.remain = ms;
  }

  function renderTimerOnly() {
    var g = game();
    if (g && g.tick) g.tick(state);
  }

  /* ---------- العميل ---------- */
  function startHello() {
    stopHello();
    var send = function () {
      Net.send(Net.topicBase() + '/a', { t: 'act', a: { t: 'hello', pid: me.pid, name: me.name, did: me.did, ip: (window.Device ? Device.ip() : '') } });
    };
    send();
    hello = setInterval(send, 2000);
    ping = setInterval(function () {
      Net.send(Net.topicBase() + '/a', { t: 'act', a: { t: 'ping', pid: me.pid } });
    }, 5000);
  }
  function stopHello() {
    if (hello) { clearInterval(hello); hello = null; }
    if (ping) { clearInterval(ping); ping = null; }
  }

  /* نبضة من صاحب الغرفة: بتطمّن اللاعبين إنه لسه موجود حتى لو مفيش تغيير في الحالة.
     من غيرها اللاعبين ما كانوش بيفرقوا بين «صاحب الغرفة ساكت» و«صاحب الغرفة خرج». */
  function startBeat() {
    stopBeat();
    beat = setInterval(function () {
      if (!S.isHost || !S.joined || !host.state) return;
      Net.send(Net.topicBase() + '/s', { t: 'beat', rev: host.rev });
    }, 5000);
  }
  function stopBeat() {
    if (beat) { clearInterval(beat); beat = null; }
  }

  /* صاحب الغرفة لو سكت (تاب في الخلفية، موبايل شاشته قفلت، نت بطيء):
     بنستنى دقيقة قبل ما نطمّن اللاعب، وتلات دقايق قبل ما نقول إن الغرفة قفلت.
     وأول ما ترجع أي رسالة من الغرفة، الشاشة ترجع لوحدها من غير غرفة جديدة. */
  var lastStateAt = 0, AWAY_MS = 60000, CLOSE_MS = 180000, warnedAway = false;
  setInterval(function () {
    if (!S.joined || S.isHost || lost) return;
    if (!state || !state.phase || state.phase === 'lobby' || !lastStateAt) return;
    var gap = Date.now() - lastStateAt;
    if (gap > CLOSE_MS) { roomLost(); return; }
    if (gap > AWAY_MS && !warnedAway) {
      warnedAway = true;
      toast('مستنيين صاحب الغرفة… لو النت عنده فصل، استنى شوية والغرفة هترجع لوحدها', 5200);
    }
  }, 3000);

  Net.on('state', function (m) {
    if (S.isHost) return;
    lastStateAt = Date.now();
    warnedAway = false;
    if (lost) lost = false;   /* الغرفة ردت تاني · نرجع للعبة لوحدنا */
    if (m.t === 'state') {
      /* حالة قديمة وصلت متأخرة ما ترجعش اللعبة لورا */
      if (state && m.s && typeof m.s.rev === 'number' && typeof state.rev === 'number' && m.s.rev < state.rev) return;
      state = m.s;
      lost = false;
      if (state && state.game && state.game !== S.game && window.Games[state.game]) {
        S.game = state.game;
        syncGameUI();
        toast('اللعبة اتغيرت لـ' + window.Games[state.game].title, 2600);
      }
      if (state.players && state.players.some(function (p) { return p.pid === me.pid; })) stopHello();
      render();
    } else if (m.t === 'event') {
      if (m.e && m.e.t === 'closed') { roomLost(); return; }
      var g = game();
      if (g && g.onEvent) g.onEvent(m.e);
    } else if (m.t === 'tick') {
      if (state) state.remain = m.remain;
      renderTimerOnly();
    }
  });
  Net.on('action', function (m) {
    if (!S.isHost || !m || m.t !== 'act') return;
    hostAction(m.a);
  });
  Net.on('private', function (m) {
    if (m && m.p && m.p.t === 'kicked') { onKicked(); return; }
    var g = game();
    if (g && g.onPrivate) g.onPrivate(m.p);
  });
  Net.on('status', function (text) { setNet(text); });
  Net.on('connect', function () {
    setNet(null);
    if (S.joined && !S.isHost && Net.topicBase()) startHello();
    if (S.isHost) push();
  });

  /* الـIP بيوصل بعد ثانية تقريبًا: بنبعته لصاحب الغرفة أول ما ييجي */
  if (window.Device) {
    Device.onIp(function (ip) {
      if (!S.joined) return;
      if (S.isHost) {
        var own = host.players.filter(function (p) { return p.pid === me.pid; })[0];
        if (own) own.ip = ip;
      } else {
        Net.send(Net.topicBase() + '/a', { t: 'act', a: { t: 'hello', pid: me.pid, name: me.name, did: me.did, ip: ip } });
      }
    });
  }

  /* ---------- دخول وخروج ---------- */
  async function create(gameId, name) {
    S.game = gameId; S.code = rid(6); S.isHost = true; S.joined = true;
    me.name = name;
    await Net.connect();
    await Net.openRoom(S.code, true, me.pid);
    host.players = [{ pid: me.pid, name: name, ready: false, score: 0, connected: true, lastSeen: Date.now(), did: me.did, ip: (window.Device ? Device.ip() : '') }];
    host.state = { phase: 'lobby', settings: game().defaultSettings(), round: 0, remain: 0, data: {} };
    startPrune();
    startBeat();
    push();
    enterRoomUI();
  }

  async function join(gameId, code, name) {
    S.game = gameId; S.code = code; S.isHost = false; S.joined = true;
    me.name = name;
    await Net.connect();
    await Net.openRoom(code, false, me.pid);
    startHello();
    enterRoomUI();
    toast('بندخل الغرفة…', 4000);
    setTimeout(function () { if (!state) setNet('لو مش بيدخل، اتأكد من الكود'); }, 6000);
  }

  function startPrune() {
    if (prune) clearInterval(prune);
    prune = setInterval(function () {
      if (!S.isHost) return;
      var now = Date.now(), changed = false;
      host.players.forEach(function (p) {
        if (p.pid === me.pid) { p.lastSeen = now; return; }
        if (p.connected !== false && now - (p.lastSeen || 0) > 15000) { p.connected = false; changed = true; }
      });
      if (changed) push();
    }, 5000);
  }

  function enterRoomUI() {
    $('#topbar').hidden = false;
    $('#roomtag').hidden = false;
    $('#room-code').textContent = S.code;
    $('#who-tag').textContent = me.name;
    showScreen('s-lobby');
    renderLobby();
  }

  function leave() {
    if (S.joined) {
      if (S.isHost) Net.send(Net.topicBase() + '/s', { t: 'event', e: { t: 'closed' } });
      else Net.send(Net.topicBase() + '/a', { t: 'act', a: { t: 'bye', pid: me.pid } });
    }
    stopTicker(); stopHello(); stopBeat();
    if (prune) { clearInterval(prune); prune = null; }
    Net.close();
    S.game = null; S.code = null; S.isHost = false; S.joined = false;
    state = null; host.players = []; host.state = null; lost = false;
    $('#topbar').hidden = true;
    $('#roomtag').hidden = true;
    showScreen('s-landing');
    if (history.replaceState) history.replaceState(null, '', location.pathname);
  }

  function deadText(title, sub) {
    var t = $('#dead-title'), s2 = $('#dead-sub');
    if (t) t.textContent = title;
    if (s2) s2.textContent = sub;
  }
  function roomLost() {
    stopTicker();
    lost = true;
    state = null;
    deadText('الغرفة قفلت', 'اللي عمل الغرفة خرج أو النت قطعه.');
    showScreen('s-dead');
  }
  /* صاحب الغرفة شال اللاعب: بنقفل عنده الغرفة ومبنبعتش أي حاجة تاني */
  function onKicked() {
    stopTicker(); stopHello(); stopBeat();
    if (prune) { clearInterval(prune); prune = null; }
    lost = true;
    state = null;
    S.joined = false;
    $('#topbar').hidden = true;
    $('#roomtag').hidden = true;
    deadText('اتشلت من الغرفة', 'صاحب الغرفة شالك. متقدرش ترجع تاني بنفس الاسم في الغرفة دي.');
    showScreen('s-dead');
    try { if (history.replaceState) history.replaceState(null, '', location.pathname); } catch (e) {}
  }

  /* ---------- رسم ---------- */
  function startInfo() {
    var g = game();
    var players = S.isHost ? host.players : (state ? state.players : []);
    var n = players.length;
    var need = g && g.minPlayers ? g.minPlayers : 1;
    return { ok: n >= need, have: n, need: need, left: Math.max(0, need - n), title: g ? g.title : 'اللعبة' };
  }
  /* ---------- تبديل اللعبة جوه نفس الغرفة ---------- */
  var chipsBuilt = false;
  function buildGameChips() {
    var box = $('#game-chips');
    if (!box) return;
    if (!chipsBuilt) {
      var seen = {};
      $$('.game-card[data-game]').forEach(function (card) {
        var id = card.getAttribute('data-game');
        var g = window.Games[id];
        if (!g || seen[id]) return;
        seen[id] = 1;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.setAttribute('data-game', id);
        b.textContent = g.title;
        b.addEventListener('click', function () {
          if (S.game === id) return;
          act({ t: 'setgame', game: id });
        });
        box.appendChild(b);
      });
      chipsBuilt = true;
    }
    $$('#game-chips .chip').forEach(function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-game') === S.game);
    });
  }

  function syncGameUI() {
    var g = game();
    var lg = $('#lobby-game');
    if (lg) lg.textContent = 'اللعبة: ' + (g ? g.title : '—');
    var gsw = $('#game-switch');
    if (gsw) gsw.hidden = !S.isHost;
    if (S.isHost) buildGameChips();
    var slot = $('#settings-slot');
    if (slot && slot.dataset.game && slot.dataset.game !== S.game) slot.dataset.game = '';
    try {
      if (S.game && S.code && history.replaceState) {
        var u = new URL(location.href);
        u.searchParams.set('g', S.game);
        u.searchParams.set('r', S.code);
        history.replaceState(null, '', u.pathname + (u.search || ''));
      }
    } catch (e) {}
  }

  /* صاحب الغرفة بس · الغرفة واللاعبين بيفضلوا زي ما هم */
  function setGame(id) {
    var g = window.Games[id];
    if (!S.isHost || !g || id === S.game) return;
    stopTicker();
    S.game = id;
    host.state = { game: id, phase: 'lobby', settings: g.defaultSettings(), round: 0, remain: 0, data: {} };
    host.players.forEach(function (p) { p.ready = false; });
    push();
    syncGameUI();
    toast('اللعبة بقت ' + g.title, 2600);
  }

  /* صاحب الغرفة بس · الرجوع للوبي من غير ما الغرفة تقفل */
  function toLobby() {
    if (!S.isHost) return;
    stopTicker();
    var s = host.state || {};
    host.state = {
      game: S.game, phase: 'lobby',
      settings: s.settings || (game() ? game().defaultSettings() : {}),
      round: s.round || 0, remain: 0, data: {}
    };
    host.players.forEach(function (p) { p.ready = false; });
    push();
    toast('رجعنا اللوبي · الغرفة زي ما هي', 2400);
  }

  function paintLobbyBtn() {
    var b = $('#btn-lobby');
    if (!b) return;
    b.hidden = !(S.isHost && S.joined && state && state.phase && state.phase !== 'lobby');
  }

  function renderLobby() {
    var g = game();
    if (!g) return;
    if (window.Device) Device.paint();
    paintLobbyBtn();
    syncGameUI();
    var list = $('#lobby-players');
    list.innerHTML = '';
    var players = S.isHost ? host.players : (state ? state.players : []);
    players.forEach(function (p) { list.appendChild(playerRow(p, { host: true, kick: true })); });
    var n = players.length;
    var canStart = n >= g.minPlayers;
    $('#lobby-code').textContent = S.code;
    $('#lobby-sub').textContent = S.isHost ? 'ابعت الكود أو اللينك، وسيب الصفحة مفتوحة' : 'مستنيين صاحب الغرفة يبدأ';
    var si = startInfo();
    var startBtn = $('#btn-start');
    startBtn.hidden = !S.isHost;
    $('#lobby-wait').hidden = S.isHost;
    startBtn.disabled = false;
    startBtn.classList.toggle('is-locked', !si.ok);
    startBtn.setAttribute('aria-disabled', si.ok ? 'false' : 'true');
    var lbl = startBtn.querySelector('.lbl');
    if (lbl) lbl.textContent = si.ok ? 'ابدأ' : 'محتاجين ' + arNum(si.need) + ' لاعبين';
    $('#lobby-foot').textContent = si.ok
      ? n + ' لاعب جاهزين'
      : 'محتاجين ' + arNum(si.need) + ' لاعبين على الأقل · فاضل ' + arNum(si.left) + ' · ابعت اللينك لأصحابك';
    var slot = $('#settings-slot');
    if (S.isHost) {
      if (slot.dataset.game !== S.game) {
        slot.dataset.game = S.game;
        slot.innerHTML = g.settingsHTML();
        g.bindSettings(slot, function (next) {
          host.state.settings = next;
          push();
        }, function () { return host.state.settings; });
      }
      g.syncSettings && g.syncSettings(slot, host.state.settings);
      slot.hidden = false;
    } else {
      slot.hidden = false;
      slot.innerHTML = '<p class="sub" style="grid-column:1/-1">الإعدادات: ' + g.settingsSummary(state ? state.settings : {}) + '</p>';
    }
  }

  /* توتال السكور: بنسجل نقاط اللاعب صاحب الجهاز ده في دفتر الجهاز مع كل تحديث حالة.
     المفتاح = كود الغرفة + اللعبة + رقم الجلسة، فاللعبة الجديدة بتبدأ جلسة جديدة لوحدها. */
  function observeScore() {
    if (!window.Device || !S.joined || !state || !state.players) return;
    var ph = state.phase;
    if (!ph || ph === 'lobby') return;
    var mine = null;
    for (var i = 0; i < state.players.length; i++) {
      if (state.players[i].pid === me.pid) { mine = state.players[i]; break; }
    }
    if (!mine) return;
    var gid = state.game || S.game;
    Device.observe({
      name: (mine.name || me.name || '').trim(),
      gameId: gid,
      runKey: (S.code || '') + '|' + gid + '|' + (state.run || 0),
      pid: me.pid,
      score: mine.score || 0
    });
  }

  function render() {
    if (lost) return;
    if (!S.joined) return;
    observeScore();
    paintLobbyBtn();
    if (!state || state.phase === 'lobby') { showScreen('s-lobby'); renderLobby(); return; }
    var g = game();
    if (!g) return;
    g.render(state, { isHost: S.isHost, me: me, act: act, push: push, host: host, event: event, sendPrivate: sendPrivate });
  }

  return {
    me: me,
    session: S,
    getState: function () { return state; },
    isHost: function () { return S.isHost; },
    code: function () { return S.code; },
    create: create,
    join: join,
    leave: leave,
    act: act,
    push: push,
    event: event,
    sendPrivate: sendPrivate,
    host: host,
    startTicker: startTicker,
    stopTicker: stopTicker,
    setRemain: setRemain,
    render: render,
    renderLobby: renderLobby,
    startInfo: startInfo,
    roomLost: roomLost,
    ui: {
      show: showScreen, setNet: setNet, toast: toast, fmt: fmt, arNum: arNum,
      playerRow: playerRow, scoresList: scoresList,
      copyLink: copyLink, shareLink: shareLink, link: link
    }
  };
})();
