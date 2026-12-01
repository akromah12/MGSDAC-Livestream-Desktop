# Renders "Stinger 2": the logo Reveal animation as a stinger video with transparency.
#   MGSDA:  overlays\LOGO - Reveal.html       -> stinger\Stinger 2 - Adventist Reveal (30fps, cut at 600ms).mov
#   ANZGAC: overlays\LOGO - Camp Reveal.html  -> stinger\Stinger 2 - Camp Reveal (30fps, cut at 600ms).mov
# The page is captured frame by frame in Chrome (headless) with every animation paused and stepped exactly,
# over a solid brand colour; the whole picture fades in (0-0.4 s, covered at the 600 ms cut) and fades out at the end.
# Encoded as PNG-in-MOV (alpha) with the ffmpeg that ships with vMix. vMix and OBS both play it.
# Run: powershell -ExecutionPolicy Bypass -File tools\make-stinger2.ps1
param([double]$Seconds = 4.2, [int]$Fps = 30, [double]$FadeIn = 0.4, [double]$FadeOut = 0.6,
      [string]$Ffmpeg = 'C:\Program Files (x86)\vMix\streaming\ffmpeg6.exe')
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (Test-Path (Join-Path $repo 'ChurchGraphics')) { $gfx = Join-Path $repo 'ChurchGraphics'; $page = 'LOGO - Reveal.html'; $bg = '0x14213d'; $name = 'Stinger 2 - Adventist Reveal (30fps, cut at 600ms).mov' }
else { $gfx = Join-Path $repo 'Graphics'; $page = 'LOGO - Camp Reveal.html'; $bg = '0x0c2418'; $name = 'Stinger 2 - Camp Reveal (30fps, cut at 600ms).mov' }
if (-not (Test-Path $Ffmpeg)) { throw "ffmpeg not found at $Ffmpeg (it comes with vMix)" }
$chrome = @('C:\Program Files\Google\Chrome\Application\chrome.exe', 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1
$work = Join-Path $env:TEMP ('stinger2-' + [guid]::NewGuid().ToString('N').Substring(0, 8)); New-Item -ItemType Directory -Force $work | Out-Null
$url = ([uri](Join-Path $gfx ('overlays\' + $page))).AbsoluteUri   # transparent page; a solid brand colour goes underneath (small file)
$port = Get-Random -Minimum 9300 -Maximum 9800
$prof = Join-Path $work 'profile'
$p = Start-Process $chrome -ArgumentList '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', "--remote-debugging-port=$port", "--user-data-dir=`"$prof`"", '--window-size=1920,1080', '--force-device-scale-factor=1', "`"$url`"" -PassThru -WindowStyle Hidden
try {
  $target = $null
  for ($i = 0; $i -lt 60 -and -not $target; $i++) { Start-Sleep -Milliseconds 500; try { $target = (Invoke-RestMethod "http://127.0.0.1:$port/json" -TimeoutSec 2) | Where-Object { $_.type -eq 'page' } | Select-Object -First 1 } catch {} }
  if (-not $target) { throw 'Chrome did not start' }
  $ws = New-Object Net.WebSockets.ClientWebSocket; $ct = [Threading.CancellationToken]::None
  $ws.ConnectAsync([uri]$target.webSocketDebuggerUrl, $ct).Wait()
  $script:id = 0
  function Invoke-Cdp($method, $params) {
    $script:id++; $myId = $script:id
    $b = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -Compress -Depth 6 @{ id = $myId; method = $method; params = $params }))
    $ws.SendAsync((New-Object ArraySegment[byte] -ArgumentList (, $b)), 'Text', $true, $ct).Wait()
    $buf = New-Object byte[] 4194304
    while ($true) {
      $ms = New-Object IO.MemoryStream
      do { $r = $ws.ReceiveAsync((New-Object ArraySegment[byte] -ArgumentList (, $buf)), $ct).GetAwaiter().GetResult(); $ms.Write($buf, 0, $r.Count) } while (-not $r.EndOfMessage)
      $o = [Text.Encoding]::UTF8.GetString($ms.ToArray()) | ConvertFrom-Json
      if ($o.id -eq $myId) { return $o }
    }
  }
  [void](Invoke-Cdp 'Emulation.setDefaultBackgroundColorOverride' @{ color = @{ r = 0; g = 0; b = 0; a = 0 } })
  # wait for the page to start its animations ('in' class), then freeze them all at once
  $n = 0
  for ($w = 0; $w -lt 200 -and -not $n; $w++) { Start-Sleep -Milliseconds 50; $n = (Invoke-Cdp 'Runtime.evaluate' @{ expression = "(document.body && document.body.classList.contains('in') && document.getAnimations().length) ? (window.__a = document.getAnimations(), __a.forEach(a => a.pause()), __a.length) : 0"; returnByValue = $true }).result.result.value }
  if (-not $n) { throw 'The page did not start its animations' }
  Write-Host "animations: $n"
  $frames = [int][math]::Round($Seconds * $Fps)
  for ($f = 0; $f -lt $frames; $f++) {
    $t = [math]::Round($f * 1000 / $Fps, 3)
    [void](Invoke-Cdp 'Runtime.evaluate' @{ expression = "__a.forEach(a => { a.currentTime = $t; }); 1"; returnByValue = $true })
    $o = Invoke-Cdp 'Page.captureScreenshot' @{ format = 'png' }
    [IO.File]::WriteAllBytes((Join-Path $work ('f{0:D4}.png' -f $f)), [Convert]::FromBase64String($o.result.data))
    if ($f % 30 -eq 0) { Write-Host "frame $f / $frames" }
  }
  $ws.Dispose()
} finally { try { $p.Kill() } catch {} }
$out = Join-Path $gfx ('stinger\' + $name)
$fo = $Seconds - $FadeOut
& $Ffmpeg -hide_banner -loglevel error -y -f lavfi -i "color=c=${bg}:s=1920x1080:r=${Fps}:d=${Seconds}" -framerate $Fps -i (Join-Path $work 'f%04d.png') -filter_complex "[0][1]overlay=format=auto:shortest=1,format=rgba,fade=t=in:st=0:d=${FadeIn}:alpha=1,fade=t=out:st=${fo}:d=${FadeOut}:alpha=1" -c:v png -pix_fmt rgba $out
Copy-Item (Join-Path $work ('f{0:D4}.png' -f [int]($Fps * 2))) (Join-Path $gfx 'stinger\stinger2-preview.png') -Force
Start-Sleep -Milliseconds 500; Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
Write-Host ("Stinger 2: $out  (" + [math]::Round((Get-Item $out).Length / 1MB, 1) + " MB, $([int]($Seconds*1000)) ms, cut at 600 ms)")
