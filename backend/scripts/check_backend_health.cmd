@echo off
setlocal

powershell -NoProfile -Command "try { (Invoke-WebRequest -Uri 'http://127.0.0.1:3001/health' -UseBasicParsing -TimeoutSec 5).Content } catch { Write-Output $_.Exception.Message; exit 1 }"
