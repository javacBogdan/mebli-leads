param([ValidateSet('start','stop')][string]$Action = 'start')
$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path $PSScriptRoot -Parent
$taskRuntime = Join-Path $env:LOCALAPPDATA 'MebliLeads'
$taskNative = Join-Path $taskRuntime 'pgsql'
$taskCluster = Join-Path $taskRuntime 'postgres'
$taskStateFile = Join-Path $taskRoot '.data/dev.json'
$taskAPI = Join-Path $taskRoot '.data/api.exe'
$taskVite = Join-Path $taskRoot 'frontend/node_modules/vite/bin/vite.js'

if ($Action -eq 'stop') {
    if (Test-Path -LiteralPath $taskStateFile) {
        $taskState = Get-Content -Raw -LiteralPath $taskStateFile | ConvertFrom-Json
        foreach ($taskProcessID in @($taskState.api, $taskState.frontend)) {
            $taskProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $taskProcessID" -ErrorAction SilentlyContinue
            if ($taskProcess -and (($taskProcess.ExecutablePath -eq $taskAPI) -or ($taskProcess.CommandLine -like "*$taskVite*"))) {
                Stop-Process -Id $taskProcessID
            }
        }
        Remove-Item -LiteralPath $taskStateFile
    }
    if (Test-Path -LiteralPath (Join-Path $taskNative 'bin/pg_ctl.exe')) {
        & (Join-Path $taskNative 'bin/pg_ctl.exe') -D $taskCluster stop -m fast
    }
    Write-Output 'Stopped the local Mebli processes. Data was preserved.'
    exit 0
}

Get-Command go,node,npm.cmd -ErrorAction Stop | Out-Null
& (Join-Path $PSScriptRoot 'setup.ps1')
foreach ($taskLine in (Get-Content -LiteralPath (Join-Path $taskRoot '.env'))) {
    if ($taskLine -match '^([A-Z_]+)=(.*)$') { [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process') }
}
if (-not $env:DB_PASSWORD -or $env:OWNER_PASSWORD.Length -lt 12) { throw 'Set DB_PASSWORD and a 12+ character OWNER_PASSWORD in .env.' }
New-Item -ItemType Directory -Force -Path (Join-Path $taskRoot '.data'),$taskRuntime | Out-Null
if (-not (Test-Path -LiteralPath (Join-Path $taskNative 'bin/initdb.exe'))) {
    & npm.cmd install --prefix (Join-Path $taskRoot '.data/tools') --no-audit --no-fund --ignore-scripts '@embedded-postgres/windows-x64@17.10.0-beta.17'
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL download failed.' }
    Copy-Item -LiteralPath (Join-Path $taskRoot '.data/tools/node_modules/@embedded-postgres/windows-x64/native') -Destination $taskNative -Recurse
}
if (-not (Test-Path -LiteralPath (Join-Path $taskCluster 'PG_VERSION'))) {
    $taskSecret = Join-Path $taskRuntime 'pg-password'
    try {
        [IO.File]::WriteAllText($taskSecret, $env:DB_PASSWORD)
        & (Join-Path $taskNative 'bin/initdb.exe') -D $taskCluster -U mebli --auth=scram-sha-256 --encoding=UTF8 --locale=C --pwfile=$taskSecret
        if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL initialization failed.' }
    } finally { Remove-Item -LiteralPath $taskSecret -ErrorAction SilentlyContinue }
}
& (Join-Path $taskNative 'bin/pg_ctl.exe') -D $taskCluster status *> $null
if ($LASTEXITCODE -ne 0) {
    & (Join-Path $taskNative 'bin/pg_ctl.exe') -D $taskCluster -l (Join-Path $taskRuntime 'postgres.log') -o '-h 127.0.0.1 -p 55432' start
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL startup failed; inspect the log in LOCALAPPDATA/MebliLeads.' }
}
$env:DATABASE_URL = 'postgres://mebli:' + [Uri]::EscapeDataString($env:DB_PASSWORD) + '@127.0.0.1:55432/postgres?sslmode=disable'
Push-Location (Join-Path $taskRoot 'backend')
try {
    & go run ./cmd/devdb -name mebli
    if ($LASTEXITCODE -ne 0) { throw 'Database creation failed.' }
    $env:DATABASE_URL = $env:DATABASE_URL.Replace('/postgres?', '/mebli?')
    & go build -o $taskAPI ./cmd/api
    if ($LASTEXITCODE -ne 0) { throw 'Go build failed.' }
} finally { Pop-Location }
Push-Location (Join-Path $taskRoot 'frontend')
try {
    if (-not (Test-Path -LiteralPath 'node_modules')) { & npm.cmd ci; if ($LASTEXITCODE -ne 0) { throw 'Frontend install failed.' } }
} finally { Pop-Location }
$env:HTTP_ADDR = '127.0.0.1:8080'
$env:DATA_DIR = Join-Path $taskRuntime 'files'
$env:APP_ORIGIN = 'http://127.0.0.1:5173'
$env:COOKIE_SECURE = 'false'
if (-not $env:CHROME_PATH) {
    foreach ($taskBrowser in @('C:\Program Files\Google\Chrome\Application\chrome.exe', 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')) {
        if (Test-Path -LiteralPath $taskBrowser) { $env:CHROME_PATH = $taskBrowser; break }
    }
}
foreach ($taskPort in @(8080,5173)) {
    if (Get-NetTCPConnection -State Listen -LocalPort $taskPort -ErrorAction SilentlyContinue) { throw "Port $taskPort is occupied. Stop the existing local Mebli server before running this script." }
}
$taskAPIProcess = Start-Process -FilePath $taskAPI -WorkingDirectory (Join-Path $taskRoot 'backend') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $taskRoot '.data/api.stdout.log') -RedirectStandardError (Join-Path $taskRoot '.data/api.stderr.log')
$taskNode = (Get-Command node).Source
$taskQuotedVite = '"' + $taskVite + '"'
$taskFrontendProcess = Start-Process -FilePath $taskNode -ArgumentList @($taskQuotedVite,'--host','127.0.0.1','--port','5173','--strictPort') -WorkingDirectory (Join-Path $taskRoot 'frontend') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $taskRoot '.data/frontend.stdout.log') -RedirectStandardError (Join-Path $taskRoot '.data/frontend.stderr.log')
@{ api=$taskAPIProcess.Id; frontend=$taskFrontendProcess.Id } | ConvertTo-Json | Set-Content -LiteralPath $taskStateFile
Write-Output 'Mebli is starting at http://127.0.0.1:5173/ . Credentials: OWNER_EMAIL and OWNER_PASSWORD in .env. Logs: .data/ .'
