# 🔧 Solución Final: Error debug.ts en VPS

## Problema

El error `Cannot find module './debug'` persiste aunque el código debería manejarlo.

## Solución Definitiva

El archivo `debug.ts` debe existir en el servidor. Ejecuta:

```bash
cd /root/dobacksoft

# 1. Verificar si el archivo existe
ls -la backend/src/routes/debug.ts

# 2. Si NO existe, crearlo
if [ ! -f "backend/src/routes/debug.ts" ]; then
    cat > backend/src/routes/debug.ts << 'EOF'
import { Router } from 'express';
const router = Router();
export default router;
EOF
    echo "✅ Archivo debug.ts creado"
else
    echo "✅ Archivo debug.ts ya existe"
fi

# 3. Verificar que el código de index.ts tiene la verificación
grep -A 5 "Import opcional de debug" backend/src/routes/index.ts

# 4. Reiniciar backend
sudo pm2 restart dobacksoft-backend

# 5. Verificar
sleep 5
sudo pm2 logs dobacksoft-backend --lines 30 | grep -i "servidor iniciado\|inicializando cron\|error.*debug"
```

## Verificación Completa

```bash
# Verificar todo de una vez
echo "=== ARCHIVO DEBUG ===" && \
ls -la backend/src/routes/debug.ts && \
echo "" && \
echo "=== CÓDIGO INDEX.TS ===" && \
grep -A 10 "Import opcional de debug" backend/src/routes/index.ts | head -12 && \
echo "" && \
echo "=== ESTADO BACKEND ===" && \
sudo pm2 status | grep dobacksoft-backend && \
echo "" && \
echo "=== ÚLTIMOS LOGS ===" && \
sudo pm2 logs dobacksoft-backend --lines 20 --nostream | tail -10
```


