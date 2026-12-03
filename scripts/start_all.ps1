# Start MySQL, FastAPI and the Vite frontend.
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'start_mysql.ps1')
& (Join-Path $PSScriptRoot 'start_backend.ps1')
& (Join-Path $PSScriptRoot 'start_frontend.ps1')

Write-Host ''
Write-Host 'SmartTraffic is running:' -ForegroundColor Cyan
Write-Host '  Dashboard : http://127.0.0.1:5173'
Write-Host '  API docs  : http://127.0.0.1:8000/docs'
Write-Host '  Health    : http://127.0.0.1:8000/api/health'
Write-Host ''
Write-Host 'Local dev login is in tools\dev-admin-credentials.txt (if created).'
