/* النقل: MQTT over WebSocket على أكتر من بروكر في نفس الوقت + تشفير الرسايل بمفتاح مشتق من كود الغرفة

   ليه أكتر من بروكر؟ البروكرات العامة مش مضمونة: ساعات واحد منهم بيبقى بطيء أو محجوب على شبكة
   حد من اللاعبين. لو كل واحد اتصل بالبروكر اللي رد عليه الأول، ممكن صاحب الغرفة يبقى على بروكر
   واللاعبين على بروكر تاني، والرسايل متوصلش لحد — الغرفة تفضل فاضية واللعبة متبدأش.
   الحل: كل جهاز بيتصل بالبروكرين، بيشترك في نفس المواضيع في الاتنين، وبيبعت على الاتنين.
   اللي بيوصل مرتين بيتشال بالمعرّف (mid) عشان مفيش تكرار. */
window.Net = (function () {
  'use strict';

  var BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt'
  ];
  var enc = new TextEncoder();
  var dec = new TextDecoder();
  var links = [];          // [{url, client, up, waiters}]
  var key = null;          // CryptoKey (AES-GCM)
  var base = null;         // بادئة المواضيع
  var subs = [];           // المواضيع اللي لازم نبقى مشتركين فيها على كل بروكر
  var handlers = {};
  var connState = 'idle';
  var connectPromise = null;
  var retryTimer = null;
  var healTimer = null;
  var seq = 0;
  var seen = Object.create(null);
  var seenQ = [];

  var OFFLINE_MSG = 'مش قادرين نتصل بالسيرفر. لو في VPN شغال اقفله، أو جرّب شبكة تانية (واي فاي أو داتا)، وبعدين اضغط «جرّب تاني».';

  function on(type, fn) { (handlers[type] = handlers[type] || []).push(fn); }
  function emit(type, msg) {
    var hs = handlers[type] || [];
    for (var i = 0; i < hs.length; i++) {
      try { hs[i](msg); } catch (e) { /* ignore */ }
    }
  }

  function b64(buf) {
    var bytes = new Uint8Array(buf), s = '', i;
    for (i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64(str) {
    var s = str.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var raw = atob(s), out = new Uint8Array(raw.length), i;
    for (i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  async function derive(code) {
    var up = await crypto.subtle.importKey('raw', enc.encode('kzm:' + code), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: enc.encode('kazino-mawazini-v1'), iterations: 60000, hash: 'SHA-256' },
      up, 512
    );
    var b = new Uint8Array(bits);
    key = await crypto.subtle.importKey('raw', b.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    base = 'kzm1/' + b64(b.slice(32, 48)).slice(0, 20);
  }

  async function seal(obj) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(JSON.stringify(obj)));
    var out = new Uint8Array(12 + ct.byteLength);
    out.set(iv, 0);
    out.set(new Uint8Array(ct), 12);
    return b64(out);
  }
  async function open(str) {
    try {
      var b = unb64(str);
      var pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12));
      return JSON.parse(dec.decode(pt));
    } catch (e) { return null; }
  }

  function anyUp() {
    for (var i = 0; i < links.length; i++) if (links[i].up) return true;
    return false;
  }

  function setConn(s, text) {
    var was = connState;
    connState = s;
    emit('conn', s);
    if (text !== undefined) emit('status', text);
    if (s === 'connected' && was !== 'connected') emit('connect', s);
  }

  /* ---------- الاستقبال ---------- */
  function onMessage(topic, payload) {
    if (!key) return;
    open(payload.toString()).then(function (m) {
      if (!m) return;
      /* نفس الرسالة بتوصل من البروكرين — بناخد أول نسخة بس */
      if (m.mid) {
        if (seen[m.mid]) return;
        seen[m.mid] = 1;
        seenQ.push(m.mid);
        if (seenQ.length > 500) delete seen[seenQ.shift()];
      }
      if (topic.slice(-2) === '/s') emit('state', m);
      else if (topic.slice(-2) === '/a') emit('action', m);
      else if (topic.indexOf('/p/') > 0) emit('private', m);
    });
  }

  /* ---------- الروابط ---------- */
  function resubscribe(link) {
    if (!link.up || !link.client || !subs.length) return;
    for (var i = 0; i < subs.length; i++) {
      try { link.client.subscribe(subs[i], { qos: 0 }); } catch (e) { /* ignore */ }
    }
  }

  function wakeWaiters(link, ok) {
    var ws = link.waiters;
    link.waiters = [];
    for (var i = 0; i < ws.length; i++) { try { ws[i](ok); } catch (e) { /* ignore */ } }
  }

  function openLink(link) {
    if (link.client) { try { link.client.end(true); } catch (e) { /* ignore */ } link.client = null; }
    link.up = false;
    var c;
    try {
      c = mqtt.connect(link.url, {
        clientId: 'kzm_' + Math.random().toString(16).slice(2, 12),
        clean: true, keepalive: 30, connectTimeout: 9000, reconnectPeriod: 0
      });
    } catch (e) { wakeWaiters(link, false); return; }
    link.client = c;
    /* كل الهاندلرز بتاعت العميل ده بس: لو اتعمل عميل جديد للرابط، القديم ما يلخبطش الجديد */
    c.on('connect', function () {
      if (link.client !== c) return;
      link.up = true;
      resubscribe(link);
      setConn('connected', null);
      wakeWaiters(link, true);
    });
    c.on('message', onMessage);
    c.on('error', function () {
      if (link.client !== c) return;
      link.up = false;
    });
    c.on('close', function () {
      if (link.client !== c) return;
      var wasUp = link.up;
      link.up = false;
      link.client = null;
      wakeWaiters(link, false);
      if (anyUp()) { healSoon(); return; }
      if (wasUp || connState === 'connected') setConn('offline', OFFLINE_MSG);
      scheduleRetry();
    });
  }

  function ensureLinks() {
    if (links.length) return;
    links = BROKERS.map(function (url) { return { url: url, client: null, up: false, waiters: [] }; });
  }

  /* لو بروكر وقع والتاني شغال، بنحاول نرجّعه في الخلفية من غير ما نزعّل اللاعب */
  function healSoon() {
    if (healTimer) return;
    healTimer = setTimeout(function () {
      healTimer = null;
      ensureLinks();
      for (var i = 0; i < links.length; i++) {
        if (!links[i].up && !links[i].client) openLink(links[i]);
      }
    }, 8000);
  }

  function scheduleRetry() {
    if (retryTimer) return;
    retryTimer = setTimeout(function () {
      retryTimer = null;
      connect().catch(function () {});
    }, 6000);
  }

  function waitUp(link, ms) {
    return new Promise(function (resolve, reject) {
      if (link.up) { resolve(); return; }
      var done = false;
      var t = setTimeout(function () {
        if (done) return;
        done = true;
        reject(new Error('timeout'));
      }, ms);
      link.waiters.push(function (ok) {
        if (done) return;
        done = true;
        clearTimeout(t);
        if (ok) resolve(); else reject(new Error('down'));
      });
    });
  }

  function connect() {
    if (anyUp()) { setConn('connected', null); return Promise.resolve(); }
    /* اتصال واحد بس في نفس الوقت: الضغط على «يلا» وانت لسه بتتصل ما يعملش اتصالين يتخانقوا */
    if (connectPromise) return connectPromise;
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    ensureLinks();
    setConn('connecting', 'بنتصل بالسيرفر…');
    links.forEach(function (l) {
      if (l.client && l.client.connected) { l.up = true; return; }
      if (!l.up && !l.client) openLink(l);
    });

    var p = new Promise(function (resolve, reject) {
      var left = links.length, settled = false;
      links.forEach(function (l) {
        waitUp(l, 12000).then(function () {
          if (settled) return;
          settled = true;
          resolve();
        }, function () {
          left--;
          if (!settled && left <= 0) {
            settled = true;
            reject(new Error('offline'));
          }
        });
      });
    });

    connectPromise = p.then(function () {
      connectPromise = null;
      setConn('connected', null);
    }, function (e) {
      connectPromise = null;
      setConn('offline', OFFLINE_MSG);
      scheduleRetry();
      throw e;
    });
    return connectPromise;
  }

  function retry() { return connect().catch(function () {}); }

  function subscribe(list) {
    list.forEach(function (t) { if (subs.indexOf(t) < 0) subs.push(t); });
    for (var i = 0; i < links.length; i++) {
      if (!links[i].up || !links[i].client) continue;
      for (var j = 0; j < list.length; j++) {
        try { links[i].client.subscribe(list[j], { qos: 0 }); } catch (e) { /* ignore */ }
      }
    }
  }
  function unsubscribe(list) {
    list.forEach(function (t) {
      var i = subs.indexOf(t);
      if (i >= 0) subs.splice(i, 1);
    });
    for (var i = 0; i < links.length; i++) {
      if (!links[i].client) continue;
      for (var j = 0; j < list.length; j++) {
        try { links[i].client.unsubscribe(list[j]); } catch (e) { /* ignore */ }
      }
    }
  }

  async function openRoom(code, isHost, pid) {
    await derive(code);
    subs = [];
    subscribe([base + '/s', base + '/p/' + pid]);
    if (isHost) subscribe([base + '/a']);
    return base;
  }
  function becomeHost() { if (base) subscribe([base + '/a']); }
  function dropHost() { if (base) unsubscribe([base + '/a']); }

  function send(topic, obj) {
    if (!anyUp() || !key) return;
    if (!obj) obj = {};
    if (!obj.mid) obj.mid = 'm' + (++seq) + '_' + Math.random().toString(36).slice(2, 8);
    seal(obj).then(function (s) {
      for (var i = 0; i < links.length; i++) {
        var l = links[i];
        if (!l.up || !l.client) continue;
        try { l.client.publish(topic, s, { qos: 0 }); } catch (e) { /* ignore */ }
      }
    });
  }

  return {
    connect: connect,
    openRoom: openRoom,
    becomeHost: becomeHost,
    dropHost: dropHost,
    on: on,
    emit: emit,
    send: send,
    seal: seal,
    topicBase: function () { return base; },
    isConnected: function () { return anyUp(); },
    retry: retry,
    status: function () { return connState; },
    close: function () {
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      if (healTimer) { clearTimeout(healTimer); healTimer = null; }
      for (var i = 0; i < links.length; i++) {
        var l = links[i];
        l.up = false;
        l.waiters = [];
        if (l.client) { try { l.client.end(true); } catch (e) { /* ignore */ } l.client = null; }
      }
      connectPromise = null;
      connState = 'idle';
      key = null; base = null; subs = [];
      seen = Object.create(null); seenQ = [];
    }
  };
})();
