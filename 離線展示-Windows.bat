@echo off
chcp 65001 >nul
rem 離線展示：用 Windows 內建 PowerShell 開本機伺服器，再開瀏覽器（關閉此視窗即結束）
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0present\serve.ps1"
