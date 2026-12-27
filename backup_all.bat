@echo off
title F.O.C.U.S. Kelly Criterion Calculator - Backup
cd /d "%~dp0"

set TS=%date:~10,4%%date:~4,2%%date:~7,2%_%time:~0,2%%time:~3,2%%time:~6,2%
set TS=%TS: =0%
set BAK=backups\%TS%
mkdir "%BAK%"

for %%F in (index.html app.js kelly-math.js option-math.js option-ui.js test_math.js generate_guide.py jachbit_pdf_base.py pdf_superseded.py README.md CLAUDE.md start.bat backup_all.bat .gitignore .gitattributes) do (
    copy /Y "%%F" "%BAK%\" >nul && echo   [OK] %%F
)
xcopy "vendor" "%BAK%\vendor\" /E /I /Q /Y >nul && echo   [OK] vendor (folder)

echo.
echo   Backup complete -- saved to %BAK%\
echo.
pause
