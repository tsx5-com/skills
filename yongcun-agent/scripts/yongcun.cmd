@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "runtime="
set "versions=%USERPROFILE%\.workbuddy\binaries\node\platforms\win32-x64\versions"
for /f "delims=" %%V in ('dir /b /a:d-l "%versions%" 2^>nul ^| "%SystemRoot%\System32\findstr.exe" /r /x "[1-9][0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*[-0-9]*"') do (
  for /f "tokens=1 delims=." %%M in ("%%V") do if %%M GEQ 18 (
    if exist "%versions%\%%V\node.exe" set "runtime=%versions%\%%V\node.exe"
    if exist "%versions%\%%V\bin\node.exe" set "runtime=%versions%\%%V\bin\node.exe"
    if defined runtime goto launch
  )
)
for %%N in ("%ProgramFiles%\nodejs\node.exe" "%LOCALAPPDATA%\Programs\nodejs\node.exe" "%USERPROFILE%\scoop\apps\nodejs\current\node.exe") do (
  if exist "%%~N" (
    set "runtime=%%~N"
    goto launch
  )
)
if "%NVM_SYMLINK:~1,2%"==":\" if /i not "%NVM_SYMLINK%"=="%CD%" if exist "%NVM_SYMLINK%\node.exe" set "runtime=%NVM_SYMLINK%\node.exe"
if not defined runtime (
  >&2 echo Node.js 18+ is required. Use a supported WorkBuddy runtime or install Node.js.
  exit /b 127
)
:launch
"%runtime%" "%~dp0launch.mjs" %*
exit /b %errorlevel%
