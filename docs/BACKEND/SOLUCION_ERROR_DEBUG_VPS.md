# 🔧 Solución: Error "Cannot find module './debug'" en VPS

## ❌ Problema

El backend falla con el error:
```
Error: Cannot find module './debug'
at Object.<anonymous> (/root/dobacksoft/backend/src/routes/index.ts:87:1)
```

## ✅ Solución Rápida

El archivo `debug.ts` existe en el repositorio pero no está en el servidor. Tienes dos opciones:

### **Opción 1: Actualizar Código y Crear Archivo (Recomendado)**

```bash
cd /root/dobacksoft

# 1. Actualizar código
git pull origin main

# 2. Verificar que el archivo debug.ts se descargó
ls -la backend/src/routes/debug.ts

# 3. Si no existe, el código actualizado debería manejarlo
# Pero por si acaso, crear un stub mínimo:
if [ ! -f "backend/src/routes/debug.ts" ]; then
    cat > backend/src/routes/debug.ts << 'EOF'
import { Router } from 'express';
const router = Router();
export default router;
EOF
fi

# 4. Reiniciar backend
sudo pm2 restart dobacksoft-backend

# 5. Verificar
sleep 5
sudo pm2 logs dobacksoft-backend --lines 30 | grep -i "servidor iniciado\|error"
```

### **Opción 2: Solo Crear Archivo Stub (Rápido)**

```bash
# Crear archivo debug.ts mínimo
cat > /root/dobacksoft/backend/src/routes/debug.ts << 'EOF'
import { Router } from 'express';
const router = Router();
export default router;
EOF

# Reiniciar
sudo pm2 restart dobacksoft-backend
```

## 🔍 Verificar que Funcionó

```bash
# Ver logs después del reinicio
sudo pm2 logs dobacksoft-backend --lines 50 | grep -i "servidor iniciado\|inicializando cron\|error.*debug"

# Deberías ver:
# Servidor iniciado en 0.0.0.0:9998
# 🕐 Inicializando cron jobs del sistema
# ✅ Cron jobs de ingesta automática configurados
```

## 📝 Nota

El código actualizado ya maneja el caso de que el archivo no exista, pero el servidor tiene una versión antigua. Después de hacer `git pull`, el problema debería resolverse automáticamente.


