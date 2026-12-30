# Syncs clean repository files into the active GitHub Desktop repo folder
# Automatically targets ./github-repo/Laser Kit Tools/ if it has a .git repo, otherwise ./github-repo/
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$baseDest = Join-Path $root 'github-repo'
$desktopRepo = Join-Path $baseDest 'Laser Kit Tools'

if (Test-Path (Join-Path $desktopRepo '.git')) {
  $dest = $desktopRepo
  # Clean any stale duplicate files left outside the GitHub Desktop subfolder
  Get-ChildItem -Path $baseDest -Force | Where-Object { $_.Name -ne 'Laser Kit Tools' -and $_.Name -ne '.git' } | Remove-Item -Recurse -Force
} else {
  $dest = $baseDest
}

if (Test-Path $dest) {
  # Preserve .git and .gitattributes managed by GitHub Desktop
  Get-ChildItem -Path $dest -Force | Where-Object { $_.Name -ne '.git' -and $_.Name -ne '.gitattributes' } | Remove-Item -Recurse -Force
} else {
  New-Item -ItemType Directory -Path $dest -Force | Out-Null
}

# Copy clean source directories
$dirs = @('src', 'electron', 'public', 'build', 'scripts', '.github')
foreach ($d in $dirs) {
  $srcDir = Join-Path $root $d
  if (Test-Path $srcDir) {
    Copy-Item -Path $srcDir -Destination (Join-Path $dest $d) -Recurse -Force
  }
}

# Copy clean root config & documentation files
$files = @('index.html', 'package.json', 'package-lock.json', 'vite.config.js', 'README.md', 'LICENSE', '.gitignore')
foreach ($f in $files) {
  $srcFile = Join-Path $root $f
  if (Test-Path $srcFile) {
    Copy-Item -Path $srcFile -Destination (Join-Path $dest $f) -Force
  }
}

Write-Host "GitHub repository synced cleanly at: $dest"
