# Script khởi động an toàn, tự động dò tìm cổng trống, tránh xung đột với các dự án khác
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "===================================================" -ForegroundColor Cyan
Write-Host "🚀 IQ KID MARKET - KHỞI ĐỘNG DEV SAFE PORTS" -ForegroundColor Yellow
Write-Host "===================================================" -ForegroundColor Cyan

# Hàm kiểm tra port có đang bị chiếm không
function Test-PortInUse($Port) {
    $conn = Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue
    return ($null -ne $conn)
}

# Hàm tìm port trống trong danh sách ưu tiên
function Get-AvailablePort($candidatePorts) {
    foreach ($p in $candidatePorts) {
        if (-not (Test-PortInUse -Port $p)) {
            return $p
        }
    }
    # Nếu tất cả candidate đều bận, tìm ngẫu nhiên trong dải an toàn
    for ($p = 8010; $p -le 8090; $p++) {
        if (-not (Test-PortInUse -Port $p)) {
            return $p
        }
    }
    return $candidatePorts[0]
}

# 1. Xác định cổng Backend an toàn (Ưu tiên 8005, 8002, 8003, 8000)
$backendPort = Get-AvailablePort @(8005, 8002, 8003, 8000)
Write-Host "📡 Backend FastAPI sẽ chạy trên cổng: $backendPort" -ForegroundColor Green

# 2. Xác định cổng Frontend an toàn (Ưu tiên 5175, 5174, 5176, 5173 - TRÁNH 3000 vì có dự án khác)
$frontendPort = Get-AvailablePort @(5175, 5174, 5176, 5173)
Write-Host "🌐 Frontend Vite sẽ chạy trên cổng:    $frontendPort" -ForegroundColor Green

# 3. Chuẩn bị môi trường Backend Python
Write-Host "`n[1/3] Đang chuẩn bị Backend FastAPI..." -ForegroundColor Green
$venvPython = Join-Path $ProjectRoot "backend\venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    Write-Host "Đang tạo môi trường ảo Python venv..." -ForegroundColor Yellow
    python -m venv "$ProjectRoot\backend\venv"
    & "$ProjectRoot\backend\venv\Scripts\pip.exe" install -r "$ProjectRoot\backend\requirements.txt"
}

# Khởi động Backend trong cửa sổ PowerShell mới
Write-Host "[2/3] Khởi động Backend FastAPI trên cổng $backendPort..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$ProjectRoot\backend'; & '$venvPython' -m uvicorn app.main:app --reload --port $backendPort"

# 4. Khởi động Frontend với Proxy trỏ tới Backend port đã chọn
Write-Host "[3/3] Khởi động Frontend Vite trên cổng $frontendPort..." -ForegroundColor Green
if (-not (Test-Path "$ProjectRoot\node_modules")) {
    npm install
}

Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$env:VITE_API_PROXY_TARGET='http://127.0.0.1:$backendPort'; `$env:VITE_PORT='$frontendPort'; Set-Location '$ProjectRoot'; npm run dev"

Write-Host "`n===================================================" -ForegroundColor Cyan
Write-Host "🎉 HỆ THỐNG ĐÃ KHỞI ĐỘNG THÀNH CÔNG AN TOÀN!" -ForegroundColor Green
Write-Host "🌐 Frontend: http://localhost:$frontendPort" -ForegroundColor White
Write-Host "📡 Backend:  http://localhost:$backendPort/docs" -ForegroundColor White
Write-Host "🔒 Tránh xung đột: Hoàn toàn không đụng vào port 3000 và 5432/5434" -ForegroundColor Gray
Write-Host "===================================================" -ForegroundColor Cyan

Start-Sleep -Seconds 2
Start-Process "http://localhost:$frontendPort"
