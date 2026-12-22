/* ============================================================
   workout.js — 訓練日誌頁邏輯
   今日主題、動作卡片、每組紀錄（可改重量／次數／打剔）、休息倒數
   個人限制：力量訓練為主、避免衝擊性腿部動作、保護右膝內側
   ============================================================ */
(function (global) {
  'use strict';

  /* presets 格式：[重量 kg, 次數 reps] */
  var PLANS = {
    /* 星期一 / 四 */
    push: {
      title: '上肢推 · 胸 / 肩 / 三頭',
      tip: '熱身 5 分鐘先。手肘唔好鎖死，每組留 1–2 下餘力。',
      exercises: [
        { name: '啞鈴臥推', target: '胸 · 三頭', tip: '肩胛收實，手肘約 45 度，落慢上快。', presets: [[12, 10], [12, 10], [14, 8], [14, 8]] },
        { name: '上斜啞鈴推', target: '上胸', tip: '凳較 30 度，唔好聳肩。', presets: [[10, 10], [10, 10], [12, 8]] },
        { name: '坐姿肩推', target: '前肩', tip: '推起呼氣，落 2 秒，腰唔好過度後仰。', presets: [[10, 10], [10, 10], [12, 8]] },
        { name: '繩索三頭下壓', target: '三頭肌', tip: '手肘貼身，唔好借腰力搖。', presets: [[15, 12], [15, 12], [17.5, 10]] }
      ]
    },
    /* 星期二 / 五 */
    pull: {
      title: '上肢拉 · 背 / 二頭',
      tip: '先沉肩再拉。要感覺背肌收縮，唔好只係用手臂扯。',
      exercises: [
        { name: '滑輪下拉', target: '背闊肌', tip: '先沉肩再拉，身體微微後傾就夠。', presets: [[35, 10], [35, 10], [40, 8], [40, 8]] },
        { name: '單臂啞鈴划船', target: '背', tip: '背脊保持平直，腰唔好扭。', presets: [[14, 10], [14, 10], [16, 8]] },
        { name: '面拉 Face Pull', target: '後肩 · 上背', tip: '拉去額頭，手肘要高過手腕。', presets: [[12.5, 12], [12.5, 12], [15, 10]] },
        { name: '啞鈴二頭彎舉', target: '二頭肌', tip: '手肘唔好前後擺，慢慢落。', presets: [[8, 12], [8, 12], [10, 10]] }
      ]
    },
    /* 星期三 / 六（護膝版：冇跳躍、冇深蹲衝擊） */
    legs: {
      title: '下肢 + 核心 · 護膝版',
      tip: '右膝內側有舊患：唔做跳躍、唔做深蹲衝擊。角度淺、速度慢，痛就即刻停。',
      exercises: [
        { name: '臀橋 Glute Bridge', target: '臀 · 腿後', tip: '夾臀推起，膝頭唔好內扣。', presets: [[0, 12], [0, 12], [10, 12], [10, 12]] },
        { name: '啞鈴羅馬尼亞硬舉', target: '腿後 · 臀', tip: '髖向後推，膝微彎唔好過腳尖，背保持直。', presets: [[10, 10], [10, 10], [12, 10], [12, 10]] },
        { name: '坐姿腿彎舉', target: '腿後肌', tip: '慢放 2 秒。膝頭內側痛就即刻停。', presets: [[20, 12], [20, 12], [25, 10]] },
        { name: '靠牆靜蹲（淺角度）', target: '大腿 · 膝穩定', tip: '膝唔好過腳尖，痛就即刻起身。', presets: [[0, 30], [0, 30], [0, 30]] },
        { name: '死蟲 Dead Bug', target: '核心', tip: '腰貼地，動作要慢，唔好憋氣。', presets: [[0, 10], [0, 10], [0, 10]] }
      ]
    },
    /* 星期日 */
    rest: {
      title: '休息日 · 恢復',
      tip: '今日唔使舉鐵。行下、拉下筋、早啲瞓，肌肉先會長。',
      exercises: [
        { name: '貓牛式伸展', target: '脊椎活動度', tip: '慢慢吸呼，動作唔好急。', presets: [[0, 10], [0, 10]] },
        { name: '髖屈肌伸展', target: '髖前側', tip: '每邊 30 秒，唔好彈震。', presets: [[0, 30], [0, 30]] },
        { name: '泡沫軸放鬆大腿外側', target: '大腿外側', tip: '痛位停留 20 秒就夠。', presets: [[0, 20]] }
      ]
    }
  };

  /* index = new Date().getDay()（0 = 星期日） */
  var WEEK_PLAN = ['rest', 'push', 'pull', 'legs', 'push', 'pull', 'legs'];
  var WEEK_NAME = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

  var state = { plan: null, dateKey: '' };
  var el = {};
  var bound = false;
  var dateHooked = false;
  var timer = { endAt: 0, duration: 0, handle: null };
  var lastRest = 90;

  /* ---------------- 對外：初始化 ---------------- */
  function init() {
    el.day = document.getElementById('theme-day');
    el.title = document.getElementById('theme-title');
    el.tip = document.getElementById('theme-tip');
    el.progress = document.getElementById('workout-progress');
    el.fill = document.getElementById('workout-fill');
    el.list = document.getElementById('exercise-list');
    el.body = document.getElementById('workout-body');
    el.listTitle = document.getElementById('workout-list-title');
    el.customTag = document.getElementById('custom-tag');
    el.switchBtn = document.getElementById('menu-switch');
    el.menuModal = document.getElementById('menu-modal');
    el.menuClose = document.getElementById('menu-close');
    el.menuList = document.getElementById('menu-list');
    el.menuSub = document.getElementById('menu-sub');
    el.timerBar = document.getElementById('timer-bar');
    el.timerLabel = document.getElementById('timer-label');
    el.timerDisplay = document.getElementById('timer-display');
    el.timerStop = document.getElementById('timer-stop');

    loadPlan(true);

    if (!bound) {
      bound = true;
      bindEvents();
    }
    hookDate();
    render();
    restoreTimer();
  }

  function refresh() {
    loadPlan(true);
    render();
  }

  /* 日期一轉（datebar.js 通知）就重新讀嗰日嘅訓練紀錄 */
  function hookDate() {
    if (dateHooked || typeof RBDate !== 'object') return;
    dateHooked = true;
    RBDate.onChange(function () { onDateChange(); });
  }

  function onDateChange() {
    loadPlan(true);
    render();
    if (el.body) el.body.scrollTop = 0;
  }

  /* ---------------- 資料 ---------------- */
  function loadPlan(allowSeed) {
    state.dateKey = RBDate.key();
    var saved = RBStorage.getWorkout(state.dateKey);
    if (saved && Array.isArray(saved.exercises)) {
      state.plan = saved;
      return;
    }
    if (!allowSeed) return;

    var date = RBDate.parse(state.dateKey);
    state.plan = buildPlan(WEEK_PLAN[date.getDay()], date);

    /* 只有「今日」第一次開先自動寫入；睇返舊日子／未來日子，等你有改動才存 */
    if (RBDate.isToday()) persist();
  }

  function persist() {
    if (state.plan) RBStorage.saveWorkout(state.plan, state.dateKey || RBDate.key());
  }

  function buildPlan(planKey, date) {
    var def = PLANS[planKey] || PLANS.push;
    var d = date || new Date();
    return {
      date: RBStorage.todayKey(d),
      planKey: planKey,
      dayLabel: WEEK_NAME[d.getDay()],
      title: def.title,
      tip: def.tip,
      exercises: def.exercises.map(function (ex) {
        return {
          id: RBStorage.uid('ex'),
          name: ex.name,
          target: ex.target,
          tip: ex.tip,
          sets: ex.presets.map(function (p) {
            return { id: RBStorage.uid('set'), kg: p[0], reps: p[1], done: false };
          })
        };
      })
    };
  }

  function findExercise(id) {
    if (!state.plan) return null;
    for (var i = 0; i < state.plan.exercises.length; i++) {
      if (state.plan.exercises[i].id === id) return state.plan.exercises[i];
    }
    return null;
  }

  function findSet(exId, setId) {
    var ex = findExercise(exId);
    if (!ex) return null;
    for (var i = 0; i < ex.sets.length; i++) {
      if (ex.sets[i].id === setId) return ex.sets[i];
    }
    return null;
  }

  /* ---------------- 事件綁定（只綁一次） ---------------- */
  function bindEvents() {
    /* 打剔 / 取消剔（事件委託，重畫都唔會失效） */
    el.list.addEventListener('change', function (e) {
      if (!e.target.matches('input.set-tick')) return;
      var row = e.target.closest('.set-row');
      if (!row) return;

      var set = findSet(row.dataset.ex, row.dataset.set);
      if (!set) return;

      set.done = e.target.checked;
      persist();
      row.classList.toggle('done', set.done);
      renderProgress();

      if (set.done) {
        if (isAllDone()) {
          stopTimer(true);
          RBUI.toast('Rebecca：' + Rebecca.allDone(), 4500);
        } else {
          startRest(lastRest);
        }
      }
    });

    /* 加一組 / 刪一組 */
    el.list.addEventListener('click', function (e) {
      var addBtn = e.target.closest('.add-set');
      if (addBtn) { addSet(addBtn.dataset.ex); return; }

      var delBtn = e.target.closest('.set-del');
      if (delBtn) {
        var delRow = delBtn.closest('.set-row');
        if (delRow) removeSet(delRow.dataset.ex, delRow.dataset.set);
      }
    });

    /* 休息倒數快捷掣 60s / 90s / 120s */
    var chips = document.querySelectorAll('#timer-bar [data-rest]');
    Array.prototype.forEach.call(chips, function (chip) {
      chip.addEventListener('click', function () {
        startRest(parseInt(chip.dataset.rest, 10));
      });
    });

    el.timerStop.addEventListener('click', function () { stopTimer(true); });

    /* 切換菜單 / 跳過今日 */
    if (el.switchBtn) el.switchBtn.addEventListener('click', openMenuPicker);
    if (el.menuClose) el.menuClose.addEventListener('click', closeMenuPicker);
    if (el.menuModal) {
      el.menuModal.addEventListener('click', function (e) {
        if (e.target === el.menuModal) closeMenuPicker();
      });
    }
    if (el.menuList) {
      el.menuList.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('.menu-pick') : null;
        if (btn && btn.dataset.plan) applyMenu(btn.dataset.plan);
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && el.menuModal && !el.menuModal.hidden) closeMenuPicker();
    });
  }

  /* ---------------- 切換菜單 / 跳過今日 ---------------- */
  /* 呢日嘅紀錄有冇改動過（打過剔、改過重量／次數、加減過組） */
  function hasProgress() {
    var p = state.plan;
    if (!p || !p.exercises) return false;
    var def = PLANS[p.planKey] || PLANS.push;

    for (var i = 0; i < p.exercises.length; i++) {
      var ex = p.exercises[i];
      var ref = def.exercises[i];
      if (!ref) return true;
      if (ex.sets.length !== ref.presets.length) return true;
      for (var j = 0; j < ex.sets.length; j++) {
        var s = ex.sets[j];
        var pre = ref.presets[j];
        if (s.done) return true;
        if (Number(s.kg) !== Number(pre[0]) || Number(s.reps) !== Number(pre[1])) return true;
      }
    }
    return false;
  }

  /* planKey: 'push' | 'pull' | 'legs' | 'rest' | 'skip' */
  function applyMenu(planKey) {
    var date = RBDate.parse(state.dateKey);
    var key = planKey === 'skip' ? 'rest' : planKey;
    if (!PLANS[key]) return;

    if (hasProgress() && !global.confirm('呢日已經有改動過嘅紀錄，換菜單會蓋走。真係換？（Rebecca：講得出就要認。）')) {
      return;
    }

    var base = WEEK_PLAN[date.getDay()];
    state.plan = buildPlan(key, date);
    state.plan.baseKey = base;
    state.plan.custom = key !== base;
    state.plan.skipped = planKey === 'skip';

    persist();
    render();
    closeMenuPicker();
    RBUI.toast('Rebecca：' + (planKey === 'skip' ? Rebecca.menuSkip() : Rebecca.menuSwitch()), 3800);
  }

  function renderMenuPicker() {
    if (!el.menuList) return;

    var esc = RBUI.escapeHtml;
    var dowNow = RBDate.dayOfWeek(state.dateKey);
    var currentKey = state.plan ? state.plan.planKey : '';
    var skipped = !!(state.plan && state.plan.skipped);

    if (el.menuSub) {
      el.menuSub.textContent = '而家改緊 ' + RBDate.dateLabel(state.dateKey) + ' · ' +
        RBDate.weekdayName(state.dateKey) + '。揀錯都唔怕，隨時再撳返。';
    }

    var html = '<button class="menu-pick' + (skipped ? ' active' : '') + '" type="button" data-plan="skip">' +
      '<span class="mp-day">⏭</span>' +
      '<span class="mp-body">' +
        '<span class="mp-title">跳過今日（當休息日）</span>' +
        '<span class="mp-sub">' + esc(PLANS.rest.title) + ' · 唔使舉鐵</span>' +
      '</span>' +
      (skipped ? '<span class="mp-badge now">現在</span>' : '') +
    '</button>';

    var order = [1, 2, 3, 4, 5, 6, 0];   /* 星期一 … 星期日 */
    order.forEach(function (dow) {
      var key = WEEK_PLAN[dow];
      var def = PLANS[key];
      var isNow = dow === dowNow && key === currentKey && !skipped;
      var badge = isNow
        ? '<span class="mp-badge now">現在</span>'
        : (dow === dowNow ? '<span class="mp-badge">原定</span>' : '');
      var names = def.exercises.slice(0, 3).map(function (ex) { return ex.name; }).join('、');

      html += '<button class="menu-pick' + (isNow ? ' active' : '') + '" type="button" data-plan="' + key + '">' +
        '<span class="mp-day">' + WEEK_NAME[dow] + '</span>' +
        '<span class="mp-body">' +
          '<span class="mp-title">' + esc(def.title) + '</span>' +
          '<span class="mp-sub">' + esc(names) + (def.exercises.length > 3 ? '…' : '') + '</span>' +
        '</span>' +
        badge +
      '</button>';
    });

    el.menuList.innerHTML = html;
  }

  function openMenuPicker() {
    renderMenuPicker();
    if (!el.menuModal) return;
    el.menuModal.hidden = false;
    void el.menuModal.offsetWidth;
    el.menuModal.classList.add('show');
  }

  function closeMenuPicker() {
    if (!el.menuModal) return;
    el.menuModal.classList.remove('show');
    el.menuModal.hidden = true;
  }

  /* ---------------- 組數操作 ---------------- */
  function addSet(exId) {
    var ex = findExercise(exId);
    if (!ex) return;
    var last = ex.sets[ex.sets.length - 1];
    ex.sets.push({
      id: RBStorage.uid('set'),
      kg: last ? last.kg : 0,
      reps: last ? last.reps : 10,
      done: false
    });
    persist();
    renderList();
    renderProgress();
  }

  function removeSet(exId, setId) {
    var ex = findExercise(exId);
    if (!ex) return;
    if (ex.sets.length <= 1) {
      RBUI.toast('Rebecca：最後一組都想刪？留返啦。');
      return;
    }
    ex.sets = ex.sets.filter(function (s) { return s.id !== setId; });
    persist();
    renderList();
    renderProgress();
  }

  function computeStats() {
    var total = 0, done = 0;
    if (!state.plan) return { total: 0, done: 0 };
    state.plan.exercises.forEach(function (ex) {
      ex.sets.forEach(function (s) {
        total++;
        if (s.done) done++;
      });
    });
    return { total: total, done: done };
  }

  function isAllDone() {
    var s = computeStats();
    return s.total > 0 && s.done === s.total;
  }

  /* ---------------- 畫面 ---------------- */
  function render() {
    var plan = state.plan;
    if (!plan) return;

    el.day.textContent = plan.dayLabel || RBDate.weekdayName(state.dateKey);
    el.title.textContent = plan.title;
    el.tip.textContent = plan.tip || '';

    /* 自訂菜單標籤：話你知原定係邊套，方便你隨時改返 */
    if (el.customTag) {
      if (plan.custom) {
        var base = PLANS[plan.baseKey || WEEK_PLAN[RBDate.dayOfWeek(state.dateKey)]];
        el.customTag.hidden = false;
        el.customTag.textContent = '🔧 已自訂菜單' + (base ? '（原定：' + base.title + '）' : '');
      } else {
        el.customTag.hidden = true;
        el.customTag.textContent = '';
      }
    }

    if (el.listTitle) {
      el.listTitle.textContent = RBDate.isToday() ? '今日動作' : RBDate.dateLabel(state.dateKey) + ' 動作';
    }

    renderList();
    renderProgress();
  }

  function renderProgress() {
    var s = computeStats();
    el.progress.textContent = '已完成 ' + s.done + ' / ' + s.total + ' 組';
    var pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
    el.fill.style.width = pct + '%';
  }

  function fmtNum(n) {
    n = Number(n) || 0;
    return String(Math.round(n * 10) / 10);
  }

  function renderList() {
    var esc = RBUI.escapeHtml;
    el.list.innerHTML = '';

    if (!state.plan.exercises.length) {
      var empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML =
        '<p class="empty-title">' + (RBDate.isToday() ? '今日冇動作' : '呢日冇動作') + '</p>' +
        '<p class="empty-sub">' + esc(Rebecca.restDay()) + '</p>';
      el.list.appendChild(empty);
      return;
    }

    state.plan.exercises.forEach(function (ex) {
      var card = document.createElement('article');
      card.className = 'exercise-card';
      card.dataset.ex = ex.id;

      var setsHtml = ex.sets.map(function (set, i) {
        return '<div class="set-row' + (set.done ? ' done' : '') + '" data-ex="' + ex.id + '" data-set="' + set.id + '">' +
            '<span class="set-no">' + (i + 1) + '</span>' +
            '<span class="set-field"><span class="set-num" data-field="kg">' + fmtNum(set.kg) + '</span><span class="unit">kg</span></span>' +
            '<span class="set-field"><span class="set-num" data-field="reps">' + fmtNum(set.reps) + '</span><span class="unit">下</span></span>' +
            '<label class="set-check"><input class="set-tick" type="checkbox"' + (set.done ? ' checked' : '') + ' /><span class="tick">✓</span></label>' +
            '<button class="set-del" type="button" aria-label="刪除這組">✕</button>' +
          '</div>';
      }).join('');

      card.innerHTML =
        '<h3 class="ex-name">' + esc(ex.name) + '</h3>' +
        '<p class="ex-target">' + esc(ex.target || '') + '</p>' +
        (ex.tip ? '<p class="ex-tip">⚠︎ ' + esc(ex.tip) + '</p>' : '') +
        '<div class="set-list">' + setsHtml + '</div>' +
        '<button class="add-set" type="button" data-ex="' + ex.id + '">＋ 加一組</button>';

      el.list.appendChild(card);
      bindSetFields(card, ex);
    });
  }

  /* 重量 / 次數點擊即改 */
  function bindSetFields(card, ex) {
    Array.prototype.forEach.call(card.querySelectorAll('.set-row'), function (row) {
      var set = findSet(ex.id, row.dataset.set);
      if (!set) return;

      ['kg', 'reps'].forEach(function (field) {
        var node = row.querySelector('[data-field="' + field + '"]');
        RBUI.makeEditable(node, {
          type: 'number',
          onCommit: function (raw) {
            set[field] = Math.max(0, RBUI.parseNumber(raw));
            persist();
            node.textContent = fmtNum(set[field]);
            renderProgress();
          }
        });
      });
    });
  }

  /* ---------------- 組間休息倒數計時器 ----------------
     用「結束時間戳」計時，所以切去飲食頁／重新整理都唔會走位    */
  function startRest(seconds) {
    var sec = parseInt(seconds, 10) || 90;
    lastRest = sec;
    timer.duration = sec;
    timer.endAt = Date.now() + sec * 1000;
    RBStorage.write('restTimer', { endAt: timer.endAt, duration: sec });
    beginTicking();
    RBUI.toast('Rebecca：' + Rebecca.restStart(), 2600);
  }

  function beginTicking() {
    el.timerBar.classList.add('running');
    el.timerStop.hidden = false;
    el.timerLabel.textContent = '休息中';
    tick();
    if (timer.handle) clearInterval(timer.handle);
    timer.handle = setInterval(tick, 250);
  }

  function tick() {
    var remainMs = timer.endAt - Date.now();
    if (remainMs <= 0) {
      finishRest();
      return;
    }
    el.timerDisplay.textContent = RBUI.formatClock(Math.ceil(remainMs / 1000));
  }

  function finishRest() {
    stopTimer(true);
    RBUI.beep();
    RBUI.vibrate([200, 80, 200]);
    RBUI.toast('Rebecca：' + Rebecca.restDone(), 4200);
  }

  function stopTimer(clearStore) {
    if (timer.handle) {
      clearInterval(timer.handle);
      timer.handle = null;
    }
    timer.endAt = 0;
    el.timerBar.classList.remove('running');
    el.timerStop.hidden = true;
    el.timerLabel.textContent = '組間休息';
    el.timerDisplay.textContent = '--:--';
    if (clearStore) RBStorage.remove('restTimer');
  }

  /* 重新整理 / 再開 App 時，如果倒數未完，繼續倒 */
  function restoreTimer() {
    var saved = RBStorage.read('restTimer', null);
    if (!saved || !saved.endAt) return;
    if (saved.endAt <= Date.now()) {
      RBStorage.remove('restTimer');
      return;
    }
    timer.endAt = saved.endAt;
    timer.duration = saved.duration || 90;
    lastRest = timer.duration;
    beginTicking();
  }

  /* ---------------- 對外：訓練摘要（畀對話頁做 context，唔會改任何資料） ---------------- */
  function summaryFor(dateKey) {
    var key = dateKey || RBDate.key();
    var plan = (key === state.dateKey) ? state.plan : RBStorage.getWorkout(key);
    if (!plan || !Array.isArray(plan.exercises)) return null;

    var total = 0, done = 0;
    plan.exercises.forEach(function (ex) {
      var sets = ex && Array.isArray(ex.sets) ? ex.sets : [];
      sets.forEach(function (s) {
        total++;
        if (s && s.done) done++;
      });
    });

    return {
      date: key,
      planKey: plan.planKey || '',
      title: plan.title || '',
      tip: plan.tip || '',
      done: done,
      total: total
    };
  }

  function todaySummary() {
    return summaryFor(RBDate.today());
  }

  global.Workout = {
    init: init,
    refresh: refresh,
    summaryFor: summaryFor,
    todaySummary: todaySummary
  };


})(window);
