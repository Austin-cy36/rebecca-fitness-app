/* ============================================================
   make-icons.js — 後備用「霓虹 R」圖示產生器（零依賴，只用 Node 內建 zlib）
   ※ 目前 App 用嘅圖示係由插畫產生 → 請用 make-icons-from-image.ps1
     本檔只係插畫唔見咗／想要純色 Cyberpunk 風格時嘅後備方案
   ============================================================
   執行：node icons/make-icons.js
   會喺 icons/ 產生 4 張 Cyberpunk 風格圖示：
     icon-192.png / icon-512.png / icon-maskable-512.png / apple-touch-icon.png
   ============================================================ */
'use strict';

var fs = require('fs');
var path = require('path');
var zlib = require('zlib');

var OUT_DIR = __dirname;

var BG = [13, 13, 18];        /* #0d0d12 深黑背景 */
var PURPLE = [26, 16, 48];    /* #1a1030 頂部紫光 */
var PINK = [255, 42, 133];    /* #ff2a85 霓虹粉紅 */
var GREEN = [0, 255, 157];    /* #00ff9d 螢光綠 */

/* ---------------- PNG 編碼 ---------------- */
var CRC_TABLE = (function () {
  var table = new Int32Array(256);
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  var c = 0xffffffff;
  for (var i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  var len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  var body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  var crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePNG(width, height, rgb) {
  var stride = width * 3;
  var raw = Buffer.alloc((stride + 1) * height);
  for (var y = 0; y < height; y++) {
    var rowStart = y * (stride + 1);
    raw[rowStart] = 0; /* filter: none */
    for (var x = 0; x < stride; x++) {
      var v = rgb[y * stride + x];
      raw[rowStart + 1 + x] = v < 0 ? 0 : (v > 255 ? 255 : Math.round(v));
    }
  }

  var ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;   /* bit depth */
  ihdr[9] = 2;   /* colour type: 2 = RGB */
  ihdr[10] = 0;  /* compression */
  ihdr[11] = 0;  /* filter */
  ihdr[12] = 0;  /* interlace */

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/* ---------------- 距離場小工具（normalized 座標：-1 至 1） ---------------- */
function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

/* 距離 <= half 就當係實心，aa 係抗鋸齒邊寬 */
function cover(dist, half, aa) { return clamp01((half - dist) / aa + 0.5); }

function sdSegment(px, py, ax, ay, bx, by) {
  var pax = px - ax, pay = py - ay;
  var bax = bx - ax, bay = by - ay;
  var h = clamp01((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function sdArc(px, py, cx, cy, r, a0, a1) {
  var dx = px - cx, dy = py - cy;
  var ang = Math.atan2(dy, dx);
  if (ang >= a0 && ang <= a1) return Math.abs(Math.hypot(dx, dy) - r);
  var e0 = Math.hypot(dx - r * Math.cos(a0), dy - r * Math.sin(a0));
  var e1 = Math.hypot(dx - r * Math.cos(a1), dy - r * Math.sin(a1));
  return Math.min(e0, e1);
}

function sdRoundBox(px, py, half, r) {
  var qx = Math.abs(px) - half + r;
  var qy = Math.abs(py) - half + r;
  return Math.min(Math.max(qx, qy), 0)
    + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
}

/* 字母 R：回傳「離筆畫中心線嘅距離」（s = 縮放） */
function sdLetterR(px, py, s) {
  var x = px / s, y = py / s;
  var half = 0.07;            /* 筆畫半粗（總粗 0.14） */
  var yTop = -0.42, yBot = 0.42;
  var cx = -0.17;             /* 垂直筆畫中心線 x */
  var rb = 0.27;              /* 碗形半徑 */
  var cy = yTop + half + rb;  /* 碗心 y（碗頂外緣對齊 yTop） */

  var stem = sdSegment(x, y, cx, yTop + half, cx, yBot - half);
  var bowl = sdArc(x, y, cx, cy, rb, -Math.PI / 2, Math.PI / 2);
  var leg = sdSegment(x, y, cx, cy, cx + 0.34, yBot - half);

  return Math.min(stem, bowl, leg);
}

/* ---------------- 渲染一張圖示 ---------------- */
function render(size, options) {
  options = options || {};
  var maskable = !!options.maskable;
  var letterScale = maskable ? 1.25 : 1;
  var buf = new Float32Array(size * size * 3);
  var aa = (2 / size) * 1.15;   /* 約 1.15px 抗鋸齒 */

  /* 霓虹綠圓角外框（maskable 版唔畫框，避免被系統圓形裁切） */
  var FRAME_HALF = 0.72, FRAME_R = 0.20, FRAME_W = 0.055;
  var FRAME_FALL = 0.11, FRAME_GLOW = 0.60;
  var PINK_FALL = 0.26, PINK_GLOW = 0.30;
  var GREEN_FALL = 0.085, GREEN_GLOW = 0.78;

  for (var y = 0; y < size; y++) {
    var ny = (y + 0.5) / size;
    var py = ny * 2 - 1;
    for (var x = 0; x < size; x++) {
      var nx = (x + 0.5) / size;
      var px = nx * 2 - 1;

      var r = BG[0], g = BG[1], b = BG[2];

      /* 背景紫光：radial-gradient(120% 70% at 50% 0%, #1a1030, transparent 60%) */
      var t = Math.hypot((nx - 0.5) / 1.2, ny / 0.7);
      var a = clamp01(1 - t / 0.6) * 0.9;
      if (a > 0) { r += (PURPLE[0] - r) * a; g += (PURPLE[1] - g) * a; b += (PURPLE[2] - b) * a; }

      /* 背景右下粉紅光 */
      t = Math.hypot((nx - 1) / 0.9, (ny - 1) / 0.6);
      a = clamp01(1 - t / 0.6) * 0.10;
      if (a > 0) { r += (PINK[0] - r) * a; g += (PINK[1] - g) * a; b += (PINK[2] - b) * a; }

      /* ---- 霓虹綠圓角外框 ---- */
      if (!maskable) {
        var boxD = sdRoundBox(px, py, FRAME_HALF, FRAME_R);
        var frameDist = Math.abs(boxD + FRAME_W / 2);   /* 離框中心線幾遠 */
        var fGlow = Math.exp(-Math.max(0, frameDist - FRAME_W / 2) / FRAME_FALL) * FRAME_GLOW;
        if (fGlow > 0.002) { r += (GREEN[0] - r) * fGlow; g += (GREEN[1] - g) * fGlow; b += (GREEN[2] - b) * fGlow; }
        var fCover = cover(frameDist, FRAME_W / 2, aa);
        if (fCover > 0) { r += (GREEN[0] - r) * fCover; g += (GREEN[1] - g) * fCover; b += (GREEN[2] - b) * fCover; }
      }

      /* ---- 字母 R ---- */
      var dLetter = sdLetterR(px, py, letterScale);
      var half = 0.07 * letterScale;

      /* 粉紅柔光打底（令霓虹色更立體） */
      var pGlow = Math.exp(-Math.max(0, dLetter - half) / PINK_FALL) * PINK_GLOW;
      if (pGlow > 0.002) { r += (PINK[0] - r) * pGlow; g += (PINK[1] - g) * pGlow; b += (PINK[2] - b) * pGlow; }

      /* 螢光綠光暈 */
      var gGlow = Math.exp(-Math.max(0, dLetter - half) / GREEN_FALL) * GREEN_GLOW;
      if (gGlow > 0.002) { r += (GREEN[0] - r) * gGlow; g += (GREEN[1] - g) * gGlow; b += (GREEN[2] - b) * gGlow; }

      /* 字母實心本體 */
      var lCover = cover(dLetter, half, aa);
      if (lCover > 0) { r += (GREEN[0] - r) * lCover; g += (GREEN[1] - g) * lCover; b += (GREEN[2] - b) * lCover; }

      var i = (y * size + x) * 3;
      buf[i] = r; buf[i + 1] = g; buf[i + 2] = b;
    }
  }

  return encodePNG(size, size, buf);
}

/* ---------------- 輸出 ---------------- */
function writeIcon(name, size, options) {
  var file = path.join(OUT_DIR, name);
  fs.writeFileSync(file, render(size, options));
  console.log('✓ ' + name + '  ' + size + 'x' + size + (options && options.maskable ? '  (maskable)' : ''));
}

writeIcon('icon-192.png', 192, {});
writeIcon('icon-512.png', 512, {});
writeIcon('icon-maskable-512.png', 512, { maskable: true });
writeIcon('apple-touch-icon.png', 180, {});

console.log('完成，全部圖示已寫入 ' + OUT_DIR);
