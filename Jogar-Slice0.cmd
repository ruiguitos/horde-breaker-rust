@echo off
cd /d "%~dp0"
set PATH=%USERPROFILE%\.cargo\bin;E:\Tools\rust\cargo\bin;%PATH%
cargo run -p hb_game
pause
