@echo off
setlocal

set "ROOT=%~dp0.."
set "LOGDIR=%ROOT%\.debug"
set "STDOUT_LOG=%LOGDIR%\server-stable.stdout.log"
set "STDERR_LOG=%LOGDIR%\server-stable.stderr.log"

if not exist "%LOGDIR%" mkdir "%LOGDIR%"

echo [1/4] Stop anything already listening on port 3001
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3001" ^| findstr "LISTENING"') do (
  taskkill /PID %%p /F >nul 2>&1
)

echo [2/4] Build TypeScript
call npm run build:ts
if errorlevel 1 (
  echo Build failed.
  exit /b 1
)

echo [3/4] Start backend in background
start "coco-backend" /min cmd /c ""%~dp0run_backend_with_logs.cmd""

echo [4/4] Health check
timeout /t 3 >nul
powershell -NoProfile -Command "try { (Invoke-WebRequest -Uri 'http://127.0.0.1:3001/health' -UseBasicParsing -TimeoutSec 5).Content } catch { Write-Output $_.Exception.Message; exit 1 }"
if errorlevel 1 (
  echo Backend health check failed. Inspect:
  echo   %STDOUT_LOG%
  echo   %STDERR_LOG%
  exit /b 1
)

echo Backend is running.
echo Health: http://127.0.0.1:3001/health
echo Logs:
echo   %STDOUT_LOG%
echo   %STDERR_LOG%
