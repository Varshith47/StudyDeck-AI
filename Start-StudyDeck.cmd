@echo off
setlocal
cd /d "%~dp0"
title StudyDeck 4
if exist ".venv\Scripts\python.exe" goto deps
where py >nul 2>nul
if errorlevel 1 goto plain
py -3 -m venv .venv
if errorlevel 1 goto plain
goto deps
:plain
python -m venv .venv
if errorlevel 1 goto failed
:deps
".venv\Scripts\python.exe" -c "import sys;sys.exit(0 if sys.version_info>=(3,11) else 1)"
if errorlevel 1 goto failed
if exist ".venv\studydeck-installed.txt" fc /b requirements.txt ".venv\studydeck-installed.txt" >nul 2>nul
if exist ".venv\studydeck-installed.txt" if not errorlevel 1 goto run
echo Installing StudyDeck packages. Internet is required for the first setup.
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 goto failed
copy /y requirements.txt ".venv\studydeck-installed.txt" >nul
:run
if not exist ".env" copy ".env.example" ".env" >nul
set OPEN_BROWSER=1
echo Keep this window open while using StudyDeck. Press Ctrl+C to stop.
".venv\Scripts\python.exe" app.py
if errorlevel 1 goto failed
exit /b 0
:failed
echo Setup or launch failed. See the message above. Use Python 3.12 and check your connection.
echo For a fresh install remove only the .venv folder, then reopen this launcher.
pause
exit /b 1
