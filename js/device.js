/* الجهاز: بصمة ثابتة للجهاز + الـIP + دفتر التوتال
   الفكرة: كل متصفح بياخد «بصمة جهاز» ثابتة مرة واحدة وبتفضل مع تغيير الاسم،
   وبنجمع عليها نقاط كل الأسماء اللي لعبت من نفس الجهاز. الـIP بيتسجل معاها للمراجعة بس،
   مش هو المفتاح، لأن الـIP في مصر مشترك بين مئات المشتركين على شبكات الموبايل. */
window.Device = (function () {
  'use strict';

  var LS_DID = 'kzm_did';
  var LS_IP = 'kzm_ip_v1';
  var LS_LEDGER = 'kzm_ledger_v1';
  var IP_TTL = 6 * 3600 * 1000;
  var SKROO = 'skroo';            /* سكرو: الأقل هو اللي يكسب، فمش بيتجمع مع التوتال */
  var SEEN_MAX = 80;              /* أقصى عدد جلسات محفوظة لكل اسم */
  var AR_D = '٠١٢٣٤٥٦٧٨٩';

  function $(s) { return document.querySelector(s); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function jget(k, dflt) {
    try { var v = JSON.parse(lsGet(k)); return v == null ? dflt : v; } catch (e) { return dflt; }
  }
  function ar(n) {
    var s = String(n == null ? 0 : n);
    return s.replace(/[0-9-]/g, function (c) { return c === '-' ? '−' : AR_D.charAt(+c); });
  }

  /* ---------- بصمة الجهاز ---------- */
  var did = lsGet(LS_DID);
  if (!did || !/^dev-[a-z0-9]{10,}$/.test(did)) {
    var buf = new Uint8Array(9), hex = '';
    (window.crypto || window.msCrypto).getRandomValues(buf);
    for (var i = 0; i < buf.length; i++) hex += ('0' + buf[i].toString(36)).slice(-2);
    did = 'dev-' + hex;
    lsSet(LS_DID, did);
  }

  /* ---------- الـIP ---------- */
  var ipState = jget(LS_IP, null);
  var ipWaiters = [];
  var ipLoading = null;

  function ip() { return (ipState && ipState.ip) ? ipState.ip : ''; }
  function onIp(fn) {
    if (ip()) { try { fn(ip()); } catch (e) {} return; }
    ipWaiters.push(fn);
  }
  function getJson(url, ms) {
    return new Promise(function (resolve, reject) {
      var ctl = window.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (ctl) { try { ctl.abort(); } catch (e) {} }
        reject(new Error('timeout'));
      }, ms || 5000);
      fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
        .then(function (r) { return r.json(); })
        .then(function (j) { clearTimeout(timer); resolve(j); },
              function (e) { clearTimeout(timer); reject(e); });
    });
  }
  var IP_SOURCES = [
    { url: 'https://api.ipify.org?format=json', pick: function (j) { return j && j.ip; } },
    { url: 'https://ipwho.is/', pick: function (j) { return j && j.success !== false ? j.ip : ''; } },
    { url: 'https://ipinfo.io/json', pick: function (j) { return j && j.ip; } }
  ];
  function loadIp(force) {
    if (!force && ip() && Date.now() - (ipState.at || 0) < IP_TTL) return Promise.resolve(ip());
    if (ipLoading) return ipLoading;
    var idx = 0;
    function next() {
      if (idx >= IP_SOURCES.length) return Promise.resolve('');
      var src = IP_SOURCES[idx++];
      return getJson(src.url, 5000).then(function (j) {
        var v = src.pick(j);
        if (v && /^[0-9a-fA-F:.]{3,45}$/.test(v)) {
          ipState = { ip: v, at: Date.now() };
          lsSet(LS_IP, JSON.stringify(ipState));
          var L = load();
          if (L.ip !== v) { L.ip = v; L.ipAt = ipState.at; save(L); }
          var ws = ipWaiters; ipWaiters = [];
          ws.forEach(function (fn) { try { fn(v); } catch (e) {} });
          paint();
          return v;
        }
        return next();
      }, next);
    }
    ipLoading = next().then(function (v) { ipLoading = null; return v; });
    return ipLoading;
  }

  /* ---------- دفتر التوتال ---------- */
  function blank() { return { v: 1, did: did, ip: '', ipAt: 0, names: {} }; }
  function load() {
    var L = jget(LS_LEDGER, null);
    if (!L || L.v !== 1 || !L.names) L = blank();
    L.did = did;
    return L;
  }
  function save(L) { lsSet(LS_LEDGER, JSON.stringify(L)); }

  function gameTotal(g) {
    var t = g.base || 0;
    for (var k in g.live) {
      if (g.live.hasOwnProperty(k)) t += (g.live[k].cur || 0);
    }
    return t;
  }
  function rowOf(name, nm) {
    var per = {}, total = 0, k;
    for (k in nm.g) {
      if (!nm.g.hasOwnProperty(k)) continue;
      var t = gameTotal(nm.g[k]);
      per[k] = t;
      if (k !== SKROO) total += t;
    }
    return {
      name: name, total: total, per: per,
      skroo: per[SKROO] || 0, hasSkroo: !!nm.g[SKROO],
      runs: nm.runs || 0, last: nm.last || 0, ip: nm.ip || ''
    };
  }
  function rows() {
    var L = load(), out = [];
    for (var n in L.names) {
      if (has(L.names, n)) out.push(rowOf(n, L.names[n]));
    }
    out.sort(function (a, b) { return (b.total - a.total) || (b.last - a.last); });
    return out;
  }
  function grand() {
    var r = rows(), t = 0;
    r.forEach(function (x) { t += x.total; });
    return t;
  }

  /* بنسجل النقاط بنظام «جلسة»: كل بداية لعبة = مفتاح جلسة جديد.
     النقاط بتتخزن كرقم مطلق (مش فرق) فالسكور اللي بينزل (إجابة غلط −١) بيتحسب صح،
     وأول ما جلسة جديدة تبدأ اللي فات بيتثبت في الأساس. */
  var listeners = [];
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function observe(o) {
    try { observe2(o); } catch (e) { /* عمرها ما تكسر اللعبة */ }
  }
  function observe2(o) {
    if (!o || !o.name || !o.gameId || !o.runKey || !o.pid) return;
    var L = load();
    var now = Date.now();
    var nm = has(L.names, o.name) ? L.names[o.name] : null;
    if (!nm) nm = L.names[o.name] = { g: {}, seen: {}, first: now, last: now, runs: 0, ip: L.ip || '' };
    nm.last = now;
    if (L.ip) nm.ip = L.ip;
    var g = nm.g[o.gameId];
    if (!g) g = nm.g[o.gameId] = { base: 0, live: {}, runs: 0 };
    var changed = false;

    /* أي جلسة قديمة لسه في الذاكرة → تثبّت في الأساس */
    for (var pid in g.live) {
      if (g.live.hasOwnProperty(pid) && g.live[pid].run !== o.runKey) {
        g.base += (g.live[pid].cur || 0);
        delete g.live[pid];
        changed = true;
      }
    }
    if (!nm.seen[o.runKey]) {
      nm.seen[o.runKey] = 1;
      nm.runs = (nm.runs || 0) + 1;
      g.runs = (g.runs || 0) + 1;
      var keys = Object.keys(nm.seen);
      if (keys.length > SEEN_MAX) {
        keys.sort();
        for (var i = 0; i < keys.length - SEEN_MAX; i++) delete nm.seen[keys[i]];
      }
      changed = true;
    }
    var cur = g.live[o.pid];
    var score = Math.round(o.score || 0);
    if (!cur || cur.run !== o.runKey || cur.cur !== score) {
      g.live[o.pid] = { run: o.runKey, cur: score };
      changed = true;
    }
    if (changed) {
      save(L);
      listeners.forEach(function (fn) { try { fn(); } catch (e) {} });
    }
  }

  function onChange(fn) { listeners.push(fn); }

  /* ---------- الرسم ---------- */
  function gameTitle(id) {
    var g = window.Games && window.Games[id];
    return g && g.title ? g.title : id;
  }
  function rowsHTML(list) {
    var html = '';
    list.forEach(function (r) {
      var parts = [];
      for (var k in r.per) {
        if (!r.per.hasOwnProperty(k) || k === SKROO || !r.per[k]) continue;
        parts.push('<span class="tr-g">' + gameTitle(k) + ' ' + ar(r.per[k]) + '</span>');
      }
      html += '<li class="tot-row">' +
        '<div class="tr-top"><span class="tr-name"></span><span class="tr-pts">' + ar(r.total) + '</span></div>' +
        (parts.length ? '<div class="tr-games">' + parts.join(' · ') + '</div>' : '') +
        '</li>';
    });
    return html;
  }
  function fillNames(root, list) {
    var items = root.querySelectorAll('.tot-row .tr-name');
    for (var i = 0; i < items.length && i < list.length; i++) items[i].textContent = list[i].name;
  }

  function paint() {
    try { paint2(); } catch (e) {}
  }
  function paint2() {
    var list = rows();
    var total = 0;
    list.forEach(function (r) { total += r.total; });

    /* بانل «توتال سكور» جوه سجل الغرفة */
    var rowsEl = $('#tot-rows');
    if (rowsEl) {
      if (list.length) {
        rowsEl.innerHTML = rowsHTML(list);
        fillNames(rowsEl, list);
      } else {
        rowsEl.innerHTML = '<li class="tot-empty">لسه مفيش نقاط متسجلة على الجهاز ده. العب أول لعبة والتوتال هيتجمع لوحده.</li>';
      }
    }
    var grandEl = $('#tot-grand');
    if (grandEl) grandEl.textContent = ar(total);
    var skrooEl = $('#tot-skroo');
    if (skrooEl) {
      var sk = list.filter(function (r) { return r.hasSkroo && r.skroo; })
        .sort(function (a, b) { return a.skroo - b.skroo; });
      if (sk.length) {
        skrooEl.hidden = false;
        skrooEl.textContent = 'سكرو (الأقل أحسن): ' + sk.map(function (r) {
          return r.name + ' ' + ar(r.skroo);
        }).join(' · ');
      } else {
        skrooEl.hidden = true;
      }
    }
    var metaEl = $('#tot-meta');
    if (metaEl) {
      var bits = [];
      if (ip()) bits.push('IP: ' + ip());
      bits.push('بصمة الجهاز: ' + did);
      if (list.length) bits.push(list.length === 1 ? 'اسم واحد' : ar(list.length) + ' أسماء');
      metaEl.textContent = bits.join(' · ');
    }

    /* سطر اللوبي · بيبان في كل الألعاب */
    var box = $('#lobby-total');
    if (box) {
      var sum = $('#lobby-total-sum');
      if (!list.length) {
        box.hidden = true;
      } else {
        box.hidden = false;
        if (sum) sum.textContent = ar(total) + ' نقطة';
        var lr = $('#lobby-total-rows');
        if (lr) { lr.innerHTML = rowsHTML(list); fillNames(lr, list); }
        var lm = $('#lobby-total-meta');
        if (lm) lm.textContent = (ip() ? 'IP: ' + ip() + ' · ' : '') + 'بصمة الجهاز: ' + did;
      }
    }
  }

  /* ---------- تابات البانل ---------- */
  function setTab(which) {
    var side = $('#qz-side');
    if (!side) return;
    var isTotal = which === 'total';
    side.classList.toggle('is-total', isTotal);
    var logBtn = $('#tab-log'), totBtn = $('#tab-total');
    if (logBtn) { logBtn.classList.toggle('is-on', !isTotal); logBtn.setAttribute('aria-selected', String(!isTotal)); }
    if (totBtn) { totBtn.classList.toggle('is-on', isTotal); totBtn.setAttribute('aria-selected', String(isTotal)); }
    var log = $('#qz-log'), panel = $('#tot-panel');
    if (log) log.hidden = isTotal;
    if (panel) panel.hidden = !isTotal;
    if (isTotal) paint();
  }

  function init() {
    var logBtn = $('#tab-log'), totBtn = $('#tab-total');
    if (logBtn) logBtn.addEventListener('click', function () { setTab('log'); });
    if (totBtn) totBtn.addEventListener('click', function () { setTab('total'); });
    var reset = $('#tot-reset');
    if (reset) reset.addEventListener('click', function () {
      if (!window.confirm('هتمسح كل توتال السكور المسجل على الجهاز ده. متأكد؟')) return;
      var L = load();
      L.names = {};
      save(L);
      paint();
    });
    paint();
    loadIp();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    did: did,
    ip: ip,
    onIp: onIp,
    loadIp: loadIp,
    observe: observe,
    onChange: onChange,
    rows: rows,
    grand: grand,
    paint: paint,
    setTab: setTab
  };
})();
