/* ============================================================
   settings.js — 設定彈窗（齒輪按鈕）
   負責：開關彈窗、儲存／清除 API Key、測試連線
   真正嘅 API 呼叫喺 api.js（RBAI）
   ============================================================ */
(function (global) {
  'use strict';

  var el = {};
  var bound = false;

  function init() {
    el.open = document.getElementById('open-settings');
    el.modal = document.getElementById('settings-modal');
    el.close = document.getElementById('settings-close');
    el.key = document.getElementById('settings-key');
    el.toggle = document.getElementById('settings-toggle-key');
    el.model = document.getElementById('settings-model');
    el.status = document.getElementById('settings-status');
    el.save = document.getElementById('settings-save');
    el.clear = document.getElementById('settings-clear');
    el.test = document.getElementById('settings-test');

    if (!el.modal) return;

    if (!bound) {
      bound = true;
      bindEvents();
    }
    syncBadge();
  }

  /* 齒輪按鈕嘅狀態：有 Key = 綠光，冇 Key = 灰（離線模式） */
  function syncBadge() {
    if (!el.open) return;
    var on = RBAI.hasKey();
    el.open.classList.toggle('ai-on', on);
    el.open.title = on ? 'AI 已啟用：' + RBAI.model() : '離線模式（未填 API Key）';
    el.open.setAttribute('aria-label', on ? '設定（已啟用 DeepSeek AI）' : '設定（離線模式）');
  }

  function setStatus(text, kind) {
    if (!el.status) return;
    if (!text) {
      el.status.hidden = true;
      el.status.textContent = '';
      el.status.className = 'settings-status';
      return;
    }
    el.status.hidden = false;
    el.status.textContent = text;
    el.status.className = 'settings-status' + (kind ? ' ' + kind : '');
  }

  function openModal() {
    var s = RBStorage.getSettings();
    el.key.value = s.apiKey;
    el.key.type = 'password';
    if (el.toggle) el.toggle.textContent = '顯示';
    el.model.value = s.model;

    setStatus('', '');
    el.modal.hidden = false;
    void el.modal.offsetWidth;   /* 令入場動畫每次都會播 */
    el.modal.classList.add('show');

    /* 唔直接 focus 輸入框，避免手機一開彈窗就彈鍵盤 */
    if (el.close && el.close.focus) el.close.focus();
  }

  function closeModal() {
    el.modal.classList.remove('show');
    el.modal.hidden = true;
    setStatus('', '');
    if (el.open && el.open.focus) el.open.focus();
  }

  function handleSave() {
    var key = el.key.value.trim();
    var model = el.model.value.trim() || RBAI.DEFAULT_MODEL;

    RBStorage.saveSettings({ apiKey: key, model: model });
    syncBadge();

    RBUI.toast(key
      ? 'Rebecca：Key 收到，以後我會用 ' + model + ' 幫你計。'
      : 'Rebecca：冇 Key？咁我用自己個食物庫估。', 3400);
    closeModal();
  }

  function handleClear() {
    var model = el.model.value.trim() || RBAI.DEFAULT_MODEL;
    RBStorage.saveSettings({ apiKey: '', model: model });
    el.key.value = '';
    syncBadge();
    setStatus('已清除 API Key，而家會用離線食物庫分析。', 'ok');
    RBUI.toast('Rebecca：Key 甩咗，我返去用自己個腦。');
  }

  function handleTest() {
    var key = el.key.value.trim();
    if (!key) {
      setStatus('未填 API Key，貼上再試。', 'warn');
      return;
    }

    /* 測試前先儲存，確保測嘅就係你而家打嘅嘢 */
    RBStorage.saveSettings({ apiKey: key, model: el.model.value.trim() || RBAI.DEFAULT_MODEL });
    syncBadge();

    el.test.disabled = true;
    el.test.textContent = '測試中…';
    setStatus('連線中，等一等…', '');

    RBAI.testConnection().then(function (res) {
      el.test.disabled = false;
      el.test.textContent = '測試連線';
      setStatus(res.ok ? '✅ ' + res.message : '❌ ' + res.message, res.ok ? 'ok' : 'err');
    });
  }

  function bindEvents() {
    el.open.addEventListener('click', openModal);
    el.close.addEventListener('click', closeModal);
    el.save.addEventListener('click', handleSave);
    el.clear.addEventListener('click', handleClear);
    el.test.addEventListener('click', handleTest);

    if (el.toggle) {
      el.toggle.addEventListener('click', function () {
        var show = el.key.type === 'password';
        el.key.type = show ? 'text' : 'password';
        el.toggle.textContent = show ? '隱藏' : '顯示';
      });
    }

    /* 點彈窗外面（灰色背景）就關閉 */
    el.modal.addEventListener('click', function (e) {
      if (e.target === el.modal) closeModal();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !el.modal.hidden) closeModal();
    });

    [el.key, el.model].forEach(function (input) {
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); handleSave(); }
      });
    });
  }

  global.Settings = {
    init: init,
    open: openModal,
    close: closeModal,
    syncBadge: syncBadge
  };
})(window);
