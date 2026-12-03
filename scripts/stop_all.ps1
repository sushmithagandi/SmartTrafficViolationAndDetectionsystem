# Stop the Vite dev server, FastAPI and portable MySQL gracefully.
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Logs = Join-Path $ProjectRoot 'tools\logs'
$MysqlRoot = Join-Path $ProjectRoot 'tools\mysql'
$Mysqladmin = Join-Path $MysqlRoot 'server\bin\mysqladmin.exe'
$Defaults = Join-Path $MysqlRoot 'my.ini'
$Creds = Join-Path $MysqlRoot 'root-credentials.txt'

function Stop-FromPidFile([string]$PidFile, [string]$Name) {
    if (-not (Test-Path $PidFile)) { return }
    $pidValue = (Get-Content $PidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
    if ($pidValue -and ($pidValue -match '^\d+$')) {
        $process = Get-Process -Id ([int]$pidValue) -ErrorAction SilentlyContinue
        if ($process) {
            # /T also stops child processes (venv python launcher -> real interpreter).
            & taskkill.exe /PID ([int]$pidValue) /T /F 2>$null | Out-Null
            Write-Host "Stopped $Name (PID $pidValue and children)."
        }
    }
    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
}

Stop-FromPidFile (Join-Path $Logs 'frontend.pid') 'frontend'
Stop-FromPidFile (Join-Path $Logs 'api.pid') 'backend'

if (Get-NetTCPConnection -LocalPort 3306 -State Listen -ErrorAction SilentlyContinue) {
    $rootPassword = ''
    if (Test-Path $Creds) {
        $line = Get-Content $Creds | Where-Object { $_ -match '^root_password=' } | Select-Object -First 1
        if ($line) { $rootPassword = $line.Substring('root_password='.Length) }
    }
    $env:MYSQL_PWD = $rootPassword
    try {
        & $Mysqladmin --defaults-file=$Defaults -u root shutdown 2>$null
        Write-Host 'Stopped MySQL.'
    } finally {
        Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
    }
}

Write-Host 'All SmartTraffic development services are stopped.'
