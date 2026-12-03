# Start FastAPI in the background and wait until /api/health responds.
$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $ProjectRoot 'backend'
$Python = Join-Path $Backend '.venv\Scripts\python.exe'
$Logs = Join-Path $ProjectRoot 'tools\logs'

if (-not (Test-Path $Python)) {
    Write-Error "Python virtual environment missing. Run: cd backend; uv venv .venv --python 3.11; uv pip install -r requirements.txt"
}

if (Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue) {
    Write-Host 'Backend is already listening on 127.0.0.1:8000.'
    exit 0
}

New-Item -ItemType Directory -Force -Path $Logs | Out-Null
$proc = Start-Process -FilePath $Python `
    -ArgumentList '-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000' `
    -WorkingDirectory $Backend `
    -RedirectStandardOutput (Join-Path $Logs 'api.out.log') `
    -RedirectStandardError (Join-Path $Logs 'api.err.log') `
    -WindowStyle Hidden -PassThru
$proc.Id | Out-File -Encoding ascii (Join-Path $Logs 'api.pid')
Write-Host "Starting FastAPI (PID $($proc.Id)) ..."

for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    try {
        $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/health' -TimeoutSec 3
        if ($health.status) {
            Write-Host "Backend ready: status=$($health.status), database=$($health.database)."
            Write-Host 'API docs: http://127.0.0.1:8000/docs'
            exit 0
        }
    } catch {}
}

Write-Error "Backend did not become ready. Check $Logs\api.err.log"
