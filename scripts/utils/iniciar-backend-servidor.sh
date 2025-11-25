#!/bin/bash
# Script para iniciar backend en el servidor
# Ejecutar como: ssh root@31.97.54.148 "bash -s" < scripts/utils/iniciar-backend-servidor.sh

set -e

echo "🚀 Iniciando Backend DobackSoft..."

# Ir al directorio
cd /root/dobacksoft/backend

# Instalar dependencias faltantes
echo "📦 Instalando dependencias..."
npm install zod ws

# Verificar que JWT_REFRESH_SECRET existe
if ! grep -q '^JWT_REFRESH_SECRET=' /root/dobacksoft/.env; then
    echo "⚠️  Añadiendo JWT_REFRESH_SECRET al .env..."
    echo "JWT_REFRESH_SECRET=mW4gt1RWMhZzkG0mL7FbMYYvzAAQ+59fjYRZy7vjBT4=" >> /root/dobacksoft/.env
fi

# Cargar variables de entorno
echo "🔧 Cargando variables de entorno..."
set -a
source /root/dobacksoft/.env
set +a

# Eliminar procesos anteriores
echo "🔄 Limpiando procesos anteriores..."
pm2 delete all 2>/dev/null || true

# Iniciar backend
echo "▶️  Iniciando backend con PM2..."
pm2 start ts-node --name dobacksoft-backend -- --transpile-only src/index.ts

# Guardar configuración
pm2 save

# Esperar un poco
sleep 5

# Mostrar estado
echo ""
echo "📊 Estado de PM2:"
pm2 list

echo ""
echo "🔍 Verificando health check..."
sleep 3
curl -s http://localhost:9998/api/health || echo "⚠️  Backend aún no responde (puede estar iniciando)"

echo ""
echo "✅ Proceso completado!"
echo ""
echo "Para ver logs: pm2 logs dobacksoft-backend --lines 30"
echo "Para verificar: curl http://localhost:9998/api/health"

