# Installs Melbourne-Ghana SDA templates into LyricDisplay (projection, TV and stage display).
#  - copies church backgrounds into LyricDisplay's picture library (uploads\user-media\images)
#  - adds output templates  -> %APPDATA%\LyricDisplay\UserTemplates\output-templates.json
#  - adds a stage template  -> %APPDATA%\LyricDisplay\UserTemplates\stage-templates.json
# Existing templates are kept; templates with the same name are replaced.
# Base settings come from LyricDisplay's own current settings so every field it expects is present.
param([string]$Package = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path)
$ErrorActionPreference = 'Stop'
$ld = Join-Path $env:APPDATA 'LyricDisplay'
$img = Join-Path $ld 'backend\uploads\user-media\images'
$tdir = Join-Path $ld 'UserTemplates'
New-Item -ItemType Directory -Force $img, $tdir | Out-Null
$utf8 = New-Object Text.UTF8Encoding $false

# 1. pictures
$pics = [ordered]@{
  'MGSDA-Projection-Warm.png'  = 'ChurchGraphics\backgrounds\branded\BG - Worship Warm (with logo).png'
  'MGSDA-Projection-Navy.png'  = 'ChurchGraphics\backgrounds\branded\BG - Scripture Navy (with logo).png'
  'MGSDA-Projection-Music.png' = 'ChurchGraphics\backgrounds\BG - Hymn Lyrics TV.png'
}
foreach ($k in $pics.Keys) { Copy-Item (Join-Path $Package $pics[$k]) (Join-Path $img $k) -Force }
function Media($file, $label) {
  $f = Get-Item (Join-Path $img $file)
  [ordered]@{ url = '/media/user-media/images/' + $file; mimeType = 'image/png'; name = $file; size = $f.Length; uploadedAt = [long]([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) }
}

# 2. base settings from LyricDisplay's saved state
$raw = [IO.File]::ReadAllText((Join-Path $ld 'renderer-persistent-storage.json'))
$entry = (($raw | ConvertFrom-Json).snapshot.entries | Where-Object { $_[0] -eq 'lyrics-store' })[1]
$state = ($entry | ConvertFrom-Json).state
function ToHash($o) { $h = [ordered]@{}; foreach ($p in $o.PSObject.Properties) { $h[$p.Name] = $p.Value }; $h }
$baseOut = ToHash $state.output1Settings
foreach ($k in 'autosizerActive', 'primaryViewportWidth', 'primaryViewportHeight', 'allInstances', 'instanceCount') { $baseOut.Remove($k) }
$baseStage = ToHash $state.stageSettings

$WHITE = '#FFFFFF'; $GOLD = '#E9B464'; $ORANGE = '#F5821F'
$common = @{
  fontStyle = 'Montserrat'; bold = $true; italic = $false; underline = $false; allCaps = $false; textAlign = 'center'
  letterSpacing = 0; lineSpacing = 1.12; fontColor = $WHITE; translationLineColor = $GOLD
  translationFontSizeMode = 'custom'; borderSize = 0; dropShadowColor = '#000000'; dropShadowOpacity = 7
  dropShadowOffsetX = 0; dropShadowOffsetY = 6; dropShadowBlur = 16; backgroundOpacity = 0
  transitionAnimation = 'fade'; transitionSpeed = 300; maxLinesEnabled = $true; songCreditsMode = 'off'
  fullScreenMode = $true; fullScreenBackgroundType = 'media'; fullScreenBackgroundOpacity = 10; alwaysShowBackground = $true
  fullScreenFontColor = $WHITE; fullScreenTranslationLineColor = $GOLD; fullScreenTranslationFontSizeMode = 'custom'
  fullScreenLetterSpacing = 0; fullScreenLineSpacing = 1.12; fullScreenMaxLinesEnabled = $true; fullScreenElementEnabled = $false
}
function OutTemplate($id, $name, $desc, $over) {
  $s = [ordered]@{}; foreach ($k in $baseOut.Keys) { $s[$k] = $baseOut[$k] }
  foreach ($k in $common.Keys) { $s[$k] = $common[$k] }
  foreach ($k in $over.Keys) { $s[$k] = $over[$k] }
  $now = [long]([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
  [ordered]@{ id = $id; name = $name; description = $desc; settings = $s; createdAt = $now; updatedAt = $now; isUserTemplate = $true }
}

$out = @(
  (OutTemplate 'user-mgsda-projection-warm' 'MGSDA Projection - Warm' 'Church projector / TV: full screen, warm background with logo, big centred lyrics; Twi translation in gold.' @{
    lyricsPosition = 'center'; fontSize = 64; translationFontSize = 54; maxLines = 4; minFontSize = 36; xMargin = 6; yMargin = 2
    fullScreenBackgroundMedia = (Media 'MGSDA-Projection-Warm.png'); fullScreenBackgroundMediaName = 'MGSDA Worship Warm (logo)'
    fullScreenFontSize = 70; fullScreenTranslationFontSize = 58; fullScreenMaxLines = 4; fullScreenXMargin = 7; fullScreenYMargin = 4; fullScreenRestorePosition = 'center' })
  (OutTemplate 'user-mgsda-projection-navy' 'MGSDA Projection - Navy' 'Church projector / TV: full screen, navy background with logo, big centred lyrics; Twi translation in gold.' @{
    lyricsPosition = 'center'; fontSize = 64; translationFontSize = 54; maxLines = 4; minFontSize = 36; xMargin = 6; yMargin = 2
    fullScreenBackgroundMedia = (Media 'MGSDA-Projection-Navy.png'); fullScreenBackgroundMediaName = 'MGSDA Scripture Navy (logo)'
    fullScreenFontSize = 70; fullScreenTranslationFontSize = 58; fullScreenMaxLines = 4; fullScreenXMargin = 7; fullScreenYMargin = 4; fullScreenRestorePosition = 'center' })
  (OutTemplate 'user-mgsda-tv-music' 'MGSDA TV - Music Background' 'TV / overflow screen: music-staff background with logo, lyrics in the dark band at the bottom.' @{
    lyricsPosition = 'lower'; fontSize = 54; translationFontSize = 46; maxLines = 4; minFontSize = 30; xMargin = 5; yMargin = 4
    fullScreenBackgroundMedia = (Media 'MGSDA-Projection-Music.png'); fullScreenBackgroundMediaName = 'MGSDA Music Background'
    fullScreenFontSize = 54; fullScreenTranslationFontSize = 46; fullScreenMaxLines = 4; fullScreenXMargin = 5; fullScreenYMargin = 4; fullScreenLineSpacing = 1.08; fullScreenRestorePosition = 'lower' })
)

$st = [ordered]@{}; foreach ($k in $baseStage.Keys) { $st[$k] = $baseStage[$k] }
$stageOver = @{
  # stage display only supports colour / gradient backgrounds (no pictures): dark charcoal to warm bronze
  fontStyle = 'Montserrat'; backgroundColor = '#141210'
  backgroundPaint = [ordered]@{ type = 'linear'; angle = 135; stops = @([ordered]@{ color = '#141210'; position = 0 }, [ordered]@{ color = '#1F1812'; position = 55 }, [ordered]@{ color = '#3A2414'; position = 100 }) }
  liveFontSize = 80; liveColor = $WHITE; liveBold = $true; liveAlign = 'left'
  nextFontSize = 50; nextColor = '#9CA3AF'; nextBold = $false; showNextLine = $true; showNextArrow = $true; nextArrowColor = $ORANGE
  prevFontSize = 28; prevColor = '#4B4B4B'; showPrevLine = $true
  currentSongColor = '#FCA311'; currentSongSize = 26; upcomingSongColor = '#9CA3AF'; upcomingSongSize = 20
  translationLineColor = $GOLD; bottomBarColor = '#F4EDE4'; bottomBarSize = 22; showTime = $true
  transitionAnimation = 'fade'; transitionSpeed = 200
}
foreach ($k in $stageOver.Keys) { $st[$k] = $stageOver[$k] }
$now = [long]([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
$stageT = [ordered]@{ id = 'user-mgsda-stage'; name = 'MGSDA Stage Display'; description = 'Musicians / platform screen: big current line, next line in grey with an orange arrow, song title in gold, clock.'; settings = $st; createdAt = $now; updatedAt = $now; isUserTemplate = $true }

function Merge($file, $new) {
  $path = Join-Path $tdir $file
  $list = New-Object System.Collections.ArrayList
  if (Test-Path $path) { $old = [IO.File]::ReadAllText($path) | ConvertFrom-Json; foreach ($t in @($old)) { if (@($new | ForEach-Object { $_.name }) -notcontains $t.name) { [void]$list.Add($t) } } }
  foreach ($t in $new) { [void]$list.Add($t) }
  [IO.File]::WriteAllText($path, (ConvertTo-Json @($list) -Depth 10), $utf8)
  $file + ': ' + $list.Count + ' template(s)'
}
Merge 'output-templates.json' $out
Merge 'stage-templates.json' @($stageT)
