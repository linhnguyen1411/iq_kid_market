# IQ Kid Market - Interactive Local Deploy Script (PowerShell)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

# Tu dong chuyen ve thu muc goc cua project
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "=======================================================================" -ForegroundColor Cyan
Write-Host "          IQ KID MARKET - BO CONG CU DEPLOY & QUAN LY LOCAL (PS)" -ForegroundColor Yellow
Write-Host "=======================================================================" -ForegroundColor Cyan
Write-Host "Thu muc du an: $ProjectRoot" -ForegroundColor Gray
Write-Host ""
Write-Host "Vui long chon thao tac:" -ForegroundColor White
Write-Host " [1] Che do 1: Khoi dong Dev Server an toan (FastAPI port 8005 + Vite port 5175)" -ForegroundColor Green
Write-Host "     - Tu dong tranh xung dot port 3000, 8000 voi cac du an khac" -ForegroundColor Gray
Write-Host " [2] Che do 2: Build Production & Preview Local (port 5175)" -ForegroundColor Green
Write-Host "     - Build bundle toi uu va chay thu nghiem" -ForegroundColor Gray
Write-Host " [3] Che do 3: Docker Compose (Can Docker Desktop)" -ForegroundColor Yellow
Write-Host " [4] Kiem tra moi truong Local & Cac cong dang su dung" -ForegroundColor Yellow
Write-Host " [5] Thoat" -ForegroundColor White
Write-Host ""

$choice = Read-Host "Nhap so lua chon cua ban (1-5)"

switch ($choice) {
    "1" {
        & "$PSScriptRoot\dev-local.ps1"
    }
    "2" {
        & "$PSScriptRoot\build-and-preview-local.ps1"
    }
    "3" {
        Write-Host "`n>>> Dang khoi dong Docker Compose Stack..." -ForegroundColor Cyan
        if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
            Write-Host "[LOI] Chua cai dat Docker Desktop hoac chua bat Docker Daemon!" -ForegroundColor Red
            return
        }
        if (-not (Test-Path "backend\.env")) {
            if (Test-Path "backend\.env.example") {
                Write-Host "[!] Dang tao backend\.env tu backend\.env.example..." -ForegroundColor Yellow
                Copy-Item "backend\.env.example" "backend\.env"
            }
        }
        docker compose up -d --build
    }
    "4" {
        Write-Host "`n>>> KIEM TRA MOI TRUONG LOCAL & CAC CONG:" -ForegroundColor Yellow
        $node = Get-Command node -ErrorAction SilentlyContinue
        $docker = Get-Command docker -ErrorAction SilentlyContinue
        $python = Get-Command python -ErrorAction SilentlyContinue
        $psql = Get-Command psql -ErrorAction SilentlyContinue

        if ($node) { Write-Host "  [OK] Node.js:     $($node.Source)" -ForegroundColor Green } else { Write-Host "  [X]  Node.js:     Chua co" -ForegroundColor Red }
        if ($docker) { Write-Host "  [OK] Docker:      $($docker.Source)" -ForegroundColor Green } else { Write-Host "  [!]  Docker:      Khong co san trong PATH (Dung che do 1 & 2 Node.js)" -ForegroundColor Yellow }
        if ($python) { Write-Host "  [OK] Python:      $($python.Source)" -ForegroundColor Green } else { Write-Host "  [X]  Python:      Chua co" -ForegroundColor Red }
        if ($psql) { Write-Host "  [OK] PostgreSQL:  $($psql.Source)" -ForegroundColor Green } else { Write-Host "  [!]  PostgreSQL:  psql CLI chua trong PATH" -ForegroundColor Yellow }

        Write-Host "`n>>> TINH TRANG CAC CONG LOCAL:" -ForegroundColor Cyan
        $checkPorts = @(3000, 5173, 5175, 5432, 8000, 8005)
        foreach ($p in $checkPorts) {
            $conn = Get-NetTCPConnection -LocalPort $p -ErrorAction SilentlyContinue
            if ($conn) {
                Write-Host "  [DANG DUNG] Cong $p dang bi chiem boi tien trinh PID: $($conn[0].OwningProcess)" -ForegroundColor Red
            } else {
                Write-Host "  [TRONG - AN TOAN] Cong $p san sang su dung" -ForegroundColor Green
            }
        }
    }
    Default {
        Write-Host "Tam biet!" -ForegroundColor Yellow
    }
}