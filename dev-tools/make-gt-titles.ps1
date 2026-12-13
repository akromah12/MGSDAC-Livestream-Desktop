# Makes the vMix GT titles (package\<graphics>\titles\*.gtzip) and titles.json, the list the panel reads.
# The same script works in both repos: the brand comes from the graphics folder it finds.
#   powershell -ExecutionPolicy Bypass -File dev-tools\make-gt-titles.ps1
#
# A .gtzip is a zip: document.xml (the drawing), resources.xml (picture names -> zip entries), the pictures.
# Things vMix needs, found by testing with vMix 30:
#   - only text / pictures INSIDE a <Layer> can be changed with SetText / SetImage
#   - <Rectangle.Bounding Object="x"> makes a box follow a text that has AutoSize="WidthAndHeight". After SetText this only
#     works inside ONE layer, so the panel layer has an invisible copy of each text ("name box") that the panel also sets
#   - pictures are fitted ("contain") or stretched, never cropped to fill: see the zoomed copies of the speaker photo
#   - a Layer can have Opacity, so overlapping boxes inside it show as one even see-through panel
#   - weights are Medium, DemiBold, Bold, ExtraBold ("SemiBold" and "Normal" are refused)
# Field names are the panel's field keys (name, title, label ...), defaults are read from the HTML graphics.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem, System.Web.Extensions
$root = Split-Path $PSScriptRoot -Parent
$mgs = Test-Path "$root\package\ChurchGraphics"
$gfx = if ($mgs) { "$root\package\ChurchGraphics" } else { "$root\package\Graphics" }
$out = "$gfx\titles"
New-Item -ItemType Directory -Force $out | Out-Null

if ($mgs) {
  $B = @{ accent = '#FFF5821F'; gold = '#FFFCA311'; cream = '#FFF4EDE4'; ink = '#FF181614'; tint = '#FF3B2716'; dark = '#FF1C1A18'
    chip = @('#FFF5821F', '#FFF5821F'); chipLine = '#FFF5821F'; logo = 'logo/logo-mark-white.png'; logoW = 100; logoH = 90 }
} else {
  $B = @{ accent = '#FF12924A'; gold = '#FFFFC23D'; cream = '#FFF5F1E6'; ink = '#FF04170E'; tint = '#FF062B18'; dark = '#FF04170E'
    chip = @('#FF13603A', '#FF041A0F'); chipLine = '#FFFFC23D'; logo = 'logo/anzgac-flame.png'; logoW = 52; logoH = 104 }
}

# ---- small XML builders ----
$inv = [Globalization.CultureInfo]::InvariantCulture
function Get-Num($n) { ([double]$n).ToString('0.##', $inv) }
function Get-Esc($s) { [Security.SecurityElement]::Escape([string]$s) }
function New-Brush($c) {
  if ($c -is [array]) { "<Brush Type=`"LinearGradient`" Color=`"$($c[0])`" StartPoint=`"$($c[2])`" EndPoint=`"$($c[3])`" WrapX=`"Clamp`" WrapY=`"Clamp`"><Brush.Stops><GradientStop Color=`"$($c[0])`" /><GradientStop Position=`"1`" Color=`"$($c[1])`" /></Brush.Stops></Brush>" }
  else { "<Brush Color=`"$c`" />" }
}
function New-Shape($tag, $name, $x, $y, $w, $h, $fill, $bound, $pad, $stroke = '#00FFFFFF', $thick = 0) {
  $t = if ($thick) { " StrokeThickness=`"$thick`"" } else { '' }
  $bd = if ($bound) { "<$tag.Bounding><Bounding Object=`"$bound`" Padding=`"$(($pad | ForEach-Object { Get-Num $_ }) -join ',')`" /></$tag.Bounding>" } else { '' }
  "<$tag Name=`"$name`" Dimensions=`"$(Get-Num $w),$(Get-Num $h),0`" Location=`"$(Get-Num $x),$(Get-Num $y),0`"$t>$bd<$tag.Fill>$(New-Brush $fill)</$tag.Fill><$tag.Stroke><Brush Color=`"$stroke`" /></$tag.Stroke></$tag>"
}
# mode: auto = the box grows with the text, line = one line in a wide box, fit = fixed box and the text shrinks, wrap = fixed box, several lines, shrinks
function New-Txt($name, $x, $y, $w, $h, $size, $weight, $color, $text, $mode = 'auto', $align = '', $upper = $false, $font = 'Montserrat', $valign = 'Center') {
  $a = " FontFamily=`"$font`" FontSize=`"$(Get-Num $size)`""
  if ($weight) { $a += " FontWeight=`"$weight`"" }
  if ($align) { $a += " TextAlign=`"$align`"" }
  if ($valign) { $a += " VerticalAlign=`"$valign`"" }
  if ($mode -ne 'wrap') { $a += ' TextWordWrapping="NoWrap"' }
  $a += if ($mode -eq 'auto') { ' AutoSize="WidthAndHeight"' } elseif ($mode -eq 'line') { '' } else { ' AutoSize="Shrink"' }
  if ($upper) { $a += ' TextEffect="Uppercase"' }
  if ($mode -eq 'line') { $y -= 8; $h += 16 }   # room for letters below the line (g, y), also in the fallback font
  "<TextBlock Name=`"$name`" Dimensions=`"$(Get-Num $w),$(Get-Num $h),0`" Location=`"$(Get-Num $x),$(Get-Num $y),0`" Text=`"$(Get-Esc $text)`"$a><TextBlock.Fill><Brush Color=`"$color`" /></TextBlock.Fill><TextBlock.Stroke><Brush Color=`"#00FFFFFF`" /></TextBlock.Stroke></TextBlock>"
}
function New-Pic($name, $x, $y, $w, $h, $res, $mask = '', $hidden = $false) {
  $m = if ($mask) { "<Image.Mask><Mask Object=`"$mask`" /></Image.Mask>" } else { '' }
  "<Image Name=`"$name`"$(if ($hidden) { ' Visible="False"' }) Dimensions=`"$(Get-Num $w),$(Get-Num $h),0`" Location=`"$(Get-Num $x),$(Get-Num $y),0`">$m<Image.Bitmap><Bitmap Source=`"$res`" /></Image.Bitmap></Image>"
}
function New-Lay($name, $x, $y, $w, $h, $inner, $opacity = '') {
  $o = if ($opacity) { " Opacity=`"$opacity`"" } else { '' }
  "<Layer Name=`"$name`"$o Dimensions=`"$(Get-Num $w),$(Get-Num $h),0`" Location=`"$(Get-Num $x),$(Get-Num $y),0`" Locked=`"False`"><Layer.Composition><Composition Width=`"$(Get-Num $w)`" Height=`"$(Get-Num $h)`">$inner</Composition></Layer.Composition></Layer>"
}
function New-Anim($type, $obj, $delay, $dur, $dir = '', $ease = 'CubicEasingOut') {
  $d = if ($dir) { " Direction=`"$dir`"" } else { '' }; $l = if ($delay) { " Delay=`"$(Get-Num $delay)`"" } else { '' }
  "<$type Object=`"$obj`"$l Duration=`"$(Get-Num $dur)`" Interpolation=`"$ease`"$d />"
}

# ---- pictures inside the zip: a fixed id per picture, so the same input always makes the same file ----
function Get-Res($rel) {
  $md5 = [Security.Cryptography.MD5]::Create(); $id = (New-Object Guid (, $md5.ComputeHash([Text.Encoding]::UTF8.GetBytes($rel)))).ToString()
  @{ rel = $rel; id = $id; name = "$id\$(Split-Path $rel -Leaf)"; file = "$gfx\$($rel.Replace('/', '\'))" }
}
function Add-ZipEntry($zip, $name, [byte[]]$bytes) {
  $e = $zip.CreateEntry($name, 'Optimal'); $e.LastWriteTime = [DateTimeOffset]'2026-01-01T00:00:00Z'
  $s = $e.Open(); $s.Write($bytes, 0, $bytes.Length); $s.Close()
}
function Save-Title($id, $layers, $in, $outA, $res) {
  $doc = '<?xml version="1.0" encoding="utf-16"?><Composition Width="1920" Height="1080">' + ($layers -join '') +
    '<Storyboard><Storyboard.Animations>' + ($in -join '') + '</Storyboard.Animations></Storyboard>' +
    '<Storyboard Type="TransitionOut"><Storyboard.Animations>' + ($outA -join '') + '</Storyboard.Animations></Storyboard></Composition>'
  [void][xml]$doc   # must be valid XML
  $rx = '<resources>'; $ct = '<?xml version="1.0" encoding="utf-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="text/xml" /><Default Extension="png" ContentType="image/png" />'
  foreach ($r in $res) { $rx += "<resource filename=`"$($r.name)`"><source guid=`"$($r.id)`">$($r.name)</source></resource>"; $ct += "<Override PartName=`"/$($r.id)`" ContentType=`"application/octet-stream`" />" }
  $file = "$out\$id.gtzip"; if (Test-Path $file) { Remove-Item $file -Force }
  $u = New-Object Text.UTF8Encoding($false); $fs = [IO.File]::Create($file); $z = New-Object IO.Compression.ZipArchive($fs, 'Create')
  Add-ZipEntry $z 'resources.xml' $u.GetBytes($rx + '</resources>')
  Add-ZipEntry $z 'document.xml' $u.GetBytes($doc)
  foreach ($r in $res) { Add-ZipEntry $z $r.id ([IO.File]::ReadAllBytes($r.file)) }
  Add-ZipEntry $z '[Content_Types].xml' $u.GetBytes($ct + '</Types>')
  $z.Dispose(); $fs.Dispose()
  Write-Host ("{0}  {1:n0} KB" -f $id, ((Get-Item $file).Length / 1KB))
}

# default texts come from the HTML graphic: BRAND.bind({...})
$js = New-Object Web.Script.Serialization.JavaScriptSerializer
function Get-Defaults($id) {
  $src = [IO.File]::ReadAllText("$gfx\overlays\$id.html")
  $m = [regex]::Match($src, 'BRAND\.bind\((\{[\s\S]*?\})\)\s*;'); if (-not $m.Success) { throw "no defaults in $id" }
  $js.DeserializeObject($m.Groups[1].Value)
}
$list = [ordered]@{}
# fits: widest text in px each growing line can take, with its font ("weight size"), so the panel can fall back to HTML for longer ones
function Add-ToList($id, $def, $images, $fits) { $list[$id] = [ordered]@{ input = $id -replace '^LT - ', 'GT - '; text = $def; images = $images; fits = $fits } }

# ---- the standard lower third: square chip, accent bar, see-through panel that follows its longest line ----
$CW = 1564   # room for the panel: from x 246 to 110 px before the right edge
$logoRes = Get-Res $B.logo
function New-Lower($id, $kind, $l0, $l1, $l2) {
  $def = Get-Defaults $id
  $h = if ($l0) { 155 } else { 128 }; $top = 976 - $h
  # chip
  $chip = (New-Shape 'Rectangle' 'chip bg' 0 0 128 $h @($B.chip[0], $B.chip[1], '0.5,0', '0.5,1')) + (New-Shape 'Rectangle' 'chip line' 0 ($h - 4) 128 4 $B.chipLine)
  $res = @(); $images = [ordered]@{}
  if ($kind -eq 'logo') { $chip += New-Pic 'logo' ((128 - $B.logoW) / 2) (($h - $B.logoH) / 2) $B.logoW $B.logoH $logoRes.name; $res += $logoRes; $images['logo'] = $B.logo }
  else { $chip += (New-Txt 'label' 4 14 120 24 18 'Bold' '#FFFFFFFF' $def['label'] 'fit' 'Center' $true) + (New-Txt 'num' 6 38 116 72 58 'ExtraBold' '#FFFFFFFF' $def['num'] 'fit' 'Center') }
  # text lines: y and height inside the layer (Montserrat's line is 1.219 x the size)
  $lines = @(); if ($l0) { $lines += , @($l0, 19, 18, 'Bold', $B.gold, $true) }
  $lines += , @($l1, ($h - 110.5), 46, 'ExtraBold', $B.cream, $false); $lines += , @($l2, ($h - 50), 23, 'DemiBold', $B.gold, $true)
  $panel = ''; $rule = ''; $sizers = ''; $texts = ''; $fits = [ordered]@{}; $in = @(); $outA = @(); $d = 0.5
  foreach ($l in $lines) {
    $key, $y, $size, $w, $c, $up = $l; $lh = $size * 1.219
    $pad = @(36, $y, 56, ($h - $y - $lh))
    $panel += New-Shape 'Rectangle' "panel $key" 0 0 560 $h $B.ink "$key box" $pad
    $rule += New-Shape 'Rectangle' "rule $key" 0 ($h - 3) 560 3 $B.gold "$key box" @(36, (-1 * ($h - 3 - $y)), 56, $pad[3])
    $texts += New-Txt $key 36 $y $($CW - 92) $lh $size $w $c $def[$key] 'line' '' $up; $sizers += New-Txt "$key box" 36 $y 400 $lh $size $w '#00FFFFFF' $def[$key] 'auto' '' $up
    $fits[$key] = [ordered]@{ weight = @{ Bold = 700; ExtraBold = 800; DemiBold = 600 }[$w]; size = $size; upper = $up; max = $CW - 92 }
    $in += New-Anim 'Fade' $key $d 0.4; $outA += New-Anim 'Fade' $key 0 0.2; $d += 0.12
  }
  $panel += New-Shape 'Rectangle' 'panel' 0 0 560 $h @($B.tint, $B.ink, '0,0.5', '0.9,0.5')
  $rule += New-Shape 'Rectangle' 'rule' 0 ($h - 3) 560 3 @($B.accent, $B.gold, '0,0.5', '1,0.5')
  $layers = @((New-Lay 'Panel Layer' 246 $top $CW $h ($sizers + $panel + $rule) '0.9'), (New-Lay 'Text Layer' 246 $top $CW $h $texts),
    (New-Lay 'Accent Layer' 238 $top 8 $h (New-Shape 'Rectangle' 'accent' 0 0 8 $h @($B.gold, $B.accent, '0.5,0', '0.5,1'))), (New-Lay 'Chip Layer' 110 $top 128 $h $chip))
  $in = @((New-Anim 'ZoomFade' 'Chip Layer' 0 0.4), (New-Anim 'Reveal' 'Accent Layer' 0.2 0.3 'Bottom'), (New-Anim 'Reveal' 'Panel Layer' 0.3 0.6)) + $in
  $outA += @((New-Anim 'Reveal' 'Panel Layer' 0.1 0.4), (New-Anim 'Reveal' 'Accent Layer' 0.35 0.2 'Bottom'), (New-Anim 'ZoomFade' 'Chip Layer' 0.35 0.3))
  Save-Title $id $layers $in $outA $res
  Add-ToList $id $def $images $fits
}
New-Lower 'LT - Speaker' 'logo' $null 'name' 'title'
New-Lower 'LT - Program' 'logo' 'label' 'program' 'sub'
New-Lower 'LT - Sermon Title' 'logo' 'label' 'sermon' 'speaker'
New-Lower 'LT - Announcement' 'logo' 'label' 'headline' 'detail'
New-Lower 'LT - Follow Us' 'logo' 'label' 'handle' 'detail'
New-Lower 'LT - Hymn' 'hymn' $null 'title' 'book'

# ---- Bible verse: full width, the verse shrinks to fit three lines ----
function New-Bible {
  $id = 'LT - Bible Verse'; $def = Get-Defaults $id; $h = 212; $top = 990 - $h; $icon = Get-Res 'images/bible.png'
  $chip = (New-Shape 'Rectangle' 'chip bg' 0 0 128 $h @($B.chip[0], $B.chip[1], '0.5,0', '0.5,1')) + (New-Shape 'Rectangle' 'chip line' 0 ($h - 4) 128 4 $B.chipLine) + (New-Pic 'icon' 19 61 90 90 $icon.name)
  $panel = New-Shape 'Rectangle' 'panel' 0 0 $CW $h @($B.tint, $B.ink, '0,0.5', '0.45,0.5')
  $texts = (New-Txt 'ref' 40 16 1180 28 21 'Bold' $B.gold $def['ref'] 'fit' '' $true) + (New-Txt 'version' 1240 16 284 28 17 'DemiBold' '#99F4EDE4' $def['version'] 'fit' 'Right' $true) +
    (New-Txt 'text' 40 48 1484 152 40 '' $B.cream $def['text'] 'wrap' '' $false 'Crimson Text')
  $rule = New-Shape 'Rectangle' 'rule' 0 ($h - 3) $CW 3 @($B.accent, $B.gold, '0,0.5', '0.6,0.5')
  $layers = @((New-Lay 'Panel Layer' 246 $top $CW $h ($panel + $rule) '0.9'), (New-Lay 'Text Layer' 246 $top $CW $h $texts),
    (New-Lay 'Accent Layer' 238 $top 8 $h (New-Shape 'Rectangle' 'accent' 0 0 8 $h @($B.gold, $B.accent, '0.5,0', '0.5,1'))), (New-Lay 'Chip Layer' 110 $top 128 $h $chip))
  Save-Title $id $layers @((New-Anim 'ZoomFade' 'Chip Layer' 0 0.4), (New-Anim 'Reveal' 'Accent Layer' 0.2 0.3 'Bottom'), (New-Anim 'Reveal' 'Panel Layer' 0.3 0.6),
    (New-Anim 'Fade' 'ref' 0.5 0.4), (New-Anim 'Fade' 'version' 0.6 0.4), (New-Anim 'Fade' 'text' 0.65 0.5)) @((New-Anim 'Fade' 'Text Layer' 0 0.2), (New-Anim 'Reveal' 'Panel Layer' 0.1 0.4),
    (New-Anim 'Reveal' 'Accent Layer' 0.35 0.2 'Bottom'), (New-Anim 'ZoomFade' 'Chip Layer' 0.35 0.3)) @($icon)
  Add-ToList $id $def ([ordered]@{ icon = 'images/bible.png' }) ([ordered]@{})
}
New-Bible

# ---- speaker with a round photo ----
function New-PhotoLower {
  $id = 'LT - Speaker Photo'; $ZOOMS = 100, 115, 135, 155, 180; $def = Get-Defaults $id; $h = 168; $top = 980 - $h; $ph = Get-Res 'images/speaker-placeholder.png'; $PW = 1600
  $lines = @(@('label', 14, 18, 'Bold', $B.gold, $true), @('name', 35, 48, 'ExtraBold', $B.cream, $false), @('title', 96, 23, 'DemiBold', $B.gold, $true), @('topic', 128, 22, 'Medium', '#DDF4EDE4', $false))
  $panel = ''; $rule = ''; $sizers = ''; $texts = ''; $fits = [ordered]@{}; $in = @(); $d = 0.5
  foreach ($l in $lines) {
    $key, $y, $size, $w, $c, $up = $l; $lh = $size * 1.219; $pad = @(114, $y, 56, ($h - $y - $lh))
    $panel += New-Shape 'Rectangle' "panel $key" 0 0 640 $h $B.ink "$key box" $pad
    $rule += New-Shape 'Rectangle' "rule $key" 0 ($h - 3) 640 3 $B.gold "$key box" @(114, (-1 * ($h - 3 - $y)), 56, $pad[3])
    $v = if ($def[$key] -eq '-') { '' } else { $def[$key] }
    $texts += New-Txt $key 114 $y $($PW - 170) $lh $size $w $c $v 'line' '' $up; $sizers += New-Txt "$key box" 114 $y 400 $lh $size $w '#00FFFFFF' $v 'auto' '' $up
    $fits[$key] = [ordered]@{ weight = @{ Bold = 700; ExtraBold = 800; DemiBold = 600; Medium = 500 }[$w]; size = $size; upper = $up; max = $PW - 170 }
    $in += New-Anim 'Fade' $key $d 0.4; $d += 0.1
  }
  $panel += New-Shape 'Rectangle' 'panel' 0 0 640 $h @($B.tint, $B.ink, '0,0.5', '0.9,0.5')
  $rule += New-Shape 'Rectangle' 'rule' 0 ($h - 3) 640 3 @($B.accent, $B.gold, '0,0.5', '1,0.5')
  $photo = (New-Shape 'Ellipse' 'ring' 0 0 196 196 @($B.gold, $B.accent, '0.5,0', '0.5,1')) + (New-Shape 'Ellipse' 'photo mask' 8 8 180 180 '#FFFFFFFF') + (New-Shape 'Ellipse' 'photo bg' 8 8 180 180 $B.dark)
  # the same photo at several zooms, one visible: the panel shows the one that fills the circle for the shape of the picture
  foreach ($zoom in $ZOOMS) { $size = 180 * $zoom / 100; $photo += New-Pic $(if ($zoom -eq 100) { 'photo' } else { "photo $zoom" }) (98 - $size / 2) (98 - $size / 2) $size $size $ph.name 'photo mask' ($zoom -ne 100) }
  $layers = @((New-Lay 'Panel Layer' 210 $top $PW $h ($sizers + $panel + $rule) '0.9'), (New-Lay 'Text Layer' 210 $top $PW $h $texts), (New-Lay 'Photo Layer' 110 ($top - 14) 196 196 $photo))
  Save-Title $id $layers (@((New-Anim 'ZoomFade' 'Photo Layer' 0 0.5), (New-Anim 'Reveal' 'Panel Layer' 0.3 0.6)) + $in) `
    @((New-Anim 'Fade' 'Text Layer' 0 0.2), (New-Anim 'Reveal' 'Panel Layer' 0.1 0.4), (New-Anim 'ZoomFade' 'Photo Layer' 0.35 0.3)) @($ph)
  Add-ToList $id $def ([ordered]@{ photo = 'images/speaker-placeholder.png' }) $fits; $list[$id].zooms = [ordered]@{ photo = $ZOOMS }
}
New-PhotoLower

# ---- up next: gold tag with the time under it ----
function New-UpNext {
  $id = 'LT - Up Next'; $def = Get-Defaults $id; $h = 128; $top = 976 - $h; $PW = 1512; $TW = 188
  $tag = (New-Shape 'Rectangle' 'tag bg' 0 0 $TW $h $B.gold) + (New-Txt 'label' 10 22 ($TW - 20) 34 23 'ExtraBold' $B.dark $def['label'] 'fit' 'Center' $true) + (New-Txt 'time' 10 58 ($TW - 20) 48 34 'ExtraBold' $B.dark ([string][char]0x2192) 'fit' 'Center')
  $panel = ''; $rule = ''; $sizers = ''; $texts = ''; $fits = [ordered]@{}; $in = @(); $d = 0.5
  foreach ($l in @(@('title', 17.5, 46, 'ExtraBold', $B.cream, $false), @('detail', 78, 23, 'DemiBold', $B.gold, $true))) {
    $key, $y, $size, $w, $c, $up = $l; $lh = $size * 1.219; $pad = @(36, $y, 56, ($h - $y - $lh))
    $panel += New-Shape 'Rectangle' "panel $key" 0 0 620 $h $B.ink "$key box" $pad
    $rule += New-Shape 'Rectangle' "rule $key" 0 ($h - 3) 620 3 $B.gold "$key box" @(36, (-1 * ($h - 3 - $y)), 56, $pad[3])
    $texts += New-Txt $key 36 $y $($CW - 92) $lh $size $w $c $def[$key] 'line' '' $up; $sizers += New-Txt "$key box" 36 $y 400 $lh $size $w '#00FFFFFF' $def[$key] 'auto' '' $up
    $fits[$key] = [ordered]@{ weight = @{ ExtraBold = 800; DemiBold = 600 }[$w]; size = $size; upper = $up; max = $PW - 92 }
    $in += New-Anim 'Fade' $key $d 0.4; $d += 0.12
  }
  $panel += New-Shape 'Rectangle' 'panel' 0 0 620 $h @($B.tint, $B.ink, '0,0.5', '0.9,0.5')
  $rule += New-Shape 'Rectangle' 'rule' 0 ($h - 3) 620 3 @($B.accent, $B.gold, '0,0.5', '1,0.5')
  $x = 110 + $TW
  $layers = @((New-Lay 'Panel Layer' $x $top $PW $h ($sizers + $panel + $rule) '0.9'), (New-Lay 'Text Layer' $x $top $PW $h $texts), (New-Lay 'Tag Layer' 110 $top $TW $h $tag))
  Save-Title $id $layers (@((New-Anim 'ZoomFade' 'Tag Layer' 0 0.4), (New-Anim 'Reveal' 'Panel Layer' 0.3 0.6)) + $in) `
    @((New-Anim 'Fade' 'Text Layer' 0 0.2), (New-Anim 'Reveal' 'Panel Layer' 0.1 0.4), (New-Anim 'ZoomFade' 'Tag Layer' 0.35 0.3)) @()
  $def['time'] = [string][char]0x2192   # no time given: an arrow
  Add-ToList $id $def ([ordered]@{}) $fits
}
New-UpNext

[IO.File]::WriteAllText("$out\titles.json", ($list | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding($false)))
Write-Host "$($list.Count) titles in $out"
