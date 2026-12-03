@echo off
chcp 65001 >nul
setlocal

echo ==================================================
echo   Авторизация GitHub для фонового автообновления
echo ==================================================
echo.
echo Сейчас откроется окно входа GitHub.
echo Нажми "Sign in with your browser" и подтверди вход в браузере.
echo После этого фоновое автообновление сможет само отправлять расписание.
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$git = (Get-Command git -ErrorAction SilentlyContinue).Source; " ^
  "if (-not $git) { $git = Get-ChildItem \"$env:LOCALAPPDATA\GitHubDesktop\app-*\resources\app\git\cmd\git.exe\" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName }; " ^
  "if (-not $git) { Write-Host 'Ошибка: git.exe не найден.' -ForegroundColor Red; exit 1 }; " ^
  "$repo = Split-Path -Parent '%~dp0.'; " ^
  "& $git -C $repo push origin main; " ^
  "exit $LASTEXITCODE"

echo.
if %errorlevel% equ 0 (
    echo [OK] Готово! Изменения отправлены на GitHub, авторизация сохранена.
    echo Сайт автоматически соберется за 1-2 минуты: https://howless1112.github.io/schedule/
) else (
    echo [Ошибка] Не удалось завершить push. Проверь вход в аккаунт GitHub и попробуй снова.
)
echo.
pause
