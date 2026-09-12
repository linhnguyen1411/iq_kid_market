@echo off
chcp 65001 >nul
title IQ Kid Market - Dev Runner (No Docker)

cd /d "%~dp0\.."
set "ROOT_DIR=%cd%"
set "PYTHONIOENCODING=utf-8"
set "PYTHONUTF8=1"

echo ===================================================
echo   IQ KID MARKET - KHOI DONG DEV NHANH (NO DOCKER)
echo ===================================================
echo.

:: 1. Kiem tra va khoi dong PostgreSQL Database (neu co Docker dang chay)
echo [1/3] Kiem tra Co so du lieu...
docker info >nul 2>nul
if %errorlevel% neq 0 goto LOCAL_DB
echo [Docker] Dang khoi dong PostgreSQL database container...
docker compose up -d db >nul 2>nul
goto NEXT_STEP

:LOCAL_DB
echo [Local] Dang su dung CSDL PostgreSQL cuc bo (port 5432).

:NEXT_STEP

:: 2. Kiem tra moi truong Backend Python
echo [2/3] Dang chuan bi Backend FastAPI (Port 8000)...
set "PYTHON_EXE="
if exist "%LOCALAPPDATA%\Python\bin\python.exe" set "PYTHON_EXE=%LOCALAPPDATA%\Python\bin\python.exe"
if not defined PYTHON_EXE set "PYTHON_EXE=python"

if not exist "%ROOT_DIR%\backend\venv\Scripts\python.exe" (
    echo Dang tao moi truong Python venv...
    "%PYTHON_EXE%" -m venv "%ROOT_DIR%\backend\venv"
    "%ROOT_DIR%\backend\venv\Scripts\pip.exe" install -r "%ROOT_DIR%\backend\requirements.txt"
)

:: Khoi dong Backend FastAPI
start "IQ Kids - Backend API (Port 8000)" cmd /k "chcp 65001 >nul && set PYTHONIOENCODING=utf-8 && set PYTHONUTF8=1 && cd /d "%ROOT_DIR%\backend" && "%ROOT_DIR%\backend\venv\Scripts\python.exe" -m uvicorn app.main:app --reload --port 8000"

:: 3. Khoi dong Frontend (Vite)
echo [3/3] Dang khoi dong Frontend Vite (Port 5173)...
if not exist "%ROOT_DIR%\node_modules" (
    echo Dang cai dat thu vien Frontend npm...
    call npm install
)
start "IQ Kids - Frontend Vite (Port 5173)" cmd /k "cd /d "%ROOT_DIR%" && npm run dev"

echo.
echo ===================================================
echo   HE THONG DA KHOI DONG THANH CONG!
echo ---------------------------------------------------
echo   Frontend UI:   http://localhost:5173
echo   Backend API:   http://localhost:8000/docs
echo   Che do:        Hot-Reload (Sua code tu update)
echo ===================================================
echo.
ping 127.0.0.1 -n 4 >nul
start http://localhost:5173


