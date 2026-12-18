@echo off
title JARVIS - AI Assistant
color 0B

echo.
echo  ============================================================
echo    J A R V I S  --  NVIDIA AI POWERED ASSISTANT
echo  ============================================================
echo.

:: Change to the folder where this .bat file lives
cd /d "%~dp0"

:: Add Node.js to PATH explicitly so cmd.exe can find npm/node
set "NODE_PATH=C:\Program Files\nodejs"
set "PATH=%NODE_PATH%;%PATH%"

:: Also add npm global folder
set "NPM_GLOBAL=%APPDATA%\npm"
set "PATH=%NPM_GLOBAL%;%PATH%"

:: Verify node is accessible
node --version >nul 2>&1
if errorlevel 1 (
    echo  [ERROR] Node.js not found!
    echo  Please install Node.js from: https://nodejs.org
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('node --version') do set NODE_VER=%%v
echo  [OK] Node.js %NODE_VER% detected.
echo.

:: Install dependencies if node_modules is missing
if not exist "node_modules\" (
    echo  [*] First run: Installing dependencies, please wait...
    echo.
    call "%NODE_PATH%\npm.cmd" install
    if errorlevel 1 (
        echo.
        echo  [ERROR] Dependency installation failed.
        pause
        exit /b 1
    )
    echo.
    echo  [OK] Dependencies installed.
    echo.
)

echo  [*] Launching JARVIS dev server...
echo  [*] Open your browser at --^>  http://localhost:5173
echo  [*] Press Ctrl+C to shut down JARVIS.
echo  ============================================================
echo.

:: Launch dev server
call "%NODE_PATH%\npm.cmd" run dev

echo.
echo  [*] JARVIS has been shut down.
pause
