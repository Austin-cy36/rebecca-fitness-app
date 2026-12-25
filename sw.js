/* ============================================================
   sw.js — Service Worker：離線快取（PWA）
   策略：
     1. 開網頁（navigate）→ network-first，斷網就回快取嘅 index.html
     2. 同源靜態檔（css / js / icons）→ stale-while-revalidate，
        先回快取秒開，背景同時更新
     3. 非 GET 或跨網域請求（例如 DeepSeek API）→ 直接放行、唔快取
   日後改過任何檔案想強制更新快取：只需改 CACHE_VERSION。
   ============================================================ */
'use strict';

var CACHE_VERSION = 'v9';
var CACHE_PREFIX = 'rebecca-cache-';
var CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;

/* 預先快取清單（相對 sw.js 所在資料夾，即 App 根目錄） */
var PRECACHE = [
  'index.html',
  'css/style.css',
  'js/storage.js',
  'js/rebecca.js',
  'js/api.js',
  'js/settings.js',
  'js/datebar.js',
  'js/exercises.js',
  'js/guide.js',
  'js/library.js',
  'js/nutrition.js',
  'js/workout.js',
  'js/chat.js',
  'js/mood.js',
  'js/app.js',
  'js/pwa.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

/* App 外殼（離線導航時嘅後備頁） */
var SHELL_URL = new URL('index.html', self.location.href).href;

/* ---------------- 安裝：預先快取 ---------------- */
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(PRECACHE.map(function (url) {
        return new URL(url, self.location.href).href;
      }));
    }).then(function () {
      return self.skipWaiting(); /* 新版本即刻接手，唔使等舊分頁閂 */
    })
  );
});

/* ---------------- 啟動：清走舊版本快取 ---------------- */
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE_NAME) return caches.delete(key);
        return null;
      }));
    }).then(function () {
      return self.clients.claim(); /* 即刻接管已開啟嘅分頁 */
    })
  );
});

/* 背景更新快取（失敗都唔緊要，唔好拋錯） */
function refreshCache(request) {
  return fetch(request).then(function (response) {
    if (response && response.ok && response.type === 'basic') {
      return caches.open(CACHE_NAME).then(function (cache) {
        return cache.put(request, response.clone());
      });
    }
    return null;
  }).catch(function () {
    return null;
  });
}

/* ---------------- 攔截請求 ---------------- */
self.addEventListener('fetch', function (event) {
  var request = event.request;

  /* 只理 GET；POST（例如叫 DeepSeek AI 分析食物）完全唔碰 */
  if (request.method !== 'GET') return;

  var url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }

  /* 只理 http / https */
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  /* 跨網域請求（DeepSeek API：https://api.deepseek.com/...）
     → 唔攔截、唔快取，永遠即時上網，確保 AI 回覆唔會用舊資料 */
  if (url.origin !== self.location.origin) return;

  /* 教學示範影片（.mp4 等）唔快取、唔攔截：
     一來檔案大，二來想更新示範片時唔使等快取版本過期 */
  if (/\.(mp4|webm|mov)$/i.test(url.pathname)) return;

  /* 1) 開網頁：network-first，失敗就回快取外殼 */
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(function (response) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(SHELL_URL, copy);
        });
        return response;
      }).catch(function () {
        return caches.match(SHELL_URL).then(function (cached) {
          if (cached) return cached;
          return new Response('Rebecca：而家離線，又未快取到頁面，連返網再開一次啦。', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        });
      })
    );
    return;
  }

  /* 2) 同源靜態檔：stale-while-revalidate */
  event.respondWith(
    caches.match(request).then(function (cached) {
      if (cached) {
        /* 有快取 → 即刻回，順手背景更新 */
        event.waitUntil(refreshCache(request));
        return cached;
      }
      return fetch(request).then(function (response) {
        if (response && response.ok && response.type === 'basic') {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(request, copy);
          });
        }
        return response;
      }).catch(function () {
        /* 冇快取又斷網 */
        return new Response('', { status: 504, statusText: 'Offline' });
      });
    })
  );
});
