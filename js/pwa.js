/* ============================================================
   pwa.js — 註冊 Service Worker（離線快取 + 可加到主螢幕）
   注意：Service Worker 只喺 HTTPS 或 localhost 生效；
        直接雙擊 index.html（file://）開嘅話會自動略過，唔影響原有功能。
   ============================================================ */
(function (global) {
  'use strict';

  function note(text) {
    console.log('[Rebecca PWA] ' + text);
  }

  function say(text, ms) {
    if (global.RBUI && typeof global.RBUI.toast === 'function') global.RBUI.toast(text, ms);
  }

  /* 係咪可以用 Service Worker 嘅環境（HTTPS 或 localhost） */
  function isSecureEnv() {
    var loc = global.location;
    if (loc.protocol === 'https:') return true;
    return loc.hostname === 'localhost' || loc.hostname === '127.0.0.1' || loc.hostname === '[::1]';
  }

  function notifyUpdate() {
    say('Rebecca：有新版，已經幫你換好，重開一次就用最新嘅。', 4500);
  }

  function init() {
    if (!('serviceWorker' in global.navigator)) {
      note('呢個瀏覽器唔支援 Service Worker，離線快取停用（App 本身照用）。');
      return;
    }

    if (!isSecureEnv()) {
      note('而家係 ' + global.location.protocol + '//' + global.location.hostname
        + '，Service Worker 只喺 HTTPS 或 localhost 生效。'
        + '想試離線／安裝功能，請用本機伺服器開（例如 npx serve .）。');
      return;
    }

    global.navigator.serviceWorker.register('./sw.js', { scope: './' }).then(function (reg) {
      note('Service Worker 已註冊，離線快取啟用。');

      /* 第一次成功註冊 → 提示一次（旗標記喺 localStorage，跟返 rebecca. 前綴） */
      if (global.RBStorage && typeof global.RBStorage.read === 'function') {
        if (!global.RBStorage.read('pwa.hinted', false)) {
          global.RBStorage.write('pwa.hinted', true);
          say('Rebecca：搞掂，而家離線都用到，記得將我加到主螢幕。', 5000);
        }
      }

      /* 已經有等緊接手嘅新版本 */
      if (reg.waiting) notifyUpdate();

      /* 之後偵測到更新 */
      reg.addEventListener('updatefound', function () {
        var incoming = reg.installing;
        if (!incoming) return;
        incoming.addEventListener('statechange', function () {
          /* 已經有舊版控制緊，而新版裝好 → 通知用戶 */
          if (incoming.state === 'installed' && global.navigator.serviceWorker.controller) {
            notifyUpdate();
          }
        });
      });
    }).catch(function (err) {
      note('註冊失敗：' + (err && err.message ? err.message : err));
    });

    /* 新版本接手（controllerchange）→ 只喺之前已經有 controller 時重新載入一次，
       首次安裝唔會無故 reload */
    if (global.navigator.serviceWorker.controller) {
      var reloaded = false;
      global.navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (reloaded) return;
        reloaded = true;
        note('新版本已接手，重新載入中…');
        global.location.reload();
      });
    }
  }

  init();

})(window);
