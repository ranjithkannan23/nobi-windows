# NOBI TV Windows 10 & 11 Build Script
# Syncs the latest website build + API handlers into this folder and packages .exe installers

$ErrorActionPreference = "Stop"
$WebRoot = "R:\files\Projects\nobitv\StreamFlix---Copy"
$WinAppRoot = "R:\files\Projects\nobitv\winapp"

Write-Host "==> 1. Building website production bundle..." -ForegroundColor Cyan
Set-Location $WebRoot
npx vite build

Write-Host "==> 2. Syncing app-dist and assets..." -ForegroundColor Cyan
if (Test-Path "$WinAppRoot\app-dist") { Remove-Item "$WinAppRoot\app-dist" -Recurse -Force }
Copy-Item "$WebRoot\dist" "$WinAppRoot\app-dist" -Recurse -Force
New-Item -ItemType Directory -Path "$WinAppRoot\assets" -Force | Out-Null
Copy-Item "$WebRoot\public\favicon1.png" "$WinAppRoot\assets\icon.png" -Force
if (-not (Test-Path "$WinAppRoot\assets\nobitv-logo.ico")) {
  Copy-Item "$WebRoot\public\nobitv-logo.ico" "$WinAppRoot\assets\nobitv-logo.ico" -Force
}

Write-Host "==> 3. Bundling embedded API handlers (music + scraper/stream)..." -ForegroundColor Cyan
New-Item -ItemType Directory -Path "$WinAppRoot\electron" -Force | Out-Null
$entryContent = @"
export { handleMusicProxyRequest } from './src/server/musicProxyHandler.ts';
export { handleStreamScraperRequest } from './src/server/streamScraperHandler.ts';
"@
$tmpEntry = Join-Path $WebRoot ".winapp-api-entry.ts"
Set-Content -Path $tmpEntry -Value $entryContent -Encoding UTF8
try {
  npx esbuild $tmpEntry --bundle --platform=node --format=esm --target=node20 --outfile="$WinAppRoot\electron\api-handlers.mjs"
} finally {
  if (Test-Path $tmpEntry) { Remove-Item $tmpEntry -Force }
}

Write-Host "==> 4. Building Windows 10 & 11 executables (NSIS Installer + Portable)..." -ForegroundColor Cyan
Set-Location $WinAppRoot
if (-not (Test-Path "$WinAppRoot\node_modules\electron")) {
  npm install
}
npx electron-builder --win

Write-Host "==> Done! Output files are in $WinAppRoot\release" -ForegroundColor Green
Get-ChildItem "$WinAppRoot\release" -Filter "*.exe" | Select-Object Name, @{N="SizeMB";E={[math]::Round($_.Length/1MB,2)}}
