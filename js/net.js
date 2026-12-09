/* النقل: MQTT over WebSocket + تشفير الرسايل بمفتاح مشتق من كود الغرفة */
window.Net = (function () {
  'use strict';

  var BROKER = 'wss://broker.emqx.io:8084/mqtt';
  var enc = new TextEncoder();
  var dec = new TextDecoder();
  var client = null;
  var key = null;          // CryptoKey (AES-GCM)
  var base = null;         // بادئة المواضيع
  var handlers = {};
  var connected = false;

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

  var BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt'
  ];
  var bIdx = 0;
  var connState = 'idle';
  var retryTimer = null;
  var OFFLINE_MSG = 'مش قادرين نتصل بالسيرفر. لو في VPN شغال اقفله، أو جرّب شبكة تانية (واي فاي أو داتا)، وبعدين اضغط «جرّب تاني».';

  function setConn(s, text) {
    connState = s;
    emit('conn', s);
    if (text !== undefined) emit('status', text);
  }

  function onMessage(topic, payload) {
    if (!key) return;
    open(payload.toString()).then(function (m) {
      if (!m) return;
      if (topic.slice(-2) === '/s') emit('state', m);
      else if (topic.slice(-2) === '/a') emit('action', m);
      else if (topic.indexOf('/p/') > 0) emit('private', m);
    });
  }

  function scheduleRetry() {
    if (retryTimer) return;
    retryTimer = setTimeout(function () { retryTimer = null; connect().catch(function () {}); }, 6000);
  }

  function tryBroker(i) {
    return new Promise(function (resolve, reject) {
      var url = BROKERS[i];
      if (client) { try { client.end(true); } catch (e) {} client = null; }
      var c;
      try {
        c = mqtt.connect(url, {
          clientId: 'kzm_' + Math.random().toString(16).slice(2, 12),
          clean: true, keepalive: 30, connectTimeout: 9000, reconnectPeriod: 0
        });
      } catch (e) { return reject(e); }
      client = c;
      var done = false;
      var t = setTimeout(function () {
        if (done) return; done = true;
        try { c.end(true); } catch (e) {}
        reject(new Error('timeout'));
      }, 11000);
      c.on('connect', function () {
        if (done) return; done = true; clearTimeout(t);
        connected = true; bIdx = i;
        setConn('connected', null);
        resolve();
      });
      c.on('error', function () {
        if (done) return; done = true; clearTimeout(t);
        try { c.end(true); } catch (e) {}
        reject(new Error('error'));
      });
      c.on('close', function () {
        connected = false;
        if (!done) { done = true; clearTimeout(t); reject(new Error('close')); return; }
        setConn('offline', OFFLINE_MSG);
        scheduleRetry();
      });
      c.on('message', onMessage);
    });
  }

  function connect() {
    if (client && client.connected) { setConn('connected', null); return Promise.resolve(); }
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    setConn('connecting', 'بنتصل بالسيرفر…');
    var idx = 0;
    function next() {
      if (idx >= BROKERS.length) {
        setConn('offline', OFFLINE_MSG);
        scheduleRetry();
        return Promise.reject(new Error('offline'));
      }
      var i = (bIdx + idx) % BROKERS.length;
      idx++;
      return tryBroker(i).catch(function () { return next(); });
    }
    return next();
  }

  function retry() { return connect().catch(function () {}); }

  function subscribe(list) {
    if (!client) return;
    list.forEach(function (t) { client.subscribe(t, { qos: 0 }); });
  }
  function unsubscribe(list) {
    if (!client) return;
    list.forEach(function (t) { try { client.unsubscribe(t); } catch (e) {} });
  }

  async function openRoom(code, isHost, pid) {
    await derive(code);
    subscribe([base + '/s', base + '/p/' + pid]);
    if (isHost) subscribe([base + '/a']);
    return base;
  }
  function becomeHost() { subscribe([base + '/a']); }
  function dropHost() { unsubscribe([base + '/a']); }

  function send(topic, obj) {
    if (!client || !client.connected || !key) return;
    seal(obj).then(function (s) { if (client && client.connected) client.publish(topic, s, { qos: 0 }); });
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
    isConnected: function () { return connected; },
    retry: retry,
    status: function () { return connState; },
    close: function () { if (client) { try { client.end(true); } catch (e) {} } client = null; connected = false; key = null; base = null; }
  };
})();
