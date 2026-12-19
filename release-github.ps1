# One-Click GitHub Push & Release Helper for NOBI TV Windows App
# Usage: .\release-github.ps1 -Version "1.0.1" -Notes "Bug fixes and UI improvements"
param(
  [string]$Version = "1.0.0",
  [string]$Notes = "NOBI TV Windows 10 & 11 update"
)

$ErrorActionPreference = "Stop"
$Git = "C:\Program Files\Git\cmd\git.exe"
$WinAppRoot = "R:\files\Projects\nobitv\winapp"
Set-Location $WinAppRoot

# Update package.json & version.json
$pkg = Get-Content "$WinAppRoot\package.json" -Raw | ConvertFrom-Json
$pkg.version = $Version
$pkg | ConvertTo-Json -Depth 10 | Set-Content "$WinAppRoot\package.json" -Encoding UTF8

$verMeta = @{
  version = $Version
  releaseDate = (Get-Date -Format "yyyy-MM-dd")
  notes = $Notes
  repo = "ranjithkannan23/nobitv-window"
  installerName = "NOBI-TV-Setup-$Version-Win10-11-x64.exe"
  portableZipName = "NOBI-TV-$Version-Portable-Win10-11-x64.zip"
  portableExeName = "NOBI-TV-$Version-Portable-Win10-11-x64.exe"
}
$verMeta | ConvertTo-Json -Depth 4 | Set-Content "$WinAppRoot\version.json" -Encoding UTF8

Write-Host "==> Building NSIS Installer & Portable ZIP for v$Version..." -ForegroundColor Cyan
npx electron-builder --win nsis zip

Write-Host "==> Creating release commit & tag v$Version..." -ForegroundColor Cyan
& $Git add -A
& $Git commit -m "release: v$Version - $Notes"
& $Git tag -a "v$Version" -m "NOBI TV Windows v$Version"
& $Git push origin main --tags

Write-Host "==> Pushed v$Version! Now upload the .exe and .zip from release\ to:" -ForegroundColor Green
Write-Host "    https://github.com/ranjithkannan23/nobitv-window/releases/new?tag=v$Version" -ForegroundColor Yellow
Get-ChildItem "$WinAppRoot\release" | Where-Object { $_.Extension -in ".exe", ".zip" } | Select-Object Name, @{N="SizeMB";E={[math]::Round($_.Length/1MB,2)}}
