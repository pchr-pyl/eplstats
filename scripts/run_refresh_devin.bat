@echo off
rem Scheduled launcher: starts Devin CLI non-interactively to run scripts/REFRESH_RUNBOOK.md
rem UNTESTED - run it once by hand and read tmp\devin-refresh.log before scheduling.
rem Verify the flag name with:  devin --help   (docs: --permission-mode, e.g. "dangerous" = auto-approve)
setlocal
set "REPO=C:\Users\DELL\Desktop\EPL"
set "DEVIN_FLAGS=--permission-mode dangerous"
cd /d "%REPO%" || exit /b 1
if not exist tmp mkdir tmp
set "LOG=tmp\devin-refresh.log"
set "LOCK=tmp\devin-refresh.lock"

rem Skip if a run started in the last 3 hours is probably still going.
powershell -NoProfile -Command "if ((Test-Path '%LOCK%') -and ((Get-Date) - (Get-Item '%LOCK%').LastWriteTime).TotalHours -lt 3) { exit 1 } else { exit 0 }"
if errorlevel 1 (
  echo ===== %date% %time% SKIPPED: previous run still active ===== >> "%LOG%"
  exit /b 0
)
echo started %date% %time% > "%LOCK%"

echo ===== %date% %time% START ===== >> "%LOG%"
devin -p "Read scripts/REFRESH_RUNBOOK.md and follow it exactly for the current season. Stop and report on any validation error instead of pushing. Do not change anything outside the allowed paths." %DEVIN_FLAGS% >> "%LOG%" 2>&1
echo ===== %date% %time% END exit=%errorlevel% ===== >> "%LOG%"

del "%LOCK%" 2>nul
exit /b 0
