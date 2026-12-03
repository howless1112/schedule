[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = "Continue"

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "  Авторизация GitHub для фонового автообновления" -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host 'Сейчас откроется окно входа GitHub.'
Write-Host 'Нажми "Sign in with your browser" и подтверди вход в браузере.'
Write-Host ""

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
    Write-Host "Ошибка: git.exe не найден." -ForegroundColor Red
    exit 1
}

$gitDir = Split-Path -Parent $GitExe
$env:PATH = "$gitDir;$env:PATH"
$env:GCM_INTERACTIVE = "always"
$env:GIT_TERMINAL_PROMPT = "1"

$RepoRoot = Split-Path -Parent $PSScriptRoot
& $GitExe -C $RepoRoot push origin main
$pushExit = $LASTEXITCODE

Write-Host ""
if ($pushExit -eq 0) {
    Write-Host "[OK] Готово! Изменения отправлены на GitHub, авторизация сохранена." -ForegroundColor Green
    Write-Host "Сайт автоматически соберется за 1-2 минуты: https://howless1112.github.io/schedule/" -ForegroundColor Green
} else {
    Write-Host "[Ошибка] Не удалось завершить push (код $pushExit). Проверь вход в GitHub и попробуй снова." -ForegroundColor Red
}
exit $pushExit
