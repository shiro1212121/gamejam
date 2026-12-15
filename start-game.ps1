# One-click launcher for SouShenBang (search / fight / extract prototype).
# Logic: reuse an already-running game server; otherwise start one on port 5173.

param([switch]$NoBrowser, [switch]$Editor)

$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference   = 'SilentlyContinue'   # keep Invoke-WebRequest progress off the console

# ---------- config ----------
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$viteJs     = Join-Path $projectDir 'node_modules\vite\bin\vite.js'
$startPort  = 5173
$endPort    = 5180          # scan range, so leftover drifted instances are reused too
$marker     = 'btn-move'    # ASCII string unique to this game's index.html
$openPath   = if ($Editor) { 'editor/index.html' } else { '' }   # -Editor opens the config studio

# ---------- node discovery (portable: no machine-specific user path) ----------
function Find-NodeExe {
    # 1) normal install: node is on PATH
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source -and (Test-Path $cmd.Source)) { return $cmd.Source }

    # 2) WorkBuddy-managed Node under the *current* user's profile
    $wbRoot = Join-Path $env:USERPROFILE '.workbuddy\binaries\node\versions'
    $currentFile = Join-Path $wbRoot 'current'
    if (Test-Path $currentFile) {
        $currentVer = (Get-Content $currentFile -Raw -ErrorAction SilentlyContinue).Trim()
        if ($currentVer) {
            $preferred = Join-Path $wbRoot "$currentVer\node.exe"
            if (Test-Path $preferred) { return $preferred }
        }
    }

    # 3) other common install locations (any version, newest path first)
    $roots = @(
        $wbRoot,
        (Join-Path $env:USERPROFILE 'AppData\Local\Programs\nodejs'),
        'C:\Program Files\nodejs',
        'C:\Program Files (x86)\nodejs'
    )
    foreach ($root in $roots) {
        if (-not $root -or -not (Test-Path $root)) { continue }
        $exes = @(Get-ChildItem -LiteralPath $root -Filter node.exe -File -Recurse -ErrorAction SilentlyContinue)
        if ($exes.Count -gt 0) {
            $best = $exes | Sort-Object -Property FullName -Descending | Select-Object -First 1
            return $best.FullName
        }
    }
    return $null
}

$nodeExe = Find-NodeExe

# ---------- helpers ----------
function Remove-DuplicateEnvCase {
    # Start-Process copies env vars into a case-insensitive dictionary.
    # Both HTTPS_PROXY and https_proxy present => "Item has already been added".
    # Keep the uppercase variant (usually the canonical one), drop lowercase twins.
    $vars = [Environment]::GetEnvironmentVariables()
    foreach ($key in @($vars.Keys)) {
        if ($key -cne $key.ToLowerInvariant()) { continue }
        $upper = $key.ToUpperInvariant()
        if ($vars.ContainsKey($upper)) {
            if ([string]::IsNullOrEmpty([string]$vars[$upper])) {
                [Environment]::SetEnvironmentVariable($upper, [string]$vars[$key])
            }
            [Environment]::SetEnvironmentVariable($key, $null)
        }
    }
}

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
    $url = "http://127.0.0.1:$runningPort/$openPath"
    Write-Host "[OK] Game server already running at http://127.0.0.1:$runningPort/"
    Write-Host "[OK] Reusing it (no new server started). Opening $url"
    Open-Browser $url
    exit 0
}

# ---------- 2) no server: verify dependencies ----------
if (-not $nodeExe) {
    Write-Host "[ERROR] Node executable not found." -ForegroundColor Red
    Write-Host "[HINT] Install Node.js, or keep WorkBuddy's bundled Node under:" -ForegroundColor Yellow
    Write-Host "       $env:USERPROFILE\.workbuddy\binaries\node\versions\" -ForegroundColor Yellow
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

Remove-DuplicateEnvCase

try {
    $proc = Start-Process -FilePath $nodeExe `
        -ArgumentList @("`"$viteJs`"", '--host', '127.0.0.1', '--port', "$startPort", '--strictPort') `
        -WorkingDirectory $projectDir `
        -WindowStyle Hidden `
        -RedirectStandardOutput $log `
        -RedirectStandardError $logErr `
        -PassThru -ErrorAction Stop
} catch {
    Write-Host "[ERROR] Failed to start Node process: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# ---------- 4) wait until it actually serves ----------
$ready = $false
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 500
    if (Test-GameServer -Port $startPort) { $ready = $true; break }
    if ($proc.HasExited) { break }
}

if ($ready) {
    $url = "http://127.0.0.1:$startPort/$openPath"
    Write-Host "[OK] Server ready at http://127.0.0.1:$startPort/ (pid $($proc.Id))"
    Write-Host "[OK] Opening $url"
    Open-Browser $url
    exit 0
} else {
    Write-Host "[ERROR] Server failed to become ready." -ForegroundColor Red
    Write-Host "[LOG] $log / $logErr" -ForegroundColor Yellow
    if (Test-Path $logErr) { Get-Content $logErr -Tail 20 }
    exit 1
}
