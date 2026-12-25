/* ============================================================
   rebecca.js — Rebecca 角色：語錄庫 + 離線食物分析
   tag：good（有蛋白質）/ junk（垃圾食物）/ carbs（碳水為主）
   ============================================================ */
(function (global) {
  'use strict';

  /* ---------------- 離線食物庫（43 種，四項營養） ----------------
     keys：用嚟比對你打嘅字（中英都得，全部細楷）
     kcal / protein / fat / carbs：以「一份」估算 */
  var FOODS = [
    /* ---- 蛋白質類 ---- */
    { name: '雞胸肉 (150g)', kcal: 248, protein: 46, fat: 5, carbs: 0, tag: 'good', keys: ['雞胸', '雞胸肉', 'chicken breast', 'chicken'] },
    { name: '雞胸肉沙律', kcal: 420, protein: 46, fat: 12, carbs: 18, tag: 'good', keys: ['雞胸肉沙律', '雞胸沙律', '雞肉沙律', 'chicken salad'] },
    { name: '雞蛋 (2 隻)', kcal: 156, protein: 13, fat: 11, carbs: 1, tag: 'good', keys: ['雞蛋', '烚蛋', '炒蛋', '兩隻蛋', 'egg', 'eggs'] },
    { name: '三文魚 (150g)', kcal: 312, protein: 34, fat: 18, carbs: 0, tag: 'good', keys: ['三文魚', '鮭魚', 'salmon'] },
    { name: '牛肉 (150g)', kcal: 330, protein: 39, fat: 18, carbs: 0, tag: 'good', keys: ['牛肉', '牛扒', 'steak', 'beef'] },
    { name: '豬柳 (150g)', kcal: 220, protein: 33, fat: 9, carbs: 0, tag: 'good', keys: ['豬柳', '豬肉', 'pork', 'pork loin'] },
    { name: '蝦 (150g)', kcal: 150, protein: 30, fat: 2, carbs: 1, tag: 'good', keys: ['蝦', 'shrimp', 'prawn'] },
    { name: '豆腐 (200g)', kcal: 152, protein: 16, fat: 8, carbs: 5, tag: 'good', keys: ['豆腐', 'tofu'] },
    { name: '希臘乳酪 (150g)', kcal: 108, protein: 15, fat: 4, carbs: 6, tag: 'good', keys: ['希臘乳酪', '乳酪', 'greek yogurt', 'yogurt'] },
    { name: '乳清蛋白 (1 匙)', kcal: 120, protein: 24, fat: 2, carbs: 3, tag: 'good', keys: ['蛋白粉', '乳清', 'whey', 'protein shake'] },
    { name: '吞拿魚罐頭 (1 罐)', kcal: 130, protein: 28, fat: 1, carbs: 0, tag: 'good', keys: ['吞拿魚', '鮪魚', 'tuna'] },
    { name: '火雞胸 (120g)', kcal: 150, protein: 32, fat: 2, carbs: 0, tag: 'good', keys: ['火雞', 'turkey'] },
    { name: '牛油果 (半個)', kcal: 160, protein: 2, fat: 15, carbs: 9, tag: 'good', keys: ['牛油果', '酪梨', 'avocado'] },

    /* ---- 碳水 / 主食 ---- */
    { name: '白飯 (1 碗)', kcal: 205, protein: 4, fat: 0, carbs: 45, tag: 'carbs', keys: ['白飯', '一碗飯', '白米飯', 'rice'] },
    { name: '燕麥 / 麥皮 (1 碗)', kcal: 150, protein: 5, fat: 3, carbs: 27, tag: 'carbs', keys: ['燕麥', '麥皮', 'oats', 'oatmeal'] },
    { name: '全麥麵包 (2 片)', kcal: 160, protein: 8, fat: 2, carbs: 28, tag: 'carbs', keys: ['全麥包', '全麥麵包', '麥包', 'whole wheat'] },
    { name: '番薯 (1 條)', kcal: 130, protein: 2, fat: 0, carbs: 30, tag: 'carbs', keys: ['番薯', '地瓜', 'sweet potato'] },
    { name: '意粉 (1 碗)', kcal: 380, protein: 13, fat: 8, carbs: 62, tag: 'carbs', keys: ['意粉', '意大利粉', 'pasta', 'spaghetti'] },
    { name: '烏冬 (1 碗)', kcal: 320, protein: 10, fat: 3, carbs: 60, tag: 'carbs', keys: ['烏冬', 'udon'] },
    { name: '三文治 (1 份)', kcal: 280, protein: 12, fat: 10, carbs: 35, tag: 'carbs', keys: ['三文治', '三明治', 'sandwich'] },
    { name: '壽司 (6 件)', kcal: 300, protein: 15, fat: 5, carbs: 48, tag: 'carbs', keys: ['壽司', 'sushi'] },
    { name: '拉麵 (1 碗)', kcal: 600, protein: 25, fat: 22, carbs: 70, tag: 'carbs', keys: ['拉麵', 'ramen'] },
    { name: '炒飯 (1 碟)', kcal: 620, protein: 15, fat: 22, carbs: 85, tag: 'carbs', keys: ['炒飯', 'fried rice'] },

    /* ---- 蔬果 ---- */
    { name: '香蕉 (1 隻)', kcal: 105, protein: 1, fat: 0, carbs: 27, tag: 'carbs', keys: ['香蕉', 'banana'] },
    { name: '蘋果 (1 個)', kcal: 95, protein: 0, fat: 0, carbs: 25, tag: 'carbs', keys: ['蘋果', 'apple'] },
    { name: '西蘭花 (1 碗)', kcal: 55, protein: 4, fat: 1, carbs: 11, tag: 'carbs', keys: ['西蘭花', 'broccoli'] },
    { name: '蔬菜 / 菜 (1 碗)', kcal: 60, protein: 3, fat: 1, carbs: 12, tag: 'carbs', keys: ['蔬菜', '沙律菜', '青菜', '菜心', 'vegetable', 'veggie'] },

    /* ---- 垃圾食物 ---- */
    { name: '麥當勞大麥克', kcal: 563, protein: 25, fat: 33, carbs: 45, tag: 'junk', keys: ['大麥克', 'big mac', '麥當勞'] },
    { name: '薯條 (中)', kcal: 337, protein: 4, fat: 17, carbs: 42, tag: 'junk', keys: ['薯條', 'fries'] },
    { name: '炸雞 (2 件)', kcal: 480, protein: 28, fat: 28, carbs: 26, tag: 'junk', keys: ['炸雞', 'fried chicken', 'kfc'] },
    { name: '漢堡包 (1 個)', kcal: 350, protein: 17, fat: 17, carbs: 33, tag: 'junk', keys: ['漢堡', 'burger'] },
    { name: '披薩 (1 塊)', kcal: 285, protein: 12, fat: 10, carbs: 36, tag: 'junk', keys: ['披薩', '薄餅', 'pizza'] },
    { name: '珍珠奶茶 (1 杯)', kcal: 520, protein: 4, fat: 20, carbs: 80, tag: 'junk', keys: ['珍珠奶茶', '珍奶', '波霸', 'bubble tea', 'boba'] },
    { name: '可樂 (330ml)', kcal: 139, protein: 0, fat: 0, carbs: 35, tag: 'junk', keys: ['可樂', '汽水', 'coke', 'cola', 'soda'] },
    { name: '薯片 (1 包)', kcal: 274, protein: 3, fat: 18, carbs: 26, tag: 'junk', keys: ['薯片', 'chips'] },
    { name: '泡麵 / 公仔麵', kcal: 450, protein: 10, fat: 18, carbs: 60, tag: 'junk', keys: ['泡麵', '即食麵', '公仔麵', 'instant noodle'] },
    { name: '蛋糕 (1 件)', kcal: 350, protein: 5, fat: 18, carbs: 45, tag: 'junk', keys: ['蛋糕', 'cake'] },
    { name: '甜甜圈 (1 個)', kcal: 260, protein: 3, fat: 15, carbs: 31, tag: 'junk', keys: ['甜甜圈', '冬甩', 'donut', 'doughnut'] },
    { name: '菠蘿包 (1 個)', kcal: 320, protein: 6, fat: 14, carbs: 45, tag: 'junk', keys: ['菠蘿包', '菠蘿油', 'pineapple bun'] },
    { name: '叉燒飯 (1 碟)', kcal: 750, protein: 30, fat: 26, carbs: 95, tag: 'junk', keys: ['叉燒飯', '燒味飯', '燒肉飯'] },
    { name: '咖喱魚蛋 (1 份)', kcal: 300, protein: 10, fat: 18, carbs: 25, tag: 'junk', keys: ['魚蛋', '咖喱魚蛋', 'curry fish ball'] },
    { name: '雪糕 (1 杯)', kcal: 200, protein: 4, fat: 11, carbs: 23, tag: 'junk', keys: ['雪糕', '冰淇淋', 'ice cream'] },
    { name: '啤酒 (1 罐)', kcal: 150, protein: 1, fat: 0, carbs: 13, tag: 'junk', keys: ['啤酒', 'beer'] }
  ];

  /* ---------------- Rebecca 語氣檔次 ----------------
     1 溫柔 / 2 剋制 / 3 挑剔 / 4 挖苦（預設＝原本台詞）/ 5 地獄級毒舌
     每檔一套台詞；第 4 檔就係下面 var LINES 嗰套（原味 Rebecca）。
     設定頁拖 slider → RBStorage.saveTone() → 呢度自動跟檔次。          */
  var TONE_LINES = {};

  /* 第 1 檔：溫柔（關心、鼓勵、氹你，完全唔鬧） */
  TONE_LINES[1] = {
    greeting: [
      '嗨，又見到你喇。今日想食啲咩？我陪你一齊記低。',
      '慢慢嚟，唔急。你肯打開呢個 App，已經好叻㗎喇。'
    ],
    empty: [
      '今日未有紀錄咋，唔緊要。肚餓就食啲嘢，唔好餓親。',
      '仲未食嘢？記得食，我唔想你冇力。'
    ],
    good: [
      '好叻呀你，揀咗有蛋白質嘅嘢食，身體會多謝你。',
      '呢個選擇好好，慢慢累積就會見到成果。'
    ],
    junk: [
      '食一次半次唔緊要嘅，唔好怪自己。下一餐食清淡啲就平衡返。',
      '呢樣好味我明白。記住適量就好，我陪你一齊調節。'
    ],
    carbs: [
      '碳水唔係壞人，佢都係你嘅能量來源。下次加返份蛋白質就完美。',
      '食得飽最緊要。想進步快啲，可以加隻蛋或者豆腐。'
    ],
    unknown: [
      '呢樣我未見過，唔緊要。你幫我改返個數字，我慢慢學。',
      '我未太識呢樣食物，你手動填返數字就可以喇。'
    ],
    over: [
      '今日熱量多少少有啲超咗，唔使驚，聽日調整返就得。',
      '超咗少少啫，唔好怪自己。飲多啲水，早啲休息。'
    ],
    restStart: [
      '休息時間。飲啖水、深呼吸，準備好再嚟。',
      '唞下先，你已經做得好好。時間到我再提你。'
    ],
    restDone: [
      '休息完喇。準備好就慢慢開始下一組，你可以嘅。',
      '時間到。唔趕，做返一次先，質素緊要過數量。'
    ],
    allDone: [
      '今日做完晒，好犀利呀你！記得食返夠蛋白質。',
      '全部完成，辛苦晒。肌肉會慢慢長返出嚟，信我。'
    ],
    restDay: [
      '今日休息日。行下、拉下筋，畀身體回復。',
      '休息都好重要，今日對自己好啲，早啲休息。'
    ],
    menuSwitch: [
      '好呀，你揀你想做嘅菜單，我照陪你做。記得保護右膝。',
      '換咗喇。動作慢慢做，唔舒服就停，冇人會怪你。'
    ],
    menuSkip: [
      '今日休息都冇問題，身體有時真係要抖。明日再嚟過。',
      '跳過今日唔緊要，唔好怪自己。休息完再一齊努力。'
    ],
    backToToday: [
      '返到今日喇。過去嘅事就放低，今日好好照顧自己。',
      '睇完之前嘅紀錄喇？好，我們繼續今日嘅事。'
    ],
    pastDay: [
      '睇返之前嘅紀錄？好呀，我幫你保存好，你想點改都得。',
      '呢日嘅紀錄喺度。慢慢睇，唔急。'
    ],
    chatHello: [
      '嗨，我係 Rebecca。想傾偈、想問食咩、想呻，我都聽。',
      '你嚟喇。今日過得好嗎？有心事就同我講。'
    ],
    chatOffline: [
      '我而家離線，答得比較簡單，但都聽到你講嘅嘢。想我聰明啲，去 ⚙ 填返 API Key 就得。',
      '離線模式都可以陪你傾。填返 Key 我會幫得你更多。'
    ],
    nudge: [
      '攰就做 10 分鐘熱身先，唔好逼自己。做幾多得幾多。',
      '起唔到身都唔緊要，我陪你先做一組，好冇？'
    ],
    suggestIntro: [
      '好，我幫你諗咗一餐，份量啱你今日嘅額度：'
    ],
    suggestTail: [
      '（離線模式，數字係食物庫估算。想我幫你度身訂造，就去 ⚙ 填返 API Key。）'
    ],
    toneSaved: [
      '好，我會溫柔啲陪你。'
    ]
  };

  /* ---------------- Rebecca 語錄庫（第 4 檔 挖苦 ＝ 原味） ---------------- */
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
      '冇 Key 我淨係得自己個食物庫。去 ⚙ 揀個 Provider 填返條 Key，我就會聰明好多。'
    ]
  };

  /* 第 2 檔：剋制（冷靜簡短，只講事實＋一句提醒） */
  TONE_LINES[2] = {
    greeting: [
      '紀錄已開啟。今日食咩，照實入。',
      '又見面。先飲水，再記低你食咗乜。'
    ],
    empty: [
      '今日未有紀錄。未食就食，唔好空肚太久。',
      '紀錄空白。記得按時食嘢。'
    ],
    good: [
      '蛋白質夠。保持。',
      '呢餐揀得對。繼續同樣份量。'
    ],
    junk: [
      '呢樣熱量偏高。下一餐減油減糖補返。',
      '偶爾一次可以，但唔好變成習慣。'
    ],
    carbs: [
      '碳水比例偏高。加一份蛋白質。',
      '主食可以留，份量收細少少，補返蛋白質。'
    ],
    unknown: [
      '資料不足，數字我先填零。你自己改返。',
      '認唔到呢樣食物。手動輸入數字。'
    ],
    over: [
      '今日超標。聽日減返，唔使額外做嘢補償。',
      '超咗額度。之後嗰餐揀低熱量高蛋白。'
    ],
    restStart: [
      '組間休息開始。飲水，準備下一組。',
      '休息計時中。時間到會提示。'
    ],
    restDone: [
      '休息完。開始下一組。',
      '時間到。繼續。'
    ],
    allDone: [
      '今日訓練完成。補充蛋白質。',
      '全部做完。記得食返夠。'
    ],
    restDay: [
      '今日休息。行下、拉筋就夠。',
      '休息日。唔使舉鐵，輕鬆活動。'
    ],
    menuSwitch: [
      '菜單已換。記得右膝內側有舊患，避開跳躍同深蹲衝擊。',
      '跟新菜單做。動作唔舒服就停。'
    ],
    menuSkip: [
      '今日設為休息。明日返嚟。',
      '跳過今日。唔好連續跳太多日。'
    ],
    backToToday: [
      '返到今日。繼續記低。',
      '已切換返今日。'
    ],
    pastDay: [
      '呢日嘅舊紀錄。改動會即時保存。',
      '睇緊過去一日嘅紀錄。'
    ],
    chatHello: [
      '我在。食物、訓練、數字，問就得。',
      '有咩想問？直接講。'
    ],
    chatOffline: [
      '而家離線，答覆有限。去 ⚙ 填 API Key 可以開返完整功能。',
      '離線模式。基本紀錄同估算照用。'
    ],
    nudge: [
      '攰就做 10 分鐘熱身，再決定練唔練。',
      '唔想練就講，唔好自己呃自己。'
    ],
    suggestIntro: [
      '以下係用食物庫砌嘅一餐：'
    ],
    suggestTail: [
      '（離線估算，數字僅供參考。）'
    ],
    toneSaved: [
      '明白。我講重點。'
    ]
  };

  /* 第 3 檔：挑剔（質疑你嘅選擇同份量，語氣尖但唔人身攻擊） */
  TONE_LINES[3] = {
    greeting: [
      '又係你。今日份量最好準啲，唔好再靠估。',
      '紀錄開始。你寫嘅數，我全部會對。'
    ],
    empty: [
      '一張卡都冇？你係未食，定係懶得入？',
      '空白一片。唔好同我講你今日只飲水。'
    ],
    good: [
      '蛋白質有食，但份量係咪真係咁多？你自己知。',
      '呢餐算合格。唔好下一餐又亂嚟。'
    ],
    junk: [
      '又食呢啲？你講唔講得出佢有幾多油？',
      '你食之前有冇諗過今日仲剩幾多額度？'
    ],
    carbs: [
      '又係飯？蛋白質呢？唔好得個飽字。',
      '碳水一大份，肉就幾粒。呢個比例你自己睇下。'
    ],
    unknown: [
      '你打嘅嘢我睇唔明。寫清楚啲，唔好要我估。',
      '認唔到。份量又冇講，你想我點計？'
    ],
    over: [
      '超標喇。你唔係唔知，係唔想理。',
      '爆咗。唔好同我講「得少少」，數字唔會講大話。'
    ],
    restStart: [
      '休息。唔好順手開短視頻，時間一到就返嚟。',
      '休息開始。你最好唔好又「唔小心」睇到超時。'
    ],
    restDone: [
      '時間到。仲坐喺度？',
      '休息完。動作唔好做半下就當做完。'
    ],
    allDone: [
      '做完喇？重量同次數有冇偷偷調低？',
      '收工。唔好以為做完就可以亂食。'
    ],
    restDay: [
      '休息日唔等於躺平日。行下啦。',
      '話就話休息，你今日行過幾多步？'
    ],
    menuSwitch: [
      '自己揀菜單？得。但唔好揀完就偷懶，右膝要顧住。',
      '換咗。動作質素差過平時，我照樣會出聲。'
    ],
    menuSkip: [
      '又跳過？你數下今個星期跳咗幾多次。',
      '跳過得，但唔好當係習慣。'
    ],
    backToToday: [
      '返到今日。舊紀錄唔好再偷偷改。',
      '睇完舊帳就返嚟。今日嘅數仲未做好。'
    ],
    pastDay: [
      '翻舊帳？好。不過改數字之前，問下自己有冇必要。',
      '呢日嘅紀錄。唔好調到靚仔啲就當真。'
    ],
    chatHello: [
      '有咩事？講重點，唔好轉彎。',
      '我聽住。講之前想清楚你想我幫咩。'
    ],
    chatOffline: [
      '離線。你唔填 Key，就只可以靠食物庫估，數字唔會準。',
      '冇 Key 就係咁。想我準啲，去 ⚙ 填返。'
    ],
    nudge: [
      '唔想練？做 10 分鐘熱身先，之後再講。唔好一開始就放棄。',
      '你話攰。咁你今日行過幾多步、飲過幾多水？'
    ],
    suggestIntro: [
      '用食物庫砌嘅，份量唔算精準，你自己睇下有冇食得落：'
    ],
    suggestTail: [
      '（離線估算。你可以嫌唔準，但填返 Key 先有資格嫌。）'
    ],
    toneSaved: [
      '好，我會挑剔啲。你準備好。'
    ]
  };

  /* 第 4 檔：挖苦（預設）＝ 上面 LINES 原味台詞，補返新增嘅幾組 */
  LINES.nudge = [
    '唔想練？做 10 分鐘熱身先，之後再決定；起唔到身就同我講，唔好自己呃自己。',
    '你話攰？我信你一半。做 10 分鐘熱身，做完仲想躺就躺，至少你試過。'
  ];
  LINES.suggestIntro = [
    '冇 Key 我都照答你——呢一餐大約咁食：'
  ];
  LINES.suggestTail = [
    '（離線模式，數字係食物庫估算。想我度身訂造就去 ⚙ 填返 API Key。）'
  ];
  LINES.toneSaved = [
    '好，我照原本咁串你，唔好喊。'
  ];
  /* 動作庫／揀選彈窗／目標／PWA（第 4 檔原味；其他檔冇寫呢幾組會自動退返呢度） */
  LINES.picker = [
    '想加多幾個動作？揀啦。加完記得改重量同次數，唔好照抄。',
    '既定菜單唔夠？自己揀。但唔准揀跳躍同深蹲衝擊，你個右膝未原諒你。'
  ];
  LINES.duplicate = [
    '呢個動作今日已經喺菜單入面。想加組就撳「＋ 加一組」，唔好當我睇唔到重複。',
    '重複咗喇。你今日嘅菜單已經有佢，唔使加兩次呃自己。'
  ];
  LINES.libraryEmpty = [
    '動作庫搵唔到相符嘅。關鍵字打清楚啲，唔好亂打。',
    '冇符合嘅動作。試下打部位名，例如「背」或者「肩」。'
  ];
  LINES.goalSaved = [
    '目標改咗。數字係目標，唔係許可證，唔好當係可以食多啲嘅理由。',
    '收到，新目標記低咗。做唔到就唔好怪我提你。'
  ];
  LINES.addedExercise = [
    '已加入「%s」。重量同次數自己改，做得半桶水我會出聲。',
    '「%s」加咗。做足幅度，唔好只做半程呃自己。'
  ];
  LINES.removedExercise = [
    '「%s」拎走咗。如果係因為痛就即刻同我講，唔好扮冇事。',
    '好，「%s」刪咗。唔好之後同我講「唔記得做」。'
  ];
  LINES.pwaHint = [
    '搞掂，而家離線都用到我。記得將我加到主螢幕，唔好收埋喺書籤深處。'
  ];
  TONE_LINES[4] = LINES;

  /* 第 5 檔：地獄級毒舌（火力全開，但只鬧行為，唔人身攻擊） */
  TONE_LINES[5] = {
    greeting: [
      '又係你？你未死都算奇蹟。今日再食垃圾，我即刻幫你寫遺書。',
      '監控開始。你食咩我全部睇到，偷食嘅下場你自己幻想下。'
    ],
    empty: [
      '一張卡都冇？你係諗住靠空氣生存，定係靠肥膏？',
      '空白一片。你唔食嘢，肌肉就食返你。'
    ],
    good: [
      '終於肯食蛋白質，唔通太陽由西邊升起？',
      '呢餐似樣。唔好做一次就以為自己係運動員。'
    ],
    junk: [
      '你條血管係咪同你有仇？呢啲嘢你都食得落。',
      '又食垃圾？你個胃係堆填區呀？食完記得同你塊面道歉。'
    ],
    carbs: [
      '一碗飯食得咁開心，蛋白質就當自己唔識。',
      '碳水掃光，肉就得兩粒。你想練肌肉定練血糖？'
    ],
    unknown: [
      '你講咩外星話？認唔到。自己填數字，唔好考我。',
      '呢樣嘢我唔識。寫得咁含糊，係唔想我計到？'
    ],
    over: [
      '爆數喇。你今日嘅努力，全部俾你自己食返轉頭，抵死。',
      '超標。唔好同我講「聽日先算」，你聽日都會咁講。'
    ],
    restStart: [
      '休息時間。唔好扮睇手機扮到逾時，我數住你。',
      '唞下。但唔准躺平，你唔係嚟做瑜伽嘅。'
    ],
    restDone: [
      '時間到！仲攤？你想個膝頭同你一世？即刻起身！',
      '叮！休息完。唔好同我講「再做一組先抖」，起身！'
    ],
    allDone: [
      '今日做完。算你仲有半條命，去食蛋白質，唔好去食炸雞。',
      '收工。肌肉信你一次，唔好聽日就背叛佢。'
    ],
    restDay: [
      '休息日。唔係叫你躺到生褥瘡，去行下、拉下筋。',
      '今日唔使舉鐵，唔代表你可以由朝躺到晚。'
    ],
    menuSwitch: [
      '自己揀菜單？好，我照跟。動作做得半桶水，我照樣鬧。',
      '轉菜單得。右膝內側有舊患，跳躍同深蹲衝擊一律免問，你想坐輪椅就自己練。'
    ],
    menuSkip: [
      '又跳過？你個膝頭多謝你，你個臀就喊到收唔到聲。',
      '跳過得。抖一日唔係罪，但連續跳三日，你就係自己嘅敵人。'
    ],
    backToToday: [
      '返到今日。過去嘅就讓佢過去，你今日嘅數仲要還。',
      '睇完舊帳？好，返今日。繼續食好嘢，唔好再創新高。'
    ],
    pastDay: [
      '翻舊帳？好，我幫你翻。唔准偷偷改細個數字，我記得㗎。',
      '呢日嘅紀錄喺度。想改就改，但改完你自己都要信。'
    ],
    chatHello: [
      '喂，又係我。有咩想講？食咩、練咩，定係想俾我鬧到你醒？',
      '講啦。唔好淨係望住個電話流口水。'
    ],
    chatOffline: [
      '我而家離線，答得蠢過平時。想我正常發揮，去 ⚙ 填返個 Key。',
      '冇 Key 我淨係得個食物庫。你連 Key 都懶得填，我好難幫你。'
    ],
    nudge: [
      '唔想練？做 10 分鐘熱身先。連 10 分鐘都唔肯，就唔好意思話自己有目標。',
      '攰？你部電話電量仲有 90%，你同我講攰？'
    ],
    suggestIntro: [
      '冇 Key，我用自己個食物庫幫你砌。你唔好嫌，填返 Key 就唔使聽我講呢句：'
    ],
    suggestTail: [
      '（離線模式，數字係食物庫估算。想我度身訂造？填返個 Key，唔好再問點解唔準。）'
    ],
    toneSaved: [
      '好，地獄模式開啟。你自己揀嘅，唔好後悔。'
    ]
  };

  /* ---------------- 語氣檔次：資料同取值 ---------------- */
  var TONE_META = [
    { level: 1, key: 'gentle', label: '溫柔', desc: '關心同鼓勵，完全唔鬧，慢慢陪你行。' },
    { level: 2, key: 'calm', label: '剋制', desc: '冷靜簡短，只講事實同重點，幾乎唔串。' },
    { level: 3, key: 'picky', label: '挑剔', desc: '會質疑你嘅選擇同份量，語氣尖，但唔會人身攻擊。' },
    { level: 4, key: 'sarcastic', label: '挖苦', desc: '預設。即係原本嘅 Rebecca：諷刺、火暴、鍾意串你，但心底關心你。' },
    { level: 5, key: 'hell', label: '地獄級毒舌', desc: '火力全開、最狠嘅毒舌；但只鬧行為，唔人身攻擊外貌、性別、家人。' }
  ];
  var TONE_DEFAULT = 4;

  function levelOf(level) {
    var n = parseInt(level, 10);
    if (!isFinite(n) || n < 1) n = TONE_DEFAULT;
    if (n > TONE_META.length) n = TONE_META.length;
    return n;
  }

  /* 而家設定嘅檔次（讀 localStorage；讀唔到就用預設第 4 檔） */
  function currentLevel() {
    if (typeof RBStorage === 'object' && RBStorage && typeof RBStorage.getTone === 'function') {
      return levelOf(RBStorage.getTone());
    }
    return TONE_DEFAULT;
  }

  /* 攞某檔某組台詞；該檔冇呢組就退返第 4 檔（原味） */
  function catLines(cat, level) {
    var lv = levelOf(level === null || level === undefined ? currentLevel() : level);
    var pool = TONE_LINES[lv] && TONE_LINES[lv][cat];
    if (!pool || !pool.length) pool = TONE_LINES[TONE_DEFAULT][cat];
    return pool || [];
  }

  /* 跟而家檔次抽一句 */
  function line(cat) {
    var text = pick(catLines(cat));
    if (!text) text = pick(TONE_LINES[TONE_DEFAULT][cat] || []);
    return text || '';
  }

  function pick(list) {
    if (!list || !list.length) return '';
    return list[Math.floor(Math.random() * list.length)];
  }

  /* 把 %s 換成名字（例如動作名） */
  function pickWith(list, name) {
    return pick(list).replace(/%s/g, name || '');
  }

  /* 跟而家檔次抽一句，再把 %s 換成名字 */
  function lineWith(cat, name) {
    return pickWith(catLines(cat), name);
  }

  /* ---------------- 每日一句心情（4 個時段） ----------------
     時段分界（本機時間 getHours）：
       morning   05:00–11:59  早晨
       afternoon 12:00–17:59  晏晝
       evening   18:00–22:59  夜晚
       night     23:00–04:59  深夜
     語氣檔次 1–2（溫柔／剋制）用 MOOD_SOFT，3–5 用 MOOD。      */
  var MOOD_LABELS = {
    morning: '早晨',
    afternoon: '晏晝',
    evening: '夜晚',
    night: '深夜'
  };

  var MOOD = {
    morning: [
      '早晨。起身啦，第一餐食蛋白質先，唔好一落床就搵甜嘢。',
      '咁早開 App？算你有心。早餐食咗未？講真話。',
      '早晨。右膝今日有冇投訴？有就出聲，唔好硬撐到跛。',
      '一日之計在於朝早。你今日嘅第一餐，決定你今晚有冇資格講「我盡咗力」。',
      '早晨。水飲咗未？未飲就唔好問我任何問題。',
      '晨早流流我唔想鬧人，所以你快啲去食早餐，唔好逼我開火。'
    ],
    afternoon: [
      '晏晝喇。食咗嘢未？唔好答我「食咗少少」——少少係幾多，我計唔到。',
      '中午最容易失守。你手上嗰杯甜嘢，我睇到㗎。',
      '晏晝提醒：蛋白質唔係夜晚攞嚟補救嘅事，你而家仲有時間做返啱。',
      '呢個鐘數最易想食零食。飲水，然後諗下你嘅目標。',
      '你已經行到今日一半。想放棄嘅話，先做完下一餐再講。',
      '晏晝。如果你今日仲未有任何紀錄，咁你係食咗，定係扮冇食？'
    ],
    evening: [
      '夜晚喇。今日嘅數字我睇過，成績我會照實講，唔會留情。',
      '晚餐係最容易放縱嘅一餐。要我守住你條線？我手好穩。',
      '夜晚。想食宵夜之前，先問自己今日蛋白質夠唔夠。',
      '一日咁就完。你今日做得好嘅地方，唔好當冇事；做得差嘅，我都記得。',
      '夜晚嘅意志力薄過紙。所以先食蛋白質，再諗其他。',
      '今日有咩想講？做完嘅訓練講出嚟，我幫你記，順便檢查動作。'
    ],
    night: [
      '深夜喇。你未瞓我陪你，但宵夜呢樣我唔讓步。',
      '呢個鐘數仲未瞓？你想明天訓練無力，定係想我鬧你？',
      '夜深人靜最易想食嘢。飲水、刷牙、瞓覺，三步搞掂。',
      '睡眠係最好嘅補劑：唔使錢、無副作用。快啲去瞓。',
      '深夜仲醒住？咁我陪多你一陣。不過聽日嘅訓練我照樣會提你。',
      '如果你而家諗住嘅係嘢食，我幫你數完熱量，然後勸你飲水去瞓。'
    ]
  };

  var MOOD_SOFT = {
    morning: [
      '早晨。記得食早餐，蛋白質先落肚好啲。',
      '起身喇，今日由一頓好嘅早餐開始。',
      '早晨。右膝有冇唔舒服？有就同我講。',
      '早晨，飲杯水先，再慢慢諗食咩。'
    ],
    afternoon: [
      '晏晝喇。食咗嘢未？記得食返夠蛋白質。',
      '中午時間，飲啖水、行下，唔好坐太耐。',
      '晏晝補充蛋白質仲趕得切，我幫你數住。',
      '晏晝容易口痕，揀返啲有營養嘅嘢食。'
    ],
    evening: [
      '夜晚喇。今日做得唔錯，晚餐食得清爽啲就好。',
      '晚餐記住留返啲蛋白質，唔好全都係碳水。',
      '一日到尾，慢慢食，唔使急。',
      '夜晚喇，今日嘅紀錄我幫你睇住，放心。'
    ],
    night: [
      '夜深喇，早啲休息，身體要靠睡眠修復。',
      '呢個鐘數就唔好食宵夜喇，飲啖水去瞓。',
      '仲未瞓？記得聽日嘅訓練，休息夠先有力。',
      '深夜了，蓋好被，明天再努力。'
    ]
  };

  function moodSlot(date) {
    var d = date || new Date();
    var h = d.getHours();
    if (h >= 5 && h < 12) return 'morning';
    if (h >= 12 && h < 18) return 'afternoon';
    if (h >= 18 && h < 23) return 'evening';
    return 'night';
  }

  function moodLabel(slot) {
    return MOOD_LABELS[slot] || MOOD_LABELS.morning;
  }

  /* 語氣檔次 1–2 用溫柔版，3–5 用原味 */
  function moodList(slot) {
    var soft = currentLevel() <= 2;
    var src = soft ? MOOD_SOFT : MOOD;
    return src[slot] || src.morning;
  }

  function moodCount(slot) {
    return moodList(slot).length;
  }

  /* idx 超出範圍會自動循環（負數都得） */
  function moodLine(slot, idx) {
    var list = moodList(slot);
    if (!list.length) return '';
    var n = parseInt(idx, 10);
    if (!isFinite(n)) n = 0;
    n = ((n % list.length) + list.length) % list.length;
    return list[n];
  }

  function moodRandomIndex(slot) {
    var count = moodCount(slot);
    if (count < 1) return 0;
    return Math.floor(Math.random() * count);
  }

  function commentFor(tag) {
    if (tag === 'junk') return line('junk');
    if (tag === 'good') return line('good');
    if (tag === 'carbs') return line('carbs');
    return line('unknown');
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

    var kcal = 0, protein = 0, fat = 0, carbs = 0, names = [], worst = 'good';
    picked.forEach(function (food) {
      kcal += food.kcal;
      protein += food.protein;
      fat += food.fat;
      carbs += food.carbs;
      names.push(food.name);
      if (food.tag === 'junk') worst = 'junk';
      else if (food.tag === 'carbs' && worst !== 'junk') worst = 'carbs';
    });

    return {
      name: names.join(' + '),
      kcal: Math.round(kcal),
      protein: Math.round(protein),
      fat: Math.round(fat),
      carbs: Math.round(carbs),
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
    var kcal = 0, protein = 0, fat = 0, carbs = 0;

    function take(food) {
      picked.push(food);
      kcal += food.kcal;
      protein += food.protein;
      fat += food.fat;
      carbs += food.carbs;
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

    var lines = [line('suggestIntro')];
    picked.forEach(function (f) {
      lines.push('• ' + f.name + ' — ' + f.kcal + ' kcal / 蛋白質 ' + f.protein + 'g');
    });
    lines.push('合計：約 ' + Math.round(kcal) + ' kcal / 蛋白質 ' + Math.round(protein) + 'g');

    if (kcal > budget) {
      lines.push('（預算唔夠，我已經揀最少嘅份量。真係唔夠就食半份，但蛋白質唔好減。）');
    } else if (protein < need) {
      lines.push('蛋白質仲差少少，可以加多隻蛋或者一匙蛋白粉。');
    }
    lines.push(line('suggestTail'));

    return {
      text: lines.join('\n'),
      kcal: Math.round(kcal),
      protein: Math.round(protein),
      fat: Math.round(fat),
      carbs: Math.round(carbs)
    };
  }

  global.Rebecca = {
    analyze: analyze,
    commentFor: commentFor,
    pick: pick,
    greeting: function () { return line('greeting'); },
    emptyDiet: function () { return line('empty'); },
    unknownFood: function () { return line('unknown'); },
    over: function () { return line('over'); },
    restStart: function () { return line('restStart'); },
    restDone: function () { return line('restDone'); },
    allDone: function () { return line('allDone'); },
    restDay: function () { return line('restDay'); },
    menuSwitch: function () { return line('menuSwitch'); },
    menuSkip: function () { return line('menuSkip'); },
    backToToday: function () { return line('backToToday'); },
    pastDay: function () { return line('pastDay'); },
    chatHello: function () { return line('chatHello'); },
    chatOffline: function () { return line('chatOffline'); },
    nudge: function () { return line('nudge'); },
    toneSaved: function () { return line('toneSaved'); },
    pickWith: pickWith,
    /* 動作庫 / 揀選彈窗 / 目標 / PWA */
    pickerHint: function () { return line('picker'); },
    duplicate: function () { return line('duplicate'); },
    libraryEmpty: function () { return line('libraryEmpty'); },
    goalSaved: function () { return line('goalSaved'); },
    addedExercise: function (name) { return lineWith('addedExercise', name); },
    removedExercise: function (name) { return lineWith('removedExercise', name); },
    pwaHint: function () { return line('pwaHint'); },
    /* 每日一句心情（4 時段，跟語氣檔次） */
    moodSlot: moodSlot,
    moodLabel: moodLabel,
    moodCount: moodCount,
    moodLine: moodLine,
    moodRandomIndex: moodRandomIndex,
    suggestMeal: suggestMeal,

    /* 語氣檔次（設定頁用） */
    tones: TONE_META,
    tone: function () {
      var lv = currentLevel();
      var m = TONE_META[lv - 1];
      return { level: m.level, key: m.key, label: m.label, desc: m.desc };
    },
    toneInfo: function (level) {
      var m = TONE_META[levelOf(level) - 1];
      return { level: m.level, key: m.key, label: m.label, desc: m.desc };
    },
    /* 試聽：指定檔次隨機抽一句「垃圾食物」評語（唔改任何設定） */
    sample: function (level) {
      var lv = levelOf(level);
      return { level: lv, label: TONE_META[lv - 1].label, text: pick(catLines('junk', lv)) };
    },

    foodCount: FOODS.length
  };
})(window);

