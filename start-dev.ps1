# ApnaDemand Development Environment Startup Script
# This script starts all development servers in separate PowerShell windows

Write-Host "🚀 Starting ApnaDemand Event Booking Platform Development Environment..." -ForegroundColor Green
Write-Host ""

# Get the project root directory
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

# Check if Docker is running
Write-Host "Checking Docker services..." -ForegroundColor Yellow
try {
    $dockerRunning = docker ps 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✅ Docker is running" -ForegroundColor Green
        
        # Check if our containers are running
        $pgContainer = docker ps --filter "name=apnademand-postgres" --format "{{.Names}}"
        $redisContainer = docker ps --filter "name=apnademand-redis" --format "{{.Names}}"
        
        if (-not $pgContainer -or -not $redisContainer) {
            Write-Host "Starting Docker services..." -ForegroundColor Yellow
            docker-compose -f "$ProjectRoot\docker-compose.yml" up -d
            Start-Sleep -Seconds 5
            Write-Host "✅ Docker services started" -ForegroundColor Green
        } else {
            Write-Host "✅ Docker containers already running" -ForegroundColor Green
        }
    }
} catch {
    Write-Host "⚠️  Docker is not installed or not running" -ForegroundColor Red
    Write-Host "Please install Docker Desktop or use cloud services" -ForegroundColor Yellow
    Write-Host "See DOCKER_SETUP.md for instructions" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Starting development servers in separate windows..." -ForegroundColor Green
Write-Host ""

# Start Backend
Write-Host "1️⃣  Starting Backend API (Port 3000)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$ProjectRoot\backend'; npm run dev"
Start-Sleep -Seconds 2

# Start User Frontend
Write-Host "2️⃣  Starting User Frontend (Port 5173)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$ProjectRoot\fronted'; npm run dev"
Start-Sleep -Seconds 2

# Start Vendor Panel
Write-Host "3️⃣  Starting Vendor Panel (Port 5174)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$ProjectRoot\vendor'; npm run dev -- --port 5174"
Start-Sleep -Seconds 2

# Start Admin Panel
Write-Host "4️⃣  Starting Admin Panel (Port 5175)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$ProjectRoot\admin'; npm run dev -- --port 5175"

Write-Host ""
Write-Host "✅ All servers started!" -ForegroundColor Green
Write-Host ""
Write-Host "📝 Access your applications at:" -ForegroundColor Yellow
Write-Host "   Backend API:    http://localhost:3000" -ForegroundColor White
Write-Host "   User Frontend:  http://localhost:5173" -ForegroundColor White
Write-Host "   Vendor Panel:   http://localhost:5174" -ForegroundColor White
Write-Host "   Admin Panel:    http://localhost:5175" -ForegroundColor White
Write-Host ""
Write-Host "Press any key to exit this window..." -ForegroundColor Gray
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
