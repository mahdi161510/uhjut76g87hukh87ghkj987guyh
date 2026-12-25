@echo off
chcp 65001 >nul
title Open Windows Firewall Port 8080 for AriaPlay Server

echo Adding Windows Firewall Inbound Rule for AriaPlay Server (TCP Port 8080)...
netsh advfirewall firewall add rule name="AriaPlay Server Port 8080" dir=in action=allow protocol=TCP localport=8080

if errorlevel 1 (
    echo.
    echo [ERROR] Please right-click this file and select "Run as administrator".
) else (
    echo.
    echo [OK] Port 8080 (TCP) is now open in Windows Firewall!
    echo      Make sure your VPS provider cloud firewall also allows port 8080.
)
echo.
pause
