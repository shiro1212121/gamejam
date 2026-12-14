# One-click launcher for SouShenBang (search / fight / extract prototype).
# Logic: reuse an already-running game server; otherwise start one on port 5173.

param([switch]$NoBrowser)

$ErrorActionPreference = 'SilentlyContinue'

# ---------- config ----------
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$viteJs     = Join-Path $projectDir 'node_modules\vite\bin\vite.js'
$startPort  = 5173
$endPort    = 5180          # scan range, so leftover drifted instances are reused too
$marker     = 'btn-move'    # ASCII string unique to this game's index.html

# node: prefer the bundled user-level Node, fall back to PATH
$nodeExe = 'C:\Users\huyw\.workbuddy\binaries\node\versions\22.23.4-6\node.exe'
if (-not (Test-Path $nodeExe)) {
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($cmd) { $nodeExe = $cmd.Source }
}

# ---------- helpers ----------
function Test-GameServer {
    param([int]$Port)
    try {
        $resp = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/" `
                    -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
        if ($resp.StatusCode -eq 200 -and $resp.Content -like "*$marker*") {
            return $true
        }
    } catch {}
    return $false
}

function Open-Browser {
    param([string]$Url)
    if (-not $NoBrowser) { Start-Process $Url }
}

# ---------- 1) is the game already running? ----------
$runningPort = $null
for ($p = $startPort; $p -le $endPort; $p++) {
    if (Test-GameServer -Port $p) { $runningPort = $p; break }
}

if ($runningPort) {
    $url = "http://127.0.0.1:$runningPort/"
    Write-Host "[OK] Game server already running at $url"
    Write-Host "[OK] Reusing it (no new server started)."
    Open-Browser $url
    exit 0
}

# ---------- 2) no server: verify dependencies ----------
if (-not (Test-Path $nodeExe)) {
    Write-Host "[ERROR] Node executable not found: $nodeExe" -ForegroundColor Red
    exit 1
}
if (-not (Test-Path $viteJs)) {
    Write-Host "[ERROR] Vite entry not found: $viteJs" -ForegroundColor Red
    Write-Host "[HINT] Run 'npm install' in the project folder first." -ForegroundColor Yellow
    exit 1
}

# ---------- 3) start dev server, locked to 5173 ----------
Write-Host "[INFO] No running game server detected. Starting one on port $startPort ..."
$log    = Join-Path $env:TEMP 'gamejam-vite.log'
$logErr = Join-Path $env:TEMP 'gamejam-vite.err'

$proc = Start-Process -FilePath $nodeExe `
    -ArgumentList @("`"$viteJs`"", '--host', '127.0.0.1', '--port', "$startPort", '--strictPort') `
    -WorkingDirectory $projectDir `
    -WindowStyle Hidden `
    -RedirectStandardOutput $log `
    -RedirectStandardError $logErr `
    -PassThru

# ---------- 4) wait until it actually serves ----------
$ready = $false
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 500
    if (Test-GameServer -Port $startPort) { $ready = $true; break }
    if ($proc.HasExited) { break }
}

if ($ready) {
    $url = "http://127.0.0.1:$startPort/"
    Write-Host "[OK] Server ready at $url (pid $($proc.Id))"
    Open-Browser $url
    exit 0
} else {
    Write-Host "[ERROR] Server failed to become ready." -ForegroundColor Red
    Write-Host "[LOG] $log / $logErr" -ForegroundColor Yellow
    if (Test-Path $logErr) { Get-Content $logErr -Tail 20 }
    exit 1
}
