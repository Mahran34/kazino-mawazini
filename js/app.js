/* التطبيق: الرئيسية، الدخول، اللوبي، الشات */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var currentGame = null;
  var mode = 'create';

  /* ---------- حالة الاتصال ---------- */
  function updateConn(s) {
    var pill = $('#conn-pill');
    if (!pill) return;
    pill.hidden = false;
    pill.className = 'conn ' + (s === 'connected' ? 'ok' : s === 'offline' ? 'bad' : 'mid');
    $('#conn-text').textContent = s === 'connected' ? 'متصل' : s === 'offline' ? 'مش متصل' : 'بنتصل…';
    $('#btn-retry').hidden = s !== 'offline';
  }
  Net.on('conn', updateConn);
  Net.on('status', function (t) { if (t) updateConn(Net.status()); });

  /* ---------- الدخول ---------- */
  function openEnter(gameId, m) {
    currentGame = gameId;
    var g = window.Games[gameId];
    if (!g) return;
    $('#enter-title').textContent = g.title;
    $('#in-name').value = Core.me.name || '';
    $('#in-code').value = '';
    $('#enter-err').hidden = true;
    setMode(m || 'create');
    Core.ui.show('s-enter');
    updateConn(Net.status ? Net.status() : 'idle');
    if (Net.status && Net.status() !== 'connected') Net.retry();
  }

  function setMode(m) {
    mode = m;
    $$('#enter-seg .seg-btn').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-mode') === m); });
    $('#code-field').hidden = m !== 'join';
    $('#enter-sub').textContent = m === 'join' ? 'اكتب الكود اللي صاحب الغرفة بعته' : 'اعمل غرفة وابعت الكود لأصحابك';
    $('#enter-foot').textContent = m === 'join'
      ? 'الكود ٦ حروف وأرقام'
      : 'انت اللي هتبقى صاحب الغرفة · سيب الصفحة مفتوحة لحد ما تخلصوا';
    $('#btn-enter').lastChild.textContent = m === 'join' ? ' ادخل الغرفة' : ' اعمل الغرفة';
    if (m === 'join') setTimeout(function () { $('#in-code').focus(); }, 100);
  }

  async function submitEnter() {
    var name = ($('#in-name').value || '').trim().slice(0, 14);
    var err = $('#enter-err');
    if (!name) { err.textContent = 'اكتب اسمك الأول'; err.hidden = false; return; }
    Core.me.name = name;
    try { localStorage.setItem('kzm_name', name); } catch (e) {}
    err.hidden = true;
    $('#btn-enter').disabled = true;
    try {
      if (mode === 'create') await Core.create(currentGame, name);
      else {
        var code = ($('#in-code').value || '').trim().toUpperCase();
        if (code.length !== 6) { err.textContent = 'الكود ٦ حروف/أرقام'; err.hidden = false; return; }
        await Core.join(currentGame, code, name);
      }
    } catch (e) {
      err.textContent = 'مش قادرين نتصل بالسيرفر. لو VPN شغال اقفله، أو جرّب شبكة تانية، وبعدين اضغط «يلا» تاني.';
      err.hidden = false;
    } finally {
      $('#btn-enter').disabled = false;
    }
  }

  /* ---------- أحداث ---------- */
  $$('.game-card[data-game]').forEach(function (card) {
    card.addEventListener('click', function () { openEnter(card.getAttribute('data-game'), 'create'); });
  });
  $$('#enter-seg .seg-btn').forEach(function (b) {
    b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
  });
  $('#btn-enter').addEventListener('click', submitEnter);
  $('#in-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') submitEnter(); });
  $('#in-code').addEventListener('input', function (e) {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6);
  });
  $('#in-code').addEventListener('keydown', function (e) { if (e.key === 'Enter') submitEnter(); });

  $$('[data-nav]').forEach(function (b) {
    b.addEventListener('click', function () {
      var to = b.getAttribute('data-nav');
      if (to === 'landing') { Core.ui.show('s-landing'); return; }
      if (to === 'back') {
        var st = Core.getState();
        if (st) Core.render(); else Core.ui.show('s-landing');
        return;
      }
    });
  });

  $('#btn-copy').addEventListener('click', Core.ui.copyLink);
  $('#btn-copy-top').addEventListener('click', Core.ui.copyLink);
  $('#btn-share').addEventListener('click', Core.ui.shareLink);

  $('#btn-start').addEventListener('click', function () {
    var si = Core.startInfo();
    if (!si.ok) {
      var an = Core.ui.arNum;
      Core.ui.toast('مش هنقدر نبدأ ' + si.title + ' لوحدك: محتاجين ' + an(si.need) + ' لاعبين على الأقل وفاضل ' + an(si.left) + '. ابعت اللينك أو الكود لأصحابك.', 5000);
      return;
    }
    Core.act({ t: 'start' });
  });
  $('#btn-turn-next').addEventListener('click', function () { Core.act({ t: 'next' }); });
  $('#btn-end-again').addEventListener('click', function () { Core.act({ t: 'again' }); });

  $('#btn-lobby').addEventListener('click', function () { Core.act({ t: 'lobby' }); });

  $('#btn-retry').addEventListener('click', function () { Net.retry(); });

  $('#btn-rules').addEventListener('click', function () {
    var g = window.Games[Core.session.game || currentGame || 'gasoos'];
    $('#rules-title').textContent = 'إزاي تلعب ' + (g ? g.title : '');
    $('#rules-body').innerHTML = g ? g.rulesHTML() : '';
    Core.ui.show('s-rules');
  });

  $('#btn-home').addEventListener('click', function () {
    if (!Core.session.joined) { Core.ui.show('s-landing'); return; }
    var msg = Core.isHost() ? 'لو خرجت الغرفة هتقفل على الكل. متأكد؟' : 'هتخرج من الغرفة. متأكد؟';
    if (!window.confirm(msg)) return;
    Core.leave();
  });

  /* شات الرسم */
  $('#chat-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var input = $('#chat-input');
    var text = (input.value || '').trim();
    if (!text) return;
    Core.act({ t: 'chat', text: text });
    input.value = '';
  });

  window.addEventListener('beforeunload', function () {
    if (Core.session.joined && Core.isHost()) {
      Net.send(Net.topicBase() + '/s', { t: 'event', e: { t: 'closed' } });
    }
  });

  /* ---------- بداية ---------- */
  (function boot() {
    var params = new URLSearchParams(location.search);
    var g = params.get('g');
    var r = (params.get('r') || '').toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6);
    if (g && window.Games[g] && r.length === 6) {
      openEnter(g, 'join');
      $('#in-code').value = r;
    } else {
      Core.ui.show('s-landing');
    }
  })();
})();
