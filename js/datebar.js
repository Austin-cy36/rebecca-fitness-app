/* ============================================================
   datebar.js — 日期切換（全域：RBDate）
   飲食頁同訓練頁共用同一個「而家睇緊邊一日」。
   所有資料 key 都係 YYYY-MM-DD（本機時間），所以睇返舊日子 ＝ 讀舊 key。
   ============================================================ */
(function (global) {
  'use strict';

  var KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
  var WEEK_NAME = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  var REL = { '-2': '前日', '-1': '尋日', '0': '今日', '1': '聽日', '2': '後日' };

  var viewDate = startOfDay(new Date());
  var listeners = [];
  var bound = false;

  function startOfDay(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function keyOf(d) {
    return RBStorage.todayKey(d);
  }

  /* 'YYYY-MM-DD' → Date（本機午夜）；唔合格就回傳今日 */
  function parse(key) {
    if (!KEY_RE.test(String(key || ''))) return startOfDay(new Date());
    var p = String(key).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  /* 睇緊嗰日嘅 key */
  function key() {
    return keyOf(viewDate);
  }

  function isToday() {
    return key() === RBStorage.todayKey();
  }

  /* 兩日相差幾多日（用「日」計，唔受夏令時間影響） */
  function diffDays(a, b) {
    return Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / 86400000);
  }

  function relLabel(d) {
    return REL[String(diffDays(d, new Date()))] || '';
  }

  function dateText(d) {
    var year = d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '年';
    return year + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  /* ---------------- 通知其他模組 ---------------- */
  function notify() {
    listeners.forEach(function (fn) {
      try { fn(key()); } catch (e) { console.warn('[RBDate] listener 出錯', e); }
    });
  }

  function onChange(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  /* ---------------- 改日期 ---------------- */
  function setDate(next, silent) {
    var d = startOfDay(next instanceof Date ? next : parse(next));
    if (keyOf(d) === key()) return false;
    viewDate = d;
    updateBars();
    if (!silent) notify();
    return true;
  }

  function shift(days) {
    var d = new Date(viewDate.getTime());
    d.setDate(d.getDate() + (parseInt(days, 10) || 0));
    setDate(d);
  }

  function setToday() {
    return setDate(new Date());
  }

  /* 過咗午夜：如果你當時睇緊「舊嘅今日」，就跟住去新嘅今日 */
  function followToday(previousTodayKey) {
    var followed = key() === previousTodayKey;
    if (followed) viewDate = startOfDay(new Date());
    updateBars();
    return followed;
  }

  /* ---------------- 畫面 ---------------- */
  function updateBars() {
    var d = viewDate;
    var today = isToday();
    var rel = relLabel(d);
    var weekday = WEEK_NAME[d.getDay()];
    var text = dateText(d);

    Array.prototype.forEach.call(document.querySelectorAll('.datebar'), function (bar) {
      var relNode = bar.querySelector('.datebar-rel');
      var dateNode = bar.querySelector('.datebar-date');

      if (relNode) relNode.textContent = rel || weekday;
      if (dateNode) {
        dateNode.textContent = today
          ? weekday + ' · ' + text
          : weekday + ' · ' + text + ' · 撳一下返今日';
      }
      bar.classList.toggle('not-today', !today);
    });
  }

  function bindEvents() {
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-nav]') : null;
      if (!btn || !btn.closest('.datebar')) return;

      var nav = btn.getAttribute('data-nav');
      if (nav === 'prev') shift(-1);
      else if (nav === 'next') shift(1);
      else if (nav === 'today') {
        if (isToday()) {
          RBUI.toast('Rebecca：而家已經係今日喇。', 1800);
          return;
        }
        setDate(new Date());
        RBUI.toast('Rebecca：' + Rebecca.backToToday(), 2600);
      }
    });
  }

  function init() {
    if (!bound) {
      bound = true;
      bindEvents();
    }
    updateBars();
  }

  global.RBDate = {
    init: init,
    key: key,
    today: function () { return RBStorage.todayKey(); },
    parse: parse,
    isToday: isToday,
    isTodayKey: function (k) { return String(k) === RBStorage.todayKey(); },
    dayOfWeek: function (k) { return parse(k || key()).getDay(); },
    weekdayName: function (k) { return WEEK_NAME[parse(k || key()).getDay()]; },
    dateLabel: function (k) { return dateText(parse(k || key())); },
    shift: shift,
    setDate: setDate,
    setToday: setToday,
    followToday: followToday,
    onChange: onChange,
    updateBars: updateBars
  };
})(window);
