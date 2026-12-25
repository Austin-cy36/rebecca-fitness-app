/* ============================================================
   settings.js — 設定彈窗（全域：Settings）
   多 Provider（DeepSeek / OpenAI 相容 / Gemini / Anthropic）嘅
   Base URL、API Key、Chat Model、Vision Model、Vision Provider 覆蓋，
   加每日四項營養目標。
   - Key 只存喺本機 localStorage（rebecca.settings），程式碼內冇寫死。
   - 切換「主 Provider」下拉只係改記憶草稿；撳「儲存」才寫入 storage。
   - 「測試連線」／「清除 Key」只作用於當前呢個 Provider。
   ============================================================ */
(function (global) {
  'use strict';

  var els = {};
  var ready = false;
  var testing = false;
  var draft = null;   /* { activeProvider, visionProvider, providers: {...} } */

  function $(id) { return document.getElementById(id); }

  function providerIds() { return global.RBStorage.PROVIDER_IDS; }

  function setStatus(text, cls) {
    if (!els.status) return;
    if (!text) {
      els.status.hidden = true;
      els.status.textContent = '';
      els.status.className = 'settings-status';
      return;
    }
    els.status.hidden = false;
    els.status.className = 'settings-status' + (cls ? ' ' + cls : '');
    els.status.textContent = text;
  }

  /* ---------------- 草稿（未儲存嘅改動） ---------------- */
  function cloneProviders(src) {
    var out = {};
    providerIds().forEach(function (id) {
      var s = (src && src[id]) ? src[id] : {};
      out[id] = {
        baseUrl: s.baseUrl || '',
        apiKey: s.apiKey || '',
        chatModel: s.chatModel || '',
        visionModel: s.visionModel || ''
      };
    });
    return out;
  }

  function loadDraft() {
    var s = global.RBStorage.getSettings();
    draft = {
      activeProvider: s.activeProvider,
      visionProvider: s.visionProvider,
      providers: cloneProviders(s.providers)
    };
  }

  function panels() { return document.querySelectorAll('[data-provider-panel]'); }

  function panelOf(id) {
    var list = panels();
    var i;
    for (i = 0; i < list.length; i++) {
      if (list[i].getAttribute('data-provider-panel') === id) return list[i];
    }
    return null;
  }

  function fieldInput(panel, field) {
    if (!panel) return null;
    return panel.querySelector('[data-p-field="' + field + '"]');
  }

  /* 畫面上嘅輸入 → 寫入草稿（唔寫 storage） */
  function readPanel(id) {
    var panel = panelOf(id);
    if (!panel || !draft || !draft.providers[id]) return;
    var inputs = panel.querySelectorAll('[data-p-field]');
    var i;
    for (i = 0; i < inputs.length; i++) {
      var field = inputs[i].getAttribute('data-p-field');
      if (typeof draft.providers[id][field] === 'string') {
        draft.providers[id][field] = String(inputs[i].value || '').trim();
      }
    }
  }

  /* 草稿 → 畫面上嘅輸入 */
  function fillPanel(id) {
    var panel = panelOf(id);
    if (!panel || !draft || !draft.providers[id]) return;
    var defaults = (global.RBStorage.PROVIDER_DEFAULTS && global.RBStorage.PROVIDER_DEFAULTS[id]) || {};
    var p = draft.providers[id];
    var inputs = panel.querySelectorAll('[data-p-field]');
    var i;
    for (i = 0; i < inputs.length; i++) {
      var field = inputs[i].getAttribute('data-p-field');
      var val = p[field] || '';
      if (!val && field === 'baseUrl') val = defaults.baseUrl || '';
      if (!val && field === 'chatModel') val = defaults.chatModel || '';
      if (inputs[i].tagName === 'INPUT') inputs[i].value = val;
      if (field === 'baseUrl') inputs[i].placeholder = defaults.baseUrl || '';
    }
  }

  function showPanel(id) {
    var list = panels();
    var i;
    for (i = 0; i < list.length; i++) {
      var pid = list[i].getAttribute('data-provider-panel');
      if (pid === id) list[i].removeAttribute('hidden');
      else list[i].setAttribute('hidden', 'hidden');
    }
  }

  function visionLabel(v) {
    if (!v || v === 'auto') return '跟隨主 Provider';
    return global.RBAI.providerLabel(v);
  }

  function fill() {
    loadDraft();
    var g = global.RBStorage.getGoals();
    if (els.goalKcal) els.goalKcal.value = g.kcal;
    if (els.goalProtein) els.goalProtein.value = g.protein;
    if (els.goalFat) els.goalFat.value = g.fat;
    if (els.goalCarbs) els.goalCarbs.value = g.carbs;

    if (els.active) els.active.value = draft.activeProvider;
    if (els.vision) els.vision.value = draft.visionProvider;

    providerIds().forEach(function (id) { fillPanel(id); });
    showPanel(draft.activeProvider);
    paintTone(global.RBStorage.getTone());
  }

  /* 飲食頁改咗目標之後，如果設定彈窗開住就同步 */
  function syncFromStorage() {
    if (!ready) return;
    if (!els.modal || !els.modal.classList.contains('show')) return;
    var g = global.RBStorage.getGoals();
    if (els.goalKcal) els.goalKcal.value = g.kcal;
    if (els.goalProtein) els.goalProtein.value = g.protein;
    if (els.goalFat) els.goalFat.value = g.fat;
    if (els.goalCarbs) els.goalCarbs.value = g.carbs;
  }

  function open() {
    if (!els.modal) return;
    fill();
    setStatus('');
    els.modal.classList.add('show');
    els.modal.removeAttribute('aria-hidden');
    document.body.classList.add('modal-open');
  }

  function close() {
    if (!els.modal) return;
    els.modal.classList.remove('show');
    els.modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
  }

  function isOpen() {
    return !!(els.modal && els.modal.classList.contains('show'));
  }

  function readGoals() {
    return {
      kcal: parseInt(els.goalKcal ? els.goalKcal.value : '', 10),
      protein: parseInt(els.goalProtein ? els.goalProtein.value : '', 10),
      fat: parseInt(els.goalFat ? els.goalFat.value : '', 10),
      carbs: parseInt(els.goalCarbs ? els.goalCarbs.value : '', 10)
    };
  }

  /* ---------------- 主 Provider 切換（只改草稿） ---------------- */
  function onActiveChange() {
    if (!draft) loadDraft();
    if (!els.active) return;
    var prev = draft.activeProvider;
    var next = els.active.value;
    if (prev !== next) readPanel(prev);
    draft.activeProvider = next;
    fillPanel(next);
    showPanel(next);
    setStatus('已切換畫面去 ' + global.RBAI.providerLabel(next)
      + '（未儲存，撳「儲存」先生效；其他 Provider 嘅 Key 唔會清走）。', 'warn');
  }

  function onVisionChange() {
    if (!draft) loadDraft();
    if (!els.vision) return;
    draft.visionProvider = els.vision.value;
  }

  /* ---------------- 儲存 ---------------- */
  function save() {
    if (!draft) loadDraft();
    if (els.active) draft.activeProvider = els.active.value;
    if (els.vision) draft.visionProvider = els.vision.value;
    readPanel(draft.activeProvider);

    var saved = global.RBStorage.saveProviders(draft.providers, draft.activeProvider, draft.visionProvider);
    global.RBStorage.saveGoals(readGoals());

    fill();   /* 重新由 storage 讀一次（已 normalize 嘅值） */

    if (global.Chat && global.Chat.syncAiState) global.Chat.syncAiState();
    if (global.Nutrition && global.Nutrition.refresh) global.Nutrition.refresh();

    var activeLabel = global.RBAI.providerLabel(saved.activeProvider);
    if (saved.apiKey) {
      setStatus('已儲存。主 Provider：' + activeLabel + '（' + saved.model + '）；睇圖：'
        + visionLabel(saved.visionProvider) + '。', 'ok');
    } else {
      setStatus('已儲存。不過 ' + activeLabel + ' 未填 Key，而家係離線模式（食物用食物庫估算）。', 'warn');
    }
    global.RBUI.toast(global.Rebecca.goalSaved());
  }

  /* ---------------- 測試連線（只用當前 Provider 嘅草稿數值） ---------------- */
  function test() {
    if (testing) return;
    if (!draft) loadDraft();
    var id = els.active ? els.active.value : draft.activeProvider;
    readPanel(id);
    var p = draft.providers[id] || {};
    var label = global.RBAI.providerLabel(id);

    if (!p.apiKey) {
      setStatus('先貼上 ' + label + ' 嘅 API Key，我至可以試連線。', 'err');
      return;
    }

    testing = true;
    if (els.test) {
      els.test.disabled = true;
      els.test.textContent = '測試中…';
    }
    setStatus('測試緊 ' + label + ' 連線⋯', 'warn');

    global.RBAI.testConnection({
      provider: id,
      apiKey: p.apiKey,
      baseUrl: p.baseUrl,
      chatModel: p.chatModel
    }).then(function (res) {
      testing = false;
      if (els.test) {
        els.test.disabled = false;
        els.test.textContent = '測試連線';
      }
      if (res.ok) setStatus(res.message, 'ok');
      else setStatus('連線失敗：' + res.message, 'err');
    });
  }

  /* ---------------- 清除當前 Provider 嘅 Key（其他 Key 唔郁） ---------------- */
  function clearKey() {
    var id = els.active ? els.active.value : global.RBStorage.getActiveProvider();
    var s = global.RBStorage.getSettings();
    var providers = cloneProviders(s.providers);
    providers[id].apiKey = '';
    global.RBStorage.saveProviders(providers, s.activeProvider, s.visionProvider);

    if (draft && draft.providers[id]) draft.providers[id].apiKey = '';
    var input = fieldInput(panelOf(id), 'apiKey');
    if (input) input.value = '';

    if (global.Chat && global.Chat.syncAiState) global.Chat.syncAiState();
    if (global.Nutrition && global.Nutrition.refresh) global.Nutrition.refresh();

    setStatus('已清除 ' + global.RBAI.providerLabel(id) + ' 嘅 API Key（其他 Provider 嘅 Key 冇郁）。', 'warn');
  }

  /* ---------------- Rebecca 語氣強度（1 溫柔 → 5 地獄級） ----------------
     拖 slider 即時儲存（RBStorage.saveTone）；AI 系統提示同 Rebecca 台詞
     都會即刻跟檔次，唔使重新載入。 */
  function paintTone(level) {
    if (!global.Rebecca) return;
    var info = global.Rebecca.toneInfo(level);
    if (els.toneName) els.toneName.textContent = info.label;
    if (els.toneStep) els.toneStep.textContent = info.level + ' / 5';
    if (els.toneDesc) els.toneDesc.textContent = info.desc;
    if (els.toneRange && String(els.toneRange.value) !== String(info.level)) {
      els.toneRange.value = String(info.level);
    }
    if (els.toneSample) {
      els.toneSample.textContent = '試聽：「' + global.Rebecca.sample(info.level).text + '」';
    }
  }

  function onToneInput() {
    if (!els.toneRange) return;
    var n = global.RBStorage.saveTone(els.toneRange.value);
    paintTone(n);
  }

  /* ---------------- 事件 ---------------- */
  function onClick(e) {
    var t = e.target;
    if (!t) return;
    if (t === els.modal) { close(); return; }
    if (t.closest && t.closest('[data-settings-close]')) { close(); return; }
    if (t.closest && t.closest('#settings-save')) { save(); return; }
    if (t.closest && t.closest('#settings-test')) { test(); return; }
    if (t.closest && t.closest('#settings-clear')) { clearKey(); return; }
  }

  function onChange(e) {
    var t = e.target;
    if (!t || !t.id) return;
    if (t.id === 'provider-active') { onActiveChange(); return; }
    if (t.id === 'provider-vision') { onVisionChange(); return; }
  }

  function onInput(e) {
    var t = e.target;
    if (!t || !t.id) return;
    if (t.id === 'tone-range') onToneInput();
  }

  function init() {
    els.modal = $('settings-modal');
    els.active = $('provider-active');
    els.vision = $('provider-vision');
    els.goalKcal = $('goal-kcal-input');
    els.goalProtein = $('goal-protein-input');
    els.goalFat = $('goal-fat-input');
    els.goalCarbs = $('goal-carbs-input');
    els.status = $('settings-status');
    els.test = $('settings-test');
    els.toneRange = $('tone-range');
    els.toneName = $('tone-name');
    els.toneStep = $('tone-step');
    els.toneSample = $('tone-sample');
    els.toneDesc = $('tone-desc');

    if (!els.modal) return;
    els.modal.addEventListener('click', onClick);
    els.modal.addEventListener('change', onChange);
    els.modal.addEventListener('input', onInput);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) close();
    });
    ready = true;
  }

  global.Settings = {
    init: init,
    open: open,
    close: close,
    isOpen: isOpen,
    save: save,
    syncFromStorage: syncFromStorage
  };
}(window));
