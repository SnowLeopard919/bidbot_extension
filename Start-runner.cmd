@echo off
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
 "%USERPROFILE%\Documents\bidbot_workspace\bidbot_dashboard\node-v22.24.0-win-x64\node.exe" runner.mjs
) else (
 node.exe runner.mjs
)
pause