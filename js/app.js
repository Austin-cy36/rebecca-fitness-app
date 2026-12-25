/* ============================================================
   app.js — 共用工具（全域：RBUI）+ 分頁切換 + 啟動 App
   ============================================================ */
(function (global) {
  'use strict';

  var TABS = ['chat', 'nutrition', 'workout'];
  var toastTimer = null;
  var toastTextEl = null;
  var toastBoxEl = null;
  var currentTab = 'chat';

  /* ---------------- 小提示（toast） ---------------- */
  function toast(text, ms) {
    if (!toastTextEl) toastTextEl = document.getElementById('toast-text');
    if (!toastBoxEl) toastBoxEl = document.getElementById('toast');
    if (!toastTextEl || !toastBoxEl) return;

    toastTextEl.textContent = String(text || '');
    toastBoxEl.classList.add('show');
    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(function () {
      toastBoxEl.classList.remove('show');
    }, ms || 3200);
  }

  /* ---------------- 分頁切換 ---------------- */
  function switchTab(tab) {
    if (TABS.indexOf(tab) === -1) tab = 'chat';
    currentTab = tab;

    var pages = document.querySelectorAll('.page');
    for (var i = 0; i < pages.length; i++) {
      var id = pages[i].id || '';
      if (id === 'page-' + tab) pages[i].classList.add('active');
      else pages[i].classList.remove('active');
    }

    var tabs = document.querySelectorAll('.tab');
    for (var j = 0; j < tabs.length; j++) {
      if (tabs[j].getAttribute('data-tab') === tab) {
        tabs[j].classList.add('active');
        tabs[j].setAttribute('aria-current', 'page');
      } else {
        tabs[j].classList.remove('active');
        tabs[j].removeAttribute('aria-current');
      }
    }

    /* 換頁之後回到頂部 */
    var body = document.getElementById('page-' + tab);
    if (body && body.querySelector) {
      var scroller = body.querySelector('.page-body');
      if (scroller) scroller.scrollTop = 0;
    }

    /* URL hash 記住而家邊一頁（重開會返到同一頁） */
    try {
      if (global.history && global.history.replaceState) {
        global.history.replaceState(null, '', '#' + tab);
      }
    } catch (e) { /* file:// 可能唔准，唔理 */ }
  }

  function bindTabs() {
    var tabbar = document.getElementById('tabbar');
    if (!tabbar) return;
    tabbar.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.tab') : null;
      if (!btn) return;
      switchTab(btn.getAttribute('data-tab'));
    });
  }

  function initialTab() {
    var hash = String(global.location ? global.location.hash : '').replace('#', '');
    return TABS.indexOf(hash) === -1 ? 'chat' : hash;
  }

  /* ---------------- 啟動 ---------------- */
  function boot() {
    if (!global.RBStorage.isAvailable()) {
      toast('呢個瀏覽器封鎖咗本地儲存，今日嘅紀錄可能存唔到（試下唔好用私密模式）。', 6000);
    }

    global.Settings.init();
    global.RBGuide.init();
    global.RBDate.init();
    global.Nutrition.init();
    global.Workout.init();
    global.RBLibrary.init();
    global.Chat.init();
    global.RBMood.init();

    bindTabs();
    switchTab(initialTab());

    /* 開住 App 過夜：每分鐘檢查一次有冇跨日 */
    global.setInterval(function () {
      if (global.RBDate && global.RBDate.rollover) global.RBDate.rollover();
    }, 60000);

    console.log('[Rebecca] 準備好。離線食物庫 ' + global.Rebecca.foodCount
      + ' 種；動作庫 ' + global.RBExercises.TOTAL + ' 個動作。');
  }

  /* ---------------- 其他共用小工具（Rebecca 版沿用） ---------------- */
  function escapeHtml(text) {
    return String(text === null || text === undefined ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* 抽數字：接受「12」「12.5」「12 kg」「1,200」；唔啱就回傳 fallback */
  function parseNumber(value, fallback) {
    if (typeof value === 'number' && isFinite(value)) return value;
    var cleaned = String(value === null || value === undefined ? '' : value).replace(/,/g, '');
    var m = cleaned.match(/-?\d+(\.\d+)?/);
    if (!m) return fallback;
    var n = parseFloat(m[0]);
    return isFinite(n) ? n : fallback;
  }

  /* 秒數 → mm:ss */
  function formatClock(totalSeconds) {
    var s = Math.max(0, Math.round(Number(totalSeconds) || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }

  /* 短促「咇」一聲（組間休息完用；冇 AudioContext 就靜靜哋失敗） */
  function beep(times) {
    try {
      var Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      var count = times || 1;
      for (var i = 0; i < count; i++) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = 880;
        var start = ctx.currentTime + i * 0.22;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.2);
      }
    } catch (e) { /* 唔理 */ }
  }

  function vibrate(pattern) {
    try {
      if (global.navigator && global.navigator.vibrate) global.navigator.vibrate(pattern || [120, 60, 120]);
    } catch (e) { /* 唔理 */ }
  }

  global.RBUI = {
    toast: toast,
    switchTab: switchTab,
    currentTab: function () { return currentTab; },
    escapeHtml: escapeHtml,
    parseNumber: parseNumber,
    formatClock: formatClock,
    beep: beep,
    vibrate: vibrate
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
