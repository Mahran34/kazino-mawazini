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
    name: (function () { try { return localStorage.getItem('kzm_name') || ''; } catch (e) { return ''; } })()
  };
  try { sessionStorage.setItem('kzm_pid', me.pid); } catch (e) {}

  var S = { game: null, code: null, isHost: false, joined: false };
  var state = null;
  var hello = null, ping = null, prune = null;
  var lost = false;

  var host = {
    players: [], state: null, rev: 0, timer: null, deadline: 0, remain: 0
  };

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
    if (!S.isHost) return;
    host.rev++;
    var s = {
      game: S.game, phase: host.state.phase, host: me.pid, rev: host.rev,
      players: host.players.map(function (p) {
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
    var p = host.players.filter(function (x) { return x.pid === msg.pid; })[0];
    if (msg.t === 'hello') {
      if (!p) {
        p = { pid: msg.pid, name: (msg.name || 'لاعب').slice(0, 14), ready: false, score: 0, connected: true, lastSeen: Date.now() };
        host.players.push(p);
        var g = game();
        if (g && g.onHello) g.onHello(host, p);
      } else {
        p.name = (msg.name || p.name).slice(0, 14);
        p.connected = true;
      }
      p.lastSeen = Date.now();
      sendPrivate(msg.pid, { t: 'you', pid: msg.pid, game: S.game, code: S.code });
      push();
      return;
    }
    if (!p) return;
    p.lastSeen = Date.now();
    p.connected = true;
    if (msg.t === 'ping') return;
    if (msg.t === 'bye') { p.connected = false; push(); return; }
    var g = game();
    if (g && g.onAction) g.onAction(host, msg, p);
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
    var send = function () { Net.send(Net.topicBase() + '/a', { t: 'act', a: { t: 'hello', pid: me.pid, name: me.name } }); };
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

  var lastStateAt = 0;
  setInterval(function () {
    if (!S.joined || S.isHost || lost) return;
    if (state && state.phase && state.phase !== 'lobby' && lastStateAt && Date.now() - lastStateAt > 14000) roomLost();
  }, 3000);

  Net.on('state', function (m) {
    if (S.isHost) return;
    lastStateAt = Date.now();
    if (m.t === 'state') {
      state = m.s;
      lost = false;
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
    var g = game();
    if (g && g.onPrivate) g.onPrivate(m.p);
  });
  Net.on('status', function (text) { setNet(text); });
  Net.on('connect', function () {
    setNet(null);
    if (S.joined && !S.isHost) startHello();
    if (S.isHost) push();
  });

  /* ---------- دخول وخروج ---------- */
  async function create(gameId, name) {
    S.game = gameId; S.code = rid(6); S.isHost = true; S.joined = true;
    me.name = name;
    await Net.connect();
    await Net.openRoom(S.code, true, me.pid);
    host.players = [{ pid: me.pid, name: name, ready: false, score: 0, connected: true, lastSeen: Date.now() }];
    host.state = { phase: 'lobby', settings: game().defaultSettings(), round: 0, remain: 0, data: {} };
    startPrune();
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
    stopTicker(); stopHello();
    if (prune) { clearInterval(prune); prune = null; }
    Net.close();
    S.game = null; S.code = null; S.isHost = false; S.joined = false;
    state = null; host.players = []; host.state = null; lost = false;
    $('#topbar').hidden = true;
    $('#roomtag').hidden = true;
    showScreen('s-landing');
    if (history.replaceState) history.replaceState(null, '', location.pathname);
  }

  function roomLost() {
    stopTicker();
    lost = true;
    state = null;
    showScreen('s-dead');
  }

  /* ---------- رسم ---------- */
  function startInfo() {
    var g = game();
    var players = S.isHost ? host.players : (state ? state.players : []);
    var n = players.length;
    var need = g && g.minPlayers ? g.minPlayers : 1;
    return { ok: n >= need, have: n, need: need, left: Math.max(0, need - n), title: g ? g.title : 'اللعبة' };
  }
  function renderLobby() {
    var g = game();
    if (!g) return;
    var list = $('#lobby-players');
    list.innerHTML = '';
    var players = S.isHost ? host.players : (state ? state.players : []);
    players.forEach(function (p) { list.appendChild(playerRow(p, { host: true })); });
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

  function render() {
    if (lost) return;
    if (!S.joined) return;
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
