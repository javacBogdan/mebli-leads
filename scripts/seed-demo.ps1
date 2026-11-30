param([switch]$ConfigureWorkshop)
$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path $PSScriptRoot -Parent
foreach ($taskLine in (Get-Content -LiteralPath (Join-Path $taskRoot '.env'))) {
    if ($taskLine -match '^([A-Z_]+)=(.*)$') { [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process') }
}
$env:DATABASE_URL = 'postgres://mebli:' + [Uri]::EscapeDataString($env:DB_PASSWORD) + '@127.0.0.1:55432/mebli?sslmode=disable'
$taskFiles = Join-Path $env:LOCALAPPDATA 'MebliLeads/files'
$taskFlags = @('-assets', (Join-Path $taskRoot 'frontend/public/images'), '-data', $taskFiles)
if ($ConfigureWorkshop) { $taskFlags += '-brand' }
Push-Location (Join-Path $taskRoot 'backend')
try {
    & go run ./cmd/seed-demo @taskFlags
    if ($LASTEXITCODE -ne 0) { throw 'Demo seed failed.' }
} finally { Pop-Location }
