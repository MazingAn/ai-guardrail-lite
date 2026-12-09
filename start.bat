@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo [提示] 未检测到 Node.js 18+，请先安装 Node.js 或直接双击打开 tools\language-selector.html 使用选型工具。
  pause
  exit /b 1
)
node cli.mjs
pause
