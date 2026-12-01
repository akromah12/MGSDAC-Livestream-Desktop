# Exports a PowerPoint file to one picture per slide (Slide1.PNG, Slide2.PNG ... at 1920x1080) for the panel's OBS mode.
# Started by the panel server in its own process (with a time limit), so a stuck PowerPoint never blocks the panel.
param([Parameter(Mandatory)][string]$File, [Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = 'Stop'
$tmp = $Out + '.new'
if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
$pp = New-Object -ComObject PowerPoint.Application
try {
  $pr = $pp.Presentations.Open($File, -1, 0, 0)   # read-only, no window
  try { $pr.Export($tmp, 'PNG', 1920, 1080) } finally { $pr.Close() }
} finally { if ($pp.Presentations.Count -eq 0) { $pp.Quit() }; [void][Runtime.InteropServices.Marshal]::ReleaseComObject($pp) }
# PowerPoint names the pictures in the Office language (Slide1, Folie1 ...): make them Slide<n>.PNG
Get-ChildItem -LiteralPath $tmp -Filter '*.png' | ForEach-Object { if ($_.BaseName -match '(\d+)$') { Rename-Item -LiteralPath $_.FullName ('_' + $matches[1] + '.tmp') } }
Get-ChildItem -LiteralPath $tmp -Filter '_*.tmp' | ForEach-Object { Rename-Item -LiteralPath $_.FullName ('Slide' + $_.BaseName.TrimStart('_') + '.PNG') }
if (Test-Path -LiteralPath $Out) { Remove-Item -LiteralPath $Out -Recurse -Force }
Rename-Item -LiteralPath $tmp (Split-Path $Out -Leaf)
