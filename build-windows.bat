@echo off
chcp 65001 >nul
title Build Windows EXE - AriaPlay Launcher
echo ========================================================
echo    Building AriaPlay Windows Launcher (Rust + Tauri v2 .exe)
echo ========================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [Error] Node.js is not installed. Please install it from https://nodejs.org
    pause
    exit /b 1
)

where cargo >nul 2>nul
if errorlevel 1 (
    echo [Error] Rust is not installed. Install it from https://rustup.rs and run this again.
    pause
    exit /b 1
)

cd /d "%~dp0client"
echo [1/2] Installing frontend dependencies...
call npm install

echo [2/2] Compiling Rust Tauri and building Windows EXE...
call npx tauri build
if errorlevel 1 (
    echo [Error] EXE build failed. Make sure Visual Studio C++ Build Tools are installed.
    pause
    exit /b 1
)

cd /d "%~dp0"
if not exist "dist-windows" mkdir "dist-windows"
copy /Y "client\src-tauri\target\release\bundle\nsis\*.exe" "dist-windows\" >nul 2>nul
copy /Y "client\src-tauri\target\release\AriaPlay.exe" "dist-windows\AriaPlay-Portable.exe" >nul 2>nul

echo.
echo ========================================================
echo  Done! EXE files are ready in the dist-windows folder:
echo ========================================================
dir /B dist-windows
echo.
pause
