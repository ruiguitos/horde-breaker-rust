@echo off
powershell -NoProfile -WindowStyle Hidden -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*tools\dashboard\server.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
exit
