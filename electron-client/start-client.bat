@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js no esta instalado. Intentando instalar Node.js LTS con winget...
  where winget >nul 2>&1
  if errorlevel 1 (
    echo [ERROR] No se encontro Node.js ni winget. Descargalo desde https://nodejs.org/ e intenta de nuevo.
    pause
    exit /b 1
  )
  winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
  echo Reinicia este script para continuar con la nueva instalacion de Node.js.
  pause
  exit /b 0
)

if not exist "node_modules" (
  echo Instalando dependencias de Lavio Time Client por primera vez...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [ERROR] No se pudieron instalar las dependencias.
    pause
    exit /b 1
  )
)

echo Iniciando Lavio Time Client...
start "" /b cmd /c "npm start"
endlocal
