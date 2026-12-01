# Builds the desktop app guides into manuals\ (vMix and OBS, PDF and Word), branded from package\.
# Copied from the package's tools\make-manuals.ps1. Start the app first so the panel pictures can be taken.
# Original notes:
#   <Org> - vMix Manual, - OBS Studio Manual, - BibleShow Manual, - LyricDisplay Manual   (.pdf and .docx each)
# Text: tools\manuals\*.html (shared by both packages, {{TOKENS}} filled in per brand below). Styles: manual.css.
# Pictures of sample graphics and of the Control Panel are taken with Chrome (headless) at build time.
# PDF: Chrome "print to PDF". Word: Microsoft Word opens the same page and saves .docx (adds page numbers).
# Run:  powershell -ExecutionPolicy Bypass -File tools\make-manuals.ps1   [-Only vmix,obs] [-NoWord] [-NoShots]
# For the panel pictures Start Control Panel should be running (and OBS open for the OBS one).
# ASCII-only on purpose (Windows PowerShell 5.1 misreads non-ASCII script text); the templates are UTF-8.
param([string[]]$Only, [switch]$NoWord, [switch]$NoShots)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$pkg = Join-Path $repo 'package'
$src = Join-Path $PSScriptRoot 'manuals'
$out = Join-Path $repo 'manuals'
$build = Join-Path $env:TEMP ('manual-build-' + ((Split-Path $repo -Leaf) -replace '[^\w]', ''))
$u8 = New-Object Text.UTF8Encoding $false
New-Item -ItemType Directory -Force $out, $build, (Join-Path $build 'img') | Out-Null
$chrome = @('C:\Program Files\Google\Chrome\Application\chrome.exe', 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { throw 'Google Chrome or Microsoft Edge is needed to build the PDFs.' }

# ---------------- brand ----------------
if (Test-Path (Join-Path $pkg 'ChurchGraphics')) {
  $B = [ordered]@{ ORG = 'Melbourne-Ghana SDA'; ORG_SHORT = 'MGSDA'; ORG_LONG = 'Melbourne-Ghana Seventh-day Adventist Fellowship'
    GFX = 'ChurchGraphics'; PORT = '8090'; PRESET = 'Church Service.vmix'; THEME = 'SDA'; COLLECTION = 'Melbourne-Ghana SDA'
    PRIMARY = '#f5821f'; PRIMARY_TEXT = '#c4600c'; DARK = '#3d3935'; ACCENT = '#fca311'; TINT = '#fef1e6'
    LOGO = 'ChurchGraphics\logo\logo-full.png'; LOGO_H = '92mm'; BG = 'BG - Scripture Navy.png'; LD = 'MGSDA'; BRAND = 'MGSDA' }
} else {
  $B = [ordered]@{ ORG = 'ANZGAC Camp Meeting'; ORG_SHORT = 'ANZGAC'; ORG_LONG = 'ANZGAC &middot; 9th Annual Camp Meeting 2026 &middot; Beyond Sight'
    GFX = 'Graphics'; PORT = '8091'; PRESET = 'Camp Meeting 2026.vmix'; THEME = 'ANZ'; COLLECTION = 'ANZGAC Camp Meeting'
    PRIMARY = '#12924a'; PRIMARY_TEXT = '#0d7a3c'; DARK = '#0c2418'; ACCENT = '#ffc23d'; TINT = '#e9f6ee'
    LOGO = 'Graphics\logo\camp-meeting-anzgac.png'; LOGO_H = '118mm'; BG = 'BG - Scripture Forest.png'; LD = 'ANZGAC'; BRAND = 'ANZGAC' }
}
$B.REPO = Split-Path $repo -Leaf
if ($B.BRAND -eq 'MGSDA') { $B.APP = 'MGSDAC Livestream'; $B.APPPORT = '8095' } else { $B.APP = 'ANZGAC Livestream'; $B.APPPORT = '8096' }
$B.DOCS = $B.APP; $B.APPCOLLECTION = $B.APP + ' (App)'; $B.PORT = $B.APPPORT
$B.THEME_LT = $B.THEME + '-LowerThird-Transparent'
$gfx = Join-Path $pkg $B.GFX
$fileUrl = { param($p) ([uri]$p).AbsoluteUri }
$B.FONT = & $fileUrl (Join-Path $gfx 'fonts\Montserrat.ttf')
$esc = { param($s) [Net.WebUtility]::HtmlEncode([string]$s) }

# theme table rows from the package's BibleShow themes
$rows = foreach ($t in (Get-ChildItem (Join-Path $pkg 'bibleshow\Themes') -Filter ($B.THEME + '-*_01.thm') | Where-Object { $_.Name -notmatch 'LowerThird' })) {
  $n = $t.BaseName -replace '_01$', ''; $words = (($n -replace ('^' + $B.THEME + '-'), '') -creplace '([a-z])([A-Z])', '$1 $2')
  "<tr><td>$n</td><td>Full screen on the $words background with the logo; verse in the middle, reference near the bottom.</td></tr>"
}
$B.THEME_ROWS = $rows -join "`n"
# LyricDisplay template rows from the package's template snapshot
$ldRows = foreach ($f in 'output-templates.json', 'stage-templates.json') {
  $p = Join-Path $pkg ('lyricdisplay\' + $f); if (-not (Test-Path $p)) { continue }
  foreach ($t in ([IO.File]::ReadAllText($p, [Text.Encoding]::UTF8) | ConvertFrom-Json)) { if ($t.name -like ($B.LD + '*')) { "<tr><td>$(& $esc $t.name)</td><td>$(& $esc $t.description)</td></tr>" } }
}
$B.LD_ROWS = $ldRows -join "`n"

# ---------------- pictures (Chrome headless) ----------------
function Invoke-Chrome([string[]]$ChromeArgs, [int]$Seconds = 60) {
  $prof = Join-Path $build ('chrome-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
  $all = @('--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', "--user-data-dir=`"$prof`"") + $ChromeArgs
  $p = Start-Process $chrome -ArgumentList $all -PassThru -WindowStyle Hidden
  if (-not $p.WaitForExit($Seconds * 1000)) { try { $p.Kill() } catch {} }
  Start-Sleep -Milliseconds 300; Remove-Item $prof -Recurse -Force -ErrorAction SilentlyContinue
}
# live pages (the Control Panel): open in Chrome, wait in real time, optionally run a script, then capture (DevTools protocol)
function Save-LiveShot([string]$Url, [string]$File, [int]$W, [int]$H, [double]$Scale = 1, [int]$WaitSec = 9, [string]$Js = '') {
  $port = Get-Random -Minimum 9300 -Maximum 9800
  $prof = Join-Path $build ('chrome-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
  $a = @('--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', "--remote-debugging-port=$port", "--user-data-dir=`"$prof`"", "--window-size=$W,$H", "--force-device-scale-factor=$Scale", "`"$Url`"")
  $p = Start-Process $chrome -ArgumentList $a -PassThru -WindowStyle Hidden
  try {
    $target = $null
    for ($i = 0; $i -lt 40 -and -not $target; $i++) { Start-Sleep -Milliseconds 500; try { $target = (Invoke-RestMethod "http://127.0.0.1:$port/json" -TimeoutSec 2) | Where-Object { $_.type -eq 'page' } | Select-Object -First 1 } catch {} }
    if (-not $target) { return }
    $ws = New-Object Net.WebSockets.ClientWebSocket; $ct = [Threading.CancellationToken]::None
    $ws.ConnectAsync([uri]$target.webSocketDebuggerUrl, $ct).Wait()
    $send = { param($id, $method, $params) $b = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -Compress -Depth 5 @{ id = $id; method = $method; params = $params })); $ws.SendAsync((New-Object ArraySegment[byte] -ArgumentList (, $b)), 'Text', $true, $ct).Wait() }
    $recv = { param($id) $buf = New-Object byte[] 1048576
      while ($true) { $ms = New-Object IO.MemoryStream
        do { $r = $ws.ReceiveAsync((New-Object ArraySegment[byte] -ArgumentList (, $buf)), $ct).GetAwaiter().GetResult(); $ms.Write($buf, 0, $r.Count) } while (-not $r.EndOfMessage)
        $o = [Text.Encoding]::UTF8.GetString($ms.ToArray()) | ConvertFrom-Json; if ($o.id -eq $id) { return $o } } }
    Start-Sleep -Seconds $WaitSec
    if ($Js) { & $send 1 'Runtime.evaluate' @{ expression = $Js; awaitPromise = $true }; [void](& $recv 1); Start-Sleep -Seconds 2 }
    & $send 2 'Page.captureScreenshot' @{ format = 'png' }; $o = & $recv 2
    if ($o.result.data) { [IO.File]::WriteAllBytes($File, [Convert]::FromBase64String($o.result.data)) }
    $ws.Dispose()
  } finally { try { $p.Kill() } catch {}; Start-Sleep -Milliseconds 400; Remove-Item $prof -Recurse -Force -ErrorAction SilentlyContinue }
}
Add-Type -AssemblyName System.Drawing
function Save-Crop($file, $x, $y, $w, $h) {
  $img = [Drawing.Image]::FromFile($file); $bmp = New-Object Drawing.Bitmap $w, $h; $g = [Drawing.Graphics]::FromImage($bmp)
  $g.DrawImage($img, (New-Object Drawing.Rectangle 0, 0, $w, $h), (New-Object Drawing.Rectangle $x, $y, $w, $h), [Drawing.GraphicsUnit]::Pixel)
  $g.Dispose(); $img.Dispose(); $tmp = $file + '.crop.png'; $bmp.Save($tmp, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose(); Move-Item $tmp $file -Force
}
$img = Join-Path $build 'img'
$overlay = { param($page, $query) (& $fileUrl (Join-Path $gfx ('overlays\' + $page))) + '?' + $query }
$stage = { param($name, $url)   # graphic over the brand background, 1920x1080
  $h = "<!doctype html><html><body style=`"margin:0;width:1920px;height:1080px;overflow:hidden;background:url('$(& $fileUrl (Join-Path $gfx ('backgrounds\' + $B.BG)))') center/cover`"><iframe src=`"$url`" style=`"border:0;width:1920px;height:1080px;background:transparent`" allowtransparency=`"true`"></iframe></body></html>"
  $f = Join-Path $build ($name + '.html'); [IO.File]::WriteAllText($f, $h, $u8); $f
}
$shots = [ordered]@{}
$shotList = @(
  @{ k = 'IMG_LT_BIBLE'; f = 'lt-bible.png'; crop = @(0, 690, 1920, 340); url = { & $fileUrl (& $stage 'lt-bible' (& $overlay 'LT - Bible Verse.html' 'static=1&ref=John%203%3A16&version=KJV&text=For%20God%20so%20loved%20the%20world%2C%20that%20he%20gave%20his%20only%20begotten%20Son%2C%20that%20whosoever%20believeth%20in%20him%20should%20not%20perish%2C%20but%20have%20everlasting%20life.')) } }
  @{ k = 'IMG_FS_COUNTDOWN'; f = 'fs-countdown.png'; url = { & $overlay 'FS - Countdown.html' 'static=1&min=12' } }
  @{ k = 'IMG_FS_LYRICS'; f = 'fs-lyrics.png'; url = { "http://127.0.0.1:$($B.PORT)/overlays/FS%20-%20Hymn%20Lyrics.html" } }
  @{ k = 'IMG_PANEL'; f = 'panel.png'; live = @(1440, 900, 1); url = { "http://127.0.0.1:$($B.PORT)/control/Control%20Panel.html?engine=obs" } }
  @{ k = 'IMG_PANEL_PHONE'; f = 'panel-phone.png'; live = @(390, 780, 2); url = { "http://127.0.0.1:$($B.PORT)/control/Control%20Panel.html?engine=obs" } }
)
$openRundown = "new Promise(r => { document.getElementById('navRD').click(); setTimeout(r, 1500); })"
foreach ($s in $shotList) {
  $file = Join-Path $img $s.f; $shots[$s.k] = 'img/' + $s.f
  if ($NoShots -and (Test-Path $file)) { continue }
  if ($s.live) { Remove-Item $file -ErrorAction SilentlyContinue; Save-LiveShot (& $s.url) $file $s.live[0] $s.live[1] $s.live[2] 10 $openRundown; Write-Host ("picture " + $s.f + ': ' + $(if (Test-Path $file) { 'ok' } else { 'FAILED' })); continue }
  $size = if ($s.size) { $s.size } else { '1920,1080' }
  $a = @("--window-size=$size", '--virtual-time-budget=9000', "--screenshot=`"$file`"")
  if ($s.scale) { $a += "--force-device-scale-factor=$($s.scale)" }
  Invoke-Chrome ($a + @("`"$(& $s.url)`"")) 60
  if ((Test-Path $file) -and $s.crop) { Save-Crop $file $s.crop[0] $s.crop[1] $s.crop[2] $s.crop[3] }
  Write-Host ("picture " + $s.f + ': ' + $(if (Test-Path $file) { 'ok' } else { 'FAILED' }))
}
foreach ($k in $shots.Keys) { $B[$k] = $shots[$k] }
Copy-Item (Join-Path $pkg $B.LOGO) (Join-Path $img 'logo.png') -Force

# ---------------- pages ----------------
$css = [IO.File]::ReadAllText((Join-Path $src 'manual.css'), [Text.Encoding]::UTF8)
$fill = { param($t)
  $t = [regex]::Replace($t, '\{\{#(\w+)\}\}([\s\S]*?)\{\{/\1\}\}', { param($m) if ($m.Groups[1].Value -eq $B.BRAND) { $m.Groups[2].Value } else { '' } })
  [regex]::Replace($t, '\{\{(\w+)\}\}', { param($m) $k = $m.Groups[1].Value; if ($B.Contains($k)) { [string]$B[$k] } else { $m.Value } })
}
$manuals = [ordered]@{ 'app-vmix' = 'Desktop App - vMix Guide'; 'app-obs' = 'Desktop App - OBS Guide' }
$made = @()
foreach ($key in $manuals.Keys) {
  if ($Only -and $Only -notcontains $key) { continue }
  $body = & $fill ([IO.File]::ReadAllText((Join-Path $src ($key + '.html')), [Text.Encoding]::UTF8))
  # a table's header row becomes a real <thead>, so it never sits alone at the bottom of a page (and repeats on the next)
  $body = [regex]::Replace($body, '(<table[^>]*>)\s*(<tr><th>[\s\S]*?</tr>)', '$1<thead>$2</thead>')
  $title = [regex]::Match($body, '<!--TITLE:(.*?)-->').Groups[1].Value; $sub = [regex]::Match($body, '<!--SUB:(.*?)-->').Groups[1].Value
  $toc = ([regex]::Matches($body, '<h1>(\d+)\.\s*(.*?)</h1>') | ForEach-Object { "<tr><td>$($_.Groups[1].Value)</td><td>$($_.Groups[2].Value)</td></tr>" }) -join ''
  $date = (Get-Date).ToString('MMMM yyyy', [Globalization.CultureInfo]::GetCultureInfo('en-AU'))
  $cover = @"
<table class="cover" cellpadding="0" cellspacing="0" bgcolor="$($B.DARK)" style="background:$($B.DARK)">
<tr><td class="band" bgcolor="$($B.PRIMARY)" style="background:$($B.PRIMARY);height:8mm">&nbsp;</td></tr>
<tr><td class="logo" bgcolor="$($B.DARK)"><img src="img/logo.png" style="height:$($B.LOGO_H)" alt=""></td></tr>
<tr><td class="kicker" bgcolor="$($B.DARK)">$($B.ORG) &middot; Livestream</td></tr>
<tr><td class="title" bgcolor="$($B.DARK)">$title</td></tr>
<tr><td class="sub" bgcolor="$($B.DARK)">$sub</td></tr>
<tr><td class="sub" bgcolor="$($B.DARK)" style="padding-top:18mm;font-size:9pt;letter-spacing:.08em">$($B.ORG_LONG)</td></tr>
<tr><td class="sub" bgcolor="$($B.DARK)" style="padding-bottom:16mm;font-size:9pt;letter-spacing:.08em">Version: $date</td></tr>
</table>
"@
  $content = "<h1 style=`"margin-top:0`">Contents</h1><table class=`"toc plain`">$toc</table><div class=`"newpage`"></div>" +($body -replace '<!--(TITLE|SUB):.*?-->', '')
  $head = "<!doctype html><html lang=`"en`"><head><meta charset=`"utf-8`"><title>$($B.ORG) - $title</title><style>" + (& $fill $css) + '</style></head><body>'
  $foot = "<b>$($B.ORG)</b> &middot; $title"
  # PDF page: cover, then the content inside the repeating header / footer wrapper
  $html = $head + $cover + "<table class=`"pagewrap`"><thead><tr><td><div class=`"bar`"></div></td></tr></thead><tfoot><tr><td><div class=`"ft`">$foot</div></td></tr></tfoot><tbody><tr><td class=`"pbody`">$content</td></tr></tbody></table></body></html>"
  # Word page: cover and content as plain blocks (Word sets its own margins, footer and page numbers)
  $pb = '<br clear="all" style="page-break-before:always">'
  $wordHtml = $head + $cover + $pb + $content.Replace('<div class="newpage"></div>', $pb) + '</body></html>'
  # Word ignores % and mm picture sizes and tall cover tables: give every picture a pixel width and height
  $wordHtml = $wordHtml.Replace('class="cover"', 'class="cover" style="height:auto"')
  $wordHtml = [regex]::Replace($wordHtml, '<img src="(img/[^"]+)"([^>]*)>', { param($m)
    $f = Join-Path $build ($m.Groups[1].Value -replace '/', '\'); $rest = $m.Groups[2].Value
    $im = [Drawing.Image]::FromFile($f); $iw = $im.Width; $ih = $im.Height; $im.Dispose()
    $tw = 600; if ($rest -match 'width:\s*(\d+)%') { $tw = [int](600 * [int]$matches[1] / 100) }
    if ($m.Groups[1].Value -eq 'img/logo.png') { $th = 230; $tw = [int]($iw * $th / $ih) } else { $th = [int]($ih * $tw / $iw) }
    '<img src="' + $m.Groups[1].Value + '" width="' + $tw + '" height="' + $th + '" alt="">' })
  $name = $B.APP + ' - ' + $manuals[$key]
  $page = Join-Path $build ($key + '.html'); [IO.File]::WriteAllText($page, $html, $u8)
  $wpage = Join-Path $build ($key + '-word.html'); [IO.File]::WriteAllText($wpage, $wordHtml, $u8)
  $pdf = Join-Path $out ($name + '.pdf'); Remove-Item $pdf -ErrorAction SilentlyContinue
  Invoke-Chrome @('--no-pdf-header-footer', '--virtual-time-budget=5000', "--print-to-pdf=`"$pdf`"", "`"$(& $fileUrl $page)`"") 90
  Write-Host ("PDF  " + $name + ': ' + $(if (Test-Path $pdf) { 'ok' } else { 'FAILED' }))
  $made += @{ page = $wpage; docx = (Join-Path $out ($name + '.docx')); name = $name }
}

# ---------------- Word (.docx) ----------------
if (-not $NoWord -and $made.Count) {
  $list = Join-Path $build 'word-jobs.txt'; [IO.File]::WriteAllLines($list, [string[]]($made | ForEach-Object { $_.page + '|' + $_.docx }), $u8)
  $ws = @'
param($List, $Font)
$ErrorActionPreference = 'Stop'
$w = New-Object -ComObject Word.Application; $w.Visible = $false; $w.DisplayAlerts = 0
try {
  foreach ($line in [IO.File]::ReadAllLines($List)) {
    $p, $d = $line -split '\|'
    $doc = $w.Documents.Open($p, $false, $true, $false)
    try {
      $doc.ActiveWindow.View.Type = 3   # print layout
      foreach ($s in @($doc.InlineShapes)) { try { if ($s.LinkFormat) { $s.LinkFormat.SavePictureWithDocument = $true; $s.LinkFormat.BreakLink() } } catch {} }
      $sec = $doc.Sections.Item(1); $sec.PageSetup.TopMargin = 45; $sec.PageSetup.BottomMargin = 50; $sec.PageSetup.LeftMargin = 45; $sec.PageSetup.RightMargin = 45
      [void]$sec.Footers.Item(1).PageNumbers.Add(2, $false)
      if (Test-Path $d) { Remove-Item $d -Force }
      $doc.SaveAs2([ref]$d, [ref]16)
    } finally { $doc.Close([ref]0) }
    Write-Host "Word ok: $d"
  }
} finally { $w.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($w) }
'@
  $wsf = Join-Path $build 'to-word.ps1'; [IO.File]::WriteAllText($wsf, $ws, $u8)
  $p = Start-Process powershell -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$wsf`"", '-List', "`"$list`"" -PassThru -NoNewWindow
  if (-not $p.WaitForExit(300000)) { try { $p.Kill() } catch {}; Get-Process WINWORD -ErrorAction SilentlyContinue | Where-Object { -not $_.MainWindowTitle } | Stop-Process -Force; Write-Host 'Word took too long.' }
  foreach ($m in $made) { Write-Host ("DOCX " + $m.name + ': ' + $(if (Test-Path $m.docx) { 'ok' } else { 'FAILED' })) }
}
Write-Host "Manuals are in $out"
