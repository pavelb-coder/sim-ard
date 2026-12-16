@echo off
chcp 65001 >nul
rem RoboSim — запуск через встроенный сервер на Node.js (server.js).
rem Нужен установленный Node.js 18+. Если Node нет — пользуйтесь start.bat (Python)
rem или портативной сборкой release\robosim-server.exe.
setlocal
cd /d "%~dp0"
set PORT=%1
if "%PORT%"=="" set PORT=8080
where node >nul 2>nul || goto :no_node
node server.js %PORT%
goto :eof
:no_node
echo Не найден Node.js. Варианты:
echo   1^) портативная сборка: release\robosim-server.exe
echo   2^) start.bat ^(Python^)
echo   3^) поставить Node.js: https://nodejs.org/
pause
exit /b 1
