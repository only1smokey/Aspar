$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

$mongo = Get-Service -Name "MongoDB" -ErrorAction SilentlyContinue
if ($mongo) {
  if ($mongo.StartType -ne "Automatic") {
    try {
      Set-Service -Name "MongoDB" -StartupType Automatic
    } catch {
      Write-Warning "Could not change MongoDB startup type."
    }
  }

  if ($mongo.Status -ne "Running") {
    try {
      Start-Service -Name "MongoDB"
    } catch {
      Write-Warning "Could not start MongoDB."
    }
  }
}

if (-not (Test-Path ".next")) {
  npm run build
}

npm run start
