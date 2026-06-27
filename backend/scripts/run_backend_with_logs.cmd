@echo off
setlocal

set "ROOT=%~dp0.."
set "LOGDIR=%ROOT%\.debug"
set "STDOUT_LOG=%LOGDIR%\server-stable.stdout.log"
set "STDERR_LOG=%LOGDIR%\server-stable.stderr.log"

if not exist "%LOGDIR%" mkdir "%LOGDIR%"

cd /d "%ROOT%"
set "DOTENV_CONFIG_OVERRIDE=true"
"C:\Program Files\nodejs\node.exe" -r dotenv/config dist\server.js 1>>"%STDOUT_LOG%" 2>>"%STDERR_LOG%"
