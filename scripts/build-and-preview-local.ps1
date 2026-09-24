# Script build production và preview local trên cổng an toàn không xung đột
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "===================================================" -ForegroundColor Cyan
Write-Host "📦 IQ KID MARKET - BUILD PRODUCTION & PREVIEW LOCAL" -ForegroundColor Yellow
Write-Host "===================================================" -ForegroundColor Cyan

# Hàm kiểm tra port có đang bị chiếm không
function Test-PortInUse($Port) {
    $conn = Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue
    return ($null -ne $conn)
}

function Get-AvailablePort($candidatePorts) {
    foreach ($p in $candidatePorts) {
        if (-not (Test-PortInUse -Port $p)) {
            return $p
        }
    }
    for ($p = 8010; $p -le 8090; $p++) {
        if (-not (Test-PortInUse -Port $p)) {
            return $p
        }
    }
    return $candidatePorts[0]
}

# 1. Cổng Backend an toàn
$backendPort = Get-AvailablePort @(8005, 8002, 8003, 8000)
# 2. Cổng Preview an toàn
$previewPort = Get-AvailablePort @(5175, 5174, 5176, 5173)

Write-Host "`n[1/3] Đang build Frontend Production..." -ForegroundColor Green
npm run build
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Build thất bại!" -ForegroundColor Red
    exit 1
}
Write-Host "✅ Build Frontend thành công vào thư mục ./dist!" -ForegroundColor Green

Write-Host "`n[2/3] Khởi động Backend FastAPI trên cổng $backendPort..." -ForegroundColor Green
$venvPython = Join-Path $ProjectRoot "backend\venv\Scripts\python.exe"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$ProjectRoot\backend'; & '$venvPython' -m uvicorn app.main:app --port $backendPort"

Write-Host "`n[3/3] Khởi động Frontend Preview trên cổng $previewPort (Proxy tới $backendPort)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$env:VITE_API_PROXY_TARGET='http://127.0.0.1:$backendPort'; `$env:VITE_PORT='$previewPort'; Set-Location '$ProjectRoot'; npx vite preview --port $previewPort"

Write-Host "`n===================================================" -ForegroundColor Cyan
Write-Host "🎉 PRODUCTION PREVIEW ĐÃ SẴN SÀNG!" -ForegroundColor Green
Write-Host "🌐 Frontend Preview: http://localhost:$previewPort" -ForegroundColor White
Write-Host "📡 Backend API Docs: http://localhost:$backendPort/docs" -ForegroundColor White
Write-Host "===================================================" -ForegroundColor Cyan

Start-Sleep -Seconds 2
Start-Process "http://localhost:$previewPort"
