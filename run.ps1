# ReviewLens for Windows PowerShell:  .\run.ps1   (or  .\run.ps1 quick | dev)
param([string]$Mode = "start")
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (-not (Test-Path .venv)) { python -m venv .venv }
. .\.venv\Scripts\Activate.ps1
if (-not (Test-Path .venv\.installed)) {
  python -m pip install -q --upgrade pip
  pip install -q -r requirements.txt
  pip install -q -e .
  New-Item .venv\.installed -ItemType File | Out-Null
}
python -m reviewlens download | Out-Null
if (-not (Test-Path models\manifest.json)) {
  if ($Mode -eq "quick") { python -m reviewlens train --sample 10000 --skip-deep } else { python -m reviewlens train }
}
if (-not (Test-Path frontend\node_modules)) { Push-Location frontend; npm install --no-fund --no-audit; Pop-Location }
if ($Mode -eq "dev") {
  Start-Process -NoNewWindow python -ArgumentList "-m","reviewlens","serve","--reload"
  Push-Location frontend; npm run dev; Pop-Location
} else {
  Push-Location frontend; npm run build | Out-Null; Pop-Location
  Write-Host "ReviewLens is running on http://localhost:8000"
  python -m reviewlens serve
}
