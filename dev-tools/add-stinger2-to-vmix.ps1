# Adds "Stinger 2" (the logo Reveal stinger made by tools\make-stinger2.ps1) to vMix presets:
# a copy of the Stinger 1 input pointing at the Stinger 2 video, set as vMix transition Stinger 2
# (preset slot 5: cut point 600 ms, length from the file name / -DurationMs). A .bak copy is kept.
# Close vMix first (or re-open the preset afterwards). Run again any time: it updates an existing Stinger 2.
# Usage: powershell -ExecutionPolicy Bypass -File tools\add-stinger2-to-vmix.ps1 [-Presets <files>] [-DurationMs 4200]
param([string[]]$Presets, [int]$DurationMs = 4200, [int]$CutMs = 600)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$gfx = if (Test-Path (Join-Path $repo 'ChurchGraphics')) { Join-Path $repo 'ChurchGraphics' } else { Join-Path $repo 'Graphics' }
$movie = Get-ChildItem (Join-Path $gfx 'stinger') -Filter 'Stinger 2 - *.mov' | Select-Object -First 1
if (-not $movie) { throw 'No "Stinger 2 - *.mov" in the stinger folder: run tools\make-stinger2.ps1 first.' }
if (-not $Presets) {
  $names = (Get-ChildItem (Join-Path $repo 'vmix') -Filter *.vmix).Name
  $Presets = @((Get-ChildItem (Join-Path $repo 'vmix') -Filter *.vmix).FullName) + @($names | ForEach-Object { Join-Path ([Environment]::GetFolderPath('MyDocuments')) ('vMixStorage\' + $_) } | Where-Object { Test-Path $_ })
}
$title = [IO.Path]::GetFileNameWithoutExtension($movie.Name) -replace '\s*\(.*\)$', ''
$esc = { param($s) [Security.SecurityElement]::Escape($s) }
foreach ($p in $Presets) {
  $t = [IO.File]::ReadAllText($p)
  $m1 = [regex]::Match($t, '<Input [^>]*Title="Stinger - [^"]*"[^>]*>[\s\S]*?</Input>')
  if (-not $m1.Success) { Write-Host "skipped (no Stinger 1 input): $p"; continue }
  $k1 = [regex]::Match($m1.Value, 'Key="([^"]+)"').Groups[1].Value
  $old2 = [regex]::Match($t, '<Input [^>]*Title="Stinger 2 - [^"]*"[^>]*>[\s\S]*?</Input>')
  $key = if ($old2.Success) { [regex]::Match($old2.Value, 'Key="([^"]+)"').Groups[1].Value } else { [guid]::NewGuid().ToString() }
  $el = $m1.Value
  $el = $el.Replace("Key=`"$k1`"", "Key=`"$key`"")
  $el = [regex]::Replace($el, 'Title="Stinger - [^"]*"', 'Title="' + (& $esc $title) + '"', 1)
  $el = [regex]::Replace($el, 'OriginalTitle="[^"]*"', 'OriginalTitle="' + (& $esc $movie.Name) + '"', 1)
  $el = [regex]::Replace($el, '>[^<>]*\.mov</Input>$', '>' + (& $esc $movie.FullName) + '</Input>')
  Copy-Item $p ($p + '.bak-before-stinger2') -Force
  if ($old2.Success) { $t = $t.Remove($old2.Index, $old2.Length).Insert($old2.Index, $el) }
  else { $at = $m1.Index + $m1.Length; $t = $t.Insert($at, "`r`n" + $el) }
  foreach ($pair in @(@('Input5', $key), @('CutPoint5', $CutMs), @('DisplayDuration5', $DurationMs), @('Effect5', 100))) {
    $tag = $pair[0]; $val = $pair[1]
    if ($t -match "<$tag>") { $t = [regex]::Replace($t, "<$tag>[^<]*</$tag>", "<$tag>$val</$tag>") } else { Write-Host "note: <$tag> not found in $p" }
  }
  [IO.File]::WriteAllText($p, $t, (New-Object Text.UTF8Encoding $false))
  Write-Host "Stinger 2 set in: $p"
}
