@echo off
cd /d "%~dp0"
powershell -NoProfile -WindowStyle Hidden -Command "$up = Test-NetConnection -ComputerName 127.0.0.1 -Port 4310 -InformationLevel Quiet -WarningAction SilentlyContinue; if (-not $up) { Start-Process -FilePath 'node' -ArgumentList 'tools\dashboard\server.js' -WorkingDirectory '%~dp0' -WindowStyle Hidden; Start-Sleep -Milliseconds 800 }; Start-Process 'http://127.0.0.1:4310'"
exit
