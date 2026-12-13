# The GT look (full screen and lower third) as plain pictures, BibleShow themes and LyricDisplay templates, for a computer
# without vMix or this app. The same script works in both repos: the brand comes from the graphics folder it finds.
#   powershell -ExecutionPolicy Bypass -File dev-tools\make-live-pack.ps1
# Makes
#   package\bibleshow\     Pictures\<P>-Live*.png, Themes\<P>-Live-*_01.thm + .jpg          (Tools > Install BibleShow themes)
#   package\lyricdisplay\  live\*.png, the "Live" templates in output-templates.json        (Tools > Install LyricDisplay templates)
#   live-pack\<Brand> Live Pack.zip   the same files with Install.cmd, to carry to any computer
# The pictures are drawn by Microsoft Edge (headless), so the fonts and colours are the same as the graphics.
# No logo on the LyricDisplay pictures (operator's rule).
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent; $pkg = "$root\package"
$mgs = Test-Path "$pkg\ChurchGraphics"; $gfx = if ($mgs) { "$pkg\ChurchGraphics" } else { "$pkg\Graphics" }
$u = New-Object Text.UTF8Encoding($false)
if ($mgs) {
  $P = 'SDA'; $N = 'MGSDA'; $org = 'Melbourne-Ghana'; $event = 'Seventh-day Adventist Fellowship'; $left = 'Melbourne-Ghana SDA'; $right = 'Hymns &middot; Worship'
  $c = @{ accent = '#F5821F'; gold = '#FCA311'; cream = '#F4EDE4'; tint = '59,39,22'; ink = '24,22,20'; chip = '#F5821F,#F5821F'; line = '#F5821F'; card = '24,22,20,.82'; glow = '245,130,31'; shade = '12,10,8'; soft = '#E9B464'; band = '#181614' }
  $logo = 'logo/logo-mark-white.png'; $lh = 55; $bgL = 'Lyrics Dark'; $bgB = 'Scripture Navy'
} else {
  $P = 'ANZ'; $N = 'ANZGAC'; $org = 'ANZGAC'; $event = '9th Annual Camp Meeting &middot; 2026'; $left = 'ANZGAC Camp Meeting 2026'; $right = 'Beyond Sight'
  $c = @{ accent = '#12924A'; gold = '#FFC23D'; cream = '#F5F1E6'; tint = '6,43,24'; ink = '4,23,14'; chip = '#13603A,#041A0F'; line = '#FFC23D'; card = '4,23,14,.78'; glow = '18,146,74'; shade = '2,10,6'; soft = '#F2C766'; band = '#04170E' }
  $logo = 'logo/anzgac-flame.png'; $lh = 83; $bgL = 'Scripture Forest'; $bgB = 'Scripture Forest'
}

# ---------- pictures ----------
$base = ([uri]"$gfx\").AbsoluteUri
$css = "@font-face{font-family:M;src:url('${base}fonts/Montserrat.ttf');font-weight:100 900}*{box-sizing:border-box;margin:0}body{width:1920px;height:1080px;overflow:hidden;position:relative;font-family:M;background:transparent}body>*,.a{position:absolute}" +
  ".bg{inset:0;width:1920px;height:1080px;object-fit:cover}.chip{background:linear-gradient($($c.chip));border-bottom:4px solid $($c.line);display:flex;align-items:center;justify-content:center}" +
  ".acc{background:linear-gradient($($c.gold),$($c.accent))}.foot{top:974px;font-size:18px;font-weight:700;letter-spacing:.02em;text-transform:uppercase}"
$bgTag = { param($n) "<img class='bg' src=`"${base}backgrounds/$([uri]::EscapeDataString("BG - $n.png"))`">" }
$lyShade = "<div class='bg' style='background:linear-gradient(90deg,rgba($($c.shade),.55),rgba($($c.shade),.35) 38%,rgba($($c.shade),.55))'></div>"
$card = { param($x, $w) "<div style='left:${x}px;top:170px;width:${w}px;height:740px;background:radial-gradient(60% 70% at 20% 0,rgba($($c.glow),.33),rgba($($c.glow),0)),rgba($($c.card));border-left:8px solid $($c.gold)'></div>" }
$foot = "<div class='foot' style='left:96px;color:rgba(245,241,230,.8)'>$left</div><div class='foot' style='right:96px;color:$($c.gold)'>$right</div>"
# the lower third: chip, accent line, see-through panel with a thin line under it
$lower = { param($chip, $cw) "<div class='chip' style='left:110px;top:784px;width:${cw}px;height:212px'>$chip</div><div class='acc' style='left:$(110 + $cw)px;top:784px;width:8px;height:212px'></div><div style='left:$(118 + $cw)px;top:784px;width:$(1692 - $cw)px;height:212px;opacity:.9;background:linear-gradient(90deg,rgb($($c.tint)),rgb($($c.ink)) 45%)'></div><div style='left:$(118 + $cw)px;top:993px;width:$(1692 - $cw)px;height:3px;background:linear-gradient(90deg,$($c.accent),$($c.gold) 60%)'></div>" }
$note = "<svg width='74' height='82' viewBox='0 0 74 82' fill='#fff'><path d='M24 8 70 0v60a14 11 0 1 1-8-10V20L32 25v43a14 11 0 1 1-8-10z'/></svg>"
$bar = "<div class='chip' style='left:96px;top:72px;width:72px;height:72px;border-bottom-width:3px'><img src='$base$logo' style='width:$lh%;height:$lh%;object-fit:contain'></div><div style='left:190px;top:73px;color:$($c.cream);font-size:26px;font-weight:800;line-height:34px'>$org<div style='font-size:22px;font-weight:600;line-height:32px'>$event</div></div>"
$pages = [ordered]@{
  "$N-Live-FullScreen"        = (& $bgTag $bgL) + $lyShade + (& $card 96 1728) + $foot
  "$N-Live-LowerThird"        = (& $lower $note 150)
  "$N-Live-HymnCard"          = (& $bgTag $bgL) + $lyShade + (& $card 96 600) + $foot
  "$P-LiveFull"               = (& $bgTag $bgB) + "<div class='bg' style='background:radial-gradient(farthest-corner,rgba(0,0,0,.3) 10%,rgba(0,0,0,.55))'></div>" + $bar + "<div style='left:820px;top:292px;width:280px;height:3px;background:linear-gradient(90deg,transparent,$($c.gold),transparent)'></div>"
  "$P-LiveLower"              = (& $lower "<img src='${base}images/bible.png' style='width:90px'>" 128)
}
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
$tmp = Join-Path $env:TEMP "live-pack-$P"; New-Item -ItemType Directory -Force $tmp | Out-Null
$bsP = "$pkg\bibleshow\Pictures"; $bsT = "$pkg\bibleshow\Themes"; $ld = "$pkg\lyricdisplay"; $ldP = "$ld\live"; New-Item -ItemType Directory -Force $ldP | Out-Null
foreach ($k in $pages.Keys) {
  $html = "$tmp\$k.html"; $out = if ($k -like "$N-*") { "$ldP\$k.png" } else { "$bsP\$k.png" }
  [IO.File]::WriteAllText($html, "<!doctype html><meta charset=utf-8><style>$css</style><body>$($pages[$k])</body>", $u); if (Test-Path $out) { Remove-Item $out -Force }
  Start-Process $edge -Wait -WindowStyle Hidden -ArgumentList '--headless', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1', '--window-size=1920,1080', '--default-background-color=00000000', '--virtual-time-budget=4000', "--user-data-dir=`"$tmp\edge`"", "--screenshot=`"$out`"", "`"$(([uri]$html).AbsoluteUri)`""
  for ($i = 0; $i -lt 40 -and -not (Test-Path $out); $i++) { Start-Sleep -Milliseconds 250 }
  "{0}  {1:n0} KB" -f $k, ((Get-Item $out).Length / 1KB)
}

# ---------- BibleShow themes ----------
$full = [IO.File]::ReadAllText((Get-ChildItem $bsT -Filter "$P-*_01.thm" | Where-Object { $_.Name -notmatch 'LowerThird|Live' } | Select-Object -First 1).FullName)
function Set-Theme($t, $o) { foreach ($k in $o.Keys) { $t = [regex]::Replace($t, "(?m)^$k=.*?(\r?)$", "$k=$($o[$k].ToString().Replace('$', '$$'))`$1") }; $t }
$gold = '#FF' + $c.gold.Substring(1); $cream = '#FF' + $c.cream.Substring(1)
$themes = [ordered]@{
  "$P-Live-FullScreen" = @{ BgPicPath = "$P-LiveFull.png"; ReferenceLeft = 8; ReferenceWidth = 84; ReferenceTop = 19; ReferenceHeight = 6; VerseLeft = 10; VerseWidth = 80; VerseTop = 30; VerseHeight = 60; RefFntFamily = 'Segoe UI'; RefFntMaxSize = 46; RefFntColor = $gold; VerFntFamily = 'Crimson Text'; VerFntWeight = 'Normal'; VerFntMaxSize = 84; VerFntColor = $cream; WocFntWeight = 'Normal'; WocFntStyle = 'Normal' }
  "$P-Live-LowerThird" = @{ BgPicPath = "$P-LiveLower.png"; ReferenceLeft = 14.8; ReferenceWidth = 77; ReferenceTop = 73.6; ReferenceHeight = 3.6; VerseLeft = 14.8; VerseWidth = 78; VerseTop = 77.4; VerseHeight = 14; RefFntFamily = 'Segoe UI'; RefFntMaxSize = 72; RefFntColor = $gold; RefAlignHoriz = 'Left'; VerFntFamily = 'Crimson Text'; VerFntWeight = 'Normal'; VerFntMaxSize = 84; VerFntColor = $cream; WocFntWeight = 'Normal'; WocFntStyle = 'Normal'; VerAlignHoriz = 'Left'; VerAlignVert = 'Middle' }
}
Add-Type -AssemblyName System.Drawing
foreach ($k in $themes.Keys) {
  [IO.File]::WriteAllText("$bsT\${k}_01.thm", (Set-Theme $full $themes[$k]), (New-Object Text.ASCIIEncoding))
  $i = [Drawing.Image]::FromFile("$bsP\$($themes[$k].BgPicPath)"); $b = New-Object Drawing.Bitmap 320, 180; $g = [Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::FromArgb(60, 64, 62)); $g.InterpolationMode = 'HighQualityBicubic'; $g.DrawImage($i, 0, 0, 320, 180); $g.Dispose(); $i.Dispose(); $b.Save("$bsT\${k}_01.jpg", [Drawing.Imaging.ImageFormat]::Jpeg); $b.Dispose()
}

# ---------- LyricDisplay templates: copies of our own NDI templates with the new picture and positions ----------
$gfxName = Split-Path $gfx -Leaf
$list = @(([IO.File]::ReadAllText("$ld\output-templates.json") | ConvertFrom-Json) | ForEach-Object { $_ } | Where-Object { $_.name -notlike "$N Live - *" })
$src = $list | Where-Object { $_.name -like '*NDI - Full Screen' } | Select-Object -First 1; $now = $src.createdAt
function New-Template($name, $desc, $png, $set) {
  $t = $src | ConvertTo-Json -Depth 20 | ConvertFrom-Json; $t.name = "$N Live - $name"; $t.id = 'user-' + ($t.name.ToLower() -replace '[^a-z0-9]+', '-'); $t.description = $desc
  $m = $t.settings.fullScreenBackgroundMedia; $m.url = "/media/user-media/images/$png"; $m.name = $png; $m.mimeType = 'image/png'; $m.size = (Get-Item "$ldP\$png").Length; $t.settings.fullScreenBackgroundMediaName = $t.name
  foreach ($k in $set.Keys) { $t.settings.$k = $set[$k] }; $t
}
$col = @{ translationLineColor = $c.soft; fullScreenTranslationLineColor = $c.soft; fontStyle = 'Montserrat' }
$list += New-Template 'Full Screen' 'Hymn lyrics in the big card, full screen. For a projector, a TV or NDI.' "$N-Live-FullScreen.png" ($col + @{ xMargin = 11; fullScreenXMargin = 11; yMargin = 4; fullScreenYMargin = 4; fontSize = 70; fullScreenFontSize = 70; translationFontSize = 56; fullScreenTranslationFontSize = 56; maxLines = 8; fullScreenMaxLines = 8; minFontSize = 40; alwaysShowBackground = $true })
$list += New-Template 'Lower Third' 'Hymn lyrics as a lower third, the rest see-through. Use it over NDI on top of the camera.' "$N-Live-LowerThird.png" ($col + @{ lyricsPosition = 'lower'; fullScreenRestorePosition = 'lower'; textAlign = 'left'; xMargin = 19; fullScreenXMargin = 19; yMargin = 8.5; fullScreenYMargin = 8.5; fontSize = 44; fullScreenFontSize = 44; translationFontSize = 36; fullScreenTranslationFontSize = 36; maxLines = 3; fullScreenMaxLines = 3; minFontSize = 24; alwaysShowBackground = $false })
[IO.File]::WriteAllText("$ld\output-templates.json", (ConvertTo-Json @($list) -Depth 20), $u)
$map = [ordered]@{}; ([IO.File]::ReadAllText("$ld\pictures.json") | ConvertFrom-Json).PSObject.Properties | Where-Object { $_.Name -notlike '*-Live-*' } | ForEach-Object { $map[$_.Name] = $_.Value }
Get-ChildItem $ldP -Filter *.png | Sort-Object Name | ForEach-Object { $map[$_.Name] = "lyricdisplay/live/$($_.Name)" }
[IO.File]::WriteAllText("$ld\pictures.json", (ConvertTo-Json $map), $u)

# ---------- the pack to carry ----------
$pack = "$tmp\$N Live Pack"; if (Test-Path $pack) { Remove-Item $pack -Recurse -Force }
New-Item -ItemType Directory -Force "$pack\LyricDisplay\Pictures", "$pack\BibleShow\Pictures", "$pack\BibleShow\Themes", "$pack\Fonts" | Out-Null
Copy-Item "$ldP\*.png" "$pack\LyricDisplay\Pictures"; Copy-Item "$bsP\$P-Live*.png" "$pack\BibleShow\Pictures"; Copy-Item "$bsT\$P-Live-*" "$pack\BibleShow\Themes"; Copy-Item "$gfx\fonts\*.ttf" "$pack\Fonts"
[IO.File]::WriteAllText("$pack\LyricDisplay\templates.json", (ConvertTo-Json @($list | Where-Object { $_.name -like "$N Live - *" }) -Depth 20), $u)
Copy-Item "$PSScriptRoot\live-pack\*" $pack
$txt = [IO.File]::ReadAllText("$pack\READ ME FIRST.txt").Replace('{N}', $N).Replace('{P}', $P).Replace("`r`n", "`n").Replace("`n", "`r`n"); [IO.File]::WriteAllText("$pack\READ ME FIRST.txt", $txt, (New-Object Text.UTF8Encoding($true)))
New-Item -ItemType Directory -Force "$root\live-pack" | Out-Null; $zip = "$root\live-pack\$N Live Pack.zip"; if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path $pack -DestinationPath $zip; "{0}  {1:n1} MB" -f $zip, ((Get-Item $zip).Length / 1MB)
