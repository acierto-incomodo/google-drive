#!/bin/bash

# Verificar si la carpeta dist existe y eliminarla
if [ -d "dist" ]; then
  echo "Limpiando el directorio de salida (dist)..."
  rm -rf dist
fi

# Ejecutar el script de construcción
npm run dist