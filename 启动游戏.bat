@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title FX - Game Server

where node.exe >nul 2>&1
if not errorlevel 1 goto runtime_ready
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node.exe >nul 2>&1
if not errorlevel 1 goto runtime_ready
rem Use the Codex runtime already installed on this computer.
set "FX_NODE_FALLBACK=C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe"
if not exist "%FX_NODE_FALLBACK%" goto missing_runtime
for %%I in ("%FX_NODE_FALLBACK%") do set "PATH=%%~dpI;%%~dpI..\..\bin\fallback;%PATH%"

:runtime_ready
if exist "node_modules\vite\bin\vite.js" goto launch
where pnpm.cmd >nul 2>&1
if not errorlevel 1 goto install_pnpm
where npm.cmd >nul 2>&1
if errorlevel 1 goto missing_package_manager
call npm.cmd install
if errorlevel 1 goto failed
goto launch

:install_pnpm
call pnpm.cmd install
if errorlevel 1 goto failed

:launch
echo Starting FX... The browser will open when ready.
echo Keep this window open while playing. Close it to stop the game server.
node "node_modules\vite\bin\vite.js" --host 0.0.0.0 --port 5173 --open
if errorlevel 1 goto failed
exit /b 0

:missing_runtime
echo Node.js was not found. Install Node.js 22 LTS or newer, then try again.
goto failed

:missing_package_manager
echo Dependencies are missing. Install Node.js with npm, then try again.
goto failed

:failed
echo Game startup failed. See the error above.
pause
exit /b 1
