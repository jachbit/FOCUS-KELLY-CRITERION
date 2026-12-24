@echo off
title F.O.C.U.S. Kelly Criterion Calculator - local preview (port 8148)
cd /d "%~dp0"
start /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8148"
python -m http.server 8148 --bind 127.0.0.1
pause
