# Builds the Windows installers (MSI and setup .exe) for MGSDAC Livestream.
# Needs: Rust (winget install Rustlang.Rustup), Visual Studio 2022 Build Tools with C++ (winget install
# Microsoft.VisualStudio.2022.BuildTools) and the Tauri build tool (cargo install tauri-cli --version "^2" --locked).
# Run:  powershell -ExecutionPolicy Bypass -File scripts\build-windows.ps1
# Result: src-tauri\target\release\bundle\msi\*.msi and src-tauri\target\release\bundle\nsis\*-setup.exe
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..\src-tauri')
$env:Path = "$env:USERPROFILE\.cargo\bin;" + $env:Path
cargo tauri build
Get-ChildItem target\release\bundle -Recurse -Include *.msi, *-setup.exe | Select-Object FullName, @{ n = 'MB'; e = { [math]::Round($_.Length / 1MB, 1) } }
