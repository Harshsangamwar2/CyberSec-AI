$ErrorActionPreference = "Stop"

# CyberSec-RAG: local-only backend launcher for the Vercel frontend.
# Keep this PowerShell window open while using the website.

$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $RepoRoot "backend"
$VenvDir = Join-Path $BackendDir ".venv"
$VenvPython = Join-Path $VenvDir "Scripts\python.exe"

Write-Host "=== CyberSec-RAG local backend ===" -ForegroundColor Cyan

# Confirm Python is available.
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    throw "Python was not found. Install Python 3.12+ and enable 'Add Python to PATH', then run this script again."
}

# Create an isolated environment so this project does not modify global Python packages.
if (-not (Test-Path $VenvPython)) {
    Write-Host "Creating Python virtual environment..."
    python -m venv $VenvDir
}

Write-Host "Installing/checking backend dependencies..."
& $VenvPython -m pip install --disable-pip-version-check -r (Join-Path $BackendDir "requirements.txt")
if ($LASTEXITCODE -ne 0) { throw "Python dependency installation failed." }

# Only the Vercel site and local development origins can call this local API.
$env:ALLOWED_ORIGINS = "https://cybersec-rag-harshsangamwar.vercel.app,https://cybersec-rag-git-main-harshsangamwar.vercel.app,http://localhost:5173,http://127.0.0.1:5173"
$env:OLLAMA_BASE_URL = "http://127.0.0.1:11434"
$env:OLLAMA_MODEL = "qwen2.5:3b"
$env:API_PREFIX = "/api"

# Check Ollama. If the desktop app/service is not running, try starting its server.
try {
    $ollama = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 3
} catch {
    Write-Host "Ollama is not responding; attempting to start ollama serve..."
    if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) {
        throw "Ollama command was not found. Install/start Ollama, then rerun this script."
    }
    Start-Process -FilePath "ollama" -ArgumentList "serve" -WindowStyle Hidden
    $ollama = $null
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Seconds 1
        try {
            $ollama = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 2
            break
        } catch {}
    }
    if ($null -eq $ollama) { throw "Ollama did not start on 127.0.0.1:11434." }
}

$models = @($ollama.models | ForEach-Object { $_.name })
if ($models.Count -eq 0) {
    throw "Ollama is running but has no models installed. Run: ollama pull qwen2.5:3b"
}
Write-Host ("Ollama ready. Installed models: " + ($models -join ", ")) -ForegroundColor Green

Set-Location $BackendDir
Write-Host ""
Write-Host "Starting FastAPI at http://127.0.0.1:8000" -ForegroundColor Green
Write-Host "Health check: http://127.0.0.1:8000/api/health"
Write-Host "Open the Vercel website in this same PC. Keep this window open."
Write-Host "Press Ctrl+C to stop the local backend."
& $VenvPython -m uvicorn app.main:app --host 127.0.0.1 --port 8000
