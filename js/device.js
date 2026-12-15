/* الجهاز: بصمة ثابتة للجهاز + دفتر التوتال
   الفكرة: كل متصفح بياخد «بصمة جهاز» ثابتة مرة واحدة وبتفضل مع تغيير الاسم،
   وبنجمع عليها نقاط كل الأسماء اللي لعبت من نفس الجهاز. الدفتر كله محلي على الجهاز ده،
   ومفيش أي حاجة منه بتتبعت لغيره ولا لأي خدمة برّه. */
window.Device = (function () {
  'use strict';

  var LS_DID = 'kzm_did';
  var LS_OLD_IP = 'kzm_ip_v1';     /* مفتاح قديم — بنمسحه ومش بنستخدمه */
  var LS_LEDGER = 'kzm_ledger_v1';
  var SKROO = 'skroo';            /* سكرو: الأقل هو اللي يكسب، فمش بيتجمع مع التوتال */
  var SEEN_MAX = 80;              /* أقصى عدد جلسات محفوظة لكل اسم */
  var AR_D = '٠١٢٣٤٥٦٧٨٩';

  function $(s) { return document.querySelector(s); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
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

  /* ---------- دفتر التوتال ---------- */
  function blank() { return { v: 1, did: did, names: {} }; }
  function load() {
    var L = jget(LS_LEDGER, null);
    if (!L || L.v !== 1 || !L.names) L = blank();
    L.did = did;
    return L;
  }
  function save(L) { lsSet(LS_LEDGER, JSON.stringify(L)); }

  /* نسخة قديمة كانت بتخزّن الـIP (المفتاح kzm_ip_v1 + حقول ip جوه الدفتر).
     بنمسحها كلها أول ما الصفحة تفتح. */
  function purgeOldIp() {
    var had = lsGet(LS_OLD_IP) != null;
    lsDel(LS_OLD_IP);
    var L = jget(LS_LEDGER, null);
    if (!L || typeof L !== 'object') return;
    var dirty = false;
    if (has(L, 'ip')) { delete L.ip; dirty = true; }
    if (has(L, 'ipAt')) { delete L.ipAt; dirty = true; }
    if (L.names && typeof L.names === 'object') {
      for (var n in L.names) {
        if (!has(L.names, n) || !L.names[n] || typeof L.names[n] !== 'object') continue;
        if (has(L.names[n], 'ip')) { delete L.names[n].ip; dirty = true; }
      }
    }
    if (dirty || had) { try { lsSet(LS_LEDGER, JSON.stringify(L)); } catch (e) {} }
  }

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
      runs: nm.runs || 0, last: nm.last || 0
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
    if (!nm) nm = L.names[o.name] = { g: {}, seen: {}, first: now, last: now, runs: 0 };
    nm.last = now;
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
      if (list.length) bits.push(list.length === 1 ? 'اسم واحد' : ar(list.length) + ' أسماء');
      metaEl.textContent = bits.join(' · ');
      metaEl.hidden = !bits.length;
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
        if (lm) { lm.textContent = ''; lm.hidden = true; }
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
    purgeOldIp();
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
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    did: did,
    observe: observe,
    onChange: onChange,
    rows: rows,
    grand: grand,
    paint: paint,
    setTab: setTab
  };
})();
