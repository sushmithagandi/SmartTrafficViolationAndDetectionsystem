# Start the portable local MySQL instance (no Windows service / admin required).
$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$MysqlRoot = Join-Path $ProjectRoot 'tools\mysql'
$Mysqld = Join-Path $MysqlRoot 'server\bin\mysqld.exe'
$Mysqladmin = Join-Path $MysqlRoot 'server\bin\mysqladmin.exe'
$Defaults = Join-Path $MysqlRoot 'my.ini'
$Creds = Join-Path $MysqlRoot 'root-credentials.txt'

if (-not (Test-Path $Mysqld)) {
    Write-Error "Portable MySQL not found at $Mysqld. See README.md (Local MySQL setup)."
}

if (Get-NetTCPConnection -LocalPort 3306 -State Listen -ErrorAction SilentlyContinue) {
    Write-Host 'MySQL is already listening on 127.0.0.1:3306.'
    exit 0
}

$rootPassword = ''
if (Test-Path $Creds) {
    $line = Get-Content $Creds | Where-Object { $_ -match '^root_password=' } | Select-Object -First 1
    if ($line) { $rootPassword = $line.Substring('root_password='.Length) }
}

New-Item -ItemType Directory -Force -Path (Join-Path $MysqlRoot 'logs') | Out-Null
$proc = Start-Process -FilePath $Mysqld -ArgumentList "--defaults-file=$Defaults" `
    -WindowStyle Hidden -PassThru
Write-Host "Starting MySQL (PID $($proc.Id)) ..."

$env:MYSQL_PWD = $rootPassword
try {
    for ($i = 0; $i -lt 45; $i++) {
        Start-Sleep -Seconds 1
        & $Mysqladmin --defaults-file=$Defaults -u root ping 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) {
            Write-Host 'MySQL is ready on 127.0.0.1:3306.'
            exit 0
        }
    }
} finally {
    Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
}

Write-Error "MySQL did not start. Check $MysqlRoot\logs\mysql-error.log"
