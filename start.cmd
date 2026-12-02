@echo off
rem Start TestLab on Windows: checks Node 24+, installs dependencies, builds and starts.
rem   start.cmd          build and run at http://localhost:3000 (PORT in .env or the environment changes it)
rem   start.cmd --dev    run with auto-reload (tsx watch) instead
rem   start.cmd --seed   wipe and reseed the database, then start
setlocal
cd /d "%~dp0"

set "DEV=0"
set "SEED=0"
:args
if "%~1"=="" goto argsdone
if /i "%~1"=="--dev" (set "DEV=1" & shift & goto args)
if /i "%~1"=="--seed" (set "SEED=1" & shift & goto args)
if /i "%~1"=="--help" goto help
if /i "%~1"=="-h" goto help
echo Unknown option: %~1 (try --help)
exit /b 1
:help
echo Usage: start.cmd [--dev] [--seed]
echo   --dev    run with auto-reload instead of building
echo   --seed   wipe and reseed the database, then start
exit /b 0
:argsdone

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 or newer is required: https://nodejs.org ^(or use Docker: docker compose up^)
  exit /b 1
)
for /f %%v in ('node -p "parseInt(process.versions.node)"') do set "NODE_MAJOR=%%v"
if %NODE_MAJOR% LSS 24 (
  echo Node.js 24 or newer is required; found major version %NODE_MAJOR%.
  exit /b 1
)

if not exist node_modules\ (
  echo Installing dependencies...
  call npm ci || exit /b 1
)

if "%SEED%"=="1" (
  call npm run seed || exit /b 1
)

if "%DEV%"=="1" (
  call npm run dev
  exit /b %errorlevel%
)

echo Building...
call npm run build || exit /b 1
call npm start
exit /b %errorlevel%
