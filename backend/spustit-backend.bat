@echo off
chcp 65001 >nul
rem Spusti backend Fixly na http://localhost:5000
rem Pouzije nainstalovany Node.js, nebo prenosny v %LOCALAPPDATA%\node-portable
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  for /d %%D in ("%LOCALAPPDATA%\node-portable\node-*") do set "PATH=%%D;%PATH%"
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nenalezen. Nainstalujte ho z https://nodejs.org
  pause
  exit /b 1
)

echo Spoustim backend... (okno nechte otevrene, zavrenim se server vypne)
node src/app.js
pause
