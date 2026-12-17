$Root = Split-Path -Parent $PSScriptRoot
Write-Host "Starting CodeSight Backend (port 8000) and Frontend (port 5173)..."

$BackendJob = Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\backend'; `$env:PYTHONPATH='$Root\backend'; python -m uvicorn app.main:app --reload --port 8000" -PassThru
$FrontendJob = Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\frontend'; npm run dev" -PassThru

Write-Host "Backend PID: $($BackendJob.Id) | Frontend PID: $($FrontendJob.Id)"
Write-Host "Open http://localhost:5173 in your browser."
