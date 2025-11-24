#!/bin/bash
# Script de diagnóstico para geocercas

echo "🔍 DIAGNÓSTICO DE GEOCERCAS"
echo "============================"
echo ""

# 1. Verificar estado del backend
echo "1. Estado del backend:"
pm2 list | grep dobacksoft-backend
echo ""

# 2. Ver logs recientes de geocercas
echo "2. Logs recientes de geocercas:"
pm2 logs dobacksoft-backend --lines 200 --nostream 2>&1 | grep -E '(geocercas|geofence|Error inicializando)' | tail -20
echo ""

# 3. Ver error completo más reciente
echo "3. Error completo más reciente:"
pm2 logs dobacksoft-backend --err --lines 200 --nostream 2>&1 | grep -B 3 -A 15 'Error inicializando servicios de geocercas' | tail -25
echo ""

# 4. Verificar que el módulo se puede importar
echo "4. Verificando importación del módulo:"
cd /root/dobacksoft/backend
node -e "
try {
  require('ts-node/register');
  const { initializeGeofenceServices } = require('./src/config/geofenceServices');
  const { prisma } = require('./src/lib/prisma');
  console.log('✅ Módulos importados correctamente');
  const result = initializeGeofenceServices(prisma);
  console.log('✅ Inicialización:', result ? 'OK' : 'NULL');
} catch(e) {
  console.error('❌ ERROR:', e.message);
  console.error('Stack:', e.stack);
}
" 2>&1
echo ""

# 5. Verificar health endpoint
echo "5. Health check:"
curl -s http://localhost:9998/health
echo ""
echo ""

echo "✅ Diagnóstico completado"

