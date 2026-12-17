$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "1/2 Running Backend & Execution Engine Acceptance Tests..."
python -m pytest tests/test_backend_and_engine.py -v
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "2/2 Running Frontend Tests & Production Build..."
Set-Location "$Root\frontend"
npm run test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run build
exit $LASTEXITCODE
