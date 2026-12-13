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
  if ($text -eq '-') { $text = '' }   # "-" = hidden line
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
    '<Storyboard Type="TransitionOut"><Storyboard.Animations>' + ($outA -join '') + '</Storyboard.Animations></Storyboard>' + $EXTRA + '</Composition>'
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
$list = [ordered]@{}; $EXTRA = ''   # $EXTRA: more storyboards for the next title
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
function New-Bible($id = 'LT - Bible Verse') {
  $def = Get-Defaults 'LT - Bible Verse'; if ($id -ne 'LT - Bible Verse') { foreach ($k in 'ref', 'version', 'text') { $def[$k] = '' } }; $h = 212; $top = 990 - $h; $icon = Get-Res 'images/bible.png'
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

# ======== full screens, lyrics, ticker, Custom, logos, frames ========
# Extra things in titles.json for these:
#   variants  one file per look ("FS - Image (cover).gtzip"); gt.js picks one. The first is the default
#   bg, bgs   default background and the names of the pictures that show it (frames use several cropped copies)
#   scene     pictures to hide when the background is "none";  join  one field made of several panel fields
#   limit     widest text (px) a shrinking line may get before the HTML graphic is used instead
$SOFT = if ($mgs) { '#FFE9B464' } else { '#FFF2C766' }; $DIM = '#B3F4EDE4'
$small = Join-Path $env:TEMP 'gt-make'; New-Item -ItemType Directory -Force $small | Out-Null
Add-Type -AssemblyName System.Drawing
function New-FileRes($key, $file) { $r = Get-Res $key; $r.file = $file; $r.name = "$($r.id)\$(Split-Path $file -Leaf)"; $r }
# a smaller copy of a picture for inside the title. The panel always sets the full picture from the package
function Get-Small($rel, $maxW, $maxH, $jpg = $false) {
  $img = [Drawing.Image]::FromFile("$gfx\$($rel.Replace('/', '\'))"); $s = [Math]::Min(1.0, [Math]::Min($maxW / [double]$img.Width, $maxH / [double]$img.Height))
  $w = [Math]::Max(1, [int]($img.Width * $s)); $h = [Math]::Max(1, [int]($img.Height * $s)); $bmp = New-Object Drawing.Bitmap $w, $h; $g = [Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.DrawImage($img, 0, 0, $w, $h); $g.Dispose(); $img.Dispose()
  $leaf = [IO.Path]::GetFileNameWithoutExtension($rel) + " $w" + $(if ($jpg) { '.jpg' } else { '.png' }); $f = Join-Path $small $leaf
  if ($jpg) { $c = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'; $p = New-Object Drawing.Imaging.EncoderParameters 1; $p.Param[0] = New-Object Drawing.Imaging.EncoderParameter([Drawing.Imaging.Encoder]::Quality, [long]82); $bmp.Save($f, $c, $p) } else { $bmp.Save($f, [Drawing.Imaging.ImageFormat]::Png) }
  $bmp.Dispose(); $r = New-FileRes "$rel small $w $jpg" $f; $r.ratio = $w / $h; $r
}
# soft dark / coloured pictures with transparency, made from a function (x, y 0..1 -> alpha 0..1)
function New-Soft($key, $w, $h, $rgb, [scriptblock]$fn) {
  $bmp = New-Object Drawing.Bitmap $w, $h; for ($y = 0; $y -lt $h; $y++) { for ($x = 0; $x -lt $w; $x++) { $a = & $fn (($x + .5) / $w) (($y + .5) / $h); $bmp.SetPixel($x, $y, [Drawing.Color]::FromArgb([int](255 * [Math]::Max(0.0, [Math]::Min(1.0, [double]$a))), $rgb[0], $rgb[1], $rgb[2])) } }
  $f = Join-Path $small "$key.png"; $bmp.Save($f, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose(); New-FileRes "soft $key" $f
}
function Get-Ramp($t, $stops) { for ($i = 1; $i -lt $stops.Count; $i++) { if ($t -le $stops[$i][0]) { $a = $stops[$i - 1]; $b = $stops[$i]; return $a[1] + ($b[1] - $a[1]) * [Math]::Max(0.0, ($t - $a[0]) / [Math]::Max(.0001, [double]$b[0] - $a[0])) } }; $stops[-1][1] }
function New-Radial($key, $rgb, $p0, $a0, $a1) { New-Soft $key 192 108 $rgb { param($x, $y) Get-Ramp ([Math]::Sqrt((($x - .5) / .7071) * (($x - .5) / .7071) + (($y - .5) / .7071) * (($y - .5) / .7071))) @(@(0, $a0), @($p0, $a0), @(1, $a1)) }.GetNewClosure() }
$shade = @{ std = New-Radial 'shade' @(0, 0, 0) .3 0 .55; count = New-Radial 'shade-countdown' @(26, 18, 12) .2 .25 .7; thank = New-Radial 'shade-thanks' @(34, 20, 12) .2 .15 .6 }
$dk = if ($mgs) { @(12, 10, 8) } else { @(2, 10, 6) }
$shade.after = New-Soft 'shade-after' 192 2 $dk { param($x, $y) Get-Ramp $x @(@(0, .25), @(.45, .35), @(.62, .78), @(1, .85)) }
$shade.lyr = New-Soft 'shade-lyrics' 192 2 $dk { param($x, $y) Get-Ramp $x @(@(0, .55), @(.38, .35), @(1, .55)) }

$SHADOW = '<TextBlock.Effects><Effect Type="Shadow" BlurAmount="10" Offset="0,5" Color="#90000000" Mode="Shadow" /></TextBlock.Effects>'
function Add-Shadow($x) { $x.Replace('<TextBlock.Fill>', "$SHADOW<TextBlock.Fill>") }
function Set-Italic($x) { $x.Replace('<TextBlock ', '<TextBlock FontStyle="Italic" ') }
function New-Full-Pic($name, $res, $crop = '') {
  $c = if ($crop) { '<Image.Crop><Crop Range="' + $crop + '" Feather="0,0,0,0" /></Image.Crop>' } else { '' }
  (New-Pic $name 0 0 1920 1080 $res.name).Replace('<Image ', '<Image SizeMode="Stretch" ').Replace('<Image.Bitmap>', "$c<Image.Bitmap>")
}
function Get-BgName($id) { $m = [regex]::Match([IO.File]::ReadAllText("$gfx\overlays\$id.html"), "BRAND\.setBg\([`"']([^`"']*)[`"']\)"); $m.Groups[1].Value }
function Get-Bar($id) { $m = [regex]::Match([IO.File]::ReadAllText("$gfx\overlays\$id.html"), '<div class="nm"><b>([^<]*)</b>([^<]*)</div>'); @([Net.WebUtility]::HtmlDecode($m.Groups[1].Value), [Net.WebUtility]::HtmlDecode($m.Groups[2].Value).Trim()) }
$miniRes = Get-Small $B.logo 160 160
# chip + name, top left
function New-Bar($id, $def, $x = 96, $y = 72, $size = 72) {
  $o = Get-Bar $id; $def['org'] = $o[0]; $def['event'] = $o[1]; $lh = if ($mgs) { .55 } else { .83 }
  (New-Lay 'Brand Layer' $x $y 900 $size ((New-Shape 'Rectangle' 'mini bg' 0 0 $size $size @($B.chip[0], $B.chip[1], '0.5,0', '0.5,1')) + (New-Shape 'Rectangle' 'mini line' 0 ($size - 3) $size 3 $B.chipLine) +
    (New-Pic 'logo' ($size * (1 - $lh) / 2) ($size * (1 - $lh) / 2) ($size * $lh) ($size * $lh) $miniRes.name) +
    (New-Txt 'org' ($size + 22) 2 780 ($size * .48) ($size * .36) 'ExtraBold' $B.cream $o[0] 'fit') + (New-Txt 'event' ($size + 22) ($size * .5) 780 ($size * .44) ($size * .305) 'DemiBold' $B.cream $o[1] 'fit')))
}
function New-Foot($def, $color = $DIM) { New-Lay 'Footer Layer' 96 980 1728 40 ((New-Txt 'left' 0 4 850 32 20 'DemiBold' $color $def['left'] 'fit' '' $true) + (New-Txt 'right' 878 4 850 32 20 'DemiBold' $color $def['right'] 'fit' 'Right' $true)) }
# centred lines, one under the other, the whole block in the middle of the screen (or from $top)
function New-Stack($items, $def, $top = $null) {
  $tot = 0; foreach ($i in $items) { $tot += $i.gap + $i.h }; $y = if ($null -ne $top) { $top } else { 540 - $tot / 2 }; $x = ''; $script:stackIn = @(); $d = .15; $script:stackLimit = [ordered]@{}
  foreach ($i in $items) {
    $y += $i.gap
    if ($i.rule) { $x += New-Shape 'Rectangle' 'rule' 850 $y 220 3 $(if ($i.white) { '#FFFFFFFF' } else { @($B.accent, $B.gold, '0,0.5', '1,0.5') }); $script:stackIn += New-Anim 'Fade' 'rule' $d .5 }
    elseif ($i.raw) { $x += (& $i.raw $y) }
    else {
      $w = if ($i.w) { $i.w } else { 1560 }; $pad = [Math]::Round($i.size * .12); $mode = if ($i.mode) { $i.mode } else { 'fit' }; $font = if ($i.font) { $i.font } else { 'Montserrat' }
      $one = Add-Shadow (New-Txt $i.k (960 - $w / 2) ($y - $pad) $w ($i.h + 2 * $pad) $i.size $i.weight $(if ($i.color) { $i.color } else { $B.cream }) $def[$i.k] $mode 'Center' ([bool]$i.upper) $font)
      if ($i.italic) { $one = Set-Italic $one }; $x += $one
      $script:stackIn += New-Anim $(if ($i.big) { 'ZoomFade' } else { 'Fade' }) $i.k $d $(if ($i.big) { .7 } else { .5 })
      if ($mode -eq 'fit') { $script:stackLimit[$i.k] = [ordered]@{ weight = @{ Light = 300; Bold = 700; ExtraBold = 800; DemiBold = 600 }[$i.weight]; size = $i.size; upper = [bool]$i.upper; max = [int]($w * 1.7) } }
    }
    $y += $i.h; $d += .12
  }
  $x
}
function K($k, $size, $weight, $gap, $more = @{}) { $r = @{ k = $k; size = $size; weight = $weight; gap = $gap; h = [Math]::Round($size * 1.22) }; foreach ($m in $more.Keys) { $r[$m] = $more[$m] }; $r }
$RULE = @{ rule = $true; gap = 34; h = 3 }
function Set-List($id, $o) { $p = @{ LT = 'GT'; FS = 'GT FS'; LOGO = 'GT Logo'; FRAME = 'GT Frame'; BG = 'GT BG'; MOTION = 'GT Motion' }; $n = $id -split ' - ', 2; $e = [ordered]@{ input = "$($p[$n[0]]) - $($n[1])"; text = $o.text; images = $(if ($o.images) { $o.images } else { [ordered]@{} }); fits = $(if ($o.fits) { $o.fits } else { [ordered]@{} }) }
  foreach ($k in 'variants', 'bg', 'bgs', 'scene', 'join', 'limit', 'zooms') { if ($o.Contains($k)) { $e[$k] = $o[$k] } }; $list[$id] = $e }
# one full screen: background, shade, then the layers
function Save-Full($file, $id, $layers, $in, $res, $sh = 'std', $bgName = $null) {
  $bn = if ($bgName) { $bgName } else { Get-BgName $id }; $bg = Get-Small "backgrounds/BG - $bn.png" 640 360 $true; $s = $shade[$sh]
  Save-Title $file (@(New-Lay 'Bg Layer' 0 0 1920 1080 ((New-Full-Pic 'bg' $bg) + (New-Full-Pic 'shade' $s))) + $layers) $in @() (@($bg, $s) + $res)
  $bn
}
function New-Centre($id, $items, $sh = 'std', $foot = $null, $top = $null) {
  $def = Get-Defaults $id; $txt = New-Stack $items $def $top; $in = $stackIn; $lim = $stackLimit; $bar = New-Bar $id $def; $lay = @($bar, (New-Lay 'Text Layer' 0 0 1920 1080 $txt))
  if ($foot) { $lay += New-Foot $def $foot; $in += New-Anim 'Fade' 'Footer Layer' .8 .5 }
  $bn = Save-Full $id $id $lay $in @($miniRes) $sh
  Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo }; bg = $bn; bgs = @('bg'); limit = $lim })
}
$WHITE = '#FFFFFFFF'
New-Centre 'FS - Welcome' @((K 'kicker' 22 'Bold' 0 @{ color = $B.gold; upper = 1 }), (K 'headline' 104 'ExtraBold' 22 @{ big = 1 }), $RULE, (K 'line' 40 'DemiBold' 24), (K 'detail' 24 'DemiBold' 24 @{ color = '#C7F4EDE4'; upper = 1 })) 'std' $DIM
New-Centre 'FS - Sermon' @((K 'kicker' 22 'Bold' 0 @{ color = $B.gold; upper = 1 }), (K 'sermon' 104 'ExtraBold' 22 @{ big = 1 }), $RULE, (K 'speaker' 40 'DemiBold' 24), (K 'text' 24 'DemiBold' 24 @{ color = '#C7F4EDE4'; upper = 1 }))
New-Centre 'FS - Thank You' @((K 'kicker' 22 'Bold' 0 @{ color = $WHITE; upper = 1 }), (K 'headline' 104 'ExtraBold' 22 @{ big = 1 }), @{ rule = $true; white = 1; gap = 34; h = 3 }, (K 'line' 40 'DemiBold' 24), (K 'detail' 24 'DemiBold' 24 @{ color = $WHITE; upper = 1 })) 'thank' $WHITE
New-Centre 'FS - Prayer' @((K 'kicker' 22 'Bold' 0 @{ color = $B.gold; upper = 1 }), (K 'headline' 104 'Light' 22 @{ big = 1 }), $RULE, (K 'line' 46 '' 26 @{ mode = 'wrap'; h = 124; font = 'Crimson Text'; italic = 1 }))
$dots = { param($y) (New-Shape 'Rectangle' 'dot 1' 920 $y 16 16 $B.accent) + (New-Shape 'Rectangle' 'dot 2' 952 $y 16 16 $B.gold) + (New-Shape 'Rectangle' 'dot 3' 984 $y 16 16 $B.cream) }
New-Centre 'FS - Be Right Back' @((K 'kicker' 22 'Bold' 0 @{ color = $B.gold; upper = 1 }), (K 'headline' 104 'ExtraBold' 22 @{ big = 1 }), @{ raw = $dots; gap = 34; h = 16 }, (K 'line' 40 'DemiBold' 28))

# ---- Bible verse, full screen: the box is as high as the verse needs (gt.js counts the lines), so reference and version stay close ----
function New-BibleFull {
  $id = 'FS - Bible Verse'; $def = Get-Defaults $id
  foreach ($v in @(@('short', 190), @('medium', 376), @('long', 560))) {
    $txt = New-Stack @((K 'ref' 30 'Bold' 0 @{ color = $B.gold; upper = 1 }), (K 'text' 76 '' 18 @{ mode = 'wrap'; h = $v[1]; w = 1520; font = 'Crimson Text'; big = 1 }), @{ rule = $true; gap = 24; h = 3 }, (K 'version' 24 'DemiBold' 22 @{ color = '#C7F4EDE4'; upper = 1 })) $def
    $in = $stackIn; $bar = New-Bar $id $def; $bn = Save-Full "$id ($($v[0]))" $id @($bar, (New-Lay 'Text Layer' 0 0 1920 1080 $txt)) $in @($miniRes)
  }
  Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo }; bg = $bn; bgs = @('bg'); variants = @('short', 'medium', 'long') })
}
New-BibleFull

# ---- countdown: vMix's own timer writes 00:09:59; "clock" sits so that its "00:" is outside the layer, "clock long" shows hours ----
function New-Countdown {
  $id = 'FS - Countdown'; $def = Get-Defaults $id; $bar = New-Bar $id $def; $PRE = 201   # width of "00:" in Montserrat ExtraBold 120
  $ring = { param($y) (New-Shape 'Ellipse' 'ring back' 745 ($y + 5) 430 430 '#59140E0A') + (New-Shape 'Ellipse' 'ring' 752 ($y + 12) 416 416 '#00FFFFFF' $null $null $B.cream 12) }
  $txt = New-Stack @((K 'kicker' 22 'Bold' 0 @{ color = $WHITE; upper = 1 }), @{ raw = $ring; gap = 12; h = 440 }, (K 'service' 40 'DemiBold' 34), (K 'detail' 24 'DemiBold' 24 @{ color = $WHITE; upper = 1 })) $def
  $in = $stackIn; $lim = $stackLimit; $cy = 491
  $short = New-Lay 'Clock Layer' 808 ($cy - 90) 350 180 (New-Txt 'clock' (-1 * $PRE) 0 620 180 120 'ExtraBold' $B.cream '00:10:00' 'line')
  $long = New-Lay 'Clock Long Layer' 765 ($cy - 60) 390 120 ((New-Txt 'clock long' 0 10 390 100 82 'ExtraBold' $B.cream '' 'fit' 'Center') + (New-Txt 'done' 20 0 350 120 62 'ExtraBold' $B.cream '' 'wrap' 'Center'))
  $bn = Save-Full $id $id @($bar, (New-Lay 'Text Layer' 0 0 1920 1080 $txt), $short, $long, (New-Foot $def $WHITE)) ($in + (New-Anim 'Fade' 'Footer Layer' .8 .5)) @($miniRes) 'count'
  Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo }; bg = $bn; bgs = @('bg'); limit = $lim })
}
New-Countdown

# ---- offering: with or without the QR card ----
function New-Offering {
  $id = 'FS - Offering'; $def = Get-Defaults $id; $qr = if (Test-Path "$gfx\images\qr-giving.png") { Get-Small 'images/qr-giving.png' 400 400 } else { New-Soft 'no-qr' 4 4 @(255, 255, 255) { 1 } }; $hasQr = [IO.File]::ReadAllText("$gfx\overlays\$id.html") -match 'src="\.\./images/qr-giving\.png"'
  $glass = '#A614100C'; $line = '#24F4EDE4'
  foreach ($v in 'qr', 'plain') {
    $top = New-Stack @((K 'kicker' 22 'Bold' 0 @{ color = $B.gold; upper = 1 }), (K 'headline' 104 'ExtraBold' 18 @{ big = 1 }), (K 'quote' 44 '' 18 @{ font = 'Crimson Text' }), (K 'qref' 22 'DemiBold' 4 @{ color = $B.gold; upper = 1 })) $def 180
    $in = $stackIn; $lim = $stackLimit; $lim.Remove('quote'); $GW = 840; $gx = if ($v -eq 'qr') { 960 - ($GW + 36 + 308) / 2 } else { 960 - $GW / 2 }
    $cell = { param($lab, $key, $x, $y, $w) (New-Txt $lab ($x + 40) ($y + 20) ($w - 70) 24 16 'Bold' $B.gold $def[$lab] 'fit' '' $true) + (New-Txt $key ($x + 40) ($y + 46) ($w - 70) 54 40 'Bold' $B.cream $def[$key] 'fit') }
    $g = (New-Shape 'Rectangle' 'give bg' 0 0 $GW 372 $glass) + (New-Shape 'Rectangle' 'give top' 0 0 $GW 3 $B.gold) + (New-Shape 'Rectangle' 'l1' 0 124 $GW 1 $line) + (New-Shape 'Rectangle' 'l2' 0 248 $GW 1 $line) + (New-Shape 'Rectangle' 'l3' 340 124 1 124 $line) +
      (& $cell 'lacct' 'acct' 0 4 $GW) + (& $cell 'lbsb' 'bsb' 0 126 340) + (& $cell 'laccno' 'accno' 340 126 500) + (& $cell 'lref' 'ref' 0 250 $GW)
    $lay = @((New-Bar $id $def), (New-Lay 'Text Layer' 0 0 1920 1080 $top), (New-Lay 'Give Layer' $gx 500 $GW 372 $g)); $res = @($miniRes); $in += New-Anim 'Fade' 'Give Layer' .6 .5
    if ($v -eq 'qr') {
      $lay += New-Lay 'QR Layer' ($gx + $GW + 36) 500 308 372 ((New-Shape 'Rectangle' 'qr bg' 0 0 308 372 $glass) + (New-Shape 'Rectangle' 'qr top' 0 0 308 3 $B.gold) + (New-Shape 'Rectangle' 'qr white' 26 22 256 256 $WHITE) + (New-Pic 'qr' 38 34 232 232 $qr.name) +
        (New-Txt 'qrtext' 10 290 288 32 20 'ExtraBold' $B.gold $def['qrtext'] 'fit' 'Center' $true) + (New-Txt 'qrsub' 10 324 288 28 16 'DemiBold' '#BFF4EDE4' $def['qrsub'] 'fit' 'Center')); $res += $qr; $in += New-Anim 'Fade' 'QR Layer' .75 .5
    }
    $bn = Save-Full "$id ($v)" $id $lay $in $res
  }
  Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo; qr = $(if ($hasQr) { 'images/qr-giving.png' } else { '' }) }; bg = $bn; bgs = @('bg'); limit = $lim; variants = $(if ($hasQr) { @('qr', 'plain') } else { @('plain', 'qr') }) })
}
New-Offering

# ---- announcement: left aligned, date and place in one tag that follows its text ----
function New-Announce {
  $id = 'FS - Announcement'; $def = Get-Defaults $id; $bar = New-Bar $id $def; $sep = '   ' + [char]0xB7 + '   '; $when = $def['date'] + $sep + $def['place']
  $t = (New-Txt 'kicker' 160 336 1500 30 22 'Bold' $B.gold $def['kicker'] 'fit' '' $true) + (Add-Shadow (New-Txt 'headline' 160 376 1560 124 92 'ExtraBold' $B.cream $def['headline'] 'fit')) +
    (New-Shape 'Rectangle' 'rule' 160 520 220 3 @($B.accent, $B.gold, '0,0.5', '1,0.5')) + (Add-Shadow (New-Txt 'body' 160 544 1320 170 40 'DemiBold' $B.cream $def['body'] 'wrap' '' $false 'Montserrat' 'Top'))
  $w = (New-Shape 'Rectangle' 'when bg' 0 0 400 60 $B.accent 'when' @(26, 14, 26, 14)) + (New-Txt 'when' 26 14 600 32 26 'Bold' $WHITE $when 'auto' '' $true)
  $bn = Save-Full $id $id @($bar, (New-Lay 'Text Layer' 0 0 1920 1080 $t), (New-Lay 'When Layer' 160 734 1600 62 $w)) @((New-Anim 'Fade' 'kicker' .15 .5), (New-Anim 'Fade' 'headline' .27 .6), (New-Anim 'Fade' 'rule' .4 .5), (New-Anim 'Fade' 'body' .5 .5), (New-Anim 'Fade' 'When Layer' .65 .5)) @($miniRes)
  Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo }; bg = $bn; bgs = @('bg'); join = [ordered]@{ when = @('date', 'place') }; limit = [ordered]@{ headline = [ordered]@{ weight = 800; size = 92; upper = $false; max = 2600 }; when = [ordered]@{ weight = 700; size = 26; upper = $true; max = 1500 } } })
}
New-Announce

# ---- after the stream ----
function New-After {
  $id = 'FS - After Stream'; $def = Get-Defaults $id; $lg = if ($mgs) { 'logo/logo-full.png' } else { 'logo/camp-meeting-anzgac-white.png' }; $lh = if ($mgs) { 640 } else { 760 }; $lr = Get-Small $lg 900 800
  $soc = "$($def['follow'])  $($def['handle'])"
  $t = (New-Txt 'kicker' 1010 262 800 30 22 'Bold' $B.gold $def['kicker'] 'fit' '' $true) + (Add-Shadow (New-Txt 'headline' 1010 304 800 190 84 'ExtraBold' $B.cream $def['headline'] 'wrap')) + (New-Txt 'line' 1010 506 800 84 30 'Medium' '#E0F5F1E6' $def['line'] 'wrap' '' $false 'Montserrat' 'Top') + (New-Txt 'social' 1010 800 800 36 22 'Bold' $B.gold $soc 'fit' '' $true)
  $n = (New-Shape 'Rectangle' 'next bg' 0 0 800 158 $(if ($mgs) { '#B3181614' } else { '#B304170E' })) + (New-Shape 'Rectangle' 'next line' 0 0 6 158 $B.gold) + (New-Txt 'nextlabel' 34 20 740 24 17 'Bold' $B.gold $def['nextlabel'] 'fit' '' $true) + (New-Txt 'next' 34 46 740 56 40 'ExtraBold' $B.cream $def['next'] 'fit') + (New-Txt 'when' 34 104 740 36 24 'DemiBold' '#D9F5F1E6' $def['when'] 'fit')
  $bn = Save-Full $id $id @((New-Lay 'Logo Layer' 90 (540 - $lh / 2) 820 $lh (New-Pic 'main logo' 0 0 820 $lh $lr.name)), (New-Lay 'Text Layer' 0 0 1920 1080 $t), (New-Lay 'Next Layer' 1010 606 800 158 $n), (New-Lay 'End Layer' 1010 990 800 32 (New-Txt 'end' 0 2 800 28 18 'DemiBold' '#99F5F1E6' $def['end'] 'fit' 'Right' $true))) `
    @((New-Anim 'ZoomFade' 'Logo Layer' 0 .8), (New-Anim 'Fade' 'kicker' .25 .5), (New-Anim 'Fade' 'headline' .37 .5), (New-Anim 'Fade' 'line' .5 .5), (New-Anim 'Reveal' 'Next Layer' .6 .5), (New-Anim 'Fade' 'social' .9 .5), (New-Anim 'Fade' 'End Layer' 1.1 .5)) @($lr) 'after'
  Set-List $id ([ordered]@{ text = $def; bg = $bn; bgs = @('bg'); join = [ordered]@{ social = @('follow', 'handle') } })
}
New-After

# ---- any picture ----
function New-Picture {
  $id = 'FS - Image'; $def = Get-Defaults $id; $ph = New-Soft 'empty' 4 4 @(0, 0, 0) { 0 }
  $cap = { param($y) New-Lay 'Caption Layer' 160 $y 1600 70 (Add-Shadow (New-Txt 'caption' 0 4 1600 62 44 'Bold' $WHITE '' 'fit' 'Center')) }
  foreach ($v in 'contain', 'caption', 'cover') {
    $lay = if ($v -eq 'cover') { @((New-Lay 'Picture Layer' 0 0 1920 1080 (New-Full-Pic 'img' $ph)), (& $cap 950)) } else { $h = if ($v -eq 'caption') { 720 } else { 800 }; $cy = if ($v -eq 'caption') { 528 } else { 566 }; @((New-Bar $id $def), (New-Lay 'Picture Layer' 210 ($cy - $h / 2) 1500 $h (New-Pic 'img' 0 0 1500 $h $ph.name)), (& $cap 930)) }
    $bn = Save-Full "$id ($v)" $id $lay @((New-Anim 'ZoomFade' 'Picture Layer' .1 .7), (New-Anim 'Fade' 'Caption Layer' .5 .5)) (@($ph) + $(if ($v -ne 'cover') { $miniRes }))
  }
  Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo; img = '' }; bg = $bn; bgs = @('bg'); variants = @('contain', 'caption', 'cover'); limit = [ordered]@{ caption = [ordered]@{ weight = 700; size = 44; upper = $false; max = 2600 } } })
}
New-Picture

# ---- words that follow LyricDisplay (gt.js sends them). One box when there is only one language, two when there is a translation ----
function Get-Change($names) { ($names | ForEach-Object { $n = $_; 'Out', 'In' | ForEach-Object { "<Storyboard Type=`"DataChange$_`" DataName=`"$n.Text`"><Storyboard.Animations><Fade Object=`"$n`" Duration=`"0.2`" /></Storyboard.Animations></Storyboard>" } }) -join '' }
function New-LyricsFull {
  $id = 'FS - Hymn Lyrics'; $def = Get-Defaults $id; $glow = if ($mgs) { @(245, 130, 31) } else { @(18, 146, 74) }; $cardA = if ($mgs) { .82 } else { .78 }; $cb = if ($mgs) { @(24, 22, 20) } else { @(4, 23, 14) }
  # the card as pictures, so it can be hidden when no hymn is chosen
  $card = New-Soft 'card' 4 4 $cb { param($x, $y) $cardA }.GetNewClosure(); $gl = New-Soft 'card-glow' 75 93 $glow { param($x, $y) $dx = ($x - .2) / 1.1; $dy = $y / 1.1; .33 * [Math]::Max(0.0, 1.0 - [Math]::Sqrt($dx * $dx + $dy * $dy) / .6) }
  $gc = [Drawing.ColorTranslator]::FromHtml('#' + $B.gold.Substring(3)); $edge = New-Soft 'card-edge' 2 2 @($gc.R, $gc.G, $gc.B) { 1 }; $div = New-Soft 'divider' 80 2 @($gc.R, $gc.G, $gc.B) { param($x, $y) 1 - [Math]::Abs(2 * $x - 1) }
  $st = { param($n, $r, $x, $y, $w, $h) (New-Pic $n $x $y $w $h $r.name).Replace('<Image ', '<Image SizeMode="Stretch" ') }
  $c = (& $st 'card' $card 0 0 600 740) + (& $st 'card glow' $gl 0 0 600 740) + (& $st 'card edge' $edge 0 0 8 740) + (New-Txt 'kind' 52 44 500 30 20 'ExtraBold' $B.gold '' 'fit' '' $true) + (New-Txt 'num' 48 70 504 176 168 'ExtraBold' $WHITE '' 'fit') +
    (New-Txt 'title' 52 262 504 166 44 'ExtraBold' $B.cream '' 'wrap' '' $false 'Montserrat' 'Top') + (New-Txt 'title2' 52 438 504 84 30 'DemiBold' $SOFT '' 'wrap' '' $false 'Montserrat' 'Top') + (New-Txt 'book' 52 624 504 26 16 'DemiBold' $DIM '' 'fit' '' $true) + (New-Txt 'sec' 52 654 504 32 20 'ExtraBold' $B.gold '' 'fit' '' $true)
  $w = (Add-Shadow (New-Txt 'text' 0 40 1030 660 70 'ExtraBold' $WHITE '' 'wrap' 'Center')) + (Add-Shadow (New-Txt 'text2' 0 20 1030 370 58 'ExtraBold' $WHITE '' 'wrap' 'Center' $false 'Montserrat' 'Bottom')) + (& $st 'divider' $div 435 416 160 3) + (Add-Shadow (New-Txt 'tr' 0 444 1030 280 48 'DemiBold' $SOFT '' 'wrap' 'Center' $false 'Montserrat' 'Top'))
  $f = (New-Pic 'logo' 0 0 52 52 $miniRes.name) + (New-Txt 'left' 68 10 800 32 18 'Bold' '#CCF5F1E6' $def['left'] 'fit' '' $true) + (New-Txt 'right' 878 10 840 32 18 'Bold' $B.gold $def['right'] 'fit' 'Right' $true)
  # the credit (artists from LyricDisplay): four places, the panel fills the chosen one
  $cr = (Add-Shadow (New-Txt 'credit tl' 96 116 820 36 20 'Bold' $SOFT '' 'fit')) + (Add-Shadow (New-Txt 'credit tr' 1004 116 820 36 20 'Bold' $SOFT '' 'fit' 'Right')) + (Add-Shadow (New-Txt 'credit bl' 96 918 820 36 20 'Bold' $SOFT '' 'fit')) + (Add-Shadow (New-Txt 'credit br' 1004 918 820 36 20 'Bold' $SOFT '' 'fit' 'Right'))
  $script:EXTRA = Get-Change @('text', 'text2', 'tr', 'credit tl', 'credit tr', 'credit bl', 'credit br')
  $script:EXTRA = Get-Change @('text', 'text2', 'tr')
  $bn = Save-Full $id $id @((New-Lay 'Card Layer' 96 170 600 740 $c), (New-Lay 'Words Layer' 780 170 1030 740 $w), (New-Lay 'Footer Layer' 96 964 1718 52 $f), (New-Lay 'Credit Layer' 0 0 1920 1080 $cr)) @((New-Anim 'Reveal' 'Card Layer' 0 .6), (New-Anim 'Fade' 'Words Layer' .4 .5)) @($card, $gl, $edge, $div, $miniRes) 'lyr'
  $script:EXTRA = ''; Set-List $id ([ordered]@{ text = $def; bg = $bn; bgs = @('bg') })
}
function New-LyricsLower {
  $id = 'LT - Hymn Lyrics'; $h = 190; $top = 996 - $h
  $chip = (New-Shape 'Rectangle' 'chip bg' 0 0 150 $h @($B.chip[0], $B.chip[1], '0.5,0', '0.5,1')) + (New-Shape 'Rectangle' 'chip line' 0 ($h - 4) 150 4 $B.chipLine) + (New-Txt 'label' 4 48 142 24 16 'Bold' $WHITE '' 'fit' 'Center' $true) + (New-Txt 'num' 6 70 138 80 62 'ExtraBold' $WHITE '' 'fit' 'Center')
  $t = (New-Txt 'meta' 36 16 1440 30 20 'Bold' $B.gold '' 'fit' '' $true) + (New-Txt 'text' 36 50 1480 128 44 'Bold' $WHITE '' 'wrap') + (New-Txt 'text2' 36 48 1480 72 40 'Bold' $WHITE '' 'wrap') + (New-Txt 'tr' 36 120 1480 60 34 'DemiBold' $SOFT '' 'wrap')
  $cr = (Add-Shadow (New-Txt 'credit tl' 268 ($top - 44) 760 34 20 'Bold' $SOFT '' 'fit')) + (Add-Shadow (New-Txt 'credit tr' 1050 ($top - 44) 760 34 20 'Bold' $SOFT '' 'fit' 'Right')) + (Add-Shadow (New-Txt 'credit bl' 268 1002 760 34 20 'Bold' $SOFT '' 'fit')) + (Add-Shadow (New-Txt 'credit br' 1050 1002 760 34 20 'Bold' $SOFT '' 'fit' 'Right'))
  $script:EXTRA = Get-Change @('text', 'text2', 'tr', 'credit tl', 'credit tr', 'credit bl', 'credit br')
  Save-Title $id @((New-Lay 'Panel Layer' 268 $top 1542 $h ((New-Shape 'Rectangle' 'panel' 0 0 1542 $h @($B.tint, $B.ink, '0,0.5', '0.45,0.5')) + (New-Shape 'Rectangle' 'base' 0 ($h - 3) 1542 3 @($B.accent, $B.gold, '0,0.5', '0.6,0.5'))) '0.9'), (New-Lay 'Text Layer' 268 $top 1542 $h $t), (New-Lay 'Credit Layer' 0 0 1920 1080 $cr),
    (New-Lay 'Accent Layer' 260 $top 8 $h (New-Shape 'Rectangle' 'accent' 0 0 8 $h @($B.gold, $B.accent, '0.5,0', '0.5,1'))), (New-Lay 'Chip Layer' 110 $top 150 $h $chip)) @((New-Anim 'ZoomFade' 'Chip Layer' 0 .4), (New-Anim 'Reveal' 'Accent Layer' .2 .3 'Bottom'), (New-Anim 'Reveal' 'Panel Layer' .3 .5), (New-Anim 'Fade' 'Text Layer' .5 .4)) `
    @((New-Anim 'Fade' 'Text Layer' 0 .2), (New-Anim 'Reveal' 'Panel Layer' .1 .4), (New-Anim 'Reveal' 'Accent Layer' .35 .2 'Bottom'), (New-Anim 'ZoomFade' 'Chip Layer' .35 .3)) @()
  $script:EXTRA = ''; Set-List $id ([ordered]@{ text = [ordered]@{} })
}
function New-LyricsBand {
  $id = 'FRAME - Lyrics Band'; $t = (New-Txt 'meta' 0 14 1640 28 17 'Bold' $B.gold '' 'fit' 'Center' $true) + (Add-Shadow (New-Txt 'text' 0 44 1640 150 48 'ExtraBold' $WHITE '' 'wrap' 'Center')) + (Add-Shadow (New-Txt 'text2' 0 42 1640 84 42 'ExtraBold' $WHITE '' 'wrap' 'Center')) + (Add-Shadow (New-Txt 'tr' 0 126 1640 72 34 'DemiBold' $SOFT '' 'wrap' 'Center'))
  $script:EXTRA = Get-Change @('text', 'text2', 'tr')
  Save-Title $id @((New-Lay 'Band Layer' 0 684 1920 396 ((New-Shape 'Rectangle' 'band top' 0 0 1920 150 @('#00100E0C', '#D1100E0C', '0.5,0', '0.5,1')) + (New-Shape 'Rectangle' 'band' 0 150 1920 246 @('#D1100E0C', '#EB100E0C', '0.5,0', '0.5,1')) + (New-Shape 'Rectangle' 'line l' 0 110 960 3 @('#00F5821F', $B.gold, '0,0.5', '1,0.5')) + (New-Shape 'Rectangle' 'line r' 960 110 960 3 @($B.gold, '#00FCA311', '0,0.5', '1,0.5')))),
    (New-Lay 'Text Layer' 140 806 1640 208 $t)) @(New-Anim 'Fade' 'Band Layer' 0 .5) @((New-Anim 'Fade' 'Text Layer' 0 .2), (New-Anim 'Fade' 'Band Layer' .1 .4)) @()
  $script:EXTRA = ''; Set-List $id ([ordered]@{ text = [ordered]@{} })
}
New-LyricsFull; New-LyricsLower; New-LyricsBand

# ---- Bible from BibleShow: the same look as the Bible verse graphics, filled live by gt.js (BibleShow > Options > Configure > Data output).
#      One title for every length: three sets of lines (s, m, l), of which gt.js fills one ----
function New-BibleLive {
  $script:EXTRA = Get-Change @('text', 'ref', 'version'); New-Bible 'BIBLESHOW - Lower Third'; $list['BIBLESHOW - Lower Third'].input = 'GT - BibleShow'
  $id = 'BIBLESHOW - NDI'; $def = Get-Defaults 'FS - Bible Verse'; foreach ($k in 'ref', 'version', 'text') { $def.Remove($k) }; $txt = ''; $names = @()
  $gc = [Drawing.ColorTranslator]::FromHtml('#' + $B.gold.Substring(3)); $div = New-Soft 'bible-rule' 80 2 @($gc.R, $gc.G, $gc.B) { param($x, $y) 1 - [Math]::Abs(2 * $x - 1) }
  foreach ($v in @(@('s', 190), @('m', 376), @('l', 590))) {
    $n = $v[0]; $h = $v[1]; $y = 540 - (37 + 18 + $h + 24 + 3 + 22 + 29) / 2
    $txt += (Add-Shadow (New-Txt "ref $n" 180 ($y - 4) 1560 45 30 'Bold' $B.gold '' 'fit' 'Center' $true)) + (Add-Shadow (New-Txt "text $n" 200 ($y + 46) 1520 ($h + 18) 76 '' $B.cream '' 'wrap' 'Center' $false 'Crimson Text')) +
      (New-Pic "rule $n" 850 ($y + 79 + $h) 220 3 $div.name '' $true).Replace('<Image ', '<Image SizeMode="Stretch" ') + (Add-Shadow (New-Txt "version $n" 180 ($y + 101 + $h) 1560 35 24 'DemiBold' '#C7F4EDE4' '' 'fit' 'Center' $true))
    $names += "ref $n", "text $n", "version $n"
  }
  $bar = New-Bar 'FS - Bible Verse' $def; $script:EXTRA = Get-Change $names
  $bn = Save-Full $id 'FS - Bible Verse' @($bar, (New-Lay 'Text Layer' 0 0 1920 1080 $txt)) @(New-Anim 'Fade' 'Text Layer' .2 .5) @($miniRes, $div)
  $script:EXTRA = ''; $list[$id] = [ordered]@{ input = 'GT FS - BibleShow'; text = $def; images = [ordered]@{ logo = $B.logo }; fits = [ordered]@{}; bg = $bn; bgs = @('bg') }
}
New-BibleLive

# ---- ticker: vMix's own scroller, one file per speed and place (a title cannot change its speed) ----
function New-Ticker {
  $id = 'LT - Ticker'; $def = Get-Defaults $id; $vs = @(); $lw = if ($mgs) { 44 } else { 22 }; $bb = if ($mgs) { '#F0181614' } else { '#F004170E' }
  foreach ($pos in 'bottom', 'top') { foreach ($s in @(@('normal', 4), @('slow', 2), @('fast', 6))) {
    $v = "$pos $($s[0])"; $vs += $v; $y = if ($pos -eq 'top') { 0 } else { 1014 }
    $scroll = "<Ticker Name=`"items`" Dimensions=`"1920,63,0`" Location=`"0,$(if ($pos -eq 'top') { 0 } else { 3 }),0`" FontFamily=`"Montserrat`" FontSize=`"28`" FontWeight=`"Bold`" VerticalAlign=`"Center`" TextWordWrapping=`"NoWrap`" Speed=`"$($s[1])`" Text=`"`"><Ticker.Fill><Brush Color=`"$WHITE`" /></Ticker.Fill><Ticker.Stroke><Brush Color=`"#00FFFFFF`" /></Ticker.Stroke></Ticker>"
    $run = (New-Shape 'Rectangle' 'bar' 0 0 1920 66 $bb) + (New-Shape 'Rectangle' 'bar line' 0 $(if ($pos -eq 'top') { 63 } else { 0 }) 1920 3 $B.gold) + $scroll
    # the tag is in its own layer on top and follows its text
    $x0 = 22 + $lw + 12; $tag = (New-Shape 'Rectangle' 'tag bg' 0 0 300 66 $B.accent 'label' @($x0, 20.8, 26, 20.8)) + (New-Pic 'logo' 22 13 $lw 40 $miniRes.name) + (New-Txt 'label' $x0 20.8 400 24.4 20 'ExtraBold' $WHITE $def['label'] 'auto' '' $true)
    $still = New-Txt 'still' 420 6 1440 56 28 'Bold' $WHITE '' 'fit'
    Save-Title "$id ($v)" @((New-Lay 'Run Layer' 0 $y 1920 66 $run), (New-Lay 'Still Layer' 0 $y 1920 66 $still), (New-Lay 'Tag Layer' 0 $y 900 66 $tag)) @((New-Anim 'Fade' 'Run Layer' 0 .5), (New-Anim 'Reveal' 'Tag Layer' .1 .4)) @((New-Anim 'Fade' 'Run Layer' 0 .4), (New-Anim 'Fade' 'Still Layer' 0 .4), (New-Anim 'Fade' 'Tag Layer' 0 .4)) @($miniRes)
  } }
  $def['items'] = ([regex]::Match([IO.File]::ReadAllText("$gfx\overlays\$id.html"), "BRAND\.q\('items', '((?:[^'\\]|\\.)*)'").Groups[1].Value -replace '\\n', "`n" -replace '\\u00b7', [string][char]0xB7)
  Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo }; variants = $vs })
}
New-Ticker

# ---- build-your-own lower third: one file per colour and text size, on the left (centre / right use HTML: a GT box only grows to the right) ----
function New-Custom {
  $id = 'LT - Custom'; $def = Get-Defaults $id; $h = 150; $top = 976 - $h; $vs = @(); $ZOOMS = 100, 115, 135, 155, 180; $CW = 1564; $ph = Get-Res 'images/speaker-placeholder.png'; $camp = Get-Small $(if ($mgs) { 'logo/logo-full.png' } else { 'logo/camp-meeting.png' }) 240 240
  $fl = if ($mgs) { 'gold' } else { 'gold' }; $dg = if ($mgs) { '#FF3D2410' } else { '#FF0B4A2B' }; $dl = if ($mgs) { '#FFD96A0E' } else { '#FF0B6B35' }; $ink = if ($mgs) { '#FF1C1A18' } else { '#FF04170E' }; $fits = [ordered]@{}
  $first = [regex]::Match([IO.File]::ReadAllText("$gfx\overlays\$id.html"), "BRAND\.q\('style', '(\w+)'").Groups[1].Value
  foreach ($st in @(@($first, @($B.tint, $B.ink), $B.cream, $B.gold, '0.9'), @('gold', $(if ($mgs) { @('#FFFCA311', '#FFF5821F') } else { @('#FFFFC23D', '#FFF2B42C') }), $ink, $dg, '1'), @('light', @('#FFF5F1E6', '#FFF5F1E6'), $ink, $dl, '0.95'), @('clear', $null, $B.cream, $B.gold, '1'))) {
    foreach ($sz in @(@('m', 46, 22), @('s', 36, 18), @('l', 58, 26))) {
      $v = "$($st[0]) $($sz[0])"; $vs += $v; $lines = @(@('label', 17, 'Bold', $st[3], $true), @('line1', $sz[1], 'ExtraBold', $st[2], $false), @('line2', $sz[2], 'DemiBold', $st[3], $true)); $tot = 0; foreach ($l in $lines) { $tot += $l[1] * 1.219 }; $gap = ($h - $tot) / 4; $y = $gap * 1.2
      $panel = ''; $sz2 = ''; $texts = ''; $fits[$v] = [ordered]@{}; $in = @(); $d = .5
      foreach ($l in $lines) { $k, $size, $wt, $c, $up = $l; $lh = $size * 1.219; $pad = @(36, $y, 56, ($h - $y - $lh))
        if ($st[1]) { $panel += New-Shape 'Rectangle' "panel $k" 0 0 520 $h $st[1][1] "$k box" $pad }; $sz2 += New-Txt "$k box" 36 $y 400 $lh $size $wt '#00FFFFFF' $(if ($def[$k] -eq '-') { '' } else { $def[$k] }) 'auto' '' $up
        $one = New-Txt $k 36 $y $($CW - 92) $lh $size $wt $c $(if ($def[$k] -eq '-') { '' } else { $def[$k] }) 'line' '' $up; $texts += if ($st[1]) { $one } else { Add-Shadow $one }
        $fits[$v][$k] = [ordered]@{ weight = @{ Bold = 700; ExtraBold = 800; DemiBold = 600 }[$wt]; size = $size; upper = $up; max = $CW - 92 }; $in += New-Anim 'Fade' $k $d .4; $d += .1; $y += $lh + $gap * .9 }
      if ($st[1]) { $panel += New-Shape 'Rectangle' 'panel' 0 0 520 $h @($st[1][0], $st[1][1], '0,0.5', '0.9,0.5') }
      $chip = (New-Shape 'Rectangle' 'chip bg' 0 0 128 $h @($B.chip[0], $B.chip[1], '0.5,0', '0.5,1')) + (New-Pic 'logo' 14 ($h / 2 - 50) 100 100 $miniRes.name) + (New-Pic 'camp' 6 ($h / 2 - 58) 116 116 $camp.name '' $true) + (New-Txt 'chiptext' 6 ($h / 2 - 40) 116 80 40 'ExtraBold' $WHITE '' 'fit' 'Center')
      foreach ($z in $ZOOMS) { $s = $h * $z / 100; $chip += New-Pic $(if ($z -eq 100) { 'photo' } else { "photo $z" }) (64 - $s / 2) ($h / 2 - $s / 2) $s $s $ph.name '' $true }
      $chip += New-Shape 'Rectangle' 'chip line' 0 ($h - 4) 128 4 $B.chipLine
      Save-Title "$id ($v)" @((New-Lay 'Panel Layer' 246 $top $CW $h ($sz2 + $panel) $st[4]), (New-Lay 'Text Layer' 246 $top $CW $h $texts), (New-Lay 'Accent Layer' 238 $top 8 $h (New-Shape 'Rectangle' 'accent' 0 0 8 $h @($B.gold, $B.accent, '0.5,0', '0.5,1'))), (New-Lay 'Chip Layer' 110 $top 128 $h $chip)) `
        (@((New-Anim 'ZoomFade' 'Chip Layer' 0 .4), (New-Anim 'Reveal' 'Accent Layer' .2 .3 'Bottom'), (New-Anim 'Reveal' 'Panel Layer' .3 .6)) + $in) @((New-Anim 'Fade' 'Text Layer' 0 .2), (New-Anim 'Reveal' 'Panel Layer' .1 .4), (New-Anim 'Reveal' 'Accent Layer' .35 .2 'Bottom'), (New-Anim 'ZoomFade' 'Chip Layer' .35 .3)) @($miniRes, $camp, $ph)
    } }
  $def['chiptext'] = [regex]::Match([IO.File]::ReadAllText("$gfx\overlays\$id.html"), "BRAND\.q\('chiptext', '([^']*)'").Groups[1].Value
  Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo; camp = $(if ($mgs) { 'logo/logo-full.png' } else { 'logo/camp-meeting.png' }); photo = 'images/speaker-placeholder.png' }; fits = $fits; variants = $vs; zooms = [ordered]@{ photo = $ZOOMS } })
}
New-Custom

# ---- corner logos: one file per corner, standing still (no spin, no shine) ----
$CORNERS = @('tr', 'tl', 'br', 'bl')
function New-Bug {
  $id = 'LOGO - Bug'; $def = Get-Defaults $id
  foreach ($p in $CORNERS) {
    $l = $p[1] -eq 'l'; $s = if ($mgs) { 118 } else { 104 }; $y = if ($p[0] -eq 'b') { 1020 - $s - $(if ($mgs) { 26 } else { 0 }) } else { 60 }; $x = if ($l) { 72 } else { 1848 - $s }
    $ls = if ($mgs) { .76 } else { .85 }; $face = (New-Shape 'Rectangle' 'face bg' 0 0 $s $s @($B.chip[0], $B.chip[1], '0.5,0', '0.5,1')) + (New-Shape 'Rectangle' 'face line' 0 ($s - 3) $s 3 $B.chipLine) + (New-Pic 'logo' ($s * (1 - $ls) / 2) ($s * (1 - $ls) / 2) ($s * $ls) ($s * $ls) $miniRes.name)
    if ($mgs) { $t = New-Lay 'Text Layer' ($x - 60) ($y + $s + 4) ($s + 120) 26 (Add-Shadow (New-Txt 'tag' 0 2 ($s + 120) 22 13 'Bold' $WHITE $def['tag'] 'fit' 'Center' $true)) }
    else { $al = if ($l) { '' } else { 'Right' }; $t = New-Lay 'Text Layer' $(if ($l) { $x + $s + 16 } else { $x - 616 }) $y 600 $s ((Add-Shadow (New-Txt 'tag' 0 24 600 38 30 'ExtraBold' $WHITE $def['tag'] 'fit' $al $true)) + (Add-Shadow (New-Txt 'sub' 0 60 600 24 14 'Bold' $B.gold $def['sub'] 'fit' $al $true))) }
    Save-Title "$id ($p)" @((New-Lay 'Face Layer' $x $y $s $s $face '0.92'), $t) @((New-Anim 'ZoomFade' 'Face Layer' 0 .5), (New-Anim 'Fade' 'Text Layer' .4 .4)) @((New-Anim 'Fade' 'Text Layer' 0 .2), (New-Anim 'ZoomFade' 'Face Layer' .1 .3)) @($miniRes)
  }
  Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo }; variants = $CORNERS })
}
New-Bug
if (Test-Path "$gfx\overlays\LOGO - Camp Bug.html") {
  $cr = Get-Small 'logo/camp-meeting.png' 600 256; $cw = 128 * $cr.ratio
  foreach ($p in $CORNERS) { $x = if ($p[1] -eq 'l') { 64 } else { 1856 - $cw }; $y = if ($p[0] -eq 'b') { 876 } else { 48 }
    Save-Title "LOGO - Camp Bug ($p)" @((New-Lay 'Logo Layer' $x $y $cw 128 (New-Pic 'bug logo' 0 0 $cw 128 $cr.name) '0.95'), (New-Lay 'Text Layer' ($x - 100) ($y + 130) ($cw + 200) 28 (Add-Shadow (New-Txt 'tag' 0 2 ($cw + 200) 24 14 'Bold' $WHITE '' 'fit' 'Center' $true)))) @(New-Anim 'ZoomFade' 'Logo Layer' 0 .6) @((New-Anim 'Fade' 'Logo Layer' 0 .3), (New-Anim 'Fade' 'Text Layer' 0 .3)) @($cr) }
  Set-List 'LOGO - Camp Bug' ([ordered]@{ text = [ordered]@{ tag = '-' }; variants = $CORNERS })
  $halo = New-Soft 'halo' 130 100 @(255, 194, 61) { param($x, $y) .28 * [Math]::Max(0.0, 1.0 - [Math]::Sqrt([Math]::Pow(($x - .5) / .7071, 2) + [Math]::Pow(($y - .5) / .7071, 2)) / .62) }
  foreach ($v in @(@('anzgac', 'logo/camp-meeting-anzgac-white.png', 840), @('camp', 'logo/camp-meeting.png', 700))) { $r = Get-Small $v[1] 1600 900; $h = $v[2]; $w = $h * $r.ratio; $bn = Get-BgName 'LOGO - Camp Meeting'
    $bn = Save-Full "LOGO - Camp Meeting ($($v[0]))" 'LOGO - Camp Meeting' @((New-Lay 'Halo Layer' 310 40 1300 1000 ((New-Pic 'halo' 0 0 1300 1000 $halo.name).Replace('<Image ', '<Image SizeMode="Stretch" '))), (New-Lay 'Logo Layer' (960 - $w / 2) (525 - $h / 2) $w $h (New-Pic 'main logo' 0 0 $w $h $r.name)), (New-Lay 'Text Layer' 160 970 1600 48 (Add-Shadow (New-Txt 'line' 0 4 1600 40 30 'Bold' $B.gold '' 'fit' 'Center' $true)))) @((New-Anim 'Fade' 'Halo Layer' .2 .8), (New-Anim 'ZoomFade' 'Logo Layer' .1 .8), (New-Anim 'Fade' 'Text Layer' .7 .5)) @($halo, $r) }
  Set-List 'LOGO - Camp Meeting' ([ordered]@{ text = [ordered]@{ line = '-' }; bg = $bn; bgs = @('bg'); scene = @('shade'); variants = @('anzgac', 'camp') })
}

# ---- frames: the background in pieces around see-through windows. No animation: they are a layer of the LAYOUT input ----
function New-Cut($wins) {   # rectangles of the screen that are not a window
  $ys = @(0, 1080); foreach ($w in $wins) { $ys += $w[1]; $ys += $w[1] + $w[3] }; $ys = $ys | Sort-Object -Unique; $out = @()
  for ($i = 1; $i -lt $ys.Count; $i++) { $y0 = $ys[$i - 1]; $y1 = $ys[$i]; $x = 0; foreach ($w in @($wins | Where-Object { $_[1] -lt $y1 -and $_[1] + $_[3] -gt $y0 } | Sort-Object { $_[0] })) { if ($w[0] -gt $x) { $out += , @($x, $y0, $w[0], $y1) }; $x = $w[0] + $w[2] }; if ($x -lt 1920) { $out += , @($x, $y0, 1920, $y1) } }
  , $out
}
function Save-Frame($file, $id, $wins, $layers, $res) {
  $bn = Get-BgName $id; $bg = Get-Small "backgrounds/BG - $bn.png" 640 360 $true; $n = 0; $names = @(); $x = ''; $y = ''
  foreach ($c in (New-Cut $wins)) { $n++; $nm = if ($n -eq 1) { 'bg' } else { "bg $n" }; $names += $nm; $r = @(($c[0] / 1920), ($c[1] / 1080), ($c[2] / 1920), ($c[3] / 1080) | ForEach-Object { $_.ToString('0.######', $inv) }) -join ','; $x += New-Full-Pic $nm $bg $r; $y += New-Full-Pic "shade $n" $shade.std $r }
  $win = ''; $i = 0; foreach ($w in $wins) { $i++; $win += (New-Shape 'Rectangle' "win $i" ($w[0] - 5) ($w[1] - 5) ($w[2] + 10) ($w[3] + 10) '#00FFFFFF' $null $null ($B.accent -replace '^#FF', '#D9') 2) + (New-Shape 'Rectangle' "win line $i" ($w[0] - 6) ($w[1] + $w[3] + 2) ($w[2] + 12) 4 @($B.accent, $B.gold, '0,0.5', '0.7,0.5')) }
  Save-Title $file (@((New-Lay 'Bg Layer' 0 0 1920 1080 ($x + $y)), (New-Lay 'Window Layer' 0 0 1920 1080 $win)) + $layers) @() @() (@($bg, $shade.std) + $res)
  $script:frameBgs = $names; $script:frameBg = $bn
}
function New-Frames {
  $id = 'FRAME - Side by Side'; $def = Get-Defaults $id; $bar = New-Bar $id $def
  $t = (New-Txt 'left' 64 796 880 30 18 'Bold' $B.gold $def['left'] 'fit' '' $true) + (New-Txt 'right' 976 796 880 30 18 'Bold' $B.gold $def['right'] 'fit' '' $true) + (New-Txt 'title' 1000 78 824 60 40 'ExtraBold' $B.cream $def['title'] 'fit' 'Right')
  Save-Frame $id $id @(@(64, 262, 880, 495), @(976, 262, 880, 495)) @($bar, (New-Lay 'Text Layer' 0 0 1920 1080 $t)) @($miniRes); Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo }; bg = $frameBg; bgs = $frameBgs })
  $id = 'FRAME - Preacher + Presentation'; $def = Get-Defaults $id; $bar = New-Bar $id $def
  $t = (New-Txt 'label' 1296 544 560 30 18 'Bold' $B.gold $def['label'] 'fit' '' $true) + (New-Txt 'speaker' 1296 578 560 100 38 'ExtraBold' $B.cream $def['speaker'] 'wrap' '' $false 'Montserrat' 'Top') + (New-Shape 'Rectangle' 'rule' 1296 700 200 3 @($B.accent, $B.gold, '0,0.5', '1,0.5')) +
    (New-Txt 'msglabel' 1296 722 560 30 18 'Bold' $B.gold $def['msglabel'] 'fit' '' $true) + (New-Txt 'sermon' 1296 756 560 120 30 'DemiBold' $B.cream $def['sermon'] 'wrap' '' $false 'Montserrat' 'Top') + (New-Txt 'note' 64 912 1400 30 18 'Bold' '#99F4EDE4' $def['note'] 'fit' '' $true)
  Save-Frame $id $id @(@(64, 200, 1200, 675), @(1296, 200, 560, 315)) @($bar, (New-Lay 'Text Layer' 0 0 1920 1080 $t)) @($miniRes); Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo }; bg = $frameBg; bgs = $frameBgs })
  # highlights: landscape with one line or with three lines in the lower third, landscape without it, and portrait
  $id = 'FRAME - Highlights'; $def = Get-Defaults $id; $fits = [ordered]@{}; $g = if ($mgs) { '#DB181614' } else { '#DB04170E' }
  foreach ($v in 'title', 'full', 'none') {
    $bar = New-Bar $id $def 256 34 56; $badge = New-Lay 'Badge Layer' 1264 42 400 40 ((New-Shape 'Rectangle' 'badge bg' 0 0 400 40 $B.accent) + (New-Txt 'kicker' 10 4 380 32 18 'ExtraBold' $WHITE $def['kicker'] 'fit' 'Center' $true))
    $foot = New-Lay 'Foot Layer' 256 934 1408 36 ((New-Shape 'Rectangle' 'foot l' 0 17 330 3 @('#00FFFFFF', $B.gold, '0,0.5', '1,0.5')) + (New-Shape 'Rectangle' 'foot r' 1078 17 330 3 @($B.gold, '#00FFFFFF', '0,0.5', '1,0.5')) + (New-Txt 'foot' 350 2 708 32 18 'Bold' '#C7F4EDE4' $def['foot'] 'fit' 'Center' $true)); $lay = @($bar, $badge, $foot); $fits[$v] = [ordered]@{}
    if ($v -ne 'none') { $h = if ($v -eq 'full') { 152 } else { 92 }; $lines = @(, @('title', 19, 44, 'ExtraBold', $WHITE, $false)); if ($v -eq 'full') { $lines += , @('desc', 78, 24, 'Medium', $B.cream, $false); $lines += , @('date', 116, 16, 'Bold', $B.gold, $true) }; $p = ''; $s = ''; $t = ''
      foreach ($l in $lines) { $k, $y, $size, $wt, $c, $up = $l; $lh = $size * 1.219; $p += New-Shape 'Rectangle' "panel $k" 8 0 400 $h ($g -replace '^#..', '#FF') "$k box" @(28, $y, 46, ($h - $y - $lh)); $s += New-Txt "$k box" 36 $y 400 $lh $size $wt '#00FFFFFF' $def[$k] 'auto' '' $up; $t += New-Txt $k 36 $y 1150 $lh $size $wt $c $def[$k] 'line' '' $up; $fits[$v][$k] = [ordered]@{ weight = @{ Medium = 500; Bold = 700; ExtraBold = 800 }[$wt]; size = $size; upper = $up; max = 1150 } }
      $lay += (New-Lay 'Panel Layer' 304 (864 - $h) 1300 $h ($s + $p) '0.86'); $lay += New-Lay 'Text Layer' 304 (864 - $h) 1300 $h ((New-Shape 'Rectangle' 'accent' 0 0 8 $h @($B.gold, $B.accent, '0.5,0', '0.5,1')) + $t) }
    Save-Frame "$id ($v)" $id @(, @(256, 120, 1408, 792)) $lay @($miniRes); $bgL = $frameBgs
  }
  $side = (New-Shape 'Rectangle' 'badge bg' 0 0 340 44 $B.accent) + (New-Txt 'kicker' 10 6 320 32 18 'ExtraBold' $WHITE $def['kicker'] 'fit' 'Center' $true) + (Add-Shadow (New-Txt 'title' 0 66 960 230 92 'ExtraBold' $B.cream $def['title'] 'wrap')) + (New-Shape 'Rectangle' 'rule' 0 322 260 3 @($B.accent, $B.gold, '0,0.5', '1,0.5')) +
    (New-Txt 'desc' 0 350 960 250 34 'Medium' $B.cream '' 'wrap' '' $false 'Montserrat' 'Top') + (New-Txt 'date' 0 616 960 34 22 'Bold' $B.gold '' 'fit' '' $true)
  Save-Frame "$id (portrait)" $id @(, @(1240, 72, 527, 936)) @((New-Bar $id $def), (New-Lay 'Side Layer' 150 230 960 660 $side), (New-Lay 'Foot Layer' 150 976 960 34 (New-Txt 'foot' 0 2 960 30 20 'DemiBold' '#B3F4EDE4' $def['foot'] 'fit' '' $true))) @($miniRes)
  $fits['portrait'] = [ordered]@{}
  Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo }; bg = $frameBg; bgs = $bgL; fits = $fits; variants = @('title', 'full', 'none', 'portrait') })
}
New-Frames

# ======== animated logos, branded still, moving backgrounds ========
# Type="Continuous" storyboards run for as long as the title is on. RotateContinuous turns in 3D, with Direction="Center" flat.
function New-Continuous($a) { '<Storyboard Type="Continuous"><Storyboard.Animations>' + ($a -join '') + '</Storyboard.Animations></Storyboard>' }
# a slanted streak of light. It stands right of its layer, so Fly from the left sends it once across and out of sight
$glint = New-Soft 'glint' 160 160 @(255, 252, 235) { param($x, $y) $m = .5 + (.5 - $y) * .5; $d = [Math]::Abs($x - $m) / .22; if ($d -ge 1) { 0 } else { .75 * (1 - $d) * (1 - $d) } }
function New-Glint($w, $h) { (New-Pic 'glint' ($w + 4) 0 ($w * .7) $h $glint.name).Replace('<Image ', '<Image SizeMode="Stretch" ') }
$markRes = Get-Small $B.logo 700 700
function New-Face($s, $k) {   # the logo square: chip, logo, streak of light
  $w = $s * $k; $h = $w / $markRes.ratio; if ($h -gt $s * .78) { $h = $s * .78; $w = $h * $markRes.ratio }
  @{ bg = (New-Shape 'Rectangle' 'face bg' 0 0 $s $s @($B.chip[0], $B.chip[1], '0.5,0', '0.5,1')) + (New-Shape 'Rectangle' 'face line' 0 ($s - 5) $s 5 $B.chipLine); logo = New-Pic 'logo' (($s - $w) / 2) (($s - $h) / 2) $w $h $markRes.name }
}
function New-LogoReveal {
  $id = 'LOGO - Reveal'; $def = Get-Defaults $id; $f = New-Face 440 .74; $x = 740; $y = 228
  $face = $f.bg + (New-Lay 'Mark Layer' 0 0 440 435 $f.logo) + (New-Glint 440 435)
  $name = (New-Shape 'Rectangle' 'name bg' 0 0 440 184 $B.dark) + (New-Txt 'org' 14 26 412 42 31 'Medium' $B.cream $def['org'] 'fit' 'Center') + (New-Txt 'event' 14 70 412 42 31 'Medium' $B.cream $def['event'] 'fit' 'Center') + (New-Txt 'tagline' 14 114 412 42 31 'Medium' $B.cream $def['tagline'] 'fit' 'Center')
  $in = @((New-Anim 'Rotate' 'Face Layer' 0 1.1), (New-Anim 'Reveal' 'Mark Layer' .8 1.1 'Bottom'), (New-Anim 'Expand' 'Name Layer' 1.6 .7 'Top'), (New-Anim 'Fade' 'org' 2.1 .5), (New-Anim 'Fade' 'event' 2.25 .5), (New-Anim 'Fade' 'tagline' 2.4 .5), (New-Anim 'Fly' 'glint' 2.6 1.4 'Left' 'CubicEasingInOut'))
  $bg = Save-Full $id $id @((New-Lay 'Name Layer' $x ($y + 440) 440 184 $name), (New-Lay 'Face Layer' $x $y 440 440 $face)) $in @($markRes, $glint) 'std' $BGDEF
  Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo }; bg = 'none'; bgs = @('bg'); scene = @('shade') })
}
function New-LogoSpin {
  $id = 'LOGO - Spin Loop'; $def = Get-Defaults $id; $f = New-Face 360 .74
  $t = (Add-Shadow (New-Txt 'line1' 160 0 1600 44 34 'Bold' $B.cream $def['line1'] 'fit' 'Center' $true)) + (Add-Shadow (New-Txt 'line2' 160 54 1600 36 24 'Medium' '#BFF4EDE4' $def['line2'] 'fit' 'Center'))
  # a continuous animation makes vMix redraw the whole title every frame: about 2x the graphics card of the HTML page
  $script:EXTRA = New-Continuous @('<RotateContinuous Object="Face Layer" Speed="0.1" />')
  $bg = Save-Full $id $id @((New-Lay 'Face Layer' 780 286 360 360 ($f.bg + $f.logo)), (New-Lay 'Text Layer' 0 692 1920 100 $t)) @((New-Anim 'Fade' 'line1' .5 .6), (New-Anim 'Fade' 'line2' .7 .6)) @($markRes)
  $script:EXTRA = ''; Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo }; bg = $bg; bgs = @('bg') })
}
function New-CampReveal {
  $id = 'LOGO - Camp Reveal'; $r = Get-Small 'logo/camp-meeting-anzgac-white.png' 1600 900; $h = 840; $w = $h * $r.ratio
  $beam = New-Soft 'beam' 160 170 @(255, 214, 120) { param($x, $y) $d = [Math]::Sqrt([Math]::Pow(($x - .5) / .45, 2) + [Math]::Pow(($y - .5) / .5, 2)); Get-Ramp $d @(@(0, .55), @(.6, .13), @(1, 0)) }
  $logo = (New-Pic 'main logo' 0 0 $w $h $r.name) + (New-Glint $w $h).Replace('<Image.Bitmap>', '<Image.Mask><Mask Object="main logo" /></Image.Mask><Image.Bitmap>')
  $bg = Save-Full $id $id @((New-Lay 'Beam Layer' 310 0 1300 1080 ((New-Pic 'beam' 0 0 1300 1080 $beam.name).Replace('<Image ', '<Image SizeMode="Stretch" '))), (New-Lay 'Logo Layer' (960 - $w / 2) 120 $w $h $logo)) `
    @((New-Anim 'ZoomFade' 'Beam Layer' .1 1.1), (New-Anim 'Reveal' 'Logo Layer' .6 1.2 'Center').Replace(' />', ' CenterAxis="X" />'), (New-Anim 'Fly' 'glint' 1.9 1.6 'Left' 'CubicEasingInOut')) @($beam, $r, $glint) 'std' $BGDEF
  Set-List $id ([ordered]@{ text = [ordered]@{}; bg = 'none'; bgs = @('bg'); scene = @('shade') })
}
function New-BrandedStill {
  $id = 'BG - Branded Still'; $def = [ordered]@{}; $bar = New-Bar $id $def
  $bg = Save-Full $id $id @($bar) @() @($miniRes); Set-List $id ([ordered]@{ text = $def; images = [ordered]@{ logo = $B.logo }; bg = $bg; bgs = @('bg') })
}
# moving backgrounds stay HTML: in GT they cost vMix 4x the graphics card (measured: 50% against 22% for the HTML page). Kept for a later try.
# the still picture with two sheets of soft lights that turn very slowly around points outside the screen
function New-Bokeh($key, $seed, $n, $rMin, $rMax, $alpha) {
  $S = 1300; $rnd = New-Object Random $seed; $bmp = New-Object Drawing.Bitmap $S, $S; $g = [Drawing.Graphics]::FromImage($bmp); $cols = if ($mgs) { @(@(243, 210, 154), @(244, 237, 228), @(252, 163, 17)) } else { @(@(252, 190, 80), @(76, 201, 120), @(244, 237, 228)) }
  for ($i = 0; $i -lt $n; $i++) {
    $r = $rMin + [Math]::Pow($rnd.NextDouble(), 2) * ($rMax - $rMin); $x = $rnd.NextDouble() * $S; $y = $rnd.NextDouble() * $S; $c = $cols[$rnd.Next(3)]; $a = [int](255 * $alpha * (.3 + .7 * $rnd.NextDouble()))
    $p = New-Object Drawing.Drawing2D.GraphicsPath; $p.AddEllipse([single]($x - $r), [single]($y - $r), [single](2 * $r), [single](2 * $r)); $b = New-Object Drawing.Drawing2D.PathGradientBrush $p
    $m = New-Object Drawing.Drawing2D.ColorBlend 3; $m.Positions = [single[]]@(0, .35, 1); $m.Colors = [Drawing.Color[]]@([Drawing.Color]::FromArgb(0, $c[0], $c[1], $c[2]), [Drawing.Color]::FromArgb([int]($a * .6), $c[0], $c[1], $c[2]), [Drawing.Color]::FromArgb($a, $c[0], $c[1], $c[2])); $b.InterpolationColors = $m
    $g.FillPath($b, $p); $b.Dispose(); $p.Dispose()
  }
  $g.Dispose(); $f = Join-Path $small "$key.png"; $bmp.Save($f, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose(); New-FileRes "bokeh $key" $f
}
function New-Motion {
  $a = New-Bokeh 'lights-1' 7 120 6 34 .5; $z = New-Bokeh 'lights-2' 21 70 4 20 .55
  foreach ($f in Get-ChildItem "$gfx\overlays" -Filter 'MOTION - *.html') {
    $id = $f.BaseName; $script:EXTRA = New-Continuous @('<RotateContinuous Object="lights 1" Direction="Center" Speed="0.002" />', '<RotateContinuous Object="lights 2" Direction="Center" Speed="0.003" />')
    $l = (New-Pic 'lights 1' -700 -300 2900 2900 $a.name) + (New-Pic 'lights 2' -500 -1500 2900 2900 $z.name)
    $bg = Save-Full $id $id @(New-Lay 'Light Layer' 0 0 1920 1080 $l) @() @($a, $z); $script:EXTRA = ''
    Set-List $id ([ordered]@{ text = [ordered]@{}; bg = $bg; bgs = @('bg') })
  }
}
$BGDEF = Get-BgName 'LOGO - Spin Loop'
New-LogoReveal
New-LogoSpin
if (Test-Path "$gfx\overlays\LOGO - Camp Reveal.html") { New-CampReveal }
New-BrandedStill

# ======== camera multiview labels: one title per grid, the same cells as control/multiview.js ========
# The panel (multiview.js) sends the names and switches the pictures: border "pgm N" / "pvw N" / "ih N" / "cam N" / "empty N",
# badge "bpgm N" / "bpvw N", tag backgrounds "tpgm N" / "tih N" with their texts "tag1 N" / "tag2 N", and the text "clock".
function New-Solid($key, $rgb, $a = 1) { New-Soft $key 4 4 $rgb { $a }.GetNewClosure() }
function New-Border($key, $w, $h, $t, $argb, $dash = $false) {
  $w = [int]$w; $h = [int]$h; $bmp = New-Object Drawing.Bitmap $w, $h; $g = [Drawing.Graphics]::FromImage($bmp); $p = New-Object Drawing.Pen ([Drawing.Color]::FromArgb($argb[0], $argb[1], $argb[2], $argb[3])), $t
  if ($dash) { $p.DashPattern = [single[]]@(4, 3) }; $p.Alignment = 'Inset'; $g.DrawRectangle($p, 0, 0, $w - 1, $h - 1); $g.Dispose(); $p.Dispose()
  $f = Join-Path $small "$key.png"; $bmp.Save($f, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose(); New-FileRes "border $key" $f
}
function Get-Cells($cols, $rows) {
  $W = 1920 / $cols; $H = 1080 / $rows; $pad = 6; $LH = if ($cols -eq 1) { 64 } else { 52 }; $out = @()
  for ($r = 0; $r -lt $rows; $r++) { for ($c = 0; $c -lt $cols; $c++) {
    $aw = $W - 2 * $pad; $ah = $H - 2 * $pad; $pw = $aw; $ph = [Math]::Round($aw * 9 / 16); if ($ph -gt $ah) { $ph = $ah; $pw = [Math]::Round($ah * 16 / 9) }
    $below = ($ah - $ph) -ge ($LH + 4); $top = [Math]::Round($r * $H + $pad + $(if ($below) { ($ah - $ph - $LH) / 2 } else { ($ah - $ph) / 2 }))
    $x = [Math]::Round($c * $W + $pad + ($aw - $pw) / 2); $ly = if ($below) { $top + $ph } else { $top + $ph - $LH }
    $out += , @{ pic = @($x, $top, $pw, $ph); lab = @($x, $ly, $pw, $LH) } } }
  , $out   # the comma keeps a one-cell grid a list
}
function New-Multiview {
  $red = New-Solid 'mv-red' @(239, 43, 43); $green = New-Solid 'mv-green' @(22, 163, 74); $blue = New-Solid 'mv-blue' @(30, 111, 217)
  foreach ($gr in @(@(1, 1), @(2, 1), @(2, 2), @(3, 2), @(3, 3))) {
    $key = "$($gr[0])x$($gr[1])"; $cs = Get-Cells $gr[0] $gr[1]; $pw = $cs[0].pic[2]; $ph = $cs[0].pic[3]
    $b = @{ cam = New-Border "mv-$key-cam" $pw $ph 3 @(46, 255, 255, 255); empty = New-Border "mv-$key-empty" $pw $ph 3 @(46, 255, 255, 255) $true
      pvw = New-Border "mv-$key-pvw" $pw $ph 6 @(255, 34, 197, 94); pgm = New-Border "mv-$key-pgm" $pw $ph 8 @(255, 239, 43, 43); ih = New-Border "mv-$key-ih" $pw $ph 6 @(255, 30, 111, 217) }
    $x = ''; $n = 0
    foreach ($c in $cs) {
      $n++; $p = $c.pic; $l = $c.lab; $big = $gr[0] -eq 1
      foreach ($k in 'cam', 'empty', 'ih', 'pvw', 'pgm') { $x += (New-Pic "$k $n" $p[0] $p[1] $p[2] $p[3] $b[$k].name ($k -ne 'cam')).Replace('<Image ', '<Image SizeMode="Stretch" ') }
      $x += New-Shape 'Rectangle' "badge $n" ($p[0] + 10) ($p[1] + 10) 44 40 '#9E000000'
      foreach ($k in @(@('bpvw', $green), @('bpgm', $red))) { $x += (New-Pic "$($k[0]) $n" ($p[0] + 10) ($p[1] + 10) 44 40 $k[1].name '' $true).Replace('<Image ', '<Image SizeMode="Stretch" ') }
      $x += New-Txt "num $n" ($p[0] + 10) ($p[1] + 10) 44 40 24 'ExtraBold' '#FFFFFFFF' "$n" 'fit' 'Center'
      # label bar: name, then two tag places at the right (ON AIR or PREVIEW, and IN-HOUSE)
      $fs = if ($big) { 30 } else { 26 }; $tw = 118; $ty = $l[1] + ($l[3] - 30) / 2
      $x += New-Shape 'Rectangle' "bar $n" $l[0] $l[1] $l[2] $l[3] '#A8000000'
      $x += New-Txt "name $n" ($l[0] + 14) ($l[1] + 4) ($l[2] - 28 - 2 * ($tw + 8)) ($l[3] - 8) $fs 'Bold' '#FFFFFFFF' '' 'fit'
      $t2 = $l[0] + $l[2] - 14 - $tw; $t1 = $t2 - 8 - $tw
      foreach ($k in @(@('tpvw', $green, $t1), @('tpgm', $red, $t1), @('tih', $blue, $t2))) { $x += (New-Pic "$($k[0]) $n" $k[2] $ty $tw 30 $k[1].name '' $true).Replace('<Image ', '<Image SizeMode="Stretch" ') }
      $x += New-Txt "tag1 $n" $t1 $ty $tw 30 15 'ExtraBold' '#FFFFFFFF' '' 'fit' 'Center' $true
      $x += New-Txt "tag2 $n" $t2 $ty $tw 30 15 'ExtraBold' '#FFFFFFFF' '' 'fit' 'Center' $true
    }
    $clock = Add-Shadow (New-Txt 'clock' 1600 1036 306 36 22 'Bold' '#CCFFFFFF' '' 'fit' 'Right')
    Save-Title "MULTIVIEW - Labels ($key)" @((New-Lay 'Cells Layer' 0 0 1920 1080 $x), (New-Lay 'Clock Layer' 0 0 1920 1080 $clock)) @() @() (@($red, $green, $blue) + $b.Values)
  }
}
New-Multiview

[IO.File]::WriteAllText("$out\titles.json", ($list | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding($false)))
Write-Host "$($list.Count) titles in $out"
