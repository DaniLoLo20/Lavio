@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Necesitas Node.js en esta PC para compilar el ejecutable portable.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Instalando dependencias...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [ERROR] Fallo npm install.
    pause
    exit /b 1
  )
)

echo Generando ejecutable portable para Windows (.exe)...
call npm run dist:win
if errorlevel 1 (
  echo [ERROR] Fallo la compilacion del ejecutable.
  pause
  exit /b 1
)

echo.
echo Listo! El ejecutable portable quedo en la carpeta dist\
start "" explorer dist
pause
endlocal
