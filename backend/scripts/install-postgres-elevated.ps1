# ==============================================================================
# PREFIX4MOCK PHASE 23: ELEVATED POSTGRESQL INSTALLER & TEST DB SETUP
# ==============================================================================
# Run this script in an Elevated PowerShell prompt ("Run as Administrator"):
#   powershell -ExecutionPolicy Bypass -File backend\scripts\install-postgres-elevated.ps1
# ==============================================================================

$ErrorActionPreference = "Continue"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$envFile = Join-Path $scriptDir "..\.env.phase21.test"

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host "Prefix4Mock Phase 23: Elevated PostgreSQL 16 Setup Runner" -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Cyan

# 1. Check Administrator Elevation
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "[ERROR] This script MUST be run in an elevated PowerShell prompt ('Run as Administrator')." -ForegroundColor Red
    Write-Host "Please right-click PowerShell, select 'Run as Administrator', and run:" -ForegroundColor Yellow
    Write-Host "powershell -ExecutionPolicy Bypass -File backend\scripts\install-postgres-elevated.ps1" -ForegroundColor Yellow
    exit 1
}

# 2. Read LOCAL_PG_PASS from git-ignored backend/.env.phase21.test
if (-not (Test-Path $envFile)) {
    Write-Host "[ERROR] Test environment configuration not found at: $envFile" -ForegroundColor Red
    exit 1
}

$pass = ""
Get-Content $envFile | ForEach-Object {
    if ($_ -match "^LOCAL_PG_PASS=(.+)$") {
        $pass = $matches[1].Trim().Trim('"').Trim("'")
    }
}

if (-not $pass) {
    Write-Host "[ERROR] LOCAL_PG_PASS could not be resolved from $envFile" -ForegroundColor Red
    exit 1
}

Write-Host "[1/4] Found pre-generated test credentials in backend\.env.phase21.test (Password masked)." -ForegroundColor Green

# 3. Execute Chocolatey Installation
Write-Host "[2/4] Installing PostgreSQL 16 via Chocolatey..." -ForegroundColor Cyan
choco install postgresql16 --params "/Password:$pass" -y --no-progress

# 4. Verify Service
Write-Host "[3/4] Verifying Windows Service status..." -ForegroundColor Cyan
Start-Sleep -Seconds 3
$pgServices = Get-Service -Name "*postgres*" -ErrorAction SilentlyContinue
if ($pgServices) {
    $pgServices | Format-Table Name, DisplayName, Status -AutoSize
} else {
    Write-Host "[WARNING] No PostgreSQL Windows service detected yet." -ForegroundColor Yellow
}

# 5. Create Dedicated Test Database
Write-Host "[4/4] Creating dedicated disposable test database 'prefix4mock_phase21_test'..." -ForegroundColor Cyan
$psqlPath = "C:\Program Files\PostgreSQL\16\bin\psql.exe"

if (Test-Path $psqlPath) {
    $env:PGPASSWORD = $pass
    & $psqlPath -U postgres -h 127.0.0.1 -p 5432 -c "CREATE DATABASE prefix4mock_phase21_test;"
    & $psqlPath -U postgres -h 127.0.0.1 -p 5432 -d prefix4mock_phase21_test -c "SELECT version(), current_database(), current_user;"
    $env:PGPASSWORD = $null
    Write-Host "==================================================================" -ForegroundColor Green
    Write-Host "[SUCCESS] PostgreSQL 16 is installed and prefix4mock_phase21_test is ready!" -ForegroundColor Green
    Write-Host "==================================================================" -ForegroundColor Green
} else {
    Write-Host "[INFO] psql.exe not found at standard path. System PATH may require restarting PowerShell." -ForegroundColor Yellow
}
