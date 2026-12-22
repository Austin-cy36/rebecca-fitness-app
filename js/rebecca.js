/* ============================================================
   rebecca.js — Rebecca 角色：語錄庫 + 離線食物分析
   tag：good（有蛋白質）/ junk（垃圾食物）/ carbs（碳水為主）
   ============================================================ */
(function (global) {
  'use strict';

  /* ---------------- 離線食物庫（約 35 種） ----------------
     keys：用嚟比對你打嘅字（中英都得，全部細楷）
     kcal / protein：以「一份」估算                                      */
  var FOODS = [
    /* ---- 蛋白質類 ---- */
    { name: '雞胸肉 (150g)', kcal: 248, protein: 46, tag: 'good', keys: ['雞胸', '雞胸肉', 'chicken breast', 'chicken'] },
    { name: '雞胸肉沙律', kcal: 420, protein: 46, tag: 'good', keys: ['雞胸肉沙律', '雞胸沙律', '雞肉沙律', 'chicken salad'] },
    { name: '雞蛋 (2 隻)', kcal: 156, protein: 13, tag: 'good', keys: ['雞蛋', '烚蛋', '炒蛋', '兩隻蛋', 'egg', 'eggs'] },
    { name: '三文魚 (150g)', kcal: 312, protein: 34, tag: 'good', keys: ['三文魚', '鮭魚', 'salmon'] },
    { name: '牛肉 (150g)', kcal: 330, protein: 39, tag: 'good', keys: ['牛肉', '牛扒', 'steak', 'beef'] },
    { name: '蝦 (150g)', kcal: 150, protein: 30, tag: 'good', keys: ['蝦', 'shrimp', 'prawn'] },
    { name: '豆腐 (200g)', kcal: 152, protein: 16, tag: 'good', keys: ['豆腐', 'tofu'] },
    { name: '希臘乳酪 (150g)', kcal: 108, protein: 15, tag: 'good', keys: ['希臘乳酪', '乳酪', 'greek yogurt', 'yogurt'] },
    { name: '乳清蛋白 (1 匙)', kcal: 120, protein: 24, tag: 'good', keys: ['蛋白粉', '乳清', 'whey', 'protein shake'] },
    { name: '吞拿魚罐頭 (1 罐)', kcal: 130, protein: 28, tag: 'good', keys: ['吞拿魚', '鮪魚', 'tuna'] },
    { name: '火雞胸 (120g)', kcal: 150, protein: 32, tag: 'good', keys: ['火雞', 'turkey'] },

    /* ---- 碳水 / 主食 ---- */
    { name: '白飯 (1 碗)', kcal: 205, protein: 4, tag: 'carbs', keys: ['白飯', '一碗飯', '白米飯', 'rice'] },
    { name: '燕麥 / 麥皮 (1 碗)', kcal: 150, protein: 5, tag: 'carbs', keys: ['燕麥', '麥皮', 'oats', 'oatmeal'] },
    { name: '全麥麵包 (2 片)', kcal: 160, protein: 8, tag: 'carbs', keys: ['全麥包', '全麥麵包', '麥包', 'whole wheat'] },
    { name: '番薯 (1 條)', kcal: 130, protein: 2, tag: 'carbs', keys: ['番薯', '地瓜', 'sweet potato'] },
    { name: '意粉 (1 碗)', kcal: 380, protein: 13, tag: 'carbs', keys: ['意粉', '意大利粉', 'pasta', 'spaghetti'] },
    { name: '烏冬 (1 碗)', kcal: 320, protein: 10, tag: 'carbs', keys: ['烏冬', 'udon'] },
    { name: '三文治 (1 份)', kcal: 280, protein: 12, tag: 'carbs', keys: ['三文治', '三明治', 'sandwich'] },
    { name: '壽司 (6 件)', kcal: 300, protein: 15, tag: 'carbs', keys: ['壽司', 'sushi'] },
    { name: '拉麵 (1 碗)', kcal: 600, protein: 25, tag: 'carbs', keys: ['拉麵', 'ramen'] },
    { name: '炒飯 (1 碟)', kcal: 620, protein: 15, tag: 'carbs', keys: ['炒飯', 'fried rice'] },

    /* ---- 蔬果 ---- */
    { name: '香蕉 (1 隻)', kcal: 105, protein: 1, tag: 'carbs', keys: ['香蕉', 'banana'] },
    { name: '蘋果 (1 個)', kcal: 95, protein: 0, tag: 'carbs', keys: ['蘋果', 'apple'] },
    { name: '西蘭花 (1 碗)', kcal: 55, protein: 4, tag: 'carbs', keys: ['西蘭花', 'broccoli'] },
    { name: '蔬菜 / 菜 (1 碗)', kcal: 60, protein: 3, tag: 'carbs', keys: ['蔬菜', '沙律菜', '青菜', '菜心', 'vegetable', 'veggie'] },

    /* ---- 垃圾食物 ---- */
    { name: '麥當勞大麥克', kcal: 563, protein: 25, tag: 'junk', keys: ['大麥克', 'big mac', '麥當勞'] },
    { name: '薯條 (中)', kcal: 337, protein: 4, tag: 'junk', keys: ['薯條', 'fries'] },
    { name: '炸雞 (2 件)', kcal: 480, protein: 28, tag: 'junk', keys: ['炸雞', 'fried chicken', 'kfc'] },
    { name: '漢堡包 (1 個)', kcal: 350, protein: 17, tag: 'junk', keys: ['漢堡', 'burger'] },
    { name: '披薩 (1 塊)', kcal: 285, protein: 12, tag: 'junk', keys: ['披薩', '薄餅', 'pizza'] },
    { name: '珍珠奶茶 (1 杯)', kcal: 520, protein: 4, tag: 'junk', keys: ['珍珠奶茶', '珍奶', '波霸', 'bubble tea', 'boba'] },
    { name: '可樂 (330ml)', kcal: 139, protein: 0, tag: 'junk', keys: ['可樂', '汽水', 'coke', 'cola', 'soda'] },
    { name: '薯片 (1 包)', kcal: 274, protein: 3, tag: 'junk', keys: ['薯片', 'chips'] },
    { name: '泡麵 / 公仔麵', kcal: 450, protein: 10, tag: 'junk', keys: ['泡麵', '即食麵', '公仔麵', 'instant noodle'] },
    { name: '蛋糕 (1 件)', kcal: 350, protein: 5, tag: 'junk', keys: ['蛋糕', 'cake'] },
    { name: '甜甜圈 (1 個)', kcal: 260, protein: 3, tag: 'junk', keys: ['甜甜圈', '冬甩', 'donut', 'doughnut'] },
    { name: '菠蘿包 (1 個)', kcal: 320, protein: 6, tag: 'junk', keys: ['菠蘿包', '菠蘿油', 'pineapple bun'] },
    { name: '叉燒飯 (1 碟)', kcal: 750, protein: 30, tag: 'junk', keys: ['叉燒飯', '燒味飯', '燒肉飯'] },
    { name: '咖喱魚蛋 (1 份)', kcal: 300, protein: 10, tag: 'junk', keys: ['魚蛋', '咖喱魚蛋', 'curry fish ball'] },
    { name: '雪糕 (1 杯)', kcal: 200, protein: 4, tag: 'junk', keys: ['雪糕', '冰淇淋', 'ice cream'] },
    { name: '啤酒 (1 罐)', kcal: 150, protein: 1, tag: 'junk', keys: ['啤酒', 'beer'] }
  ];

  /* ---------------- Rebecca 語錄庫 ---------------- */
  var LINES = {
    greeting: [
      '又係你？今日唔好再食垃圾，聽到未？',
      '死都唔肯郁嘅人，我見得多。今日證明你唔係。',
      '監控開始。你食咩我全部睇到，唔好諗住偷食。',
      '喂，醒目啲。蛋白質食夠，肌肉先會理你。'
    ],
    empty: [
      '今日乜都未食？想餓死自己呀？',
      '空空如也。你係咪諗住靠空氣生存？',
      '一張卡都冇。快啲食嘢，唔好扮勤力。'
    ],
    good: [
      '哦，終於肯食蛋白質喇，叻仔。',
      '呢種先叫燃料，唔係垃圾。繼續！',
      '好嘢。肌肉會記住你今日嘅付出。',
      '咁就對喇。乾淨飲食，唔係咁難啫。'
    ],
    junk: [
      '呢啲嘢你都食得落？你條血管想提早收工呀？',
      '又食垃圾？你個肚係垃圾桶咩？',
      '食完呢啖，聽日多舉兩組，唔准駁嘴。',
      '油脂同糖分超標。你塊面已經反映咗。',
      '你隻手唔係用嚟拎薯條㗎，係用嚟舉鐵㗎！'
    ],
    carbs: [
      '碳水食得啱唔係罪，但你份量要識控制。',
      '主食有食，OK。但蛋白質呢？唔好得個飯字。',
      '呢餐偏碳水。加返啲肉／蛋／豆腐先算數。',
      '有食嘢好過唔食。不過下次加多份蛋白質。'
    ],
    unknown: [
      '你講咩話？我唔知呢樣係乜。自己手動填數字啦。',
      '記錄唔清楚，數字我幫你填零。自己改返啱佢。',
      '認唔到你食咗乜。唔好靠估，自己入數字。'
    ],
    over: [
      '熱量爆咗啦！聽日唔准駁嘴，乖乖跟餐單。',
      '超標喇。你今日嘅努力，俾你自己食返轉頭。',
      '爆數。唔係話你唔可以食，係話你要識停。'
    ],
    restStart: [
      '休息時間。唔好偷懶，時間一到即刻埋位。',
      '唞下先。但係唔准躺平，一分鐘後返嚟。',
      '組間休息開始。飲啖水，深呼吸，準備下一組。'
    ],
    restDone: [
      '時間到！咪再扮睇手機，舉返起啦廢柴！',
      '叮！休息完。仲諗？即刻埋位！',
      '時間到喇。你隻手唔係裝飾品，舉啦！',
      '起身！最後嗰兩下先係真正嘅訓練。'
    ],
    allDone: [
      '今日全部做完。算你仲有啲骨氣，去食蛋白質啦。',
      '收工。唔好自滿，聽日仲有得你受。',
      '練完喇。肌肉係你唯一唔會背叛你嘅嘢。'
    ],
    restDay: [
      '今日休息日。唔係叫你躺平打機，去行下、拉下筋。',
      '休息都係訓練嘅一部分。唔好意思，今日冇得偷懶晒。'
    ],
    menuSwitch: [
      '哦，自己揀菜單？好，我照跟。但動作要做出水準，唔准交行貨。',
      '轉菜單得。記得你右膝內側有舊患，跳躍同深蹲衝擊一律免問。',
      '換咗喇。唔好因為揀咗「輕鬆啲」嗰套就偷懶，我睇住你。'
    ],
    menuSkip: [
      '跳過今日？得。抖一日唔係罪，但你唔好以為我會忘記。',
      '哦，跳過。膝頭多謝你，你個臀就喊緊。明日準時返嚟。',
      '休息都係訓練嘅一部分。不過你唔好連續跳三日，聽到未？'
    ],
    backToToday: [
      '返到今日喇。過去嘅就讓佢過去，今日嘅數仲要你管。',
      '睇完舊帳？好，返今日。繼續食好嘢。'
    ],
    pastDay: [
      '睇返舊帳？好，我幫你翻。唔准偷偷改細個數字。',
      '呢日嘅紀錄喺度。想改就改，但唔好自己呃自己。',
      '翻舊紀錄？記得數字係你自己填嘅，唔好賴我。'
    ],
    chatHello: [
      '喂，又係我。想傾計就講，唔知食咩就問我，唔好淨係望住個電話流口水。',
      '有咩想講？食咩、練咩，定係純粹想俾我鬧兩句？講啦。',
      '我喺度。唔知食咩就問「今晚食咩好」，我即刻幫你砌。'
    ],
    chatOffline: [
      '我而家離線（或者你未填 API Key），只可以講幾句。想我正常陪你傾，去 ⚙ 填返個 Key。',
      '離線模式。你講嘅嘢我聽到，但答得蠢。去 ⚙ 填返 Key，我即刻開返全速。',
      '冇 Key 我淨係得自己個食物庫。去 ⚙ 填返 DeepSeek Key，我就會聰明好多。'
    ]
  };

  function pick(list) {
    if (!list || !list.length) return '';
    return list[Math.floor(Math.random() * list.length)];
  }

  function commentFor(tag) {
    if (tag === 'junk') return pick(LINES.junk);
    if (tag === 'good') return pick(LINES.good);
    if (tag === 'carbs') return pick(LINES.carbs);
    return pick(LINES.unknown);
  }

  /* ---------------- 食物分析 ----------------
     1. 逐個食物比對有冇出現關鍵字
     2. 長 keyword 優先（例如「雞胸肉沙律」唔會再被拆成「雞胸」＋「沙律菜」）
     3. 已配對嘅字串會遮蓋成「|」，避免重複計算
     認唔到就回傳 null，由呼叫者決定點處理                        */
  function analyze(text) {
    if (!text) return null;
    var working = String(text).toLowerCase();
    var matches = [];

    FOODS.forEach(function (food) {
      var hit = null;
      for (var i = 0; i < food.keys.length; i++) {
        var key = food.keys[i].toLowerCase();
        if (working.indexOf(key) !== -1) { hit = key; break; }
      }
      if (hit !== null) matches.push({ food: food, key: hit });
    });

    if (!matches.length) return null;

    matches.sort(function (a, b) { return b.key.length - a.key.length; });

    var picked = [];
    matches.forEach(function (m) {
      if (working.indexOf(m.key) === -1) return;
      picked.push(m.food);
      working = working.split(m.key).join('|');
    });

    if (!picked.length) return null;

    var kcal = 0, protein = 0, names = [], worst = 'good';
    picked.forEach(function (food) {
      kcal += food.kcal;
      protein += food.protein;
      names.push(food.name);
      if (food.tag === 'junk') worst = 'junk';
      else if (food.tag === 'carbs' && worst !== 'junk') worst = 'carbs';
    });

    return {
      name: names.join(' + '),
      kcal: Math.round(kcal),
      protein: Math.round(protein),
      tag: worst,
      comment: commentFor(worst)
    };
  }

  /* ---------------- 離線餐單建議 ----------------
     冇 API Key / AI 唔通時用：由食物庫揀蛋白質 + 主食 + 菜，
     盡量貼近「仲可以食」嘅熱量同蛋白質。
     remain：{ kcal: 仲剩幾多 kcal, protein: 仲差幾多 g }（可以係 null） */
  function suggestMeal(remain) {
    var budget = remain && isFinite(remain.kcal) && remain.kcal > 0
      ? Math.min(Math.round(remain.kcal), 900)
      : 600;
    var need = remain && isFinite(remain.protein) && remain.protein > 0
      ? Math.min(Math.round(remain.protein), 55)
      : 40;

    var picked = [];
    var kcal = 0, protein = 0;

    function take(food) {
      picked.push(food);
      kcal += food.kcal;
      protein += food.protein;
    }

    /* 1) 蛋白質：按蛋白質由高至低，揀第一樣放得落預算嘅 */
    var proteins = FOODS.filter(function (f) { return f.tag === 'good'; });
    var byProtein = proteins.slice().sort(function (a, b) { return b.protein - a.protein; });

    var i, first = null;
    for (i = 0; i < byProtein.length; i++) {
      if (byProtein[i].kcal <= budget) { first = byProtein[i]; break; }
    }
    if (!first) {
      /* 預算太細：揀熱量最低嘅蛋白質（乳清蛋白 120 / 希臘乳酪 108） */
      first = proteins.slice().sort(function (a, b) { return a.kcal - b.kcal; })[0];
    }
    if (first) take(first);

    /* 2) 蛋白質未夠目標 → 加多一份（如果仲有位） */
    if (protein < need) {
      for (i = 0; i < byProtein.length; i++) {
        if (byProtein[i] === first) continue;
        if (kcal + byProtein[i].kcal <= budget) { take(byProtein[i]); break; }
      }
    }

    /* 3) 主食（碳水）：揀放得落、熱量較低嘅一樣 */
    var carbs = FOODS.filter(function (f) { return f.tag === 'carbs' && f.kcal >= 120; })
      .sort(function (a, b) { return a.kcal - b.kcal; });
    for (i = 0; i < carbs.length; i++) {
      if (kcal + carbs[i].kcal <= budget) { take(carbs[i]); break; }
    }

    /* 4) 蔬菜 */
    var veg = FOODS.filter(function (f) { return /西蘭花|蔬菜/.test(f.name); });
    for (i = 0; i < veg.length; i++) {
      if (kcal + veg[i].kcal <= budget) { take(veg[i]); break; }
    }

    var lines = ['冇 Key 我都照答你——呢一餐大約咁食：'];
    picked.forEach(function (f) {
      lines.push('• ' + f.name + ' — ' + f.kcal + ' kcal / 蛋白質 ' + f.protein + 'g');
    });
    lines.push('合計：約 ' + Math.round(kcal) + ' kcal / 蛋白質 ' + Math.round(protein) + 'g');

    if (kcal > budget) {
      lines.push('（預算唔夠，我已經揀最少嘅份量。真係唔夠就食半份，但蛋白質唔好減。）');
    } else if (protein < need) {
      lines.push('蛋白質仲差少少，可以加多隻蛋或者一匙蛋白粉。');
    }
    lines.push('（離線模式，數字係食物庫估算。想我度身訂造就去 ⚙ 填返 API Key。）');

    return { text: lines.join('\n'), kcal: Math.round(kcal), protein: Math.round(protein) };
  }

  global.Rebecca = {
    analyze: analyze,
    commentFor: commentFor,
    pick: pick,
    greeting: function () { return pick(LINES.greeting); },
    emptyDiet: function () { return pick(LINES.empty); },
    unknownFood: function () { return pick(LINES.unknown); },
    over: function () { return pick(LINES.over); },
    restStart: function () { return pick(LINES.restStart); },
    restDone: function () { return pick(LINES.restDone); },
    allDone: function () { return pick(LINES.allDone); },
    restDay: function () { return pick(LINES.restDay); },
    menuSwitch: function () { return pick(LINES.menuSwitch); },
    menuSkip: function () { return pick(LINES.menuSkip); },
    backToToday: function () { return pick(LINES.backToToday); },
    pastDay: function () { return pick(LINES.pastDay); },
    chatHello: function () { return pick(LINES.chatHello); },
    chatOffline: function () { return pick(LINES.chatOffline); },
    suggestMeal: suggestMeal,
    foodCount: FOODS.length
  };
})(window);

