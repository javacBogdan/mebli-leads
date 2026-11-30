$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path $PSScriptRoot -Parent
$taskEnv = Join-Path $taskRoot '.env'
if (Test-Path -LiteralPath $taskEnv) {
    Write-Output '.env already exists; credentials were preserved.'
    return
}
$taskDBSecret = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24)).ToLower()
$taskOwnerSecret = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(16)).ToLower()
$taskContent = Get-Content -Raw -LiteralPath (Join-Path $taskRoot '.env.example')
$taskContent = $taskContent.Replace('DB_PASSWORD=', "DB_PASSWORD=$taskDBSecret").Replace('OWNER_PASSWORD=', "OWNER_PASSWORD=$taskOwnerSecret")
[IO.File]::WriteAllText($taskEnv, $taskContent, [Text.UTF8Encoding]::new($false))
Write-Output 'Created .env with random local credentials. Read OWNER_EMAIL and OWNER_PASSWORD in .env to sign in.'
