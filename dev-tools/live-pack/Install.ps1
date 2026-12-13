# Started by Install.cmd. Adds the fonts, the BibleShow themes and the LyricDisplay templates of this folder to this computer.
# Nothing else is changed: your own themes and templates stay.
param([string]$BibleShow = 'C:\BibleShow5', [string]$LyricDisplay = "$env:APPDATA\LyricDisplay", [switch]$NoFonts)
$ErrorActionPreference = 'Stop'; $here = $PSScriptRoot
try {
  # fonts, for this Windows user
  if (-not $NoFonts) {
    $dir = "$env:LOCALAPPDATA\Microsoft\Windows\Fonts"; New-Item -ItemType Directory -Force $dir | Out-Null; $reg = 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts'; if (-not (Test-Path $reg)) { New-Item $reg -Force | Out-Null }
    foreach ($f in Get-ChildItem "$here\Fonts" -Filter *.ttf) { $to = Join-Path $dir $f.Name; if (-not (Test-Path $to)) { Copy-Item $f.FullName $to }; New-ItemProperty $reg -Name "$($f.BaseName) (TrueType)" -Value $to -PropertyType String -Force | Out-Null }
    'Fonts: installed'
  }

  # BibleShow
  if (Test-Path "$BibleShow\Themes") {
    New-Item -ItemType Directory -Force "$BibleShow\Backgrounds\Pictures" | Out-Null
    Copy-Item "$here\BibleShow\Pictures\*" "$BibleShow\Backgrounds\Pictures" -Force; Copy-Item "$here\BibleShow\Themes\*" "$BibleShow\Themes" -Force
    'BibleShow: themes added. Close and open BibleShow to see them.'
  } else { 'BibleShow: not found on this computer (skipped)' }

  # LyricDisplay: the pictures go into its media library, the templates into its own list
  if (-not (Test-Path $LyricDisplay)) { 'LyricDisplay: not found on this computer. Install it, open it once, close it, then run this again.' }
  elseif (Get-Process LyricDisplay -ErrorAction SilentlyContinue) { 'LyricDisplay: it is open. Close LyricDisplay, then run this again.' }
  else {
    $img = "$LyricDisplay\backend\uploads\user-media\images"; $tdir = "$LyricDisplay\UserTemplates"; New-Item -ItemType Directory -Force $img, $tdir | Out-Null
    Copy-Item "$here\LyricDisplay\Pictures\*.png" $img -Force
    $file = "$tdir\output-templates.json"; $new = @([IO.File]::ReadAllText("$here\LyricDisplay\templates.json") | ConvertFrom-Json | ForEach-Object { $_ }); $old = @()
    if (Test-Path $file) { Copy-Item $file "$file.before-live-pack" -Force; $old = @([IO.File]::ReadAllText($file) | ConvertFrom-Json | ForEach-Object { $_ } | Where-Object { $new.name -notcontains $_.name }) }
    [IO.File]::WriteAllText($file, (ConvertTo-Json @($old + $new) -Depth 30), (New-Object Text.UTF8Encoding($false)))
    "LyricDisplay: templates added: $($new.name -join ', ')"
  }
} catch { "Something went wrong: $($_.Exception.Message)"; exit 1 }
