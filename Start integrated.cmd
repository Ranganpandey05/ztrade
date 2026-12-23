@echo off
setlocal
cd /d "%~dp0"
set ENABLE_EXTERNAL_DATA=false
set EXPO_OFFLINE=1
if not exist ".venv\Scripts\python.exe" (
  if exist "%LocalAppData%\Programs\Python\Python312\python.exe" (
    "%LocalAppData%\Programs\Python\Python312\python.exe" -m venv .venv || goto fail
  ) else (
    py -3.12 -m venv .venv || goto fail
  )
)
".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt || goto fail
cd frontend
if not exist node_modules\.bin\expo.cmd call npm.cmd ci --ignore-scripts
if not exist node_modules\.bin\expo.cmd goto fail
call node_modules\.bin\expo.cmd export --platform web || goto fail
cd ..\backend
"..\.venv\Scripts\python.exe" smoke.py || goto fail
echo After startup open http://127.0.0.1:8000/ in your browser.
"..\.venv\Scripts\python.exe" run.py
exit /b %errorlevel%
:fail
echo Setup or verification stopped. Check Python 3.12 and Node installation, then see README.md.
pause
exit /b 1
