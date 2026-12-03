# Print service and health status.
$ErrorActionPreference = 'SilentlyContinue'
Write-Host 'Ports:' -ForegroundColor Cyan
foreach ($port in 3306, 8000, 5173) {
    $conn = Get-NetTCPConnection -LocalPort $port -State Listen
    if ($conn) {
        Write-Host ("  {0}: listening (PID {1})" -f $port, $conn[0].OwningProcess)
    } else {
        Write-Host ("  {0}: not running" -f $port)
    }
}

Write-Host ''
Write-Host 'Backend health:' -ForegroundColor Cyan
try {
    Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/health' -TimeoutSec 3 | ConvertTo-Json
} catch {
    Write-Host '  API is not reachable.'
}
