# Start the Vite dev server in the background.
$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Frontend = Join-Path $ProjectRoot 'frontend'
$Logs = Join-Path $ProjectRoot 'tools\logs'

if (-not (Test-Path (Join-Path $Frontend 'node_modules'))) {
    Write-Host 'node_modules missing; running npm install ...'
    Push-Location $Frontend
    try { npm install } finally { Pop-Location }
}

if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) {
    Write-Host 'Frontend is already listening on 127.0.0.1:5173.'
    exit 0
}

New-Item -ItemType Directory -Force -Path $Logs | Out-Null
$proc = Start-Process -FilePath 'node.exe' `
    -ArgumentList 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5173' `
    -WorkingDirectory $Frontend `
    -RedirectStandardOutput (Join-Path $Logs 'frontend.out.log') `
    -RedirectStandardError (Join-Path $Logs 'frontend.err.log') `
    -WindowStyle Hidden -PassThru
$proc.Id | Out-File -Encoding ascii (Join-Path $Logs 'frontend.pid')
Write-Host "Starting Vite (PID $($proc.Id)) ..."

for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    try {
        $response = Invoke-WebRequest -Uri 'http://127.0.0.1:5173' -UseBasicParsing -TimeoutSec 3
        if ($response.StatusCode -eq 200) {
            Write-Host 'Frontend ready: http://127.0.0.1:5173'
            exit 0
        }
    } catch {}
}

Write-Error "Frontend did not become ready. Check $Logs\frontend.err.log"
