$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$scriptPath = Join-Path $PSScriptRoot "start-planner.ps1"
$taskName = "Planner Command Center"

$mongo = Get-Service -Name "MongoDB" -ErrorAction SilentlyContinue
if ($mongo) {
  try {
    Set-Service -Name "MongoDB" -StartupType Automatic
  } catch {
    Write-Warning "Could not change MongoDB startup type. Run this script as Administrator if MongoDB is not already automatic."
  }

  if ($mongo.Status -ne "Running") {
    try {
      Start-Service -Name "MongoDB"
    } catch {
      Write-Warning "Could not start MongoDB. Start the MongoDB service manually or run this script as Administrator."
    }
  }
}

Push-Location $projectRoot
npm run build
Pop-Location

$action = New-ScheduledTaskAction `
  -Execute "powershell.exe" `
  -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$scriptPath`""

$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -RestartCount 3 `
  -RestartInterval (New-TimeSpan -Minutes 1)

try {
  Register-ScheduledTask `
    -TaskName $taskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Description "Starts the local Next.js planner at login." `
    -Force | Out-Null

  Write-Host "Registered startup task: $taskName"
} catch {
  $startup = [Environment]::GetFolderPath("Startup")
  $cmdPath = Join-Path $startup "Planner Command Center.cmd"
  $cmd = "@echo off`r`nstart `"Planner Command Center`" powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$scriptPath`"`r`n"
  Set-Content -Path $cmdPath -Value $cmd -Encoding ASCII
  Write-Warning "Could not register a scheduled task, so a Startup folder launcher was created instead: $cmdPath"
}

Write-Host "Planner will start at http://localhost:3000 after login."
