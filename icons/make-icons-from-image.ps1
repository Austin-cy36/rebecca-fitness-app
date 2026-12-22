<#
  make-icons-from-image.ps1
  由插畫原圖產生 PWA 圖示（免安裝任何嘢，用 Windows 內建 System.Drawing）

  用法（喺專案根目錄）：
    powershell -ExecutionPolicy Bypass -File icons\make-icons-from-image.ps1
    powershell -ExecutionPolicy Bypass -File icons\make-icons-from-image.ps1 -Source "D:\art\rebecca.jpg"

  輸出（覆蓋 icons\ 內同名檔案，檔名同 manifest.json 一致）：
    icon-192.png / icon-512.png / icon-maskable-512.png / apple-touch-icon.png

  設計：深黑底 #0d0d12 + 圓形裁切插畫（原圖白色四角會被圓形遮罩剪走）
#>
param(
  [string]$Source = '',
  # 插畫圓直徑佔原圖邊長嘅比例（實測 rebecca-source.jpg：1518 / 1536 = 0.988）
  [double]$ArtRatio = 0.988,
  # 裁切半徑向內再收嘅比例，避開 JPEG 邊緣嘅白色光邊
  [double]$EdgeTrim = 0.03
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$outDir = $PSScriptRoot

if ([string]::IsNullOrWhiteSpace($Source)) {
  $candidates = @(
    (Join-Path $outDir 'rebecca-source.jpg'),
    (Join-Path $outDir 'rebecca-source.png')
  )
  foreach ($c in $candidates) {
    if (Test-Path -LiteralPath $c) { $Source = $c; break }
  }
}
if ([string]::IsNullOrWhiteSpace($Source)) {
  throw '搵唔到來源圖片，請用 -Source 指定路徑（例如 -Source "C:\Users\me\Downloads\rebecca.jpg"）。'
}
if (-not (Test-Path -LiteralPath $Source)) {
  throw "來源圖片唔存在：$Source"
}

$bg = [System.Drawing.Color]::FromArgb(255, 13, 13, 18)   # #0d0d12

# ArtPct = 插畫「原圖方形」佔畫布比例
# maskable 以前用 0.76（太保守），桌面睇落會縮細；而家用 0.92 同 any 一致，
# 桌面裁切圓形／方圓形時只會裁到外圈背景漸層，人物唔受影響。
$targets = @(
  @{ Name = 'icon-192.png';          Size = 192; ArtPct = 0.92 },
  @{ Name = 'icon-512.png';          Size = 512; ArtPct = 0.92 },
  @{ Name = 'icon-maskable-512.png'; Size = 512; ArtPct = 0.92 },
  @{ Name = 'apple-touch-icon.png';  Size = 180; ArtPct = 0.92 }
)

$srcFull = (Resolve-Path -LiteralPath $Source).Path
$src = [System.Drawing.Image]::FromFile($srcFull)
try {
  Write-Host ("來源：" + $srcFull + "  (" + $src.Width + " x " + $src.Height + ")")

  foreach ($t in $targets) {
    $size = [int]$t.Size
    $artD = $size * [double]$t.ArtPct                     # 原圖方形喺畫布上嘅邊長
    $illustD = $artD * $ArtRatio                          # 插畫圓實際直徑
    $clipD = $illustD * (1 - $EdgeTrim)                   # 圓形遮罩直徑（向內收，避白邊）

    $bmp = New-Object -TypeName System.Drawing.Bitmap -ArgumentList @(
      $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    )
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
      $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
      $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
      $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
      $g.Clear($bg)

      # 圓形遮罩（抗鋸齒橢圓）
      $offset = [single](($size - $clipD) / 2)
      $path = New-Object System.Drawing.Drawing2D.GraphicsPath
      $path.AddEllipse($offset, $offset, [single]$clipD, [single]$clipD)
      $g.SetClip($path)

      # 將整個原圖方形縮放畫入去；四角白邊會被圓形遮罩剪走
      # （用 DrawImage(image, x, y, width, height) 四參數版本，避免 PowerShell 多載解析出錯）
      $artOffset = [single](($size - $artD) / 2)
      $artDf = [single]$artD
      $g.DrawImage($src, $artOffset, $artOffset, $artDf, $artDf)

      $g.ResetClip()
      $path.Dispose()
    } finally {
      $g.Dispose()
    }

    $outPath = Join-Path $outDir $t.Name
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()

    Write-Host ("OK  " + $t.Name + "  " + $size + "x" + $size +
      "  插畫約 " + [math]::Round($illustD / $size * 100) + "%  圓形遮罩 " + [math]::Round($clipD) + "px")
  }
} finally {
  $src.Dispose()
}

Write-Host ("完成，圖示已寫入 " + $outDir)
