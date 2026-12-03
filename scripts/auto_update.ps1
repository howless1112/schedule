$ErrorActionPreference = "Stop"
$env:GIT_TERMINAL_PROMPT = "0"
$env:GCM_INTERACTIVE = "never"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$LogPath = Join-Path $PSScriptRoot "auto_update.log"

function Write-Log {
    param([string]$Message)
    $stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Add-Content -Path $LogPath -Value "[$stamp] $Message" -Encoding UTF8
}

# Подрезаем лог до последних 200 строк
if (Test-Path $LogPath) {
    $lines = Get-Content -Path $LogPath -Encoding UTF8 -ErrorAction SilentlyContinue
    if ($lines -and $lines.Count -gt 200) {
        $lines | Select-Object -Last 200 | Set-Content -Path $LogPath -Encoding UTF8
    }
}

Write-Log "=== Start auto-update ==="

try {
    # Поиск git.exe (сначала PATH, затем GitHub Desktop)
    $GitExe = $null
    $gitCmd = Get-Command git -ErrorAction SilentlyContinue
    if ($gitCmd) {
        $GitExe = $gitCmd.Source
    } else {
        $GitExe = Get-ChildItem "$env:LOCALAPPDATA\GitHubDesktop\app-*\resources\app\git\cmd\git.exe" -ErrorAction SilentlyContinue |
            Sort-Object FullName -Descending |
            Select-Object -First 1 -ExpandProperty FullName
    }
    if (-not $GitExe) {
        throw "git.exe not found (install Git or GitHub Desktop)"
    }
    $env:PATH = "$(Split-Path -Parent $GitExe);$env:PATH"

    # Поиск uv.exe
    $UvExe = $null
    $uvCmd = Get-Command uv -ErrorAction SilentlyContinue
    if ($uvCmd) {
        $UvExe = $uvCmd.Source
    } elseif (Test-Path "$env:USERPROFILE\.local\bin\uv.exe") {
        $UvExe = "$env:USERPROFILE\.local\bin\uv.exe"
    }
    if (-not $UvExe) {
        throw "uv.exe not found"
    }

    Push-Location $RepoRoot
    try {
        # Синхронизируемся с удаленным репозиторием
        $pullOut = & $GitExe pull --rebase --autostash origin main 2>&1
        if ($LASTEXITCODE -ne 0) {
            Write-Log "git pull warning (exit $LASTEXITCODE): $($pullOut -join ' | ')"
        }

        # Запускаем парсер
        $parserOut = & $UvExe run --with-requirements requirements.txt python parser.py 2>&1
        $parserExit = $LASTEXITCODE
        foreach ($line in $parserOut) {
            Write-Log "[parser] $line"
        }
        if ($parserExit -ne 0) {
            throw "parser.py exited with code $parserExit"
        }

        # Проверяем, изменился ли public/schedule.json
        & $GitExe diff --quiet public/schedule.json
        $diffExit = $LASTEXITCODE
        $untracked = & $GitExe ls-files --others --exclude-standard public/schedule.json

        if ($diffExit -eq 0 -and -not $untracked) {
            Write-Log "No changes in public/schedule.json"
            exit 0
        }

        & $GitExe add public/schedule.json
        $commitMsg = "chore(schedule): auto-update BSU Law schedule $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
        $commitOut = & $GitExe commit -m $commitMsg 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "git commit failed: $($commitOut -join ' | ')"
        }

        $pushOut = & $GitExe push origin main 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "git push failed: $($pushOut -join ' | ')"
        }

        Write-Log "Committed and pushed updated schedule successfully"
    } finally {
        Pop-Location
    }
} catch {
    Write-Log "ERROR: $($_.Exception.Message)"
    exit 1
}
