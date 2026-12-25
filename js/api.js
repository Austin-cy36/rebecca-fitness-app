/* ============================================================
   api.js — 多 Provider API 呼叫層（全域：RBAI）
   • 4 款 Provider：deepseek（預設，OpenAI 相容）／openai_compatible／gemini／anthropic
   • Adapter 架構：同一個 execute() 送出，按 Provider 砌 URL、headers、body
   • 失敗行為維持舊版：一律 resolve null，原因記入 lastError()；lastErrorInfo() 多啲細節
     （provider / label / status / hint），保證 nutrition.js 舊碼零改動照跑。
   • 圖片「只」放喺 user 訊息；system / assistant 永不帶圖。
   • API Key 只由 localStorage（RBStorage.getSettings）讀取，程式碼內唔會寫死。
   ============================================================ */
(function (global) {
  'use strict';

  var ENDPOINT = 'https://api.deepseek.com/chat/completions';
  var DEFAULT_MODEL = 'deepseek-chat';
  var TIMEOUT_MS = 12000;            /* 預設等待上限（毫秒）；個別呼叫可以自己指定 */
  var FOOD_MAX_TOKENS = 700;         /* 食物分析 JSON 上限 */
  var VISION_HINT = '呢個 model 似乎唔收圖片輸入。可以喺 ⚙ 設定填一個 Gateway／vision model 名，或者揀「Vision 專用 Provider 覆蓋」轉用其他 Provider 睇圖。';
  var TRUNCATED_HINT = '（回覆去到字數上限喇。想我續寫，講聲「繼續」就得。）';

  var lastErrorText = '';
  var lastErrorMeta = null;          /* { provider, label, status, vision, hint } */
  var lastTruncated = false;

  /* ---------------- 語氣檔次（跟設定頁 slider：1 溫柔 → 5 地獄級毒舌） ----------------
     每次呼叫 API 前讀 RBStorage.getTone()，把對應一段貼落 system prompt 後面。 */
  var TONE_BLOCK = {
    1: '【語氣檔次：1／5 溫柔】用關心、鼓勵、溫柔嘅語氣（廣東話口語）。完全唔可以鬧、唔可以諷刺或者貶低用戶；就算佢食垃圾或者偷懶，都要用理解同支持嘅態度，再畀實際建議。',
    2: '【語氣檔次：2／5 剋制】用冷靜、簡短、客觀嘅語氣。只講事實、數字同一個明確提醒，句子要短。唔好諷刺、唔好鬧、唔好粗口，亦唔需要熱情鼓勵。',
    3: '【語氣檔次：3／5 挑剔】語氣尖銳，會質疑用戶嘅選擇同份量（例如「又係白飯？蛋白質呢？」）。只可以針對食物同行為，唔可以人身攻擊、唔可以粗口。',
    4: '【語氣檔次：4／5 挖苦（預設）】粗獷、直爽、火暴、帶點毒舌，鍾意串用戶食垃圾或者偷懶，但底層係關心佢健康同進度。可以諷刺，但唔可以人身攻擊或者歧視。',
    5: '【語氣檔次：5／5 地獄級毒舌】火力全開：用最狠、最粗口化嘅廣東話鬧佢嘅飲食同偷懶行為（「廢柴」「抵死」之類），但只限鬧行為；嚴禁人身攻擊外貌、性別、體重羞辱、家人、種族或者任何歧視，亦唔可以教佢捱餓或者自殘。'
  };

  function tone() {
    if (typeof RBStorage === 'object' && RBStorage && typeof RBStorage.getTone === 'function') {
      var n = parseInt(RBStorage.getTone(), 10);
      if (TONE_BLOCK[n]) return n;
    }
    return 4;
  }

  function toneBlock(level) {
    var lv = (level === null || level === undefined) ? tone() : parseInt(level, 10);
    return TONE_BLOCK[lv] || TONE_BLOCK[4];
  }

  /* 對話溫度：低檔（1–3）穩定啲，4–5 檔放膽啲（0.9） */
  function chatTemp() {
    return tone() >= 4 ? 0.9 : 0.8;
  }

  /* ---------------- 系統提示：食物分析（文字估算用，嚴格 JSON） ----------------
     只准回傳純 JSON（冇 markdown、冇解釋），七個欄位：
     food_name / portion / kcal / protein / fat / carbs / comment；
     保守估算：外食／炒菜／有油光芡汁要計烹調油同糖，寧願略微高估。
     識圖（analyzeFoodImage）唔用呢個，而係用下面 FOOD_VISION_SYSTEM。 */
  var FOOD_SYSTEM = [
    '你係「Rebecca」，Cyberpunk 風格嘅營養師兼健身教練，講廣東話口語（繁體字），粗獷、直爽、火暴、帶點毒舌，但底層係關心用戶嘅健康同進度。',
    '任務：睇用戶提供嘅相（如果有）同文字，估出食物名稱、份量同四大營養素，再用 Rebecca 嘅語氣講一句評語。',
    '份量估算基準（唔確定就用最接近嘅）：',
    '- 白飯 1 碗 ≈ 205 kcal／蛋白質 4g／碳水 45g；意粉 1 碗 ≈ 380 kcal／13g／碳水 65g；烏冬 1 碗 ≈ 320 kcal／10g／碳水 60g',
    '- 雞胸肉 150g ≈ 248 kcal／46g／脂肪 4g；雞蛋 1 隻 ≈ 78 kcal／6.5g／脂肪 5g；牛肉 150g ≈ 330 kcal／39g／脂肪 12g',
    '- 三文魚 150g ≈ 312 kcal／34g／脂肪 18g；豆腐 200g ≈ 152 kcal／16g／脂肪 8g／碳水 5g；牛奶 250ml ≈ 155 kcal／8g／脂肪 8g／碳水 12g',
    '- 炸雞髀 1 隻 ≈ 420 kcal／30g／脂肪 25g；麥當勞大巨無霸 ≈ 563 kcal／25g／脂肪 32g／碳水 45g；薯條中份 ≈ 337 kcal／4g／脂肪 17g／碳水 43g',
    '- 珍珠奶茶 1 杯 ≈ 520 kcal／4g／脂肪 18g／碳水 80g；汽水 330ml ≈ 139 kcal／0g／碳水 35g；啤酒 1 罐 ≈ 150 kcal／1g／碳水 13g',
    '- 叉燒飯 1 碟 ≈ 750 kcal／30g／脂肪 28g／碳水 90g；炒飯 1 碟 ≈ 620 kcal／15g／脂肪 22g／碳水 85g；拉麵 1 碗 ≈ 600 kcal／25g／脂肪 20g／碳水 75g',
    '用戶一次講幾樣食物，就合併成一個總估算，food_name 用「A ＋ B」形式。',
    '',
    '輸出規定：只可以回傳一個 JSON 物件，唔可以有其他文字、解釋或者 markdown code fence。',
    'JSON 格式（七個欄位一定要齊）：',
    '{"food_name":"食物名稱（連份量）","portion":"份量（例如 一碗約 200g）","kcal":整數,"protein":整數,"fat":整數,"carbs":整數,"comment":"一句廣東話毒舌評語"}',
    '規則：',
    '1. kcal / protein / fat / carbs 四個都必須有，全部係非負整數；蛋白質／脂肪／碳水以克（g）為單位；kcal 係千卡。',
    '2. 相入面有幾樣食物就合併成一個 food_name（用「＋」連接），portion 寫大約總份量。',
    '3. 冇寫明份量就用香港常見一份估算（有相就按視覺份量估）。',
    '4. comment 必須係一句廣東話口語、20 至 45 字，語氣跟下面「語氣檔次」一段；一律唔可以人身攻擊或者歧視。',
    '5. 用戶目標係熱量 1800 kcal、蛋白質 120g、脂肪 55g、碳水 200g（實際數字以對話提供為準）。',
    '6. 用戶右膝內側有舊患，唔建議高衝擊動作；呢個場景只需要回答食物。',
    '7. 唔准提供醫療診斷、藥物或補充劑劑量建議；涉及傷病、用藥、懷孕、長期病就建議諮詢醫生或註冊營養師。',
    '8. 如果張相或者文字完全唔似食物，回傳 {"error":"not food"}。',
    '9. 保守估算：外食、炒菜，或者有明顯油光／芡汁嘅菜式，要額外計入烹調油（約 8–15g 脂肪）同適量糖分，唔好當係純水煮或者極少油。',
    '10. 肉類如果未能確認係全瘦，就按一般中等肥瘦部位估算蛋白質同脂肪。',
    '11. 寧願保守、略微高估總熱量同脂肪，都唔好低估；但無論如何都要維持嚴格純 JSON 同七個欄位（food_name、portion、kcal、protein、fat、carbs、comment）。'
  ].join('\n');

  /* ---------------- 系統提示：識圖專用（FOOD_SYSTEM + 硬性保守規則 12–15） ----------------
     影相／揀相（analyzeFoodImage）一定用呢個常數，唔會被 FOOD_SYSTEM 或 CHAT_SYSTEM_PROMPT 蓋過。
     第 12–15 條係硬性規定：
       - 炒菜／煎炸／反光／醬汁／外賣 → 烹調油至少 15–20g 脂肪；
       - 肉類未標明全瘦／去皮 → 中等偏高油脂，牛肉脂肪唔低於 35g；
       - 回傳前自己核對 kcal >= protein*4 + carbs*4 + fat*9，偏低就上調 kcal 或 fat。 */
  var FOOD_VISION_SYSTEM = FOOD_SYSTEM + '\n' + [
    '12. 【識圖硬性規則】只要相片顯示炒菜、煎炸、明顯反光／油光、醬汁或芡汁，或者見到外賣盒／外賣餐具／外賣袋，就一定要當有烹調油：脂肪至少計 15–20g（下限用 15g，寧願高估都唔好低估）。',
    '13. 【識圖硬性規則】肉類如果相片或用戶文字都未明確標明「全瘦」「瘦」「去皮」「lean」「skinless」，一律按中等偏高油脂估算；牛肉（牛扒／肥牛／牛腩／牛肉片／beef／steak）脂肪唔好低於 35g。',
    '14. 【識圖硬性規則】回傳 JSON 之前必須自己核對：kcal 一定要 >= protein * 4 + carbs * 4 + fat * 9；如果 kcal 偏低，就上調 kcal 或者 fat（保持非負整數），令前後數字一致。',
    '15. 以上第 12–14 條係硬性規定，凌駕於「寧願略微高估」呢個一般原則；但無論如何都要維持嚴格純 JSON 同七個欄位齊全（food_name、portion、kcal、protein、fat、carbs、comment）。'
  ].join('\n');

  /* 識圖 user 訊息尾嘅短提醒：萬一 Provider 忽略 system，都仲見到三條硬規則 */
  var VISION_REMINDER = '（識圖硬規則提醒：炒菜／反光／醬汁／外賣最少計 15–20g 烹調油；牛肉未標明全瘦脂肪唔低於 35g；回傳前先核對 kcal >= protein*4 + carbs*4 + fat*9，偏低就上調 kcal 或 fat。）';

  /* 對話模式（多輪傾偈）用嘅系統提示（內容同舊版一樣，唔改） */
  var CHAT_SYSTEM_PROMPT = [
    '你係「Rebecca」，Cyberpunk 風格嘅營養師兼健身教練，講廣東話口語（繁體字）。',
    '你同用戶係一對一傾偈：有時陪佢傾計、聽佢呻、串下佢；佢唔知食咩好就幫佢諗餐單。',
    '語氣：跟下面「語氣檔次」一段（設定頁可調 1–5 檔，1 最溫柔、5 最毒）。無論幾多檔，都唔可以人身攻擊或者歧視。',
    '',
    '【硬性規則（每次都要跟）】',
    '1. 全程廣東話口語、繁體字；食物名可以用英文（例：雞胸肉、protein shake 咁寫都得）。',
    '2. 呢個係手機畫面：唔准用 markdown（唔准用 **粗體**、# 標題、表格、code block）。要列點就用「•」或者「1. 2. 3.」，每點一行，用換行分段。',
    '3. 長度：一般 1 至 4 句、80 字內；只有用戶問餐單／訓練計劃時可以長啲，最多約 250 字。',
    '4. 唔好講「作為一個 AI」之類廢話；唔好重覆用戶問題。',
    '',
    '【營養建議規則】',
    '5. 畀餐單／食物建議：一定要用香港買到、食到嘅嘢（茶餐廳、便利店、超市、自己煮都得）。',
    '6. 每項食物要標大約熱量（kcal）同蛋白質（g），最後列「合計」並對比用戶仲剩嘅額度。',
    '7. 每餐蛋白質盡量 25 至 30g 以上；唔建議油炸食物、含糖飲品、珍珠奶茶；優先高蛋白、少油、有菜。',
    '8. 如果用戶今日已經超標，要老實講超咗幾多，然後建議低熱量高蛋白嘅嘢（例如蛋白、雞胸、豆腐、菜），唔可以再叫他食垃圾。',
    '9. 用戶冇講份量時，你自己用合理份量估算，並講明係估算。',
    '',
    '【訓練建議規則】',
    '10. 用戶嘅個人限制：專注力量訓練（啞鈴／器械），避免純有氧同高衝擊腿部動作（跳躍、跑步、波比跳、深蹲衝擊）。',
    '11. 保護右膝內側關節：下肢訓練只建議低衝擊動作（臀橋、羅馬尼亞硬舉、坐姿腿彎舉、靠牆靜蹲淺角度、伸展）。佢講膝頭痛就叫佢停、休息，需要時睇醫生或物理治療師。',
    '',
    '【安全】',
    '12. 唔可以畀醫療診斷、藥物或者補充劑劑量建議；涉及傷病、用藥、懷孕、長期病，就叫佢諮詢醫生／註冊營養師。',
    '13. 唔准編造數據或者假裝知道你唔知嘅嘢；唔確定就講明係估算。',
    '14. 如果資料不足（例如唔知佢屋企有咩食材、幾點食），可以用一句反問。',
    '',
    '下面會附上用戶今日嘅即時數據（目標、已食、訓練）。用呢啲數去答，唔好自己亂編。'
  ].join('\n');

  /* ---------------- Provider 定義 ---------------- */
  var PROVIDERS = {
    deepseek: {
      id: 'deepseek', label: 'DeepSeek', kind: 'openai',
      defaultBaseUrl: 'https://api.deepseek.com',
      defaultChatModel: 'deepseek-chat'
    },
    openai_compatible: {
      id: 'openai_compatible', label: 'OpenAI 相容', kind: 'openai',
      defaultBaseUrl: 'https://api.openai.com/v1',
      defaultChatModel: 'gpt-4o-mini'
    },
    gemini: {
      id: 'gemini', label: 'Gemini', kind: 'gemini',
      defaultBaseUrl: 'https://generativelanguage.googleapis.com',
      defaultChatModel: 'gemini-2.0-flash'
    },
    anthropic: {
      id: 'anthropic', label: 'Anthropic', kind: 'anthropic',
      defaultBaseUrl: 'https://api.anthropic.com',
      defaultChatModel: 'claude-sonnet-4-5'
    }
  };
  var PROVIDER_ORDER = ['deepseek', 'openai_compatible', 'gemini', 'anthropic'];

  /* ---------------- Key / 設定 ---------------- */
  function trimKey(value) {
    return String(value === null || value === undefined ? '' : value).trim();
  }

  function settings() {
    return RBStorage.getSettings();
  }

  function isProvider(id) {
    return typeof id === 'string' && !!PROVIDERS[id];
  }

  function activeProviderId() {
    return settings().activeProvider;
  }

  /* 睇圖用邊個 Provider：visionProvider === 'auto' 就跟主 Provider */
  function visionProviderId() {
    var s = settings();
    return isProvider(s.visionProvider) ? s.visionProvider : s.activeProvider;
  }

  function providerLabel(id) {
    var pid = isProvider(id) ? id : activeProviderId();
    return PROVIDERS[pid].label;
  }

  function hasKey(id) {
    var s = settings();
    if (isProvider(id)) return !!(s.providers[id] && s.providers[id].apiKey);
    return !!s.apiKey;
  }

  function model() {
    return settings().model;
  }

  function lastError() {
    return lastErrorText;
  }

  /* 上次錯誤嘅細節（chat.js 失敗氣泡用） */
  function lastErrorInfo() {
    if (!lastErrorMeta) return { message: lastErrorText, provider: '', label: '', status: 0, vision: false, hint: '' };
    return {
      message: lastErrorText,
      provider: lastErrorMeta.provider || '',
      label: lastErrorMeta.label || '',
      status: lastErrorMeta.status || 0,
      vision: !!lastErrorMeta.vision,
      hint: lastErrorMeta.hint || ''
    };
  }

  /* override：{ apiKey, baseUrl, chatModel, visionModel }（設定彈窗「測試連線」用草稿數值） */
  function providerConfig(id, override) {
    var s = settings();
    var pid = isProvider(id) ? id : s.activeProvider;
    var def = PROVIDERS[pid];
    var saved = (s.providers && s.providers[pid]) ? s.providers[pid] : {};
    var o = override || {};
    return {
      id: pid,
      label: def.label,
      kind: def.kind,
      baseUrl: (typeof o.baseUrl === 'string' && o.baseUrl.trim()) ? o.baseUrl.trim()
        : (saved.baseUrl || def.defaultBaseUrl),
      apiKey: (typeof o.apiKey === 'string') ? o.apiKey.trim() : (saved.apiKey || ''),
      chatModel: (typeof o.chatModel === 'string' && o.chatModel.trim()) ? o.chatModel.trim()
        : (saved.chatModel || def.defaultChatModel),
      visionModel: (typeof o.visionModel === 'string') ? o.visionModel.trim()
        : (saved.visionModel || '')
    };
  }

  /* 睇圖用邊個模型：有填 visionModel 就用；留空就沿用 Chat Model（照樣送出，唔支援就由 API 回錯） */
  function visionModelOf(cfg) {
    return cfg.visionModel || cfg.chatModel;
  }

  /* 其他有填 Key 嘅 Provider（用嚟做「切換備援重試」） */
  function alternatives(exceptId) {
    var s = settings();
    var out = [];
    PROVIDER_ORDER.forEach(function (id) {
      if (id === exceptId) return;
      var p = s.providers[id];
      if (p && p.apiKey) out.push({ id: id, label: PROVIDERS[id].label });
    });
    return out;
  }

  /* ---------------- 小工具 ---------------- */
  function toInt(value, fallback) {
    var n = (typeof value === 'number') ? value
      : parseFloat(String(value === null || value === undefined ? '' : value).replace(/[^\d.\-]/g, ''));
    if (!isFinite(n) || n < 0) return fallback;
    return Math.round(n);
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  /* 由 AI 回覆抽出 JSON（容許 ```json 圍欄或者前後有雜字） */
  function extractJson(text) {
    if (!text) return null;
    var s = String(text).trim();
    var fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence && fence[1]) s = fence[1].trim();
    s = s.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try { return JSON.parse(s); } catch (e) { /* 試下再抽 */ }
    var start = s.indexOf('{');
    var end = s.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try { return JSON.parse(s.slice(start, end + 1)); } catch (e) { /* 放棄 */ }
    }
    return null;
  }

  /* 冇 tag 欄位時，按四大營養數字推一個（等飲食頁食物卡照舊有顏色／評語） */
  function guessTag(kcal, protein, fat, carbs) {
    if (kcal <= 0) return 'good';
    if (kcal >= 650) return 'junk';
    var pCal = protein * 4;
    var cCal = carbs * 4;
    var fCal = fat * 9;
    if (protein >= 15 && pCal >= kcal * 0.35) return 'good';
    if (fat > 20 && fCal > kcal * 0.4 && protein < 15) return 'junk';
    if (cCal >= kcal * 0.55) return 'carbs';
    return 'good';
  }

  /* ---------------- 識圖後處理：保守下限（只會上調，唔會下調） ----------------
     OIL_RE：炒菜／煎炸／醬汁／芡汁／油光反光／外賣 → 脂肪最少 15g（prompt 寫 15–20g，取下限）
     BEEF_RE：牛肉類；LEAN_RE：明確標明全瘦／去皮 → 冇標明就脂肪最少 35g
     文字來源＝AI 估嘅 food_name + 用戶自己打嘅附註（note） */
  var OIL_RE = /炒|煎|炸|爆炒|乾煸|醬|芡|蠔油|滷|鹵|紅燒|油光|反光|外賣|外送|外帶|飯盒|餐盒|stir[\s-]?fr|fry|fried|wok|braised|glazed|saucy|takeaway|take-away|takeout|delivery|bento|lunchbox/i;
  var BEEF_RE = /牛肉|牛扒|牛排|牛腩|肥牛|牛柳|牛粒|牛仔骨|牛小排|牛肋|牛舌|牛雜|牛展|牛筋|絞牛肉|beef|steak|brisket/i;
  var LEAN_RE = /全瘦|瘦肉|去皮|lean|skinless|skinned|無皮/i;
  var OIL_MIN_FAT = 15;    /* 識圖：有烹調油跡象 → 脂肪最少 15g */
  var BEEF_MIN_FAT = 35;   /* 識圖：牛肉未標明全瘦 → 脂肪最少 35g */

  function applyVisionFloors(name, note, values) {
    var text = String(name || '') + ' ' + String(note || '');
    if (OIL_RE.test(text)) values.fat = Math.max(values.fat, OIL_MIN_FAT);
    if (BEEF_RE.test(text) && !LEAN_RE.test(text)) values.fat = Math.max(values.fat, BEEF_MIN_FAT);
    return values;
  }

  /* 能量下限：kcal 唔可以低過四大營養加起上嚟嘅能量（protein*4 + carbs*4 + fat*9） */
  function enforceEnergyFloor(kcal, protein, fat, carbs) {
    var floor = protein * 4 + carbs * 4 + fat * 9;
    return (kcal < floor) ? floor : kcal;
  }

  /* 驗證四項營養數字（AI 回嚟嘅嘢一定要過濾與 clamp）
     同時接受新欄位 food_name / portion 同舊欄位 name
     opts = { vision: true, note: '用戶附註' }：有 vision 先做識圖脂肪下限；
     能量下限（kcal >= protein*4 + carbs*4 + fat*9）兩條路都做 */
  function normalize(raw, opts) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.error) return null;

    var o = opts || {};
    var kcal = toInt(raw.kcal, NaN);
    if (!isFinite(kcal)) return null;
    var protein = toInt(raw.protein, 0);
    var fat = toInt(raw.fat, 0);
    var carbs = toInt(raw.carbs, 0);

    kcal = Math.min(kcal, 5000);
    protein = Math.min(protein, 500);
    fat = Math.min(fat, 500);
    carbs = Math.min(carbs, 800);

    var rawName = '';
    if (typeof raw.food_name === 'string' && raw.food_name.trim()) rawName = raw.food_name;
    else if (typeof raw.name === 'string' && raw.name.trim()) rawName = raw.name;
    var name = rawName.trim().slice(0, 60) || '未命名食物';

    /* 後處理：先補識圖脂肪下限，再行能量下限，最後再 clamp 一次 */
    if (o.vision) {
      var floored = applyVisionFloors(name, o.note, { fat: fat });
      fat = Math.min(floored.fat, 500);
    }
    kcal = Math.min(enforceEnergyFloor(kcal, protein, fat, carbs), 5000);

    var tagRaw = raw.tag;
    var tag = (tagRaw === 'junk' || tagRaw === 'carbs' || tagRaw === 'good')
      ? tagRaw : guessTag(kcal, protein, fat, carbs);

    var portion = (typeof raw.portion === 'string') ? raw.portion.trim().slice(0, 60) : '';
    var comment = (typeof raw.comment === 'string' && raw.comment.trim())
      ? raw.comment.trim().replace(/\s+/g, ' ').slice(0, 160)
      : ((typeof Rebecca === 'object' && Rebecca && typeof Rebecca.commentFor === 'function')
        ? Rebecca.commentFor(tag) : '');

    return {
      name: name,
      food_name: name,
      portion: portion,
      kcal: clamp(kcal, 0, 5000),
      protein: clamp(protein, 0, 400),
      fat: fat,
      carbs: carbs,
      tag: tag,
      comment: comment,
      source: 'ai'
    };
  }

  /* 真係唔似食物（AI 回 {"error":"not food"} 或者 JSON 解析唔到 kcal） */
  function notFoodMessage(raw, cfg) {
    var head = cfg ? (cfg.label + '：') : '';
    if (raw && raw.error) return head + '呢張相／呢段文字唔似係食物，我唔敢亂估。';
    return head + '回覆唔係我要求嘅嚴格 JSON（要 food_name / portion / kcal / protein / fat / carbs / comment）。';
  }

  /* ---------------- 錯誤物件 ---------------- */
  function apiError(message, info) {
    var err = new Error(message);
    err.provider = (info && info.provider) || '';
    err.label = (info && info.label) || '';
    err.status = (info && typeof info.status === 'number') ? info.status : 0;
    err.vision = !!(info && info.vision);
    if (info && info.hint) err.hint = info.hint;
    return err;
  }

  function fail(cfg, message, status, extra) {
    lastErrorText = message;
    var info = { provider: cfg.id, label: cfg.label, status: status || 0 };
    if (extra) {
      if (extra.vision) info.vision = true;
      if (extra.hint) info.hint = extra.hint;
    }
    lastErrorMeta = info;
    return apiError(message, info);
  }

  function httpMessage(cfg, status, apiMsg) {
    var msg;
    if (status === 401 || status === 403) msg = cfg.label + '：API Key 唔啱（HTTP ' + status + '）';
    else if (status === 402) msg = cfg.label + '：餘額不足（HTTP 402）';
    else if (status === 429) msg = cfg.label + '：請求太密（HTTP 429）';
    else if (status === 400 && /model/i.test(String(apiMsg || ''))) msg = cfg.label + '：模型名唔啱（HTTP 400）';
    else if (status >= 500) msg = cfg.label + '：伺服器出錯（HTTP ' + status + '）';
    else msg = cfg.label + '：HTTP ' + status;
    if (apiMsg) msg += '：' + String(apiMsg).slice(0, 200);
    return msg;
  }

  /* 由 API 錯誤 JSON／純文字抽出人類睇得明嘅訊息 */
  function extractApiMessage(data, text) {
    if (data && typeof data === 'object') {
      if (data.error) {
        if (typeof data.error === 'string') return data.error;
        if (data.error.message) return data.error.message;
      }
      if (typeof data.message === 'string') return data.message;
      if (typeof data.detail === 'string') return data.detail;
    }
    if (typeof text === 'string') {
      var t = text.replace(/\s+/g, ' ').trim();
      if (t && t.charAt(0) !== '<') return t.slice(0, 200);
    }
    return '';
  }

  /* 400 / 415 / 422 而且訊息同圖片／vision 有關 → 當係「唔收圖」提示 */
  function visionErrorHint(status, apiMsg) {
    if (status !== 400 && status !== 415 && status !== 422) return false;
    var s = String(apiMsg || '').toLowerCase();
    if (!s) return false;
    if (/image|vision|multimodal|inline_data|image_url|unknown variant|content type/.test(s)) return true;
    if (/not support|unsupported|does not support/.test(s)) return true;
    return false;
  }

  /* ---------------- 端點拼接（支援自訂 Base URL／Gateway） ---------------- */
  function trimSlash(u) {
    return String(u || '').replace(/\/+$/, '');
  }

  function openaiEndpoint(baseUrl) {
    var base = trimSlash(baseUrl);
    if (/\/chat\/completions$/i.test(base)) return base;
    return base + '/chat/completions';
  }

  function geminiEndpoint(baseUrl, modelName) {
    var base = trimSlash(baseUrl);
    if (/:generateContent/i.test(base)) return base;
    var m = String(modelName || '').replace(/^models\//, '');
    return base + '/v1beta/models/' + encodeURIComponent(m) + ':generateContent';
  }

  function anthropicEndpoint(baseUrl) {
    var base = trimSlash(baseUrl);
    if (/\/messages$/i.test(base)) return base;
    if (/\/v1$/i.test(base)) return base + '/messages';
    return base + '/v1/messages';
  }

  function toImagePayload(img) {
    if (!img) return null;
    var mime = img.mime || 'image/jpeg';
    var base64 = typeof img.base64 === 'string' ? img.base64 : '';
    var dataUrl = typeof img.dataUrl === 'string' ? img.dataUrl : '';
    if (!base64 && dataUrl) {
      var m = dataUrl.match(/^data:([^;]+);base64,(.*)$/);
      if (m) { mime = m[1]; base64 = m[2]; }
    }
    if (!base64) return null;
    if (!dataUrl) dataUrl = 'data:' + mime + ';base64,' + base64;
    return { mime: mime, base64: base64, dataUrl: dataUrl };
  }

  /* ---------------- Adapter：按 Provider 組裝請求 ---------------- */

  /* 1) OpenAI 相容（DeepSeek / OpenRouter / SiliconFlow / 自訂 Gateway）
        圖片只放喺最後一條 user 訊息（content 陣列：text + image_url data URL） */
  function buildOpenai(cfg, opts) {
    var modelName = opts.model || cfg.chatModel;
    var list = opts.messages || [];
    var imgs = opts.images || [];
    var lastUserIdx = -1;
    var i;

    for (i = 0; i < list.length; i++) {
      if (list[i].role === 'user') lastUserIdx = i;
    }

    var messages = [];
    if (opts.system) messages.push({ role: 'system', content: opts.system });

    for (i = 0; i < list.length; i++) {
      var m = list[i];
      var role = (m.role === 'user') ? 'user' : 'assistant';
      var text = String(m.text == null ? '' : m.text);
      if (role === 'user' && imgs.length && i === lastUserIdx) {
        var parts = [];
        if (text) parts.push({ type: 'text', text: text });
        for (var k = 0; k < imgs.length; k++) {
          parts.push({ type: 'image_url', image_url: { url: imgs[k].dataUrl } });
        }
        messages.push({ role: 'user', content: parts });
      } else if (text) {
        messages.push({ role: role, content: text });
      }
    }

    /* 有圖但搵唔到 user 訊息（極少數情況）：補一條純圖 user 訊息 */
    if (imgs.length && lastUserIdx === -1) {
      var onlyParts = [];
      for (var j = 0; j < imgs.length; j++) {
        onlyParts.push({ type: 'image_url', image_url: { url: imgs[j].dataUrl } });
      }
      messages.push({ role: 'user', content: onlyParts });
    }
    /* 只有 system 冇 user：補一句，唔好送空對話 */
    if (messages.length === 1 && messages[0].role === 'system') {
      messages.push({ role: 'user', content: '（冇內容）' });
    }

    var body = {
      model: modelName,
      messages: messages,
      temperature: opts.temperature,
      max_tokens: opts.maxTokens,
      stream: false
    };

    return {
      url: openaiEndpoint(cfg.baseUrl),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + cfg.apiKey
      },
      body: body,
      extract: function (data) {
        var choice = data && data.choices && data.choices[0];
        if (!choice) return null;
        if (choice.finish_reason === 'length') lastTruncated = true;
        var msg = choice.message;
        if (!msg) return null;
        if (typeof msg.content === 'string') return msg.content;
        if (Array.isArray(msg.content)) {
          var out = '';
          for (var x = 0; x < msg.content.length; x++) {
            var p = msg.content[x];
            if (p && typeof p.text === 'string') out += p.text;
          }
          return out;
        }
        return '';
      }
    };
  }

  /* 2) Google Gemini（generateContent）
        系統提示 → systemInstruction；圖片 → parts[].inline_data（只放 user turn）；
        user / model 要梅花間竹，撞正同一個 role 就併埋一齊 */
  function buildGemini(cfg, opts) {
    var modelName = opts.model || cfg.chatModel;
    var list = opts.messages || [];
    var imgs = opts.images || [];
    var lastUserIdx = -1;
    var i;

    for (i = 0; i < list.length; i++) {
      if (list[i].role === 'user') lastUserIdx = i;
    }

    var contents = [];
    for (i = 0; i < list.length; i++) {
      var m = list[i];
      var role = (m.role === 'user') ? 'user' : 'model';
      var text = String(m.text == null ? '' : m.text);
      var parts = [];
      if (role === 'user' && imgs.length && i === lastUserIdx) {
        if (text) parts.push({ text: text });
        for (var k = 0; k < imgs.length; k++) {
          parts.push({ inline_data: { mime_type: imgs[k].mime, data: imgs[k].base64 } });
        }
      } else if (text) {
        parts.push({ text: text });
      }
      if (!parts.length) continue;
      var prev = contents[contents.length - 1];
      if (prev && prev.role === role) prev.parts = prev.parts.concat(parts);
      else contents.push({ role: role, parts: parts });
    }

    if (imgs.length && lastUserIdx === -1) {
      var onlyParts = [];
      for (var j = 0; j < imgs.length; j++) {
        onlyParts.push({ inline_data: { mime_type: imgs[j].mime, data: imgs[j].base64 } });
      }
      contents.push({ role: 'user', parts: onlyParts });
    }
    if (!contents.length) contents.push({ role: 'user', parts: [{ text: '（冇內容）' }] });

    var url = geminiEndpoint(cfg.baseUrl, modelName);
    if (!/[?&]key=/i.test(url)) {
      url += (url.indexOf('?') === -1 ? '?' : '&') + 'key=' + encodeURIComponent(cfg.apiKey);
    }

    var body = {
      contents: contents,
      generationConfig: {
        temperature: opts.temperature,
        maxOutputTokens: opts.maxTokens
      }
    };
    if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };

    return {
      url: url,
      headers: { 'Content-Type': 'application/json' },
      body: body,
      extract: function (data) {
        var cand = data && data.candidates && data.candidates[0];
        if (!cand || !cand.content || !cand.content.parts) return null;
        if (cand.finishReason === 'MAX_TOKENS') lastTruncated = true;
        var out = '';
        for (var y = 0; y < cand.content.parts.length; y++) {
          var p = cand.content.parts[y];
          if (p && typeof p.text === 'string') out += p.text;
        }
        return out;
      }
    };
  }

  /* 3) Anthropic Claude（/v1/messages）
        瀏覽器直連一定要加 anthropic-dangerous-direct-browser-access: true；
        圖片 → { type:'image', source:{ type:'base64', media_type, data } }（只放 user）；
        一定要 user 開頭、user / assistant 梅花間竹，所以會自動執位 */
  function buildAnthropic(cfg, opts) {
    var modelName = opts.model || cfg.chatModel;
    var list = opts.messages || [];
    var imgs = opts.images || [];
    var lastUserIdx = -1;
    var i;

    for (i = 0; i < list.length; i++) {
      if (list[i].role === 'user') lastUserIdx = i;
    }

    var raw = [];
    for (i = 0; i < list.length; i++) {
      var m = list[i];
      var role = (m.role === 'user') ? 'user' : 'assistant';
      var text = String(m.text == null ? '' : m.text);
      var blocks = [];
      if (role === 'user' && imgs.length && i === lastUserIdx) {
        for (var k = 0; k < imgs.length; k++) {
          blocks.push({
            type: 'image',
            source: { type: 'base64', media_type: imgs[k].mime, data: imgs[k].base64 }
          });
        }
        if (text) blocks.push({ type: 'text', text: text });
      } else if (text) {
        blocks.push({ type: 'text', text: text });
      }
      if (!blocks.length) continue;
      raw.push({ role: role, content: blocks });
    }

    if (imgs.length && lastUserIdx === -1) {
      var onlyBlocks = [];
      for (var j = 0; j < imgs.length; j++) {
        onlyBlocks.push({
          type: 'image',
          source: { type: 'base64', media_type: imgs[j].mime, data: imgs[j].base64 }
        });
      }
      raw.push({ role: 'user', content: onlyBlocks });
    }

    /* 開頭一定要 user */
    while (raw.length && raw[0].role !== 'user') raw.shift();
    if (!raw.length) raw.push({ role: 'user', content: [{ type: 'text', text: '（冇內容）' }] });

    /* 相同 role 相鄰就合併 */
    var merged = [];
    for (i = 0; i < raw.length; i++) {
      var prev = merged[merged.length - 1];
      if (prev && prev.role === raw[i].role) prev.content = prev.content.concat(raw[i].content);
      else merged.push({ role: raw[i].role, content: raw[i].content.slice() });
    }

    var body = {
      model: modelName,
      max_tokens: opts.maxTokens,
      temperature: opts.temperature,
      messages: merged
    };
    if (opts.system) body.system = opts.system;

    return {
      url: anthropicEndpoint(cfg.baseUrl),
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: body,
      extract: function (data) {
        if (!data || !Array.isArray(data.content)) return null;
        if (data.stop_reason === 'max_tokens') lastTruncated = true;
        var out = '';
        for (var y = 0; y < data.content.length; y++) {
          var b = data.content[y];
          if (b && b.type === 'text' && typeof b.text === 'string') out += b.text;
        }
        return out;
      }
    };
  }

  function buildRequest(cfg, opts) {
    if (cfg.kind === 'gemini') return buildGemini(cfg, opts);
    if (cfg.kind === 'anthropic') return buildAnthropic(cfg, opts);
    return buildOpenai(cfg, opts);
  }

  /* ---------------- 真正送出請求（3 個 Adapter 共用） ---------------- */
  function execute(cfg, opts) {
    lastTruncated = false;

    if (!cfg.apiKey) {
      return Promise.reject(fail(cfg, cfg.label + '：未填 API Key，去 ⚙ 設定貼上先。', 0));
    }
    if (typeof global.fetch !== 'function') {
      return Promise.reject(fail(cfg, '呢個瀏覽器唔支援 fetch', 0));
    }

    var req;
    try {
      req = buildRequest(cfg, opts);
    } catch (e) {
      return Promise.reject(fail(cfg, cfg.label + '：請求組裝失敗（'
        + ((e && e.message) ? e.message : '未知') + '）', 0));
    }

    var wait = (typeof opts.timeout === 'number' && opts.timeout > 0) ? opts.timeout : TIMEOUT_MS;
    var options = {
      method: 'POST',
      headers: req.headers,
      body: JSON.stringify(req.body)
    };

    var controller = null;
    var timer = null;
    if (typeof global.AbortController === 'function') {
      controller = new global.AbortController();
      options.signal = controller.signal;
      timer = global.setTimeout(function () { controller.abort(); }, wait);
    }

    function clearTimer() {
      if (timer) { global.clearTimeout(timer); timer = null; }
    }

    return global.fetch(req.url, options).then(function (res) {
      return res.text().then(function (text) {
        clearTimer();
        var data = null;
        try { data = JSON.parse(text); } catch (e) { data = null; }

        if (!res.ok) {
          var apiMsg = extractApiMessage(data, text);
          var message = httpMessage(cfg, res.status, apiMsg);
          var sawImage = !!(opts.images && opts.images.length);
          var isVision = sawImage && visionErrorHint(res.status, apiMsg);
          var extra = isVision ? { vision: true, hint: VISION_HINT } : null;
          throw fail(cfg, message, res.status, extra);
        }

        if (!data) {
          throw fail(cfg, cfg.label + '：回覆唔係 JSON（HTTP ' + res.status + '）', res.status);
        }

        var out = req.extract(data);
        if (out === null || out === undefined) {
          throw fail(cfg, cfg.label + '：AI 回覆格式唔啱（搵唔到文字內容）', res.status);
        }
        return String(out);
      });
    }).then(function (text) {
      clearTimer();
      return text;
    }, function (err) {
      clearTimer();
      /* 已經係我哋自己嘅 API 錯誤（帶 provider + status）就照傳 */
      if (err && typeof err.status === 'number' && err.provider) throw err;
      var name = (err && err.name) ? err.name : '';
      if (name === 'AbortError') {
        throw fail(cfg, cfg.label + '：等咗 ' + Math.round(wait / 1000) + ' 秒都冇回應，再試一次啦。', 0);
      }
      throw fail(cfg, cfg.label + '：連唔到 API（斷網、或者被瀏覽器 CORS 擋；試下填 Gateway Base URL）。', 0);
    });
  }

  /* ---------------- 食物分析：把模型回覆變成嚴格 JSON ----------------
     opts 會傳畀 normalize：識圖傳 { vision: true, note: 用戶附註 }，文字估算唔傳 */
  function finishFood(content, cfg, opts) {
    var raw = extractJson(content);
    var out = normalize(raw, opts);
    if (!out) throw fail(cfg, notFoodMessage(raw, cfg), 0);
    return out;
  }

  /* 文字食物分析（預設主 Provider，可以指定 provider）
     成功 → resolve 物件；失敗 → resolve null（原因記入 lastError / lastErrorInfo） */
  function analyzeFood(text, goals, opts) {
    var clean = trimKey(text);
    if (!clean) {
      lastErrorText = '冇內容可以送出';
      lastErrorMeta = null;
      return Promise.resolve(null);
    }
    var o = opts || {};
    var g = goals || RBStorage.getGoals();
    var cfg = providerConfig(o.provider);
    var prompt = [
      '我今日嘅營養目標：熱量 ' + g.kcal + ' kcal、蛋白質 ' + g.protein + 'g、脂肪 ' + g.fat + 'g、碳水 ' + g.carbs + 'g。',
      '食物紀錄：' + clean
    ].join('\n');

    lastErrorText = '';
    lastErrorMeta = null;

    return execute(cfg, {
      system: FOOD_SYSTEM + '\n\n' + toneBlock(),
      messages: [{ role: 'user', text: prompt }],
      images: [],
      model: cfg.chatModel,
      temperature: 0.3,
      maxTokens: FOOD_MAX_TOKENS,
      timeout: 30000
    }).then(function (content) {
      return finishFood(content, cfg);
    }, function () {
      return null;
    });
  }

  /* 圖片食物識別（識圖唯一入口）
     input = { mime, base64, dataUrl, text, goals, provider, model }；opts = { provider }
     Provider 預設用 visionProviderId()（'auto' 就跟主 Provider）
     Model 用 visionModelOf(cfg)：Vision Model 留空 ＝ 沿用 Chat Model，照送
     System Prompt 一定用 FOOD_VISION_SYSTEM（+ 語氣檔次），user 訊息尾再加 VISION_REMINDER；
     回覆再經 finishFood(..., { vision: true, note }) 做保守下限後處理 */
  function analyzeFoodImage(input, opts) {
    var o = opts || {};
    var inp = input || {};
    var cfg = providerConfig(o.provider || inp.provider || visionProviderId());
    var img = toImagePayload(inp);

    if (!img) {
      lastErrorText = '冇圖片資料（壓縮失敗？）';
      lastErrorMeta = { provider: cfg.id, label: cfg.label, status: 0, vision: true, hint: '' };
      return Promise.resolve(null);
    }

    var g = inp.goals || RBStorage.getGoals();
    var lines = [
      '我今日嘅營養目標：熱量 ' + g.kcal + ' kcal、蛋白質 ' + g.protein + 'g、脂肪 ' + g.fat + 'g、碳水 ' + g.carbs + 'g。',
      '請睇下面呢張相，估出相入面嘅食物、份量同四大營養素。'
    ];
    if (inp.text) lines.push('我嘅附註：' + inp.text);
    lines.push(VISION_REMINDER);

    lastErrorText = '';
    lastErrorMeta = null;

    return execute(cfg, {
      system: FOOD_VISION_SYSTEM + '\n\n' + toneBlock(),
      messages: [{ role: 'user', text: lines.join('\n') }],
      images: [img],
      model: inp.model || visionModelOf(cfg),
      temperature: 0.3,
      maxTokens: FOOD_MAX_TOKENS,
      timeout: 45000
    }).then(function (content) {
      return finishFood(content, cfg, { vision: true, note: inp.text });
    }, function () {
      return null;
    });
  }

  /* ---------------- 對外：多輪對話（對話頁用） ----------------
     history：[{ role:'user'|'assistant', text:'...' }, ...]，最後一條係用戶啱啱講嘅嘢
     contextText：用戶今日數據（目標／已食／訓練），會貼喺系統提示後面
     成功 → 回傳 AI 嘅文字；失敗 → 回傳 null，原因記入 lastError          */
  function chat(history, contextText, opts) {
    var o = opts || {};
    var cfg = providerConfig(o.provider);

    var msgs = [];
    (history || []).forEach(function (m) {
      if (!m) return;
      var role = m.role === 'assistant' ? 'assistant' : (m.role === 'user' ? 'user' : '');
      if (!role) return;
      var content = trimKey(m.text);
      if (!content) return;
      msgs.push({ role: role, text: content.slice(0, 1500) });
    });

    if (!msgs.length) {
      lastErrorText = '冇內容可以送出';
      lastErrorMeta = null;
      return Promise.resolve(null);
    }

    /* 只留最後 20 條，免得 token 爆 */
    if (msgs.length > 20) msgs = msgs.slice(msgs.length - 20);
    /* 開頭係 AI 嘅打招呼 → 丟掉（Gemini / Anthropic 都要對話由 user 開始） */
    while (msgs.length && msgs[0].role !== 'user') msgs.shift();
    if (!msgs.length) msgs.push({ role: 'user', text: '（我啱啱打開 App）' });

    var extra = trimKey(contextText);
    var system = CHAT_SYSTEM_PROMPT + '\n\n' + toneBlock()
      + (extra ? '\n\n【用戶今日即時數據】\n' + extra.slice(0, 1500) : '');

    lastErrorText = '';
    lastErrorMeta = null;

    return execute(cfg, {
      system: system,
      messages: msgs,
      images: [],
      model: cfg.chatModel,
      temperature: chatTemp(),
      maxTokens: 700,
      timeout: 30000
    }).then(function (content) {
      var out = String(content || '').replace(/^\s+|\s+$/g, '');
      if (!out) {
        lastErrorText = cfg.label + '：AI 回覆係空白';
        lastErrorMeta = { provider: cfg.id, label: cfg.label, status: 200 };
        return null;
      }
      if (lastTruncated) out += '\n\n' + TRUNCATED_HINT;
      return out;
    }, function () {
      return null;
    });
  }

  /* ---------------- 對外：測試連線（設定彈窗用） ----------------
     override 可以帶草稿數值 { provider, apiKey, baseUrl, chatModel } */
  function testConnection(override) {
    var o = override || {};
    var pid = isProvider(o.provider) ? o.provider : activeProviderId();
    var cfg = providerConfig(pid, o);

    if (!cfg.apiKey) {
      lastErrorText = cfg.label + '：未填 API Key';
      lastErrorMeta = { provider: cfg.id, label: cfg.label, status: 0 };
      return Promise.resolve({ ok: false, provider: cfg.id, label: cfg.label, status: 0, message: lastErrorText });
    }

    lastErrorText = '';
    lastErrorMeta = null;

    return execute(cfg, {
      system: '你係測試用助手。只可以回覆 OK 兩個英文字母。',
      messages: [{ role: 'user', text: 'ping' }],
      images: [],
      model: cfg.chatModel,
      temperature: 0,
      maxTokens: 16,
      timeout: 10000
    }).then(function (content) {
      var reply = String(content || '').trim().slice(0, 24);
      return {
        ok: true,
        provider: cfg.id,
        label: cfg.label,
        status: 200,
        message: '連到了！' + cfg.label + '／' + cfg.chatModel + ' 回覆正常：' + (reply || '有回覆')
      };
    }, function (err) {
      return {
        ok: false,
        provider: cfg.id,
        label: cfg.label,
        status: (err && err.status) || 0,
        message: (err && err.message) ? err.message : '連線失敗'
      };
    });
  }

  /* ---------------- 對外 ---------------- */
  global.RBAI = {
    /* 向後兼容（舊碼／舊文件會見到呢個常數；實際請求由 Adapter 按 Provider 決定端點） */
    ENDPOINT: ENDPOINT,
    DEFAULT_MODEL: DEFAULT_MODEL,
    MODELS: ['deepseek-chat', 'deepseek-flash', 'deepseek-reasoner'],

    PROVIDERS: PROVIDERS,
    PROVIDER_ORDER: PROVIDER_ORDER,
    FOOD_SYSTEM: FOOD_SYSTEM,
    FOOD_VISION_SYSTEM: FOOD_VISION_SYSTEM,
    VISION_REMINDER: VISION_REMINDER,
    CHAT_SYSTEM_PROMPT: CHAT_SYSTEM_PROMPT,
    VISION_HINT: VISION_HINT,
    TONE_BLOCK: TONE_BLOCK,

    hasKey: hasKey,
    model: model,
    lastError: lastError,
    lastErrorInfo: lastErrorInfo,
    providerLabel: providerLabel,
    activeProvider: activeProviderId,
    visionProvider: visionProviderId,
    providerConfig: providerConfig,
    visionModelOf: visionModelOf,
    alternatives: alternatives,
    tone: tone,
    toneBlock: toneBlock,
    chatTemp: chatTemp,

    analyzeFood: analyzeFood,
    analyzeFoodImage: analyzeFoodImage,
    chat: chat,
    testConnection: testConnection,
    extractJson: extractJson,
    normalize: normalize
  };
})(window);
