# Copyright (c) 2026 justttapo (apolololo). All rights reserved. See LICENSE.
$ErrorActionPreference = "Stop"
$file = "clean-share.js"
$expectedVersion = "1.0.0"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$sourceFile = Join-Path (Split-Path -Parent $scriptDir) $file

if (-not (Get-Command spicetify -ErrorAction SilentlyContinue)) {
    Write-Error "Spicetify was not found. Install it first: https://spicetify.app"
    exit 1
}
if (-not (Test-Path -LiteralPath $sourceFile)) {
    throw "Could not find $file next to the tools folder. Extract the complete Clean Share archive first."
}

$code = [IO.File]::ReadAllText($sourceFile)
if ($code -notmatch "(?m)^// VERSION: $([regex]::Escape($expectedVersion))\s*$") {
    throw "The local extension is not version $expectedVersion. Nothing was installed."
}

$folder = Join-Path ((& spicetify path userdata).Trim()) "Extensions"
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$target = Join-Path $folder $file
if (Test-Path -LiteralPath $target) {
    $backup = "$target.before-spotify-link-cleaner-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
    Copy-Item -LiteralPath $target -Destination $backup
}
Copy-Item -LiteralPath $sourceFile -Destination $target -Force
& spicetify config extensions $file
if ($LASTEXITCODE -ne 0) { throw "Could not add the extension to Spicetify configuration." }

& spicetify apply
if ($LASTEXITCODE -ne 0) {
    & spicetify backup apply
    if ($LASTEXITCODE -ne 0) { throw "Spicetify could not apply the extension." }
}
Write-Host "Spotify Link Cleaner $expectedVersion is installed. Restart Spotify if it was open." -ForegroundColor Green
