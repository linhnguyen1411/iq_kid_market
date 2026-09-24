# Script khoi dong an toan, tu dong do tim cong trong, tranh xung dot voi cac du an khac
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$ProjectRoot = (Resolve-Path "$PSScriptRoot\..").Path
Set-Location $ProjectRoot

Write-Host "===================================================" -ForegroundColor Cyan
Write-Host "IQ KID MARKET - KHOI DONG DEV SAFE PORTS" -ForegroundColor Yellow
Write-Host "===================================================" -ForegroundColor Cyan

# Ham kiem tra port co dang bi chiem khong
function Test-PortInUse([int]$Port) {
    $conn = Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue
    return ($null -ne $conn)
}

# Ham tim port trong trong danh sach uu tien
function Get-AvailablePort([int[]]$candidatePorts) {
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

# 1. Xac dinh cong Backend an toan (Uu tien 8005, 8002, 8003, 8000)
$backendPort = Get-AvailablePort @(8005, 8002, 8003, 8000)
Write-Host "Backend FastAPI se chay tren cong: $backendPort" -ForegroundColor Green

# 2. Xac dinh cong Frontend an toan (Uu tien 5175, 5174, 5176, 5173 - TRANH 3000)
$frontendPort = Get-AvailablePort @(5175, 5174, 5176, 5173)
Write-Host "Frontend Vite se chay tren cong:    $frontendPort" -ForegroundColor Green

# 3. Chuan bi moi truong Backend Python
Write-Host "`n[1/3] Dang chuan bi Backend FastAPI..." -ForegroundColor Green
$venvPython = "$ProjectRoot\backend\venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    Write-Host "Dang tao moi truong ao Python venv..." -ForegroundColor Yellow
    python -m venv "$ProjectRoot\backend\venv"
    & "$ProjectRoot\backend\venv\Scripts\pip.exe" install -r "$ProjectRoot\backend\requirements.txt"
}

# Khoi dong Backend trong cua so PowerShell rieng
Write-Host "[2/3] Khoi dong Backend FastAPI tren cong $backendPort..." -ForegroundColor Green
$backendCmd = "Set-Location '$ProjectRoot\backend'; & '$venvPython' -m uvicorn app.main:app --reload --port $backendPort"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $backendCmd

# 4. Khoi dong Frontend voi Proxy tro toi Backend port da chon
Write-Host "[3/3] Khoi dong Frontend Vite tren cong $frontendPort..." -ForegroundColor Green
if (-not (Test-Path "$ProjectRoot\node_modules")) {
    npm install
}

$frontendCmd = "`$env:VITE_API_PROXY_TARGET='http://127.0.0.1:$backendPort'; `$env:VITE_PORT='$frontendPort'; Set-Location '$ProjectRoot'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $frontendCmd

Write-Host "`n===================================================" -ForegroundColor Cyan
Write-Host "HE THONG DA KHOI DONG THANH CONG AN TOAN!" -ForegroundColor Green
Write-Host "Frontend: http://localhost:$frontendPort" -ForegroundColor White
Write-Host "Backend:  http://localhost:$backendPort/docs" -ForegroundColor White
Write-Host "Tranh xung dot: Hoan toan khong dung vao port 3000 va 5432/5434" -ForegroundColor Gray
Write-Host "===================================================" -ForegroundColor Cyan

Start-Sleep -Seconds 2
Start-Process "http://localhost:$frontendPort"
