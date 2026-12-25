@echo off
chcp 65001 >nul
title ساخت فایل EXE ویندوز - AriaPlay Launcher
echo ========================================================
echo    ساخت لانچر ویندوز AriaPlay (Rust + Tauri v2 .exe)
echo ========================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [خطا] Node.js نصب نیست. لطفاً از https://nodejs.org نصب کنید.
    pause
    exit /b 1
)

where cargo >nul 2>nul
if errorlevel 1 (
    echo [خطا] Rust نصب نیست. از https://rustup.rs نصب کنید و دوباره اجرا کنید.
    pause
    exit /b 1
)

cd /d "%~dp0client"
echo [1/2] نصب وابستگی‌های فرانت‌اند...
call npm install

echo [2/2] کامپایل Rust Tauri و ساخت فایل EXE ویندوز...
call npx tauri build
if errorlevel 1 (
    echo [خطا] ساخت فایل EXE ناموفق بود. مطمئن شوید Visual Studio C++ Build Tools نصب است.
    pause
    exit /b 1
)

cd /d "%~dp0"
if not exist "dist-windows" mkdir "dist-windows"
copy /Y "client\src-tauri\target\release\bundle\nsis\*.exe" "dist-windows\" >nul 2>nul
copy /Y "client\src-tauri\target\release\AriaPlay.exe" "dist-windows\AriaPlay-Portable.exe" >nul 2>nul

echo.
echo ========================================================
echo  تمام شد! فایل‌های EXE در پوشه dist-windows آماده هستند:
echo ========================================================
dir /B dist-windows
echo.
pause
