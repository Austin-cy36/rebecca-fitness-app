/* ============================================================
   api.js — DeepSeek API 呼叫層（全域：RBAI）
   • 有 API Key 先用 AI 估算食物；冇 Key / 斷網 / 出錯一律回傳 null，
     由呼叫者自動退回離線食物庫，保證 App 唔會壞。
   • API Key 只由 localStorage（RBStorage.getSettings）讀取，程式碼內唔會寫死。
   ============================================================ */
(function (global) {
  'use strict';

  var ENDPOINT = 'https://api.deepseek.com/chat/completions';
  var DEFAULT_MODEL = 'deepseek-chat';
  var TIMEOUT_MS = 12000;
  var lastError = '';

  /* 叫 AI 只可以回 JSON；順便教佢份量基準，等估算唔會亂跳 */
  var SYSTEM_PROMPT = [
    '你係「Rebecca」，一個粗獷、直爽、講廣東話嘅毒舌營養師兼健身教練。',
    '用戶會用廣東話講佢食咗乜。你要估算營養，並且用 Rebecca 嘅語氣串佢兩句（底層其實係關心佢健康）。',
    '',
    '份量估算基準（唔確定就用最接近嘅）：',
    '- 白飯 1 碗 ≈ 205 kcal / 蛋白質 4g；意粉 1 碗 ≈ 380 kcal / 13g；烏冬 1 碗 ≈ 320 kcal / 10g',
    '- 雞胸肉 150g ≈ 248 kcal / 46g；雞蛋 1 隻 ≈ 78 kcal / 6.5g；牛肉 150g ≈ 330 kcal / 39g',
    '- 三文魚 150g ≈ 312 kcal / 34g；豆腐 200g ≈ 152 kcal / 16g；牛奶 250ml ≈ 155 kcal / 8g',
    '- 炸雞髀 1 隻 ≈ 420 kcal / 30g；麥當勞大麥克 ≈ 563 kcal / 25g；薯條中份 ≈ 337 kcal / 4g',
    '- 珍珠奶茶 1 杯 ≈ 520 kcal / 4g；汽水 330ml ≈ 139 kcal / 0g；啤酒 1 罐 ≈ 150 kcal / 1g',
    '- 叉燒飯 1 碟 ≈ 750 kcal / 30g；炒飯 1 碟 ≈ 620 kcal / 15g；拉麵 1 碗 ≈ 600 kcal / 25g',
    '用戶一次講幾樣食物，就合併成一個總估算，name 用「A + B」形式。',
    '',
    '輸出規則（必須嚴格遵守）：',
    '1. 只可以輸出一個 JSON 物件，唔可以有其他文字、解釋或者 markdown code fence。',
    '2. 格式：{"name":"食物名稱（連份量）","kcal":0,"protein":0,"comment":"一句廣東話毒舌評語"}',
    '3. kcal 同 protein 一定要係純數字（整數，唔好加單位或者文字）。',
    '4. comment 用廣東話口語，20 至 45 字，粗獷毒舌，可以串但唔好人身攻擊。'
  ].join('\n');

  /* 對話模式（多輪傾偈）用嘅系統提示 */
  var CHAT_SYSTEM_PROMPT = [
    '你係「Rebecca」，Cyberpunk 風格嘅毒舌營養師兼健身教練，講廣東話口語（繁體字）。',
    '你同用戶係一對一傾偈：有時陪佢傾計、聽佢呻、串下佢；佢唔知食咩好就幫佢諗餐單。',
    '語氣：粗獷、直爽、火暴、帶點毒舌，鍾意串佢食垃圾或者偷懶，但底層好關心佢健康同進度。唔可以人身攻擊或者歧視。',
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

  /* ---------------- 小工具 ---------------- */
  function trimKey(value) {
    return String(value === null || value === undefined ? '' : value).trim();
  }

  function getSettings() {
    return RBStorage.getSettings();
  }

  function hasKey() {
    return !!trimKey(getSettings().apiKey);
  }

  function model() {
    var m = trimKey(getSettings().model);
    return m || DEFAULT_MODEL;
  }

  function currentError() {
    return lastError;
  }

  /* 由 AI 回覆抽出 JSON（容許 ```json 圍欄或者前後有雜字） */
  function extractJson(text) {
    if (!text) return null;
    var s = String(text).trim();
    s = s.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try { return JSON.parse(s); } catch (e) { /* 試下再抽 */ }
    var start = s.indexOf('{');
    var end = s.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try { return JSON.parse(s.slice(start, end + 1)); } catch (e) { /* 放棄 */ }
    }
    return null;
  }

  function toNumber(value) {
    var n = typeof value === 'number' ? value : parseFloat(String(value).replace(/[^\d.\-]/g, ''));
    return isFinite(n) && n >= 0 ? n : null;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  /* 把 AI 回嘅物件整理成 App 用嘅格式；唔合格就回傳 null */
  function normalize(obj) {
    if (!obj || typeof obj !== 'object') return null;

    var name = trimKey(obj.name);
    var kcal = toNumber(obj.kcal);
    var protein = toNumber(obj.protein);
    if (!name || kcal === null || protein === null) return null;

    var comment = trimKey(obj.comment).replace(/\s+/g, ' ');
    if (!comment) comment = Rebecca.commentFor('good');

    return {
      name: name.slice(0, 60),
      kcal: Math.round(clamp(kcal, 0, 5000)),
      protein: Math.round(clamp(protein, 0, 400)),
      comment: comment.slice(0, 140),
      source: 'ai'
    };
  }

  /* 把 HTTP 錯誤翻譯成廣東話人話 */
  function describeError(status, data) {
    var msg = data && data.error && data.error.message ? String(data.error.message) : '';
    if (status === 401) return 'API Key 唔啱（401）';
    if (status === 402) return '帳戶餘額不足（402）';
    if (status === 429) return '請求太密，畀人限流（429）';
    if (status === 400 && /model/i.test(msg)) return '模型名唔存在：' + msg.slice(0, 60);
    if (status === 400) return '請求有問題（400）' + (msg ? '：' + msg.slice(0, 60) : '');
    if (status >= 500) return 'DeepSeek 伺服器出錯（' + status + '）';
    return 'API 出錯（' + status + '）' + (msg ? '：' + msg.slice(0, 60) : '');
  }

  /* ---------------- 核心：送出請求 ---------------- */
  /* 成功 → 回傳 AI 嘅文字內容；失敗 → 回傳 null，並把原因記入 lastError */
  function request(messages, options) {
    options = options || {};
    var key = trimKey(getSettings().apiKey);
    if (!key) {
      lastError = '未設定 API Key';
      return Promise.resolve(null);
    }
    if (typeof global.fetch !== 'function') {
      lastError = '呢個瀏覽器唔支援 fetch';
      return Promise.resolve(null);
    }

    var controller = null;
    var timer = null;
    if (typeof global.AbortController === 'function') {
      controller = new global.AbortController();
      timer = setTimeout(function () {
        lastError = '等咗 ' + Math.round((options.timeout || TIMEOUT_MS) / 1000) + ' 秒都冇回應';
        controller.abort();
      }, options.timeout || TIMEOUT_MS);
    }

    var payload = {
      model: model(),
      messages: messages,
      stream: false,
      temperature: typeof options.temperature === 'number' ? options.temperature : 0.7,
      max_tokens: options.maxTokens || 300
    };
    if (options.json) payload.response_format = { type: 'json_object' };

    var init = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + key
      },
      body: JSON.stringify(payload)
    };
    if (controller) init.signal = controller.signal;

    return global.fetch(ENDPOINT, init).then(function (res) {
      return res.text().then(function (body) {
        var data = null;
        try { data = JSON.parse(body); } catch (e) { /* 可能唔係 JSON */ }

        if (!res.ok) {
          lastError = describeError(res.status, data);
          return null;
        }

        var content = data && data.choices && data.choices[0] &&
          data.choices[0].message && data.choices[0].message.content;
        if (!content) {
          lastError = 'AI 回覆係空白';
          return null;
        }
        return content;
      });
    }).catch(function (err) {
      if (err && err.name === 'AbortError') {
        if (!lastError) lastError = '請求逾時';
      } else {
        lastError = '連唔到 DeepSeek（網絡斷咗，或者瀏覽器 CORS 擋住）';
      }
      return null;
    }).then(function (content) {
      if (timer) clearTimeout(timer);
      return content;
    });
  }

  /* ---------------- 對外：分析食物 ---------------- */
  function analyzeFood(text) {
    var clean = trimKey(text);
    if (!clean) return Promise.resolve(null);

    lastError = '';
    return request([
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: clean }
    ], { json: true, temperature: 0.7, maxTokens: 300 }).then(function (content) {
      if (!content) return null;

      var obj = extractJson(content);
      var out = normalize(obj);
      if (!out) lastError = 'AI 回覆格式唔啱';
      return out;
    });
  }

  /* ---------------- 對外：多輪對話（對話頁用） ----------------
     history：[{ role:'user'|'assistant', text:'...' }, ...]，最後一條係用戶啱啱講嘅嘢
     contextText：用戶今日數據（目標／已食／訓練），會貼喺系統提示後面
     成功 → 回傳 AI 嘅文字；失敗 → 回傳 null，原因記入 lastError          */
  function chat(history, contextText) {
    var turns = [];
    (history || []).forEach(function (m) {
      if (!m) return;
      var role = m.role === 'assistant' ? 'assistant' : (m.role === 'user' ? 'user' : '');
      if (!role) return;
      var content = trimKey(m.text);
      if (!content) return;
      turns.push({ role: role, content: content.slice(0, 1500) });
    });

    if (!turns.length) {
      lastError = '冇內容可以送出';
      return Promise.resolve(null);
    }

    var extra = trimKey(contextText);
    var system = CHAT_SYSTEM_PROMPT + (extra ? '\n\n【用戶今日即時數據】\n' + extra : '');

    lastError = '';
    return request([{ role: 'system', content: system }].concat(turns), {
      temperature: 0.85,
      maxTokens: 700,
      timeout: 30000
    }).then(function (content) {
      if (!content) return null;
      return String(content).replace(/^\s+|\s+$/g, '');
    });
  }

  /* ---------------- 對外：測試連線（設定彈窗用） ---------------- */
  function testConnection() {
    lastError = '';
    if (!hasKey()) {
      lastError = '未填 API Key';
      return Promise.resolve({ ok: false, message: lastError });
    }

    return request([
      { role: 'system', content: '你係測試用助手。只可以回覆 OK 兩個英文字母。' },
      { role: 'user', content: 'ping' }
    ], { temperature: 0, maxTokens: 16, timeout: 10000 }).then(function (content) {
      if (!content) return { ok: false, message: lastError || '連線失敗' };
      return { ok: true, message: '連到了！模型 ' + model() + ' 回覆正常。' };
    });
  }

  global.RBAI = {
    ENDPOINT: ENDPOINT,
    DEFAULT_MODEL: DEFAULT_MODEL,
    MODELS: ['deepseek-chat', 'deepseek-flash', 'deepseek-reasoner'],
    hasKey: hasKey,
    model: model,
    lastError: currentError,
    analyzeFood: analyzeFood,
    chat: chat,
    testConnection: testConnection,
    extractJson: extractJson,
    normalize: normalize
  };
})(window);
