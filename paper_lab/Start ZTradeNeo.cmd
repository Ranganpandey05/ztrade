@echo off
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" goto check
if exist "..\backend\venv\Scripts\python.exe" (
 "..\backend\venv\Scripts\python.exe" run.py --open
 goto done
)
if exist "..\bloomledger\.venv\Scripts\python.exe" (
 "..\bloomledger\.venv\Scripts\python.exe" run.py --open
 goto done
)
py -3.12 -m venv .venv || goto failed
:check
".venv\Scripts\python.exe" -c "import sklearn, fastapi, uvicorn, numpy, threadpoolctl, httpx, pytest" 2>nul
if errorlevel 1 (
 ".venv\Scripts\python.exe" -m pip install -r requirements.txt
 if errorlevel 1 goto failed
)
".venv\Scripts\python.exe" run.py --open
:done
if errorlevel 1 goto failed
exit /b 0
:failed
echo Check Python 3.12 and the setup instructions in README.md.
pause
exit /b 1
