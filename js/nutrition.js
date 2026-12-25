/* ============================================================
   nutrition.js — 飲食記錄頁（全域：Nutrition）
   四大營養素：熱量 kcal / 蛋白質 protein / 脂肪 fat / 碳水 carbs
   - 有 API Key 就用 DeepSeek 分析；冇 Key／失敗就自動退回離線食物庫
   - 頂部四格數據卡＋四條進度條；數字全部可以點擊手動改
   ============================================================ */
(function (global) {
  'use strict';

  var MACROS = [
    { key: 'kcal', label: '熱量', unit: 'kcal' },
    { key: 'protein', label: '蛋白質', unit: 'g' },
    { key: 'fat', label: '脂肪', unit: 'g' },
    { key: 'carbs', label: '碳水', unit: 'g' }
  ];

  var els = {};
  var state = { dateKey: null, items: [], busy: false };
  var ready = false;

  function $(id) { return document.getElementById(id); }

  function today() { return global.RBStorage.todayKey(); }

  /* ---------------- 小工具 ---------------- */
  function toNum(v) {
    var n = parseInt(v, 10);
    if (!isFinite(n) || n < 0) return 0;
    return n;
  }

  function timeNow() {
    var d = new Date();
    var h = d.getHours();
    var m = d.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  function totals(items) {
    var t = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
    (items || []).forEach(function (it) {
      t.kcal += toNum(it.kcal);
      t.protein += toNum(it.protein);
      t.fat += toNum(it.fat);
      t.carbs += toNum(it.carbs);
    });
    return t;
  }

  /* 任何一日嘅合計（由 localStorage 讀，唔受現時顯示日期影響） */
  function totalsOf(dateKey) {
    var key = dateKey || today();
    var stored = global.RBStorage.getDiet(key);
    return totals(Array.isArray(stored) ? stored : []);
  }

  /* ---------------- 首次使用示範紀錄 ---------------- */
  function seedIfNeeded(key) {
    if (key !== today()) return null;
    var stored = global.RBStorage.getDiet(key);
    if (stored && stored.length) return stored;
    if (global.RBStorage.read('seeded', false)) return stored || [];

    var demo = [
      {
        id: global.RBStorage.uid('food'),
        name: '燕麥（1 碗）+ 希臘乳酪（150g）',
        kcal: 258, protein: 20, fat: 7, carbs: 33,
        tag: 'good',
        comment: '呢一餐揀得好。蛋白質夠，肌肉會記住。',
        time: '08:20', src: 'demo'
      },
      {
        id: global.RBStorage.uid('food'),
        name: '雞胸肉沙律',
        kcal: 420, protein: 46, fat: 12, carbs: 18,
        tag: 'good',
        comment: '食得聰明。多謝你聽我講。',
        time: '12:40', src: 'demo'
      }
    ];
    global.RBStorage.write('seeded', true);
    global.RBStorage.saveDiet(demo, key);
    return demo;
  }

  function load(key) {
    state.dateKey = key;
    var stored = global.RBStorage.getDiet(key);
    if (stored === null || (Array.isArray(stored) && !stored.length && key === today())) {
      var seeded = seedIfNeeded(key);
      if (seeded && seeded.length) stored = seeded;
    }
    state.items = Array.isArray(stored) ? stored : [];
    render();
  }

  function persist() {
    global.RBStorage.saveDiet(state.items, state.dateKey);
  }
  /* ---------------- 氣泡文字 ---------------- */
  function bubbleText(total, goals) {
    if (!state.items.length) return global.Rebecca.emptyDiet();
    if (total.kcal > goals.kcal) return global.Rebecca.over();

    var remainK = goals.kcal - total.kcal;
    var remainP = goals.protein - total.protein;
    var s = '今日 ' + total.kcal + ' / ' + goals.kcal + ' kcal';
    if (remainP > 0) {
      s += '，蛋白質 ' + total.protein + ' / ' + goals.protein + ' g（仲差 ' + remainP + ' g，記得補）';
    } else {
      s += '，蛋白質 ' + total.protein + ' / ' + goals.protein + ' g（夠喇）';
    }
    if (remainK > 0) s += '。仲可以食大約 ' + remainK + ' kcal。';
    else s += '。熱量用晒喇，食輕啲。';
    return s;
  }

  /* ---------------- 頂部四格 ---------------- */
  function renderStats(total, goals) {
    MACROS.forEach(function (m) {
      var doneEl = $(m.key + '-done');
      var goalEl = $(m.key + '-goal');
      var fillEl = $(m.key + '-fill');
      var statEl = doneEl ? doneEl.closest('.stat') : null;

      var goal = toNum(goals[m.key]) || 1;
      var done = total[m.key] || 0;

      if (doneEl) doneEl.textContent = String(done);
      if (goalEl) goalEl.textContent = String(goal);
      if (fillEl) {
        var pct = Math.min(100, Math.round(done / goal * 100));
        fillEl.style.width = pct + '%';
        if (done > goal) fillEl.classList.add('over');
        else fillEl.classList.remove('over');
      }
      if (statEl) {
        if (done > goal) statEl.classList.add('is-over');
        else statEl.classList.remove('is-over');
      }
    });
  }

  /* ---------------- 食物卡 ---------------- */
  function srcLabel(src) {
    if (src === 'ai') return 'AI 分析';
    if (src === 'offline') return '離線估算';
    if (src === 'demo') return '示範';
    return '手動';
  }

  function numBlock(item, field, unit) {
    var wrap = document.createElement('div');
    wrap.className = 'num-block ' + field;

    var num = document.createElement('span');
    num.className = 'num editable';
    num.setAttribute('data-edit', field);
    num.setAttribute('data-id', item.id);
    num.textContent = String(toNum(item[field]));
    wrap.appendChild(num);

    var u = document.createElement('span');
    u.className = 'num-unit';
    u.textContent = unit;
    wrap.appendChild(u);

    return wrap;
  }

  function buildCard(item) {
    var card = document.createElement('div');
    card.className = 'food-card' + (item.tag === 'junk' ? ' junk' : '');
    card.setAttribute('data-id', item.id);

    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'card-del';
    del.setAttribute('data-del', item.id);
    del.setAttribute('aria-label', '刪除');
    del.textContent = '🗑';
    card.appendChild(del);

    var head = document.createElement('div');
    head.className = 'food-head';
    card.appendChild(head);

    var name = document.createElement('div');
    name.className = 'food-name';
    name.textContent = item.name || '未命名食物';
    head.appendChild(name);

    var time = document.createElement('div');
    time.className = 'food-time';
    time.textContent = (item.time || '--:--') + ' · ' + srcLabel(item.src);
    head.appendChild(time);

    var numbers = document.createElement('div');
    numbers.className = 'food-numbers';
    numbers.appendChild(numBlock(item, 'kcal', 'kcal'));
    numbers.appendChild(numBlock(item, 'protein', 'g 蛋白'));
    numbers.appendChild(numBlock(item, 'fat', 'g 脂肪'));
    numbers.appendChild(numBlock(item, 'carbs', 'g 碳水'));
    card.appendChild(numbers);

    if (item.comment) {
      var comment = document.createElement('p');
      comment.className = 'food-comment';
      comment.textContent = item.comment;
      card.appendChild(comment);
    }

    return card;
  }

  function renderList() {
    if (!els.list) return;
    els.list.innerHTML = '';

    if (!state.items.length) {
      var empty = document.createElement('div');
      empty.className = 'empty-state';
      var t = document.createElement('div');
      t.className = 'empty-title';
      t.textContent = '未有紀錄';
      var sub = document.createElement('div');
      sub.className = 'empty-sub';
      sub.textContent = '講下你食咗咩，例如「雞胸肉 150g + 白飯一碗」。';
      empty.appendChild(t);
      empty.appendChild(sub);
      els.list.appendChild(empty);
      return;
    }

    state.items.forEach(function (item) {
      els.list.appendChild(buildCard(item));
    });
  }

  function render() {
    if (!ready) return;
    var goals = global.RBStorage.getGoals();
    var total = totals(state.items);

    renderStats(total, goals);
    renderList();

    if (els.count) {
      els.count.textContent = state.items.length ? (state.items.length + ' 項') : '0 項';
    }
    if (els.bubble) {
      els.bubble.textContent = bubbleText(total, goals);
      if (total.kcal > goals.kcal) els.bubble.classList.add('over');
      else els.bubble.classList.remove('over');
    }
    if (els.title) {
      var label = global.RBDate ? global.RBDate.relLabel(state.dateKey) : '';
      els.title.textContent = label ? (label + '嘅飲食紀錄') : '今日嘅飲食紀錄';
    }
  }
  /* ---------------- 加入／刪除紀錄 ---------------- */
  function setBusy(flag) {
    state.busy = !!flag;
    if (!els.send) return;
    els.send.disabled = state.busy;
    els.send.textContent = state.busy ? '分析中…' : '記錄';
  }

  function addItem(parsed, src) {
    var item = {
      id: global.RBStorage.uid('food'),
      name: parsed.name || '未命名食物',
      kcal: toNum(parsed.kcal),
      protein: toNum(parsed.protein),
      fat: toNum(parsed.fat),
      carbs: toNum(parsed.carbs),
      tag: parsed.tag || '',
      comment: parsed.comment || '',
      time: timeNow(),
      src: src || 'manual'
    };
    state.items.push(item);
    persist();
    render();
    if (els.input) els.input.value = '';
    if (item.comment) global.RBUI.toast(item.comment);
  }

  /* 對外：加入一項食物（對話頁霓虹卡片「加入今日飲食」用）
     parsed = { name, kcal, protein, fat, carbs, tag, comment }；src = 'ai' | 'offline' | 'manual'
     寫入 rebecca.diet.YYYY-MM-DD（預設今日）；如果畫面正顯示嗰日就即時重畫四項進度條 */
  function addFood(parsed, src, dateKey) {
    var p = parsed || {};
    var key = dateKey || today();
    var item = {
      id: global.RBStorage.uid('food'),
      name: p.name ? String(p.name).slice(0, 60) : '未命名食物',
      kcal: toNum(p.kcal),
      protein: toNum(p.protein),
      fat: toNum(p.fat),
      carbs: toNum(p.carbs),
      tag: p.tag || '',
      comment: p.comment || '',
      time: timeNow(),
      src: src || 'ai'
    };

    var stored = global.RBStorage.getDiet(key);
    var list = stored ? stored.slice() : [];
    list.push(item);
    if (!global.RBStorage.saveDiet(list, key)) return null;
    global.RBStorage.write('seeded', true);

    if (state.dateKey === key) {
      state.items = list;
      render();
    }
    return item;
  }

  function deleteItem(id) {
    var before = state.items.length;
    state.items = state.items.filter(function (it) { return it.id !== id; });
    if (state.items.length === before) return;
    persist();
    render();
    global.RBUI.toast('刪咗喇。想再記返就再講一次。');
  }

  /* 清空呢一日嘅全部紀錄（Rebecca 保留功能） */
  function clearDay() {
    if (!state.items.length) {
      global.RBUI.toast('呢日一張卡都冇，你想清咩？', 2800);
      return;
    }
    if (global.confirm && !global.confirm('清空呢一日嘅全部飲食紀錄？清咗就救唔返。')) return;
    state.items = [];
    persist();
    render();
    global.RBUI.toast('清空咗。重新記過，唔好又填返啲垃圾落去。', 3400);
  }

  function offlineFrom(text, note) {
    var res = global.Rebecca.analyze(text);
    if (res) {
      addItem(res, 'offline');
    } else {
      addItem({
        name: text.slice(0, 40),
        kcal: 0, protein: 0, fat: 0, carbs: 0,
        tag: '',
        comment: global.Rebecca.unknownFood()
      }, 'manual');
    }
    if (note) global.RBUI.toast(note);
  }

  function handleSubmit() {
    if (state.busy) return;
    var text = els.input ? String(els.input.value || '').trim() : '';
    if (!text) {
      if (els.input) els.input.focus();
      return;
    }

    setBusy(true);

    if (!global.RBAI.hasKey()) {
      offlineFrom(text, '未填 API Key，我用食物庫幫你估算。');
      setBusy(false);
      return;
    }

    global.RBAI.analyzeFood(text).then(function (parsed) {
      addItem(parsed, 'ai');
      setBusy(false);
    }, function (err) {
      var msg = (err && err.message) ? err.message : '未知錯誤';
      offlineFrom(text, 'AI 唔通（' + msg + '），我用食物庫幫你估算。');
      setBusy(false);
    });
  }

  /* ---------------- 點擊即改（共用） ---------------- */
  function inlineEdit(el, value, onCommit) {
    if (el.getAttribute('data-editing') === '1') return;
    el.setAttribute('data-editing', '1');

    var parent = el.parentNode;
    var input = document.createElement('input');
    input.type = 'number';
    input.className = 'inline-input';
    input.min = '0';
    input.step = '1';
    input.setAttribute('inputmode', 'numeric');
    input.value = String(value);

    var cancelled = false;
    var finished = false;

    function finish(commit) {
      if (finished) return;
      finished = true;
      var n = parseInt(input.value, 10);
      var ok = commit && !cancelled && isFinite(n) && n >= 0 && n !== Number(value);
      if (parent && input.parentNode === parent) parent.replaceChild(el, input);
      el.removeAttribute('data-editing');
      if (ok) onCommit(n);
    }

    input.addEventListener('blur', function () { finish(true); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
      else if (e.key === 'Escape') { cancelled = true; input.blur(); }
    });

    parent.replaceChild(input, el);
    input.focus();
    if (input.select) input.select();
  }

  function onListClick(e) {
    var t = e.target;
    var delBtn = t.closest ? t.closest('[data-del]') : null;
    if (delBtn) {
      deleteItem(delBtn.getAttribute('data-del'));
      return;
    }
    var numEl = t.closest ? t.closest('.num[data-edit]') : null;
    if (numEl) {
      var field = numEl.getAttribute('data-edit');
      var id = numEl.getAttribute('data-id');
      var item = null;
      for (var i = 0; i < state.items.length; i++) {
        if (state.items[i].id === id) { item = state.items[i]; break; }
      }
      if (!item) return;
      inlineEdit(numEl, item[field], function (val) {
        item[field] = val;
        persist();
        render();
      });
    }
  }

  function bindGoals() {
    var nodes = document.querySelectorAll('.goal[data-goal]');
    for (var i = 0; i < nodes.length; i++) {
      (function (node) {
        node.addEventListener('click', function () {
          var key = node.getAttribute('data-goal');
          var goals = global.RBStorage.getGoals();
          inlineEdit(node, goals[key], function (val) {
            var patch = {};
            patch[key] = val;
            global.RBStorage.saveGoals(patch);
            render();
            if (global.Settings && global.Settings.syncFromStorage) global.Settings.syncFromStorage();
            global.RBUI.toast(global.Rebecca.goalSaved());
          });
        });
      })(nodes[i]);
    }
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    els.list = $('diet-list');
    els.count = $('diet-count');
    els.input = $('meal-input');
    els.send = $('meal-send');
    els.bubble = $('diet-bubble');
    els.title = $('diet-title');

    ready = true;

    if (els.send) els.send.addEventListener('click', handleSubmit);
    if (els.input) {
      els.input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleSubmit();
        }
      });
    }
    if (els.list) els.list.addEventListener('click', onListClick);
    bindGoals();

    var clearBtn = $('clear-diet');
    if (clearBtn) clearBtn.addEventListener('click', clearDay);

    if (global.RBDate) {
      global.RBDate.register('nutrition', function (key) { load(key); });
      load(global.RBDate.current('nutrition'));
    } else {
      load(today());
    }
  }

  global.Nutrition = {
    init: init,
    load: load,
    setDate: function (key) { load(key); },
    refresh: function () { render(); },
    addFood: addFood,
    clearDay: clearDay,
    totalsOf: totalsOf,
    todayTotals: function () { return totalsOf(today()); },
    state: function () { return state; }
  };
})(window);
