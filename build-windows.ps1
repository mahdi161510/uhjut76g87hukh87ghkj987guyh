$ErrorActionPreference = "Stop"
Write-Host "=== Building AriaPlay Windows EXE (Rust + Tauri v2) ===" -ForegroundColor Cyan

Set-Location "$PSScriptRoot\client"
npm install
npx tauri build

Set-Location "$PSScriptRoot"
New-Item -ItemType Directory -Force -Path "dist-windows" | Out-Null
Copy-Item "client\src-tauri\target\release\bundle\nsis\*.exe" "dist-windows\" -Force -ErrorAction SilentlyContinue
Copy-Item "client\src-tauri\target\release\AriaPlay.exe" "dist-windows\AriaPlay-Portable.exe" -Force -ErrorAction SilentlyContinue

Write-Host "`nDone! Built Windows EXE files in dist-windows\:" -ForegroundColor Green
Get-ChildItem "dist-windows"
