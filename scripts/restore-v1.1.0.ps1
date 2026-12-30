# Restaura la versión anterior v1.1.0 (UI Clásica) desde backups/v1.1.0-classic
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$bak = Join-Path $root 'backups\v1.1.0-classic'

if (-not (Test-Path $bak)) {
  Write-Error "No se encontró el backup en: $bak"
  exit 1
}

foreach ($d in @('src', 'electron', 'public', 'build')) {
  $srcDir = Join-Path $bak $d
  $dstDir = Join-Path $root $d
  if (Test-Path $srcDir) {
    if (Test-Path $dstDir) {
      Remove-Item -Path $dstDir -Recurse -Force
    }
    Copy-Item -Path $srcDir -Destination $dstDir -Recurse -Force
  }
}

foreach ($f in @('index.html', 'package.json', 'package-lock.json', 'vite.config.js')) {
  $srcFile = Join-Path $bak $f
  if (Test-Path $srcFile) {
    Copy-Item -Path $srcFile -Destination (Join-Path $root $f) -Force
  }
}

Write-Host "Versión v1.1.0 (UI Clásica) restaurada correctamente."
