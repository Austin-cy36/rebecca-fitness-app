/* ============================================================
   nutrition.js — 飲食監控頁邏輯
   進度條計算、卡片新增／修改／刪除、對話輸入框
   ============================================================ */
(function (global) {
  'use strict';

  var state = { items: [], goals: null, bubbleText: '', overText: '', over: false, angry: false };
  var el = {};
  var bound = false;
  var busy = false;   /* 等 AI 回覆期間鎖住送出掣，避免重複新增 */
  var dateHooked = false;

  /* ---------------- 對外：初始化 ---------------- */
  function init() {
    el.list = document.getElementById('diet-list');
    el.body = document.getElementById('diet-body');
    el.count = document.getElementById('diet-count');
    el.title = document.getElementById('diet-title');
    el.bubble = document.getElementById('rebecca-diet-line');
    el.kcalDone = document.getElementById('kcal-done');
    el.proteinDone = document.getElementById('protein-done');
    el.kcalGoal = document.getElementById('kcal-goal');
    el.proteinGoal = document.getElementById('protein-goal');
    el.kcalFill = document.getElementById('kcal-fill');
    el.proteinFill = document.getElementById('protein-fill');
    el.form = document.getElementById('diet-form');
    el.input = document.getElementById('diet-input');
    el.send = document.getElementById('diet-send');
    el.clear = document.getElementById('clear-diet');

    state.goals = RBStorage.getGoals();
    state.bubbleText = Rebecca.greeting();
    state.overText = Rebecca.over();
    load(true);

    if (!bound) {
      bound = true;
      bindEvents();
    }
    hookDate();
    render();
  }

  function refresh() {
    state.goals = RBStorage.getGoals();
    load(true);
    render();
  }

  /* 日期一轉（datebar.js 通知）就重新讀嗰日嘅紀錄 */
  function hookDate() {
    if (dateHooked || typeof RBDate !== 'object') return;
    dateHooked = true;
    RBDate.onChange(function () { onDateChange(); });
  }

  function onDateChange() {
    state.bubbleText = neutralLine();
    state.overText = Rebecca.over();
    state.over = false;
    state.angry = false;
    load(false);
    render();
    if (el.body) el.body.scrollTop = 0;
  }

  /* 未超標／冇特別情況時嘅中性對白：睇過去嘅日子講「翻舊帳」，未來就當計劃 */
  function neutralLine() {
    return RBDate.key() < RBDate.today() ? Rebecca.pastDay() : Rebecca.greeting();
  }

  /* ---------------- 資料 ---------------- */
  function load(allowSeed) {
    var saved = RBStorage.getDiet(RBDate.key());
    /* 示範資料只會喺「今日」第一次開先自動播 */
    if (saved === null && allowSeed && RBDate.isToday()) {
      state.items = demoItems();
      persist();
    } else {
      state.items = saved || [];
    }
  }

  function persist() {
    RBStorage.saveDiet(state.items, RBDate.key());
  }

  /* 第一次開 App 嘅示範資料（等你即刻見到效果，可以按「清空今日」刪走） */
  function demoItems() {
    return [
      { id: RBStorage.uid('food'), name: '燕麥 + 乳清蛋白', kcal: 380, protein: 32, time: '08:10', source: 'offline',
        comment: '早餐肯食蛋白質，算你有救。' },
      { id: RBStorage.uid('food'), name: '雞胸肉沙律', kcal: 420, protein: 46, time: '12:40', source: 'offline',
        comment: '正經嘢。呢種先叫燃料，唔係垃圾。' },
      { id: RBStorage.uid('food'), name: '珍珠奶茶', kcal: 520, protein: 4, time: '15:30', source: 'offline',
        comment: Rebecca.commentFor('junk') }
    ];
  }

  function totals() {
    var kcal = 0, protein = 0;
    state.items.forEach(function (item) {
      kcal += Number(item.kcal) || 0;
      protein += Number(item.protein) || 0;
    });
    return { kcal: Math.round(kcal), protein: Math.round(protein) };
  }

  function clock(d) {
    var h = d.getHours(), m = d.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  /* ---------------- 事件綁定（只綁一次） ---------------- */
  function bindEvents() {
    el.form.addEventListener('submit', handleSubmit);
    el.clear.addEventListener('click', handleClear);

    RBUI.makeEditable(el.kcalGoal, {
      type: 'number',
      onCommit: function (raw) { saveGoal('kcal', raw); }
    });
    RBUI.makeEditable(el.proteinGoal, {
      type: 'number',
      onCommit: function (raw) { saveGoal('protein', raw); }
    });
  }

  function saveGoal(field, raw) {
    var value = Math.round(RBUI.parseNumber(raw));
    if (value <= 0) {
      el.kcalGoal.textContent = state.goals.kcal;
      el.proteinGoal.textContent = state.goals.protein;
      renderStats();
      return;
    }
    state.goals[field] = value;
    RBStorage.saveGoals(state.goals);
    render();
  }

  /* 送出期間鎖住輸入框同送出掣 */
  function setBusy(on) {
    busy = on;
    if (el.send) {
      el.send.disabled = on;
      el.send.textContent = on ? '…' : '送出';
    }
    el.input.disabled = on;
  }

  /* 砌一張新卡：有 AI 結果就用 AI，否則用離線食物庫 */
  function buildItem(text, ai, triedAI) {
    var item = {
      id: RBStorage.uid('food'),
      time: clock(new Date()),
      source: ai ? 'ai' : 'offline'
    };

    if (ai) {
      item.name = ai.name;
      item.kcal = ai.kcal;
      item.protein = ai.protein;
      item.comment = ai.comment;
      return item;
    }

    var off = Rebecca.analyze(text);
    if (off) {
      item.name = off.name;
      item.kcal = off.kcal;
      item.protein = off.protein;
      item.comment = off.comment;
      return item;
    }

    /* AI 同離線都認唔到：照開卡，叫你手動改數字 */
    item.name = text;
    item.kcal = 0;
    item.protein = 0;
    item.comment = triedAI && RBAI.lastError()
      ? 'AI 唔通，我手上個食物庫都唔識呢樣。你自己改數字啦。'
      : Rebecca.unknownFood();
    return item;
  }

  function finishSubmit(item, fallbackReason, targetKey) {
    var key = targetKey || RBDate.key();
    var here = key === RBDate.key();

    if (here) {
      state.items.push(item);
      persist();
      state.bubbleText = item.comment;
      render();
    } else {
      /* 你已經轉咗去第二日：照樣寫入你當初打字嗰日，唔會擾亂而家睇緊嘅畫面 */
      var list = RBStorage.getDiet(key) || [];
      list.push(item);
      RBStorage.saveDiet(list, key);
    }

    el.input.value = '';
    el.input.blur();

    RBUI.toast(
      fallbackReason
        ? 'Rebecca：' + item.comment + '（AI 唔通：' + fallbackReason + '，用咗離線估算）'
        : 'Rebecca：' + item.comment,
      fallbackReason ? 5200 : 2800
    );
    /* 新卡排最頂，所以捲返頂等用戶即刻見到 */
    if (here) el.body.scrollTop = 0;
  }

  /* 流程：有 Key 先問 DeepSeek → 失敗／冇 Key 自動退回離線分析 */
  function handleSubmit(e) {
    e.preventDefault();
    if (busy) return;

    var text = el.input.value.trim();
    if (!text) return;

    /* 記住你打字嗰刻睇緊邊一日，AI 回覆前你轉咗日期都唔會插錯 */
    var targetKey = RBDate.key();
    var useAI = typeof RBAI === 'object' && RBAI.hasKey();

    if (!useAI) {
      finishSubmit(buildItem(text, null, false), '', targetKey);
      return;
    }

    setBusy(true);
    el.bubble.textContent = 'Rebecca：等我計下數，唔好催。';

    RBAI.analyzeFood(text).then(function (ai) {
      setBusy(false);
      var reason = ai ? '' : (RBAI.lastError() || '未知原因');
      finishSubmit(buildItem(text, ai, true), reason, targetKey);
    }, function () {
      /* 理論上唔會行到（api.js 內部已 catch），但都包底 */
      setBusy(false);
      finishSubmit(buildItem(text, null, true), 'AI 呼叫出錯', targetKey);
    });
  }

  function handleClear() {
    if (!state.items.length) return;
    var label = RBDate.isToday() ? '今日' : RBDate.dateLabel();
    if (!global.confirm('真係清空' + label + '所有飲食紀錄？（Rebecca：清得咁爽，唔好後悔。）')) return;
    state.items = [];
    persist();
    state.bubbleText = Rebecca.emptyDiet();
    state.over = false;
    render();
  }

  function removeItem(id) {
    state.items = state.items.filter(function (item) { return item.id !== id; });
    persist();
    render();
    RBUI.toast('Rebecca：刪走咗。下次食之前諗清楚。');
  }

  /* ---------------- 畫面 ---------------- */
  /* 標題／清空掣／輸入框提示跟住日期變 */
  function syncDateUi() {
    var today = RBDate.isToday();
    if (el.title) el.title.textContent = today ? '今日飲食紀錄' : RBDate.dateLabel() + ' 飲食紀錄';
    if (el.clear) el.clear.textContent = today ? '清空今日' : '清空呢日';
    if (el.input) {
      el.input.placeholder = today
        ? '講下食咗乜，例如：雞胸肉沙律'
        : '補記 ' + RBDate.dateLabel() + ' 食咗乜…';
    }
  }

  function render() {
    syncDateUi();

    /* 熱量超標 → Rebecca 即刻開火；返落目標以內 → 換返正常語氣 */
    var t = totals();
    var over = !!(state.goals.kcal && t.kcal > state.goals.kcal);

    if (over && state.bubbleText !== state.overText) state.bubbleText = state.overText;
    else if (!over && state.over) state.bubbleText = neutralLine();

    state.over = over;
    state.angry = over;

    renderStats();
    renderBubble();
    renderCards();
    el.count.textContent = state.items.length + ' 項';
  }

  function renderBubble() {
    el.bubble.textContent = state.bubbleText || Rebecca.greeting();
    el.bubble.classList.toggle('angry', !!state.angry);
  }

  function renderStats() {
    var t = totals();
    var goals = state.goals;

    el.kcalDone.textContent = t.kcal;
    el.proteinDone.textContent = t.protein;
    el.kcalGoal.textContent = goals.kcal;
    el.proteinGoal.textContent = goals.protein;

    setBar(el.kcalFill, goals.kcal ? t.kcal / goals.kcal : 0);
    setBar(el.proteinFill, goals.protein ? t.protein / goals.protein : 0);
  }

  function setBar(node, ratio) {
    var pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
    node.style.width = pct + '%';
    node.classList.toggle('over', ratio > 1);
  }

  function renderCards() {
    el.list.innerHTML = '';

    if (!state.items.length) {
      var empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML =
        '<p class="empty-title">' + (RBDate.isToday() ? '今日乜都未食？' : '呢日冇飲食紀錄') + '</p>' +
        '<p class="empty-sub">' + RBUI.escapeHtml(Rebecca.emptyDiet()) + '</p>';
      el.list.appendChild(empty);
      return;
    }

    /* 最新嗰張放最上面，方便即刻睇到 */
    state.items.slice().reverse().forEach(function (item) {
      el.list.appendChild(buildCard(item));
    });
  }

  function buildCard(item) {
    var esc = RBUI.escapeHtml;
    var card = document.createElement('article');
    card.className = 'food-card';
    card.dataset.id = item.id;

    card.innerHTML =
      '<button class="card-del" type="button" aria-label="刪除這項紀錄">🗑</button>' +
      '<div class="food-head">' +
        '<span class="food-name" data-field="name">' + esc(item.name) + '</span>' +
        '<span class="food-time">' + esc(item.time || '') + '</span>' +
        '<span class="food-src' + (item.source === 'ai' ? ' ai' : '') + '">' +
          (item.source === 'ai' ? '🤖 AI' : '📴 離線') +
        '</span>' +
      '</div>' +
      '<div class="food-numbers">' +
        '<div class="num-block">' +
          '<span class="num" data-field="kcal">' + (Number(item.kcal) || 0) + '</span>' +
          '<span class="unit">kcal</span>' +
        '</div>' +
        '<div class="num-block pink">' +
          '<span class="num" data-field="protein">' + (Number(item.protein) || 0) + '</span>' +
          '<span class="unit">g 蛋白質</span>' +
        '</div>' +
      '</div>' +
      (item.comment ? '<p class="food-comment">Rebecca：' + esc(item.comment) + '</p>' : '');

    card.querySelector('.card-del').addEventListener('click', function () {
      removeItem(item.id);
    });

    bindField(card, item, 'name');
    bindField(card, item, 'kcal');
    bindField(card, item, 'protein');

    return card;
  }

  function bindField(card, item, field) {
    var node = card.querySelector('[data-field="' + field + '"]');
    RBUI.makeEditable(node, {
      type: field === 'name' ? 'text' : 'number',
      onCommit: function (raw) {
        if (field === 'name') {
          var name = String(raw).trim();
          if (name) item.name = name;
        } else {
          item[field] = Math.max(0, Math.round(RBUI.parseNumber(raw)));
        }
        persist();
        render();    /* 改完即刻重算頂部兩條進度條 */
      }
    });
  }

  global.Nutrition = { init: init, refresh: refresh };

})(window);
