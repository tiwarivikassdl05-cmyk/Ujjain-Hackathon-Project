<#
.SYNOPSIS
    Starts the MineGuard-AI system (Backend + Frontend) on Windows PowerShell.
.DESCRIPTION
    Launches FastAPI Backend on port 8000 and Vite React Frontend on port 5173.
#>

$ErrorActionPreference = "Stop"
$ProjectRoot = $PSScriptRoot

Write-Host "=========================================" -ForegroundColor Cyan
Write-Host " Starting MineGuard-AI System" -ForegroundColor Cyan
Write-Host "=========================================" -ForegroundColor Cyan

# 1. Check Python Venv
$PythonExe = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $PythonExe)) {
    Write-Error "Virtual environment not found at $PythonExe. Run setup first."
}

# 2. Check Database
$DbPath = Join-Path $ProjectRoot "conveyorguard.db"
if (-not (Test-Path $DbPath)) {
    Write-Host "Initializing and seeding database..." -ForegroundColor Yellow
    & $PythonExe (Join-Path $ProjectRoot "scripts\seed_db.py")
}

# 3. Start Mosquitto
Write-Host "Starting Mosquitto MQTT Broker..." -ForegroundColor Green
$MosquittoExe = Get-Command "mosquitto" -ErrorAction SilentlyContinue
if ($MosquittoExe) {
    $MosquittoProcess = Start-Process -FilePath "mosquitto" -ArgumentList "-c config\mosquitto.conf" -WorkingDirectory $ProjectRoot -PassThru -WindowStyle Hidden
} else {
    Write-Host "Mosquitto not found in PATH! Ensure it is running externally." -ForegroundColor Yellow
}

# 4. Start Device Adapter
Write-Host "Starting Device Adapter..." -ForegroundColor Green
$AdapterProcess = Start-Process -FilePath $PythonExe -ArgumentList "-m packages.device_adapter.adapter" -WorkingDirectory $ProjectRoot -PassThru -WindowStyle Hidden

# 5. Start CV Pipeline
Write-Host "Starting CV Pipeline (Webcam & CV Telemetry)..." -ForegroundColor Green
$CVProcess = Start-Process -FilePath $PythonExe -ArgumentList "-m packages.cv_pipeline.main --no-gui --device CAM_MINE_01 --benchmark-frames 0 --mqtt" -WorkingDirectory $ProjectRoot -PassThru -WindowStyle Hidden

# 6. Start Backend
Write-Host "Starting Backend on http://127.0.0.1:8000..." -ForegroundColor Green
$BackendProcess = Start-Process -FilePath $PythonExe -ArgumentList "-m uvicorn app.main:app --host 127.0.0.1 --port 8000" -WorkingDirectory (Join-Path $ProjectRoot "packages\backend") -PassThru

Start-Sleep -Seconds 3

# 7. Start Frontend
Write-Host "Starting Frontend on http://localhost:5173..." -ForegroundColor Green
$FrontendProcess = Start-Process -FilePath "npm.cmd" -ArgumentList "run dev" -WorkingDirectory (Join-Path $ProjectRoot "packages\frontend") -PassThru

Write-Host ""
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host " MineGuard-AI is RUNNING!" -ForegroundColor Cyan
Write-Host " Frontend: http://localhost:5173" -ForegroundColor Yellow
Write-Host " Backend:  http://127.0.0.1:8000" -ForegroundColor Yellow
Write-Host " API Docs: http://127.0.0.1:8000/docs" -ForegroundColor Yellow
Write-Host " Camera:   http://localhost:8001/video_feed" -ForegroundColor Yellow
Write-Host " Admin Credentials: admin / changeme" -ForegroundColor Gray
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host "Press Ctrl+C or close this terminal to stop."

try {
    Wait-Process -Id $BackendProcess.Id, $FrontendProcess.Id
} finally {
    Write-Host "Cleaning up processes..." -ForegroundColor Yellow
    Stop-Process -Id $BackendProcess.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $FrontendProcess.Id -Force -ErrorAction SilentlyContinue
    if ($AdapterProcess) { Stop-Process -Id $AdapterProcess.Id -Force -ErrorAction SilentlyContinue }
    if ($CVProcess) { Stop-Process -Id $CVProcess.Id -Force -ErrorAction SilentlyContinue }
    if ($MosquittoProcess) { Stop-Process -Id $MosquittoProcess.Id -Force -ErrorAction SilentlyContinue }
}
