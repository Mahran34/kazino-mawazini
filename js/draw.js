/* لعبة الرسم والتخمين */
window.Games = window.Games || {};
window.Games.draw = (function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var WORDS = ['كوبري','عربية','شمس','قهوة','هرم','عصفورة','موبايل','شبشب','بطيخ','كشري','ميكروباص','سلم','مراية','ساعة','قلم','تفاحة','قطة','سمكة','شجرة','بيت','باب','كرسي','تليفزيون','ريموت','مكنسة','طبق','كوباية','شوكة','معلقة','سكينة','تلاجة','مروحة','لمبة','شنطة','جزمة','كاب','نضارة','خاتم','مفتاح','قفل','فيشة','شاحن','لابتوب','كاميرا','طيارة','عجلة','أتوبيس','قطر','مركب','فلوكة','قرش','دلفين','عصفور','فرخة','بطة','كلب','فار','نملة','نحلة','فراشة','وردة','صبار','جبل','بحر','شمسية','مطر','برق','قوس قزح','بيتزا','برجر','شاورما','كنافة','بسبوسة','آيس كريم','شاي','عصير','عنب','موز','فراولة','ليمون','خيار','طماطم','بصل','جزر','بطاطس','مكرونة','بيض','جبنة','عيش','ملوخية','بامية','محشي','دكتور','مدرسة','مستشفى','بنك','مطعم','سينما','ملعب','جيم','مغسلة','حلاق','بقالة','فرن','مول','مترو','مطار','نافورة','مسجد','برج','خيمة','سرير','مخدة','دولاب','شباك','ستارة','سجادة','كمبيوتر','بلايستيشن','دراجة','توك توك','إسعاف','مطافي','شرطي','فلاح','صياد','نجار','سباك','كهربائي','خياط','جزار','خباز','ساعة إيد','دبلة','بدلة','فستان','تيشيرت','شمس','نجمة','قمر','سحابة','كرة','هدف','شبكة','صافرة','تاج','قلب','ورقة','مقص','مسطرة','أسطورة'];

  var COLORS = ['#111111', '#7a7a7a', '#ffffff', '#e2645d', '#f08a24', '#e3b341', '#3aa655', '#2ec6b8',
    '#4a7de0', '#1f3fa8', '#8e5bd9', '#e06bb0', '#8b5a2b', '#f2c8a0'];
  var SIZES = [5, 12, 22, 34];
  var TOOLS = ['pen', 'line', 'rect', 'ellipse', 'fill', 'eraser'];
  var strokeSeq = 0;   /* رقم كل خط/شكل عشان التراجع يشيل الخط كله مرة واحدة */

  /* نقط التخمين حسب ترتيب اللي بيخمّن: الأول بياخد الأكتر */
  var SCALE = [10, 7, 5, 4, 3, 2, 1];
  var DRAWER_PER = 5; /* نقط الرسام لكل واحد يخمّن صح */
  var ORDINAL = ['أول واحد', 'تاني واحد', 'تالت واحد', 'رابع واحد', 'خامس واحد', 'سادس واحد', 'سابع واحد'];

  var secret = { word: null, options: [], used: [], hints: [], ops: [], pickTimer: null };
  var PICK_MS = 20000;   /* مهلة اختيار الكلمة قبل ما اللعبة تختار لوحدها */
  var local = { drawing: false, color: COLORS[0], size: SIZES[1], tool: 'pen', sending: [], flush: null, lastPt: null, snap: null, startPt: null, private: [] };
  var canvas, ctx2d;

  /* ---------- أدوات نص ---------- */
  function normalize(s) {
    return (s || '')
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\u0621-\u064A0-9a-zA-Z ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }
  /* المسافات مالهاش لازمة: «جمال عبدالناصر» = «جمال عبد الناصر» */
  function sameText(a, b) {
    var x = normalize(a), y = normalize(b);
    if (!x || !y) return false;
    return x === y || x.replace(/ /g, '') === y.replace(/ /g, '');
  }
  function lev(a, b) {
    var m = a.length, n = b.length, i, j, prev = [], cur = [];
    if (!m) return n;
    if (!n) return m;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      prev = cur.slice();
    }
    return prev[n];
  }
  /* قريب جدًا: فرق حرف واحد للكلمات القصيرة، واتنين للطويلة */
  function isNear(given, word) {
    var a = normalize(given), b = normalize(word);
    if (!a || !b || a === b) return false;
    var d = lev(a, b);
    var limit = b.length >= 6 ? 2 : 1;
    return d <= limit && d > 0;
  }
  function shuffle(a) {
    var x = a.slice(), i, j, t;
    for (i = x.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = x[i]; x[i] = x[j]; x[j] = t; }
    return x;
  }
  function pickWords(n, used) {
    var pool = WORDS.filter(function (w) { return used.indexOf(w) < 0; });
    if (pool.length < n) { used.length = 0; pool = WORDS.slice(); }
    var out = shuffle(pool).slice(0, n);
    out.forEach(function (w) { used.push(w); });
    return out;
  }
  function maskOf(word, reveal) {
    var chars = word.split('');
    var letters = chars.filter(function (c) { return c !== ' '; });
    var revealCount = Math.max(0, Math.min(letters.length - 1, reveal));
    var shown = 0;
    return chars.map(function (c) {
      if (c === ' ') return ' ';
      if (shown < revealCount) { shown++; return c; }
      return '•';
    }).join('');
  }

  /* ---------- إعدادات ---------- */
  function defaultSettings() { return { rounds: 2, seconds: 80 }; }
  function settingsHTML() {
    return '' +
      '<div class="field">' +
        '<div class="field-label"><svg class="ico"><use href="#i-dice"/></svg> كام لفّة</div>' +
        '<div class="stepper"><button class="rnd" data-step="rounds" data-dir="-1">−</button><output id="out-rounds">2</output><button class="rnd" data-step="rounds" data-dir="1">+</button></div>' +
      '</div>' +
      '<div class="field">' +
        '<div class="field-label"><svg class="ico"><use href="#i-clock"/></svg> ثواني الدور</div>' +
        '<div class="stepper"><button class="rnd" data-step="seconds" data-dir="-1">−</button><output id="out-seconds">80</output><button class="rnd" data-step="seconds" data-dir="1">+</button></div>' +
      '</div>';
  }
  function bindSettings(root, onChange, get) {
    $$('[data-step]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var s = Object.assign({}, get());
        var kind = b.getAttribute('data-step');
        var dir = parseInt(b.getAttribute('data-dir'), 10);
        if (kind === 'rounds') s.rounds = Math.max(1, Math.min(5, s.rounds + dir));
        else s.seconds = Math.max(30, Math.min(180, s.seconds + dir * 10));
        onChange(s);
      });
    });
  }
  function syncSettings(root, s) {
    $('#out-rounds', root).textContent = s.rounds;
    $('#out-seconds', root).textContent = s.seconds;
  }
  function settingsSummary(s) { return s.rounds + ' لفّة · ' + s.seconds + ' ثانية للدور'; }

  /* ---------- المضيف ---------- */
  function startGame(h) {
    clearPick();
    var players = h.players.filter(function (p) { return p.connected !== false; });
    if (players.length < 2) return;
    h.state.round = 0;
    h.state.data = { order: shuffle(players.map(function (p) { return p.pid; })), turn: 0, total: players.length * h.state.settings.rounds, chat: [], mask: '', drawerPid: null, turnResult: null };
    players.forEach(function (p) { p.score = 0; });
    secret.used = [];
    nextTurn(h);
  }

  function nextTurn(h) {
    window.__next = (window.__next || 0) + 1;
    var d = h.state.data;
    if (d.turn >= d.total) { endGame(h); return; }
    d.turn++;
    d.drawerPid = d.order[(d.turn - 1) % d.order.length];
    d.chat = [];
    d.mask = '';
    d.turnResult = null;
    d.guessed = {};
    d.gains = {};
    d.guesses = [];
    d.drawerPts = 0;
    d.revealed = 0;
    h.state.round = d.turn;
    h.state.phase = 'pick';
    Core.stopTicker();
    secret.options = pickWords(3, secret.used);
    Core.sendPrivate(d.drawerPid, { t: 'options', options: secret.options, turn: d.turn });
    Core.event({ t: 'clear' });
    Core.push();
    /* الرسام لو مجاش يختار (مشغول أو قافل) الدور ميقفش · اللعبة تختار بعد ٢٠ ثانية */
    clearPick();
    secret.pickTimer = setTimeout(function () {
      secret.pickTimer = null;
      if (h.state.phase !== 'pick' || !d.drawerPid) return;
      var w = (secret.options || [])[0];
      if (!w) return;
      d.chat = (d.chat || []).concat([{ kind: 'sys', text: 'الرسام مجاش يختار · اللعبة اختارت الكلمة' }]);
      beginDraw(h, w);
    }, PICK_MS);
  }

  function revealLetter(h) {
    var d = h.state.data;
    if (h.state.phase !== 'draw') return;
    d.revealed = (d.revealed || 0) + 1;
    d.mask = maskOf(secret.word, d.revealed);
    Core.push();
  }

  function clearPick() { if (secret.pickTimer) { clearTimeout(secret.pickTimer); secret.pickTimer = null; } }

  function beginDraw(h, word) {
    clearPick();
    var d = h.state.data;
    secret.word = word;
    if (secret.hints && secret.hints.length) secret.hints.forEach(function (t) { clearTimeout(t); });
    secret.hints = [];
    var ms = h.state.settings.seconds * 1000;
    secret.hints.push(setTimeout(function () { revealLetter(h); }, Math.round(ms * 0.45)));
    secret.hints.push(setTimeout(function () { revealLetter(h); }, Math.round(ms * 0.75)));
    Core.sendPrivate(d.drawerPid, { t: 'word', word: word, turn: d.turn });
    h.state.phase = 'draw';
    d.mask = maskOf(word, 0);
    d.startedAt = Date.now();
    d.revealed = 0;
    Core.setRemain(h.state.settings.seconds * 1000);
    Core.event({ t: 'clear' });
    Core.push();
    Core.startTicker(h.state.settings.seconds * 1000, function () { endTurn(h, 'time'); });
  }

  function endTurn(h, reason) {
    clearPick();
    Core.stopTicker();
    if (secret.hints && secret.hints.length) secret.hints.forEach(function (t) { clearTimeout(t); });
    secret.hints = [];
    var d = h.state.data;
    var drawer = h.players.filter(function (p) { return p.pid === d.drawerPid; })[0];
    d.turnResult = {
      word: secret.word,
      drawer: drawer ? drawer.name : '',
      reason: reason,
      guesses: d.guesses || [],
      drawerPts: d.drawerPts || 0,
      gains: d.gains || {}
    };
    h.state.phase = 'turnend';
    Core.push();
  }

  function endGame(h) {
    clearPick();
    Core.stopTicker();
    h.state.phase = 'gameend';
    h.state.data.turnResult = null;
    Core.push();
  }

  function onAction(h, msg, p) {
    var d = h.state.data;
    if (msg.t === 'start' && h.state.phase === 'lobby') { startGame(h); return; }
    if (msg.t === 'next' && h.state.phase === 'turnend') { nextTurn(h); return; }
    if (msg.t === 'again' && h.state.phase === 'gameend') { startGame(h); return; }
    if (msg.t === 'pick' && h.state.phase === 'pick' && p.pid === d.drawerPid) {
      var w = secret.options[msg.idx];
      if (!w) return;
      beginDraw(h, w);
      return;
    }
    if (h.state.phase === 'draw' && p.pid === d.drawerPid) {
      if (msg.t === 'draw' && msg.segs) {
        var op1 = { k: 'pen', segs: msg.segs, color: msg.color || '#111111', size: msg.size || 12, s: msg.s };
        secret.ops.push(op1);
        Core.event({ t: 'op', op: op1 });
        return;
      }
      if (msg.t === 'shape' && msg.shape) {
        var op2 = { k: 'shape', shape: msg.shape, a: msg.a, b: msg.b, color: msg.color || '#111111', size: msg.size || 12, s: msg.s };
        secret.ops.push(op2);
        Core.event({ t: 'op', op: op2 });
        return;
      }
      if (msg.t === 'fill' && msg.x != null) {
        var op3 = { k: 'fill', x: msg.x, y: msg.y, color: msg.color || '#111111', s: msg.s };
        secret.ops.push(op3);
        Core.event({ t: 'op', op: op3 });
        return;
      }
      if (msg.t === 'undo') {
        if (secret.ops.length) {
          var sid = secret.ops[secret.ops.length - 1].s;
          secret.ops.pop();
          while (secret.ops.length && secret.ops[secret.ops.length - 1].s === sid) secret.ops.pop();
        }
        Core.event({ t: 'redraw', ops: secret.ops.slice() });
        return;
      }
      if (msg.t === 'clear') {
        secret.ops = [];
        Core.event({ t: 'clear' });
        return;
      }
    }
    if (msg.t === 'chat' && h.state.phase === 'draw') {
      var text = String(msg.text || '').slice(0, 60).trim();
      if (!text) return;
      var isDrawer = p.pid === d.drawerPid;
      var already = (d.guessed || {})[p.pid];
      var correct = !isDrawer && !already && sameText(text, secret.word);
      if (correct) {
        var order = Object.keys(d.guessed || {}).length;
        var pts = SCALE[Math.min(order, SCALE.length - 1)];
        p.score = (p.score || 0) + pts;
        var drawer = h.players.filter(function (x) { return x.pid === d.drawerPid; })[0];
        if (drawer) drawer.score = (drawer.score || 0) + DRAWER_PER;
        d.guessed = d.guessed || {};
        d.guessed[p.pid] = true;
        d.gains = d.gains || {};
        d.gains[p.name] = pts;
        d.guesses = (d.guesses || []).concat([{ name: p.name, pts: pts, order: order + 1 }]);
        d.drawerPts = (d.drawerPts || 0) + DRAWER_PER;
        d.chat.push({ kind: 'ok', from: p.name, text: 'خمّن صح! +' + pts + ' · ' + (ORDINAL[order] || ('رقم ' + (order + 1))) });
        d.chat.push({ kind: 'sys', text: (drawer ? drawer.name : 'الرسام') + ' (الرسام) +' + DRAWER_PER });
        var guessers = h.players.filter(function (x) { return x.pid !== d.drawerPid && x.connected !== false; });
        var allDone = guessers.every(function (x) { return d.guessed[x.pid]; });
        Core.push();
        if (allDone) endTurn(h, 'all');
        return;
      }
      /* التخمين الغلط خاص: اللاعب بس يشوف كلمته والرد، والباقي بيشوفوا إنه خمّن غلط */
      var near = isNear(text, secret.word);
      Core.sendPrivate(p.pid, { t: 'guess', text: text, near: near });
      d.chat.push({ kind: 'sys', text: p.name + (isDrawer ? ' كتب حاجة' : ' خمّن غلط') });
      if (d.chat.length > 60) d.chat.shift();
      Core.push();
      return;
    }
  }

  function onHello(h, p) {
    var d = h.state.data || {};
    if (h.state.phase === 'pick' && d.drawerPid === p.pid && secret.options.length) {
      Core.sendPrivate(p.pid, { t: 'options', options: secret.options, turn: d.turn });
    }
    if (h.state.phase === 'draw' && d.drawerPid === p.pid) {
      Core.sendPrivate(p.pid, { t: 'word', word: secret.word, turn: d.turn });
    }
  }

  function onPrivate(p) {
    window.__priv = (window.__priv || 0) + 1;
    if (p.t === 'guess') {
      local.private = (local.private || []).concat([{ text: p.text, near: !!p.near }]).slice(-6);
      Core.render();
      return;
    }
    if (p.t === 'options') { Core._options = p; Core.render(); }
    else if (p.t === 'word') { Core._word = p.word; Core._wordTurn = p.turn; Core.render(); }
  }

  function onEvent(e, fromSelf) {
    if (!e) return;
    var st = Core.getState(); var dd = (st && st.data) || {};
    var iAmDrawer = dd.drawerPid === Core.me.pid;
    if (e.t === 'op' && e.op) {
      if (fromSelf && iAmDrawer) return;
      applyOp(e.op);
    } else if (e.t === 'redraw') {
      clearBoard();
      (e.ops || []).forEach(function (op) { applyOp(op); });
    } else if (e.t === 'clear') clearBoard();
  }

  /* ---------- كانفس ---------- */
  function setupCanvas() {
    if (canvas) return;
    canvas = $('#board');
    if (!canvas) return;
    ctx2d = canvas.getContext('2d');
    ctx2d.lineCap = 'round';
    ctx2d.lineJoin = 'round';
    canvas.addEventListener('pointerdown', startStroke);
    canvas.addEventListener('pointermove', moveStroke);
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);
    canvas.addEventListener('pointerleave', endStroke);
    buildPalette();
    clearBoard();
    $('#btn-clear').addEventListener('click', function () {
      clearBoard();
      Core.act({ t: 'clear' });
    });
    var undo = $('#btn-undo');
    if (undo) undo.addEventListener('click', function () { Core.act({ t: 'undo' }); });
  }

  function setTool(t) {
    local.tool = t;
    $$('[data-tool]').forEach(function (x) { x.classList.toggle('is-on', x.getAttribute('data-tool') === t); });
  }

  function buildPalette() {
    var pal = $('#palette');
    if (pal && !pal.dataset.built) {
      pal.dataset.built = '1';
      COLORS.forEach(function (c) {
        var b = document.createElement('button');
        b.className = 'sw' + (c === local.color ? ' is-on' : '');
        b.style.background = c;
        b.addEventListener('click', function () {
          local.color = c;
          if (local.tool === 'eraser') setTool('pen');
          $$('.sw', pal).forEach(function (x) { x.classList.toggle('is-on', x === b); });
        });
        pal.appendChild(b);
      });
    }
    var sizes = $('#sizes');
    if (sizes && !sizes.dataset.built) {
      sizes.dataset.built = '1';
      SIZES.forEach(function (sz) {
        var b = document.createElement('button');
        b.className = 'sz' + (sz === local.size ? ' is-on' : '');
        b.innerHTML = '<i style="width:' + Math.round(sz / 2 + 3) + 'px;height:' + Math.round(sz / 2 + 3) + 'px"></i>';
        b.addEventListener('click', function () {
          local.size = sz;
          $$('.sz', sizes).forEach(function (x) { x.classList.toggle('is-on', x === b); });
        });
        sizes.appendChild(b);
      });
    }
    $$('[data-tool]').forEach(function (b) {
      if (b.dataset.bound) return;
      b.dataset.bound = '1';
      b.addEventListener('click', function () { setTool(b.getAttribute('data-tool')); });
    });
  }

  function clearBoard() {
    if (!ctx2d) return;
    ctx2d.fillStyle = '#ffffff';
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);
  }

  function pos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  }

  function paintColor() { return local.tool === 'eraser' ? '#ffffff' : local.color; }
  function hexRgb(hex) {
    var h = String(hex || '#111111').replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0];
  }
  function drawShape(kind, a, b, color, size) {
    if (!ctx2d) return;
    var x1 = a.x * canvas.width, y1 = a.y * canvas.height;
    var x2 = b.x * canvas.width, y2 = b.y * canvas.height;
    ctx2d.strokeStyle = color;
    ctx2d.lineWidth = size;
    ctx2d.beginPath();
    if (kind === 'line') { ctx2d.moveTo(x1, y1); ctx2d.lineTo(x2, y2); }
    else if (kind === 'rect') { ctx2d.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); }
    else {
      var cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
      ctx2d.ellipse(cx, cy, Math.max(Math.abs(x2 - x1) / 2, 1), Math.max(Math.abs(y2 - y1) / 2, 1), 0, 0, Math.PI * 2);
    }
    ctx2d.stroke();
  }
  /* تلوين مساحة مقفولة: بنشتغل على نفس مقاس الكانفس عند الكل (١٠٠٠×٧٠٠) */
  function floodFill(x, y, color) {
    if (!ctx2d) return;
    var w = canvas.width, h = canvas.height;
    var px = Math.floor(x * w), py = Math.floor(y * h);
    if (px < 0 || py < 0 || px >= w || py >= h) return;
    var img = ctx2d.getImageData(0, 0, w, h);
    var data = img.data;
    var i0 = (py * w + px) * 4;
    var t0 = data[i0], t1 = data[i0 + 1], t2 = data[i0 + 2], t3 = data[i0 + 3];
    var rgb = hexRgb(color);
    if (t0 === rgb[0] && t1 === rgb[1] && t2 === rgb[2] && t3 === 255) return;
    var seen = new Uint8Array(w * h);
    var stack = [px, py];
    while (stack.length) {
      var cy = stack.pop(), cx = stack.pop();
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
      var k = cy * w + cx;
      if (seen[k]) continue;
      var i4 = k * 4;
      if (data[i4] !== t0 || data[i4 + 1] !== t1 || data[i4 + 2] !== t2 || data[i4 + 3] !== t3) continue;
      seen[k] = 1;
      data[i4] = rgb[0]; data[i4 + 1] = rgb[1]; data[i4 + 2] = rgb[2]; data[i4 + 3] = 255;
      stack.push(cx + 1, cy, cx - 1, cy, cx, cy + 1, cx, cy - 1);
    }
    ctx2d.putImageData(img, 0, 0);
  }

  function startStroke(e) {
    if (!local.drawing) return;
    e.preventDefault();
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    var p = pos(e);
    local.sid = ++strokeSeq;
    if (local.tool === 'fill') {
      floodFill(p.x, p.y, local.color);
      Core.act({ t: 'fill', x: p.x, y: p.y, color: local.color, s: local.sid });
      return;
    }
    if (local.tool === 'line' || local.tool === 'rect' || local.tool === 'ellipse') {
      local.startPt = p;
      try { local.snap = ctx2d.getImageData(0, 0, canvas.width, canvas.height); } catch (err) { local.snap = null; }
      return;
    }
    local.lastPt = p;
    dot(p, paintColor(), local.size);
    local.sending.push([p.x, p.y, p.x + 0.0004, p.y, paintColor(), local.size]);
  }

  function moveStroke(e) {
    if (!local.drawing) return;
    if (local.tool === 'line' || local.tool === 'rect' || local.tool === 'ellipse') {
      if (!local.startPt || !local.snap) return;
      e.preventDefault();
      var q = pos(e);
      ctx2d.putImageData(local.snap, 0, 0);
      drawShape(local.tool, local.startPt, q, local.color, local.size);
      return;
    }
    if (!local.lastPt) return;
    e.preventDefault();
    var p = pos(e);
    line(local.lastPt, p, paintColor(), local.size);
    local.sending.push([local.lastPt.x, local.lastPt.y, p.x, p.y, paintColor(), local.size]);
    local.lastPt = p;
    scheduleFlush();
  }

  function endStroke(e) {
    if (!local.drawing) return;
    if (local.startPt && (local.tool === 'line' || local.tool === 'rect' || local.tool === 'ellipse')) {
      var a = local.startPt;
      var b = (e && e.clientX != null) ? pos(e) : a;
      local.startPt = null;
      local.snap = null;
      if (Math.abs(a.x - b.x) > 0.004 || Math.abs(a.y - b.y) > 0.004) {
        Core.act({ t: 'shape', shape: local.tool, a: [a.x, a.y], b: [b.x, b.y], color: local.color, size: local.size, s: local.sid });
      }
      return;
    }
    if (!local.lastPt) return;
    local.lastPt = null;
    scheduleFlush(true);
  }
  function scheduleFlush(force) {
    if (!local.sending.length) return;
    if (force) { flushSegs(); return; }
    if (local.flush) return;
    local.flush = setTimeout(function () { local.flush = null; flushSegs(); }, 90);
  }
  function flushSegs() {
    if (!local.sending.length) return;
    var segs = local.sending.splice(0, local.sending.length);
    Core.act({ t: 'draw', segs: segs, color: local.color, size: local.size, s: local.sid });
  }

  function line(a, b, color, size) {
    if (!ctx2d) return;
    ctx2d.strokeStyle = color;
    ctx2d.lineWidth = size;
    ctx2d.beginPath();
    ctx2d.moveTo(a.x * canvas.width, a.y * canvas.height);
    ctx2d.lineTo(b.x * canvas.width, b.y * canvas.height);
    ctx2d.stroke();
  }
  function dot(p, color, size) {
    if (!ctx2d) return;
    ctx2d.fillStyle = color;
    ctx2d.beginPath();
    ctx2d.arc(p.x * canvas.width, p.y * canvas.height, size / 2, 0, Math.PI * 2);
    ctx2d.fill();
  }
  function applyOp(op) {
    if (!ctx2d || !op) return;
    if (op.k === 'pen') {
      (op.segs || []).forEach(function (sg) { line({ x: sg[0], y: sg[1] }, { x: sg[2], y: sg[3] }, sg[4], sg[5]); });
      return;
    }
    if (op.k === 'shape') { drawShape(op.shape, { x: op.a[0], y: op.a[1] }, { x: op.b[0], y: op.b[1] }, op.color, op.size); return; }
    if (op.k === 'fill') { floodFill(op.x, op.y, op.color); return; }
  }

  /* ---------- الرسم ---------- */
  var lastAsk = 0;
  function askPrivate() {
    if (Date.now() - lastAsk < 2000) return;
    lastAsk = Date.now();
    Core.act({ t: 'hello', pid: Core.me.pid, name: Core.me.name });
  }

  function render(state, ctx) {
    setupCanvas();
    var isHost = ctx.isHost;
    var me = state.players.filter(function (p) { return p.pid === ctx.me.pid; })[0];
    var d = state.data || {};
    var isDrawer = d.drawerPid === ctx.me.pid;

    if (state.phase === 'pick') {
      var haveOpts = Core._options && Core._options.turn === d.turn;
      if (isDrawer && !haveOpts) askPrivate();
      if (isDrawer && haveOpts) { renderPick(Core._options); return; }
      Core.ui.show('s-draw');
      setDrawerUI(false);
      $('#draw-word').textContent = 'بنجهز…';
      $('#draw-overlay').hidden = false;
      $('#draw-overlay-text').textContent = 'مستنيين ' + (nameOf(state, d.drawerPid) || 'اللاعب') + ' يختار كلمة';
      renderHead(state, d);
      renderChat(state, d, isDrawer);
      return;
    }
    if (state.phase === 'draw') {
      if (local.turn !== d.turn) { local.turn = d.turn; local.private = []; }
      var haveWord = Core._word && Core._wordTurn === d.turn;
      if (isDrawer && !haveWord) askPrivate();
      Core.ui.show('s-draw');
      $('#draw-overlay').hidden = true;
      setDrawerUI(isDrawer);
      if (!isDrawer && d.guessed && d.guessed[Core.me.pid]) {
        var gi = $('#chat-input');
        if (gi) { gi.disabled = true; gi.placeholder = 'خمّنت صح ✓ · استنى الباقي'; }
      }
      if (isDrawer) {
        $('#draw-word').textContent = (haveWord ? Core._word : (secret.word || ''));
      } else {
        $('#draw-word').textContent = d.mask || '';
      }
      renderHead(state, d);
      renderChat(state, d, isDrawer);
      tick(state);
      return;
    }
    if (state.phase === 'turnend') { renderTurnEnd(state, d, isHost); return; }
    if (state.phase === 'gameend') { renderGameEnd(state, d, isHost); return; }
  }

  function nameOf(state, pid) {
    var p = (state.players || []).filter(function (x) { return x.pid === pid; })[0];
    return p ? p.name : '';
  }

  function renderHead(state, d) {
    $('#draw-turn').textContent = 'دور ' + (d.turn || 1) + ' من ' + (d.total || '?');
    $('#draw-drawer').textContent = 'بيرسم: ' + (nameOf(state, d.drawerPid) || '—');
    var bar = $('#scorebar');
    bar.innerHTML = '';
    state.players.forEach(function (p) {
      var li = document.createElement('li');
      if (p.pid === Core.me.pid) li.className = 'me';
      li.innerHTML = '';
      li.appendChild(document.createTextNode(p.name + ' '));
      var b = document.createElement('b');
      b.textContent = p.score || 0;
      li.appendChild(b);
      bar.appendChild(li);
    });
  }

  function setDrawerUI(isDrawer) {
    local.drawing = isDrawer;
    var tools = $('#tools');
    if (tools) tools.hidden = !isDrawer;
    var input = $('#chat-input');
    if (input) {
      input.disabled = isDrawer;
      input.placeholder = isDrawer ? 'انت بترسم — محدش يشوف كلامك' : 'اكتب تخمينك…';
    }
    var wrap = $('#canvas-wrap');
    if (wrap) wrap.style.cursor = isDrawer ? 'crosshair' : 'default';
  }

  function renderChat(state, d, isDrawer) {
    var ul = $('#chat');
    ul.innerHTML = '';
    (d.chat || []).forEach(function (m) {
      var li = document.createElement('li');
      li.className = m.kind === 'ok' ? 'ok' : (m.kind === 'sys' ? 'sys' : '');
      if (m.kind === 'sys') li.textContent = m.text;
      else {
        var b = document.createElement('b');
        b.textContent = m.from + ': ';
        li.appendChild(b);
        li.appendChild(document.createTextNode(m.text));
      }
      ul.appendChild(li);
    });
    (local.private || []).forEach(function (m) {
      var li = document.createElement('li');
      li.className = 'priv' + (m.near ? ' near' : '');
      li.textContent = 'إجابتك: «' + m.text + '» · ' + (m.near ? 'قريب جدًا! جرّب تاني' : 'مش صح');
      ul.appendChild(li);
    });
    ul.scrollTop = ul.scrollHeight;
  }

  function tick(state) {
    if (!state || state.phase !== 'draw') return;
    var t = $('#draw-timer');
    if (t) {
      t.textContent = Core.ui.fmt(state.remain || 0);
      t.classList.toggle('urgent', (state.remain || 0) <= 15000);
    }
  }

  function renderPick(opts) {
    Core.ui.show('s-wordpick');
    var box = $('#word-choices');
    box.innerHTML = '';
    opts.options.forEach(function (w, i) {
      var b = document.createElement('button');
      b.className = 'word-btn';
      b.textContent = w;
      b.addEventListener('click', function () {
        Core.act({ t: 'pick', idx: i });
        Core._options = null;
      });
      box.appendChild(b);
    });
  }

  function renderTurnEnd(state, d, isHost) {
    Core.ui.show('s-turnend');
    var r = d.turnResult || {};
    var guesses = r.guesses || [];
    $('#turn-title').textContent = r.reason === 'all' ? 'الكل خمّن!' : (guesses.length ? 'خلص الوقت' : 'محدش خمّن');
    $('#turn-sub').textContent = 'الكلمة كانت: ' + (r.word || '—') + (r.drawer ? ' · رسمها ' + r.drawer : '');
    var box = $('#turn-guesses');
    if (box) {
      box.innerHTML = '';
      guesses.forEach(function (g) {
        var li = document.createElement('li');
        li.className = 'tg-row';
        var nm = document.createElement('span');
        nm.className = 'tg-n';
        nm.textContent = (ORDINAL[(g.order || 1) - 1] || ('رقم ' + g.order)) + ' · ' + g.name;
        var pts = document.createElement('b');
        pts.className = 'tg-p';
        pts.textContent = '+' + g.pts;
        li.appendChild(nm); li.appendChild(pts);
        box.appendChild(li);
      });
      var dl = document.createElement('li');
      dl.className = 'tg-row drawer';
      var dn = document.createElement('span');
      dn.className = 'tg-n';
      dn.textContent = (r.drawer || 'الرسام') + ' (الرسام) · ' + (guesses.length ? guesses.length + ' خمّنوا صح' : 'محدش خمّن');
      var dp = document.createElement('b');
      dp.className = 'tg-p';
      dp.textContent = '+' + (r.drawerPts || 0);
      dl.appendChild(dn); dl.appendChild(dp);
      box.appendChild(dl);
      box.hidden = false;
    }
    Core.ui.scoresList($('#turn-scores'), state.players);
    $('#btn-turn-next').hidden = !isHost;
    $('#turn-wait').hidden = isHost;
    $('#btn-turn-next').textContent = d.turn >= d.total ? 'النتيجة النهائية' : 'الدور اللي بعده';
  }

  function renderGameEnd(state, d, isHost) {
    Core.ui.show('s-gameend');
    var sorted = state.players.slice().sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
    var top = sorted[0];
    var tie = sorted.length > 1 && sorted[1].score === top.score;
    $('#end-title').textContent = tie ? 'تعادل!' : 'كسب ' + (top ? top.name : '');
    $('#end-sub').textContent = top ? (top.score || 0) + ' نقطة' : '';
    Core.ui.scoresList($('#end-scores'), state.players, top ? top.pid : null);
    $('#btn-end-again').hidden = !isHost;
    $('#end-wait').hidden = isHost;
  }

  function rulesHTML() {
    return '<ol>' +
      '<li>واحد يعمل غرفة، والباقي يدخلوا بالكود.</li>' +
      '<li>كل دور واحد بيرسم كلمة، والباقي بيخمنوا في الشات.</li>' +
      '<li>أدوات الرسام: قلم بـ٤ أحجام، ممحاة، خط مستقيم، مربع، دايرة، وتلوين مساحة مقفولة، وتراجع، ومسح الكل — كلها باللمس على الموبايل وبالماوس على الكمبيوتر.</li>' +
      '<li>تخمينك <b>خاص</b>: محدش بيشوف الكلمة اللي كتبتها ولا رد اللعبة عليها، والناس بتشوف بس إنك خمّنت غلط. لو إجابتك قريبة جدًا (فرق حرف) اللعبة بتقولك إنت لوحدك «قريب جدًا» وتقدر تكتب تاني.</li>' +
      '<li>الدور مش بيخلص على أول واحد يخمّن: كل واحد ليه فرصة يخمّن نفس الرسمة، والنقط بتنزل بالترتيب: <b>الأول +10 · التاني +7 · التالت +5 · الرابع +4</b> وبعد كده +3 و+2.</li>' +
      '<li>الرسام بياخد <b>+5</b> على كل واحد يخمّن صح — يعني كل ما رسمتك تبقى أوضح، نقطك أكتر.</li>' +
      '<li>الدور بيخلص لما الكل يخمّن أو الوقت يخلص · لو محدش خمّن الرسام مياخدش حاجة.</li>' +
      '<li>بعد شوية من الوقت حرف من الكلمة بيتكشف لوحده كتلميح.</li>' +
      '<li>في روم <b>٢ لاعبين</b>: واحد يرسم والتاني يخمّن، والدور بيتبدل بعد كل رسمة · اللي يخمّن صح بياخد +10 والرسام +5.</li>' +
      '<li>لو الرسام مجاش يختار الكلمة في ٢٠ ثانية، اللعبة تختار لوحدها عشان الدور ميقفش.</li>' +
      '<li>بعد كل اللفّات، اللي عنده أعلى نقط يكسب.</li>' +
      '</ol><p class="note">اللي عمل الغرفة لازم يفضل فاتح الصفحة · الرسايل مشفرة بمفتاح مشتق من كود الغرفة</p>';
  }

  return {
    id: 'draw',
    title: 'الرسم',
    minPlayers: 2,
    defaultSettings: defaultSettings,
    settingsHTML: settingsHTML,
    bindSettings: bindSettings,
    syncSettings: syncSettings,
    settingsSummary: settingsSummary,
    onAction: onAction,
    onHello: onHello,
    onPrivate: onPrivate,
    onEvent: onEvent,
    render: render,
    tick: tick,
    rulesHTML: rulesHTML,
    clearBoard: clearBoard
  };
})();
