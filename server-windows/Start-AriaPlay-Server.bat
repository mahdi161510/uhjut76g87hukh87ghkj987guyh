@echo off
chcp 65001 >nul
title AriaPlay VPS Server
cd /d "%~dp0"

echo ========================================================
echo    AriaPlay Dedicated VPS Server (Rust Axum + SQLite)
echo ========================================================
echo.

if not exist ".env" (
    if exist ".env.example" (
        echo [INFO] Creating default .env configuration file...
        copy /Y ".env.example" ".env" >nul
        echo [INFO] You can edit .env to configure SMTP, SMS, and Admin credentials.
        echo.
    )
)

echo [INFO] Starting AriaPlay Server on http://0.0.0.0:8080
echo [INFO] Local health check: http://127.0.0.1:8080/api/info
echo [INFO] Press Ctrl+C to stop the server.
echo ========================================================
echo.

AriaPlay-Server.exe
pause
