# Builds "English + Twi" hymn files for LyricDisplay.
# Each verse is split into hymn lines (break where a capital letter follows , ; : . ! ?), English and Twi
# lines are paired in order (spread evenly when counts differ), and every pair is written as
#   English line
#   (Twi line)
# followed by a blank line, which LyricDisplay shows as one slide with the Twi underneath.
# ASCII-only source on purpose (Windows PowerShell 5.1 misreads non-ASCII script text).
param([string]$Root, [string]$Lib)
$utf8 = New-Object Text.UTF8Encoding $true
$DOT = [string][char]0x00B7
$out = Join-Path $Root 'English + Twi'
New-Item -ItemType Directory -Force $out | Out-Null
Get-ChildItem $out -Filter '*.txt' -File -ErrorAction SilentlyContinue | Remove-Item -Force -Confirm:$false
$RX = '(?<=[,;:.!?"' + [char]0x2019 + '])\s+(?=[A-Z"' + [char]0x0186 + [char]0x0190 + [char]0x2018 + "'" + '])'

function Parse($f) {
  $secs = New-Object System.Collections.Generic.List[object]; $cur = $null
  foreach ($l in [IO.File]::ReadAllLines($f, [Text.Encoding]::UTF8)) {
    if ($l -match '^\s*\[(.+)\]\s*$') { $cur = [pscustomobject]@{ tag = $matches[1]; text = '' }; $secs.Add($cur) }
    elseif ($l.Trim() -and $cur) { $cur.text = ($cur.text + ' ' + $l.Trim()).Trim() }
  }
  return ,$secs
}
function SplitVerse([string]$v) {
  $v = ($v -replace '\s+', ' ' -replace ',(?=\p{L})', ', ' -replace ';(?=\p{L})', '; ').Trim()
  $out = New-Object System.Collections.Generic.List[string]
  foreach ($p in [regex]::Split($v, $RX)) {
    if ($out.Count -and ($p.Length -lt 12 -or $out[$out.Count - 1].Length -lt 12)) { $out[$out.Count - 1] += ' ' + $p } else { $out.Add($p) }
  }
  return ,$out
}
function Groups($lines, [int]$p) {
  $g = New-Object System.Collections.Generic.List[string]; $n = $lines.Count
  for ($i = 0; $i -lt $p; $i++) { $a = [int][Math]::Floor($i * $n / $p); $b = [int][Math]::Floor(($i + 1) * $n / $p); $g.Add((($lines[$a..($b - 1)]) -join ' ')) }
  return ,$g
}
function Wrap($s) { $t = $s.Trim(); if ($t.StartsWith('(') -and $t.EndsWith(')')) { $t = $t.Substring(1, $t.Length - 2).Trim() }; '(' + $t + ')' }
function Title($name) { ($name -replace '^\d{3} - ', '' -replace '\.txt$', '').Trim() }
function Clean($s) { ($s -replace '[\\/:*?"<>|]', '' -replace '\s+', ' ').Trim().TrimEnd('.') }

$eng = @{}; Get-ChildItem (Join-Path $Root 'English') -Filter '*.txt' -File | Where-Object Name -match '^\d{3} - ' | ForEach-Object { $eng[$_.Name.Substring(0, 3)] = $_ }
$twi = @{}; Get-ChildItem (Join-Path $Root 'Twi') -Filter '*.txt' -File | Where-Object Name -match '^\d{3} - ' | ForEach-Object { $twi[$_.Name.Substring(0, 3)] = $_ }
$stats = @{ paired = 0; partial = 0; englishOnly = 0; slides = 0 }; $index = New-Object System.Collections.Generic.List[string]
foreach ($n in ($eng.Keys | Sort-Object)) {
  if ([int]$n -gt 695) { continue }
  $e = $eng[$n]; $t = $twi[$n]
  $es = Parse $e.FullName
  $ts = if ($t -and $t.Length -ge 20) { Parse $t.FullName } else { New-Object System.Collections.Generic.List[object] }
  $blocks = New-Object System.Collections.Generic.List[string]
  for ($i = 0; $i -lt [Math]::Max($es.Count, $ts.Count); $i++) {
    $a = if ($i -lt $es.Count) { $es[$i] } else { $null }
    $b = if ($i -lt $ts.Count) { $ts[$i] } else { $null }
    $tag = if ($a) { $a.tag } else { $b.tag }
    $lines = New-Object System.Collections.Generic.List[string]; $lines.Add('[' + $tag + ']')
    if ($a -and $b -and $a.text -and $b.text) {
      $el = SplitVerse $a.text; $tl = SplitVerse $b.text; $p = [Math]::Min($el.Count, $tl.Count)
      $eg = Groups $el $p; $tg = Groups $tl $p
      for ($k = 0; $k -lt $p; $k++) { $lines.Add($eg[$k]); $lines.Add((Wrap $tg[$k])); $lines.Add(''); $stats.slides++ }
    } else {
      $only = if ($a -and $a.text) { $a.text } else { $b.text }
      foreach ($x in (SplitVerse $only)) { $lines.Add($x); $lines.Add('') }
    }
    $blocks.Add((($lines -join "`r`n").TrimEnd()))
  }
  $et = Title $e.Name; $tt = if ($t) { Title $t.Name } else { '' }
  $name = if ($tt -and $ts.Count -gt 0) { $n + ' - ' + (Clean $et) + ' ' + $DOT + ' ' + (Clean $tt) + '.txt' } else { $n + ' - ' + (Clean $et) + '.txt' }
  if ($name.Length -gt 180) { $name = $name.Substring(0, 176) + '.txt' }
  [IO.File]::WriteAllText((Join-Path $out $name), (($blocks -join "`r`n`r`n") + "`r`n"), $utf8)
  if ($ts.Count -eq 0) { $stats.englishOnly++ } elseif ($es.Count -ne $ts.Count) { $stats.partial++ } else { $stats.paired++ }
  $index.Add($n + "`t" + $et + "`t" + $tt)
}
[IO.File]::WriteAllLines((Join-Path $out '_Index.txt'), $index, $utf8)
'built: ' + $stats.paired + ' fully paired, ' + $stats.partial + ' paired where verses match, ' + $stats.englishOnly + ' English only; ' + $stats.slides + ' two-language slides'
if ($Lib) {
  $dst = Join-Path $Lib 'SDA Hymnal - English + Twi'
  if (Test-Path $dst) { Get-ChildItem $dst -Filter '*.txt' -File | Remove-Item -Force -Confirm:$false }
  New-Item -ItemType Directory -Force $dst | Out-Null
  Get-ChildItem $out -Filter '*.txt' -File | Where-Object Name -match '^\d{3} - ' | Copy-Item -Destination $dst -Force
  'LyricDisplay library: ' + @(Get-ChildItem $dst -File).Count + ' files in ' + $dst
}
