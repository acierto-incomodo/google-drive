# Verificar si la carpeta dist existe y eliminarla
if (Test-Path -Path "dist") {
    Write-Host "Limpiando el directorio de salida (dist)..." -ForegroundColor Cyan
    Remove-Item -Path "dist" -Recurse -Force
}

npm run dist