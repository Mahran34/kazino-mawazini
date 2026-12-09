/* لعبة الكلمة المخفية (تابو) */
window.Games = window.Games || {};
window.Games.taboo = (function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };

  /* كلمة + ٣ كلمات ممنوعة */
  var WORDS = [
    { w: 'قهوة', f: ['مشروب', 'بن', 'سخن'] },
    { w: 'شاي', f: ['مشروب', 'كباية', 'سخن'] },
    { w: 'عيش', f: ['أكل', 'فرن', 'خبز'] },
    { w: 'لبن', f: ['بقرة', 'أبيض', 'شرب'] },
    { w: 'فراخ', f: ['طيور', 'أكل', 'بيض'] },
    { w: 'سمكة', f: ['بحر', 'مية', 'سنارة'] },
    { w: 'قطة', f: ['حيوان', 'مياو', 'فرو'] },
    { w: 'كلب', f: ['حيوان', 'عضم', 'نباح'] },
    { w: 'أسد', f: ['غابة', 'ملك', 'زئير'] },
    { w: 'فيل', f: ['كبير', 'خرطوم', 'غابة'] },
    { w: 'زرافة', f: ['رقبة', 'طويل', 'حيوان'] },
    { w: 'موز', f: ['أصفر', 'فاكهة', 'قشرة'] },
    { w: 'ليمون', f: ['حامي', 'أصفر', 'عصير'] },
    { w: 'بطيخ', f: ['أحمر', 'صيف', 'بذر'] },
    { w: 'عنب', f: ['فاكهة', 'أخضر', 'عنقود'] },
    { w: 'شمس', f: ['نور', 'سما', 'حر'] },
    { w: 'قمر', f: ['ليل', 'نور', 'سما'] },
    { w: 'نجوم', f: ['سما', 'ليل', 'نور'] },
    { w: 'مطر', f: ['شتا', 'مية', 'شمسية'] },
    { w: 'بحر', f: ['مية', 'ملح', 'موج'] },
    { w: 'جبل', f: ['عالي', 'حجر', 'طلوع'] },
    { w: 'صحراء', f: ['رمل', 'حر', 'جمل'] },
    { w: 'كوبري', f: ['نهر', 'عالي', 'عربيات'] },
    { w: 'مدرسة', f: ['طلبة', 'مدرس', 'حصة'] },
    { w: 'جامعة', f: ['طلبة', 'محاضرة', 'امتحان'] },
    { w: 'مستشفى', f: ['دكتور', 'عيان', 'حقنة'] },
    { w: 'صيدلية', f: ['دوا', 'روشتة', 'دكتور'] },
    { w: 'مطعم', f: ['أكل', 'ويتر', 'منيو'] },
    { w: 'بنك', f: ['فلوس', 'حساب', 'فيزا'] },
    { w: 'مول', f: ['محلات', 'شرا', 'كبير'] },
    { w: 'مطار', f: ['طيارة', 'سفر', 'شنطة'] },
    { w: 'مترو', f: ['محطة', 'تحت الأرض', 'تذكرة'] },
    { w: 'قطر', f: ['سكة', 'محطة', 'عربيات'] },
    { w: 'تاكسي', f: ['عربية', 'عداد', 'طريق'] },
    { w: 'أسانسير', f: ['طالع', 'نازل', 'مبنى'] },
    { w: 'موبايل', f: ['شاشة', 'نت', 'مكالمة'] },
    { w: 'تليفزيون', f: ['مسلسل', 'شاشة', 'ريموت'] },
    { w: 'كمبيوتر', f: ['شاشة', 'كيبورد', 'نت'] },
    { w: 'انترنت', f: ['واي فاي', 'نت', 'راوتر'] },
    { w: 'واتساب', f: ['رسايل', 'تليفون', 'نت'] },
    { w: 'يوتيوب', f: ['فيديو', 'مشاهدة', 'قناة'] },
    { w: 'فيسبوك', f: ['بوست', 'صحاب', 'لايك'] },
    { w: 'سرير', f: ['نوم', 'مخدة', 'أوضة'] },
    { w: 'مطبخ', f: ['أكل', 'طبخ', 'تلاجة'] },
    { w: 'ثلاجة', f: ['أكل', 'بارد', 'مطبخ'] },
    { w: 'غسالة', f: ['هدوم', 'مية', 'مطبخ'] },
    { w: 'مكواة', f: ['هدوم', 'حر', 'كوي'] },
    { w: 'ساعة', f: ['وقت', 'عقارب', 'معصم'] },
    { w: 'مرايا', f: ['وش', 'انعكاس', 'حيطة'] },
    { w: 'شباك', f: ['أوضة', 'هوا', 'زجاج'] },
    { w: 'باب', f: ['أوضة', 'قفل', 'خشب'] },
    { w: 'كرسي', f: ['قعدة', 'خشب', 'طربيزة'] },
    { w: 'سجادة', f: ['أرض', 'صلاة', 'نضافة'] },
    { w: 'شمعة', f: ['نور', 'شمع', 'نار'] },
    { w: 'جزمة', f: ['رجل', 'لبس', 'مقاس'] },
    { w: 'كورة', f: ['ملعب', 'جول', 'لاعب'] },
    { w: 'شطرنج', f: ['ملك', 'قطع', 'عقل'] },
    { w: 'قلم', f: ['كتابة', 'ورق', 'حبر'] },
    { w: 'كتاب', f: ['صفحات', 'قراية', 'ورق'] },
    { w: 'حلاق', f: ['شعر', 'مقص', 'موس'] },
    { w: 'دكتور', f: ['عيان', 'روشتة', 'مستشفى'] },
    { w: 'مدرس', f: ['فصل', 'طلبة', 'درس'] },
    { w: 'عريس', f: ['فرح', 'عروسة', 'فستان'] },
    { w: 'فرح', f: ['عريس', 'زفة', 'مزيكا'] },
    { w: 'مولد', f: ['حلوى', 'شارع', 'نبى'] },
    { w: 'عيد', f: ['فرحة', 'فستان', 'كحك'] },
    { w: 'رمضان', f: ['صيام', 'فانوس', 'سحور'] },
    { w: 'فانوس', f: ['رمضان', 'نور', 'أطفال'] },
    { w: 'شتا', f: ['برد', 'مطر', 'كوت'] },
    { w: 'صيف', f: ['حر', 'بحر', 'مصيف'] },
    { w: 'مسجد', f: ['صلاة', 'أذان', 'سجادة'] },
    { w: 'جيم', f: ['تمرين', 'حديد', 'عرق'] },
    { w: 'شنطة', f: ['سفر', 'لبس', 'سحاب'] }
  ];

  var CATS = ['اسم', 'حيوان', 'نبات', 'جماد'];

  function pickWord(used) {
    var pool = WORDS.filter(function (x) { return used.indexOf(x.w) < 0; });
    if (!pool.length) { used.length = 0; pool = WORDS.slice(); }
    var w = pool[Math.floor(Math.random() * pool.length)];
    used.push(w.w);
    return w;
  }
  function shuffle(a) {
    var x = a.slice(), i, j, t;
    for (i = x.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = x[i]; x[i] = x[j]; x[j] = t; }
    return x;
  }
  function norm(s) {
    return String(s || '')
      .replace(/[\u064B-\u0652\u0640\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\u0621-\u064A0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function bare(s) { return norm(s).replace(/^ال/, ''); }

  var secret = { word: null, forbid: [], used: [] };
  var myCard = null;
  var askAt = 0;

  /* ---------- إعدادات ---------- */
  function defaultSettings() { return { rounds: 2, seconds: 75 }; }

  function settingsHTML() {
    return '' +
      '<div class="field">' +
        '<div class="field-label">عدد الجولات</div>' +
        '<div class="stepper"><button class="rnd" data-step="rounds" data-dir="-1">−</button><output id="out-trounds">2</output><button class="rnd" data-step="rounds" data-dir="1">+</button></div>' +
      '</div>' +
      '<div class="field">' +
        '<div class="field-label">وقت كل جولة</div>' +
        '<div class="stepper"><button class="rnd" data-step="seconds" data-dir="-1">−</button><output id="out-tseconds">75</output><button class="rnd" data-step="seconds" data-dir="1">+</button></div>' +
      '</div>';
  }

  function bindSettings(root, onChange, get) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-step]'), function (b) {
      b.addEventListener('click', function () {
        var s = Object.assign({}, get());
        var kind = b.getAttribute('data-step');
        var dir = parseInt(b.getAttribute('data-dir'), 10);
        if (kind === 'rounds') s.rounds = Math.max(1, Math.min(5, s.rounds + dir));
        else s.seconds = Math.max(30, Math.min(150, s.seconds + dir * 15));
        onChange(s);
      });
    });
  }
  function syncSettings(root, s) {
    $('#out-trounds', root).textContent = s.rounds;
    $('#out-tseconds', root).textContent = s.seconds;
  }
  function settingsSummary(s) { return s.rounds + ' جولة · ' + s.seconds + ' ثانية للجولة'; }

  /* ---------- منطق المضيف ---------- */
  function startGame(h) {
    var players = h.players.filter(function (p) { return p.connected !== false; });
    h.state.round = 0;
    h.state.data = {
      order: shuffle(players.map(function (p) { return p.pid; })),
      turn: 0,
      total: players.length * h.state.settings.rounds,
      chat: [], describerPid: null, turnResult: null, guessed: {}, gains: {}
    };
    players.forEach(function (p) { p.score = 0; });
    secret.used = [];
    nextTurn(h);
  }

  function nextTurn(h) {
    var d = h.state.data;
    if (d.turn >= d.total) { endGame(h); return; }
    d.turn++;
    d.describerPid = d.order[(d.turn - 1) % d.order.length];
    d.chat = [];
    d.guessed = {};
    d.gains = {};
    d.turnResult = null;
    h.state.round = d.turn;
    h.state.phase = 'desc';
    Core.stopTicker();
    var card = pickWord(secret.used);
    secret.word = card.w;
    secret.forbid = card.f;
    Core.sendPrivate(d.describerPid, { t: 'card', word: card.w, forbid: card.f, turn: d.turn });
    Core.setRemain(h.state.settings.seconds * 1000);
    Core.push();
    Core.startTicker(h.state.settings.seconds * 1000, function () { endTurn(h, 'time'); });
  }

  function endTurn(h, reason) {
    Core.stopTicker();
    var d = h.state.data;
    var who = h.players.filter(function (p) { return p.pid === d.describerPid; })[0];
    d.turnResult = { word: secret.word, describer: who ? who.name : '', reason: reason, gains: d.gains || {} };
    h.state.phase = 'turnend';
    Core.push();
  }

  function endGame(h) {
    Core.stopTicker();
    h.state.phase = 'gameend';
    h.state.data.turnResult = null;
    Core.push();
  }

  function pushChat(d, item) {
    d.chat.push(item);
    if (d.chat.length > 80) d.chat = d.chat.slice(-80);
  }

  function onAction(h, msg, p) {
    var d = h.state.data;
    if (msg.t === 'start' && h.state.phase === 'lobby') { startGame(h); return; }
    if (msg.t === 'next' && h.state.phase === 'turnend') { nextTurn(h); return; }
    if (msg.t === 'again' && h.state.phase === 'gameend') { startGame(h); return; }
    if (msg.t !== 'chat' || h.state.phase !== 'desc') return;

    var text = String(msg.text || '').slice(0, 80).trim();
    if (!text) return;
    var isDescriber = p.pid === d.describerPid;
    var nText = norm(text);

    if (isDescriber) {
      var bad = null;
      var tokens = nText.split(' ');
      var target = bare(secret.word);
      if (nText.indexOf(target) >= 0) bad = secret.word;
      if (!bad) {
        secret.forbid.forEach(function (f) {
          if (!bad && tokens.indexOf(norm(f)) >= 0) bad = f;
        });
      }
      if (bad) {
        p.score = Math.max(0, (p.score || 0) - 5);
        pushChat(d, { sys: true, text: p.name + ' قال كلمة ممنوعة (' + bad + ') · −٥' });
      } else {
        pushChat(d, { pid: p.pid, name: p.name, text: text, desc: true });
      }
      Core.push();
      return;
    }

    var already = (d.guessed || {})[p.pid];
    if (!already && bare(text) === bare(secret.word)) {
      var total = h.state.settings.seconds * 1000;
      var remain = Math.max(0, h.state.remain || 0);
      var frac = Math.max(0, Math.min(1, remain / total));
      var pts = 10 + Math.round(10 * frac);
      p.score = (p.score || 0) + pts;
      d.guessed = d.guessed || {};
      d.guessed[p.pid] = true;
      d.gains = d.gains || {};
      d.gains[p.name] = pts;
      var drawer = h.players.filter(function (x) { return x.pid === d.describerPid; })[0];
      if (drawer) {
        drawer.score = (drawer.score || 0) + 5;
        d.gains[drawer.name] = (d.gains[drawer.name] || 0) + 5;
      }
      pushChat(d, { sys: true, text: p.name + ' خمّنها! +' + pts });
      var guessers = h.players.filter(function (x) { return x.connected !== false && x.pid !== d.describerPid; });
      var allDone = guessers.every(function (x) { return d.guessed[x.pid]; });
      if (allDone) { endTurn(h, 'all'); return; }
      Core.push();
      return;
    }
    pushChat(d, { pid: p.pid, name: p.name, text: text });
    Core.push();
  }

  function onHello(h, p) {
    var d = h.state.data || {};
    if (h.state.phase === 'desc' && d.describerPid === p.pid && secret.word) {
      Core.sendPrivate(p.pid, { t: 'card', word: secret.word, forbid: secret.forbid, turn: d.turn });
    }
  }

  function onPrivate(p) {
    if (p.t === 'card') { myCard = p; Core.render(); }
  }

  var formBound = false;
  function bindForm() {
    if (formBound) return;
    formBound = true;
    var f = $('#taboo-form');
    if (!f) return;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = $('#taboo-input');
      var text = (inp.value || '').trim();
      if (!text) return;
      Core.act({ t: 'chat', text: text });
      inp.value = '';
    });
  }

  function ask() {
    if (Date.now() - askAt < 2000) return;
    askAt = Date.now();
    Core.act({ t: 'hello', pid: Core.me.pid, name: Core.me.name });
  }

  /* ---------- الرسم ---------- */
  function nameOf(state, pid) {
    var p = (state.players || []).filter(function (x) { return x.pid === pid; })[0];
    return p ? p.name : '';
  }

  function renderChat(state, d, isDescriber) {
    var ul = $('#taboo-chat');
    ul.innerHTML = '';
    (d.chat || []).forEach(function (m) {
      var li = document.createElement('li');
      if (m.sys) { li.className = 'ok'; li.textContent = m.text; }
      else {
        if (m.desc) li.className = 'desc';
        var b = document.createElement('b');
        b.textContent = m.name + ': ';
        li.appendChild(b);
        li.appendChild(document.createTextNode(m.text));
      }
      ul.appendChild(li);
    });
    ul.scrollTop = ul.scrollHeight;
    var inp = $('#taboo-input');
    inp.placeholder = isDescriber ? 'وصّف الكلمة…' : 'اكتب تخمينك…';
  }

  function renderScores(state) {
    var bar = $('#taboo-scorebar');
    bar.innerHTML = '';
    state.players.forEach(function (p) {
      var li = document.createElement('li');
      if (p.pid === Core.me.pid) li.className = 'me';
      var who = document.createElement('span');
      who.textContent = p.name;
      var b = document.createElement('b');
      b.textContent = ' ' + (p.score || 0);
      li.appendChild(who); li.appendChild(b);
      bar.appendChild(li);
    });
  }

  function renderTurnEnd(state, d, isHost) {
    Core.ui.show('s-turnend');
    var r = d.turnResult || {};
    $('#turn-title').textContent = r.reason === 'all' ? 'الكل خمّن!' : 'خلص الوقت';
    $('#turn-sub').textContent = 'الكلمة كانت: ' + (r.word || '—') + (r.describer ? ' · وصفها ' + r.describer : '');
    Core.ui.scoresList($('#turn-scores'), state.players);
    $('#btn-turn-next').hidden = !isHost;
    $('#turn-wait').hidden = isHost;
    $('#btn-turn-next').textContent = d.turn >= d.total ? 'النتيجة النهائية' : 'الجولة اللي بعدها';
  }

  function renderGameEnd(state, isHost) {
    Core.ui.show('s-gameend');
    var sorted = state.players.slice().sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
    var top = sorted[0];
    var tie = sorted.filter(function (p) { return (p.score || 0) === (top ? top.score || 0 : 0); });
    $('#end-title').textContent = !top ? 'خلصت اللعبة' : (tie.length > 1 ? 'تعادل!' : 'كسب ' + top.name);
    $('#end-sub').textContent = top ? (top.score || 0) + ' نقطة' : '';
    Core.ui.scoresList($('#end-scores'), state.players, top ? top.pid : null);
    $('#btn-end-again').hidden = !isHost;
    $('#end-wait').hidden = isHost;
  }

  function tick(state) {
    if (!state || state.phase !== 'desc') return;
    var t = $('#taboo-timer');
    if (t) {
      t.textContent = Core.ui.fmt(state.remain || 0);
      t.classList.toggle('urgent', (state.remain || 0) <= 15000);
    }
  }

  function render(state, ctx) {
    var d = state.data || {};
    var isHost = ctx.isHost;
    var isDescriber = d.describerPid === ctx.me.pid;

    if (state.phase === 'turnend') { renderTurnEnd(state, d, isHost); return; }
    if (state.phase === 'gameend') { renderGameEnd(state, isHost); return; }

    Core.ui.show('s-taboo');
    bindForm();
    $('#s-taboo').classList.toggle('guesser', !isDescriber);
    $('#taboo-turn').textContent = 'جولة ' + (d.turn || 0) + ' من ' + (d.total || 0);
    $('#taboo-who').textContent = 'بيوصف: ' + (nameOf(state, d.describerPid) || '—');
    tick(state);
    renderChat(state, d, isDescriber);
    renderScores(state);

    var card = $('#taboo-card');
    var wait = $('#taboo-hint');
    if (isDescriber) {
      if (!myCard || myCard.turn !== d.turn) ask();
      card.hidden = false;
      wait.hidden = true;
      var w = myCard && myCard.turn === d.turn ? myCard : null;
      $('#taboo-target').textContent = w ? w.word : '…';
      var fb = $('#taboo-forbid');
      fb.innerHTML = '';
      (w ? w.forbid : []).forEach(function (f) {
        var s = document.createElement('span');
        s.textContent = f;
        fb.appendChild(s);
      });
      $('#taboo-word').textContent = w ? w.word : '…';
    } else {
      card.hidden = true;
      wait.hidden = false;
      $('#taboo-word').textContent = '• • • •';
      $('#taboo-hint').textContent = (nameOf(state, d.describerPid) || 'اللاعب') + ' بيوصف كلمة سرية · خمّنها في الشات';
    }
  }

  function rulesHTML() {
    return '<ol>' +
      '<li>كل جولة واحد فيكم بيبقى <b>الواصف</b>، وبيشوف كلمة سرية + ٣ كلمات ممنوعة عليه.</li>' +
      '<li>الواصف يوصّف الكلمة في الشات من غير ما يقولها هي ولا الكلمات الممنوعة.</li>' +
      '<li>الباقي يخمّنوا في الشات · اللي يخمّن الأول ياخد نقط أكتر.</li>' +
      '<li>لو الواصف قال كلمة ممنوعة، الجولة بتنبه الكل وعليه −٥ نقط.</li>' +
      '<li>الجولة تخلص لما الكل يخمّن أو الوقت يخلص، وبعدها الوصف ينتقل للي بعده.</li>' +
      '</ol><p class="note">الكلمة بتوصل لشاشة الواصف بس · الرسايل مشفرة بمفتاح مشتق من كود الغرفة</p>';
  }

  return {
    id: 'taboo',
    title: 'الكلمة المخفية',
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
