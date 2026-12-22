/* ============================================================
   app.js — 啟動、共用 UI 工具（RBUI）、底部 Tab 切換
   ============================================================ */
(function (global) {
  'use strict';

  var bootDate = RBStorage.todayKey();
  var toastTimer = null;

  /* ---------------- 共用小工具 ---------------- */
  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function parseNumber(raw) {
    var n = parseFloat(String(raw).replace(/[^\d.\-]/g, ''));
    return isNaN(n) ? 0 : n;
  }

  function formatClock(totalSeconds) {
    var s = Math.max(0, Math.round(totalSeconds));
    var m = Math.floor(s / 60);
    var sec = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (sec < 10 ? '0' : '') + sec;
  }

  /* 點擊任何數字／文字 → 即場變成輸入框
     Enter 或失焦 = 儲存；Esc = 取消                            */
  function makeEditable(node, options) {
    if (!node) return;
    options = options || {};
    var isNumber = options.type === 'number';

    node.classList.add('editable');
    node.addEventListener('click', function () {
      if (node.dataset.editing === '1') return;
      node.dataset.editing = '1';

      var original = node.textContent;
      var input = document.createElement('input');
      input.className = 'inline-input' + (isNumber ? ' inline-number' : '');

      if (isNumber) {
        input.type = 'number';
        input.inputMode = 'decimal';
        input.step = 'any';
        input.min = '0';
        input.setAttribute('inputmode', 'decimal');
      } else {
        input.type = 'text';
        input.setAttribute('enterkeyhint', 'done');
      }
      input.value = original.trim();

      node.textContent = '';
      node.appendChild(input);
      input.focus();
      if (input.select) input.select();

      var finished = false;
      function finish(commit) {
        if (finished) return;
        finished = true;
        node.dataset.editing = '';
        var raw = input.value;
        node.textContent = original;
        if (commit && typeof options.onCommit === 'function') options.onCommit(raw);
      }

      input.addEventListener('blur', function () { finish(true); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      });
    });
  }

  /* ---------------- Rebecca 彈出提示 ---------------- */
  function toast(text, ms) {
    var box = document.getElementById('toast');
    var label = document.getElementById('toast-text');
    if (!box || !label) return;

    label.textContent = text;
    box.hidden = false;
    box.classList.remove('show');
    /* 強制瀏覽器重新計算，令動畫每次都會播 */
    void box.offsetWidth;
    box.classList.add('show');

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      box.classList.remove('show');
      toastTimer = setTimeout(function () { box.hidden = true; }, 250);
    }, ms || 2800);
  }

  /* ---------------- 嗶聲（Web Audio，唔需要音檔） ---------------- */
  function beep() {
    try {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      var ctx = new AudioCtx();
      var now = ctx.currentTime;

      [0, 0.24].forEach(function (offset) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.25, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.22);
      });

      setTimeout(function () { try { ctx.close(); } catch (e) {} }, 1400);
    } catch (e) {
      /* 冇聲都唔影響功能 */
    }
  }

  function vibrate(pattern) {
    if (!global.navigator || typeof global.navigator.vibrate !== 'function') return;
    try { global.navigator.vibrate(pattern || 200); } catch (e) {}
  }

  /* ---------------- 底部 Tab 切換 ---------------- */
  function switchTab(name) {
    Array.prototype.forEach.call(document.querySelectorAll('.page'), function (page) {
      page.classList.toggle('active', page.id === 'page-' + name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (tab) {
      tab.classList.toggle('active', tab.dataset.tab === name);
    });

    if (name === 'chat') Chat.refresh();
    if (name === 'nutrition') Nutrition.refresh();
    if (name === 'workout') Workout.refresh();
  }

  function initTabs() {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (tab) {
      tab.addEventListener('click', function () { switchTab(tab.dataset.tab); });
    });
  }

  /* ---------------- 啟動 ---------------- */
  function boot() {
    if (!RBStorage.isAvailable()) {
      toast('⚠️ 瀏覽器唔俾用 localStorage，重新整理之後資料會唔見。', 6000);
    }

    RBDate.init();
    Settings.init();
    Nutrition.init();
    Workout.init();
    Chat.init();
    initTabs();

    bootDate = RBStorage.todayKey();
    console.log('[Rebecca] 已啟動，食物庫有 ' + Rebecca.foodCount + ' 種食物。'
      + (RBAI.hasKey() ? 'DeepSeek AI 已啟用（' + RBAI.model() + '）。' : '而家用離線模式。'));
  }

  /* 手機解鎖／切返嚟時，如果已經過咗午夜就自動換日 */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    var nowKey = RBStorage.todayKey();
    if (nowKey !== bootDate) {
      var oldToday = bootDate;
      bootDate = nowKey;
      /* 當時睇緊「舊嘅今日」→ 跟去新嘅今日；如果你睇緊舊紀錄，就唔好彈走你 */
      var followed = RBDate.followToday(oldToday);
      Nutrition.init();
      Workout.init();
      if (followed) toast('Rebecca：過咗十二點，新嘅一日，重新開始。');
    }
  });

  global.RBUI = {
    escapeHtml: escapeHtml,
    parseNumber: parseNumber,
    formatClock: formatClock,
    makeEditable: makeEditable,
    toast: toast,
    beep: beep,
    vibrate: vibrate
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

})(window);
