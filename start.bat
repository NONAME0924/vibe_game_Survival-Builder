@echo off
chcp 65001 >nul 2>nul
echo ==========================================
echo    森林生存者 - 3D Survival Builder
echo ==========================================
echo.

set PORT=8080

:: Try Python first - actually test it works (not just exists)
python --version >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    echo [OK] Python detected, starting server...
    echo.
    echo Server: http://localhost:%PORT%
    echo Press Ctrl+C to stop.
    echo.
    start "" /B cmd /C "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%"
    python -m http.server %PORT%
    goto :end
)

:: Try Python3
python3 --version >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    echo [OK] Python3 detected, starting server...
    echo.
    echo Server: http://localhost:%PORT%
    echo Press Ctrl+C to stop.
    echo.
    start "" /B cmd /C "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%"
    python3 -m http.server %PORT%
    goto :end
)

:: Try npx (Node.js)
where npx >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    echo [OK] Node.js detected, starting server with npx serve...
    echo.
    echo Server: http://localhost:%PORT%
    echo Press Ctrl+C to stop.
    echo.
    start "" /B cmd /C "timeout /t 3 /nobreak >nul & start http://localhost:%PORT%"
    npx -y serve -l %PORT%
    goto :end
)

:: Fallback to PowerShell HTTP server (always available on Windows)
echo [INFO] No Python or Node.js found, using PowerShell server...
echo.
echo Server: http://localhost:%PORT%
echo Press Ctrl+C to stop.
echo.
start "" /B cmd /C "timeout /t 3 /nobreak >nul & start http://localhost:%PORT%"
powershell -ExecutionPolicy Bypass -File "%~dp0server.ps1"

:end
pause
