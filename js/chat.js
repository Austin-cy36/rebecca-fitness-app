/* ============================================================
   chat.js — 對話頁：同 Rebecca 傾偈（多輪、有記憶）
   • 有 API Key → 用 DeepSeek（RBAI.chat），順便帶埋今日飲食／訓練數據
   • 冇 Key 或者 AI 唔通 → 用本地語錄 + 食物庫砌餐單（Rebecca.suggestMeal）
   • 對話存 localStorage（rebecca.chat），最多 200 條；
     每次只送最近 SEND_LIMIT 條上 API，慳 token
   ============================================================ */
(function (global) {
  'use strict';

  var SEND_LIMIT = 12;   /* 每次送幾多條歷史畀 AI（約 6 輪來回） */
  var WEEK_NAME = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

  var state = { messages: [], busy: false, typing: false };
  var el = {};
  var bound = false;

  /* ---------------- 小工具 ---------------- */
  function trim(value) {
    return String(value === null || value === undefined ? '' : value).replace(/^\s+|\s+$/g, '');
  }

  function clock(d) {
    var h = d.getHours(), m = d.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  /* ---------------- 資料 ---------------- */
  function load() {
    return RBStorage.getChat().filter(function (m) {
      return m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string';
    });
  }

  function persist() {
    RBStorage.saveChat(state.messages);
  }

  /* 今日飲食總結（對話 context 同離線回答共用） */
  function todayTotals() {
    var today = RBStorage.todayKey();
    var goals = RBStorage.getGoals();
    var items = RBStorage.getDiet(today) || [];
    var kcal = 0, protein = 0;
    items.forEach(function (it) {
      kcal += Number(it.kcal) || 0;
      protein += Number(it.protein) || 0;
    });
    kcal = Math.round(kcal);
    protein = Math.round(protein);
    return {
      items: items,
      goals: goals,
      kcal: kcal,
      protein: protein,
      leftKcal: Math.round(goals.kcal - kcal),
      leftProtein: Math.round(goals.protein - protein)
    };
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    el.log = document.getElementById('chat-log');
    el.form = document.getElementById('chat-form');
    el.input = document.getElementById('chat-input');
    el.send = document.getElementById('chat-send');
    el.chips = document.getElementById('chat-chips');
    el.offline = document.getElementById('chat-offline');
    el.goSettings = document.getElementById('chat-go-settings');
    el.gear = document.getElementById('chat-settings');
    el.clear = document.getElementById('chat-clear');
    el.modal = document.getElementById('settings-modal');

    if (!el.log || !el.form) return;

    if (!bound) {
      bound = true;
      bindEvents();
    }

    state.messages = load();
    syncHeader();

    if (!state.messages.length) {
      /* 第一次開：Rebecca 講句開場白（會存落 localStorage） */
      addMessage('assistant', Rebecca.chatHello());
    } else {
      renderMessages();
      scrollToEnd();
    }
  }

  /* 每次切返嚟呢一頁：更新提示條，重畫對話 */
  function refresh() {
    if (!el.log) return;
    syncHeader();
    if (!state.messages.length) return;
    renderMessages();
    scrollToEnd();
  }

  /* 標題列狀態：有 Key = 綠光齒輪、隱藏離線提示 */
  function syncHeader() {
    var on = typeof RBAI === 'object' && RBAI.hasKey();
    if (el.offline) el.offline.hidden = on;
    if (el.gear) {
      el.gear.classList.toggle('ai-on', on);
      el.gear.title = on ? '設定（AI 已啟用：' + RBAI.model() + '）' : '設定（離線模式）';
    }
  }

  function openSettings() {
    if (typeof Settings === 'object' && typeof Settings.open === 'function') Settings.open();
  }

  /* ---------------- 事件（只綁一次） ---------------- */
  function bindEvents() {
    el.form.addEventListener('submit', handleSubmit);

    if (el.clear) el.clear.addEventListener('click', handleClear);
    if (el.gear) el.gear.addEventListener('click', openSettings);
    if (el.goSettings) el.goSettings.addEventListener('click', openSettings);

    /* 快捷問題 chips（事件委託） */
    if (el.chips) {
      el.chips.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-say]') : null;
        if (!btn) return;
        say(btn.getAttribute('data-say'));
      });
    }

    /* 設定彈窗閂咗之後，更新離線提示條（唔使改 settings.js） */
    if (el.modal) {
      el.modal.addEventListener('click', function () { setTimeout(syncHeader, 0); });
    }
    global.addEventListener('focus', syncHeader);
  }

  /* ---------------- 送出 ---------------- */
  function setBusy(on) {
    state.busy = on;
    if (el.send) {
      el.send.disabled = on;
      el.send.textContent = on ? '…' : '送出';
    }
    if (el.input) el.input.disabled = on;
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (state.busy) return;
    var text = trim(el.input.value);
    if (!text) return;
    el.input.value = '';
    el.input.blur();
    say(text);
  }

  /* 主流程：加入你嘅訊息 → 問 AI（或離線答） */
  function say(raw) {
    var text = trim(String(raw === null || raw === undefined ? '' : raw).replace(/\s+/g, ' '));
    if (!text || state.busy) return;
    if (text.length > 500) text = text.slice(0, 500);
    if (!el.log) return;

    addMessage('user', text);

    var useAI = typeof RBAI === 'object' && RBAI.hasKey();

    if (!useAI) {
      addMessage('assistant', offlineReply(text));
      return;
    }

    setBusy(true);
    showTyping(true);

    /* 只送最近 SEND_LIMIT 條（包埋啱啱嗰條 user 訊息） */
    var history = state.messages.slice(-SEND_LIMIT);
    RBAI.chat(history, buildContext()).then(function (reply) {
      setBusy(false);
      showTyping(false);
      if (reply) {
        addMessage('assistant', reply);
        return;
      }
      /* AI 失敗：講明原因，再用離線答案補上，唔會白等 */
      var why = (typeof RBAI.lastError === 'function' && RBAI.lastError()) || '未知原因';
      addMessage('assistant', '（AI 唔通：' + why + '）\n' + offlineReply(text));
    }, function () {
      setBusy(false);
      showTyping(false);
      addMessage('assistant', '（AI 呼叫出錯）\n' + offlineReply(text));
    });
  }

  /* ---------------- 今日數據（貼落系統提示） ---------------- */
  function buildContext() {
    var now = new Date();
    var t = todayTotals();
    var lines = [];

    lines.push('日期時間：' + RBStorage.todayKey(now) + '（' + WEEK_NAME[now.getDay()] + '）' + clock(now));

    lines.push('熱量目標 ' + t.goals.kcal + ' kcal，今日已食 ' + t.kcal + ' kcal，'
      + (t.leftKcal >= 0
        ? '仲可以食 ' + t.leftKcal + ' kcal'
        : '已經超咗 ' + Math.abs(t.leftKcal) + ' kcal'));

    lines.push('蛋白質目標 ' + t.goals.protein + ' g，今日已食 ' + t.protein + ' g，'
      + (t.leftProtein > 0
        ? '仲差 ' + t.leftProtein + ' g'
        : '已達標（多咗 ' + Math.abs(t.leftProtein) + ' g）'));

    if (t.items.length) {
      lines.push('今日已食紀錄：' + t.items.map(function (it) {
        return (it.time ? it.time + ' ' : '') + it.name
          + '（' + (Math.round(Number(it.kcal) || 0)) + ' kcal / '
          + (Math.round(Number(it.protein) || 0)) + ' g）';
      }).join('；'));
    } else {
      lines.push('今日已食紀錄：未有紀錄（可能未食，或者未入數）。');
    }

    var sum = workoutSummary();
    if (sum) {
      lines.push('今日訓練：' + sum.title + '，已完成 ' + sum.done + ' / ' + sum.total + ' 組'
        + (sum.planKey === 'rest' ? '（休息日）' : ''));
    } else {
      lines.push('今日訓練：未有紀錄。');
    }

    lines.push('用戶個人限制：力量訓練為主，避免純有氧同高衝擊腿部動作；右膝內側關節有舊患，要保護。');
    return lines.join('\n');
  }

  function workoutSummary() {
    if (typeof Workout !== 'object' || typeof Workout.todaySummary !== 'function') return null;
    try { return Workout.todaySummary(); } catch (e) { return null; }
  }

  /* ---------------- 離線／失敗時嘅本地回答 ---------------- */
  function offlineReply(text) {
    var t = todayTotals();
    var hint = Rebecca.chatOffline();

    /* 1) 問仲有幾多額度 */
    if (/(仲有|剩|幾多|quota|額度|卡路里|kcal|熱量|蛋白質|calorie)/i.test(text)) {
      return '你今日食咗 ' + t.kcal + ' kcal / 蛋白質 ' + t.protein + ' g。'
        + '目標 ' + t.goals.kcal + ' kcal / ' + t.goals.protein + ' g，'
        + (t.leftKcal >= 0 ? '仲可以食 ' + t.leftKcal + ' kcal' : '已經超咗 ' + Math.abs(t.leftKcal) + ' kcal')
        + '，蛋白質' + (t.leftProtein > 0 ? '仲差 ' + t.leftProtein + ' g。' : '已達標。')
        + '\n' + hint;
    }

    /* 2) 問食咩／餐單 */
    if (/(食咩|食乜|餐單|食啲乜|晚餐|午餐|早餐|宵夜|夜宵|有咩食|可以食|食好)/.test(text)) {
      if (t.leftKcal <= 100) {
        return Rebecca.over()
          + '\n今日熱量冇乜位喇（' + (t.leftKcal >= 0 ? '剩 ' + t.leftKcal + ' kcal' : '超咗 ' + Math.abs(t.leftKcal) + ' kcal')
          + '）。最多食隻蛋白或者一份菜，唔好再諗零食。\n' + hint;
      }
      return Rebecca.suggestMeal({ kcal: t.leftKcal, protein: t.leftProtein }).text;
    }

    /* 3) 問訓練／唔想練 */
    if (/(訓練|健身|做gym|練|運動|跑步|深蹲|懶|唔想|好攰|累)/i.test(text)) {
      var sum = workoutSummary();
      var base = sum
        ? '今日你嘅菜單係「' + sum.title + '」，已完成 ' + sum.done + ' / ' + sum.total + ' 組。'
        : '今日仲未有訓練紀錄。';
      return base
        + '\n唔想練？做 10 分鐘熱身先，之後再決定；起唔到身就同我講，唔好自己呃自己。'
        + '\n記住右膝內側有舊患：跳躍、跑步、深蹲衝擊一律免問，做返低衝擊嘅力量動作。'
        + '\n' + hint;
    }

    /* 4) 其他閒聊 */
    return hint;
  }

  /* ---------------- 訊息操作 ---------------- */
  function addMessage(role, text) {
    var d = new Date();
    var msg = {
      id: RBStorage.uid('msg'),
      role: role,
      text: String(text === null || text === undefined ? '' : text),
      time: clock(d),
      date: RBStorage.todayKey(d)
    };
    state.messages.push(msg);
    persist();
    renderMessages();
    scrollToEnd();
    return msg;
  }

  function handleClear() {
    if (!state.messages.length) return;
    if (!global.confirm('真係清空晒同 Rebecca 嘅對話？（Rebecca：刪就刪，唔好之後又問我記唔記得。）')) return;
    state.messages = [];
    persist();
    addMessage('assistant', Rebecca.chatHello());
    RBUI.toast('Rebecca：清空咗。由頭嚟過。');
  }

  /* ---------------- 畫面 ---------------- */
  function showTyping(on) {
    state.typing = on;
    renderMessages();
    scrollToEnd();
  }

  function renderMessages() {
    if (!el.log) return;
    el.log.innerHTML = '';
    state.messages.forEach(function (msg) {
      el.log.appendChild(buildMessage(msg));
    });
    if (state.typing) el.log.appendChild(buildTyping());
  }

  function buildMessage(msg) {
    var mine = msg.role === 'user';

    var row = document.createElement('div');
    row.className = 'msg' + (mine ? ' me' : '');
    if (msg.id) row.dataset.id = msg.id;

    if (!mine) {
      var av = document.createElement('div');
      av.className = 'msg-avatar';
      av.setAttribute('aria-hidden', 'true');
      av.textContent = 'R';
      row.appendChild(av);
    }

    var col = document.createElement('div');
    col.className = 'msg-col';

    var bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = msg.text || '';   /* textContent：AI 回覆唔會被當成 HTML */
    col.appendChild(bubble);

    if (msg.time) {
      var time = document.createElement('span');
      time.className = 'msg-time';
      time.textContent = msg.time;
      col.appendChild(time);
    }

    row.appendChild(col);
    return row;
  }

  function buildTyping() {
    var row = document.createElement('div');
    row.className = 'msg';
    row.innerHTML =
      '<div class="msg-avatar" aria-hidden="true">R</div>' +
      '<div class="msg-col"><div class="msg-bubble">' +
        '<span class="typing"><i></i><i></i><i></i></span>' +
      '</div></div>';
    return row;
  }

  function scrollToEnd() {
    if (!el.log) return;
    var go = function () { el.log.scrollTop = el.log.scrollHeight; };
    if (typeof global.requestAnimationFrame === 'function') global.requestAnimationFrame(go);
    else setTimeout(go, 0);
  }

  global.Chat = { init: init, refresh: refresh };

})(window);
