# 🔧 SOLUCIÓN INMEDIATA: Error hasLimit en VPS

## ❌ PROBLEMA

El backend no puede iniciar debido a un error de sintaxis:

```
SyntaxError: Identifier 'hasLimit' has already been declared
/root/dobacksoft/backend/src/services/IngestionService.ts:390
```

## ✅ SOLUCIÓN RÁPIDA

### **Opción 1: Actualizar código desde Git (Recomendado)**

```bash
# En el VPS
cd /root/dobacksoft
git pull origin main
# O la rama que uses: git pull origin master

# Reiniciar backend
pm2 restart dobacksoft-backend

# Verificar que inició correctamente
pm2 logs dobacksoft-backend --lines 30
```

### **Opción 2: Corregir manualmente el archivo**

Si no puedes hacer git pull, corrige el archivo manualmente:

```bash
# 1. Buscar la línea duplicada
grep -n "const hasLimit" /root/dobacksoft/backend/src/services/IngestionService.ts

# 2. Editar el archivo
nano /root/dobacksoft/backend/src/services/IngestionService.ts

# 3. Buscar la línea 390 (o cerca) y eliminar la declaración duplicada
# Debe haber SOLO UNA línea que diga:
# const hasLimit = limit !== undefined && limit !== null && limit > 0;
# (debe estar cerca de la línea 372, al inicio del método processPendingJobs)

# 4. Guardar (Ctrl+X, Y, Enter)

# 5. Reiniciar backend
pm2 restart dobacksoft-backend

# 6. Verificar
pm2 logs dobacksoft-backend --lines 30
```

### **Opción 3: Script de corrección automática**

Ejecuta este comando en el VPS:

```bash
cat > /tmp/fix-haslimit.sh << 'EOF'
#!/bin/bash
FILE="/root/dobacksoft/backend/src/services/IngestionService.ts"

echo "Buscando declaraciones duplicadas de hasLimit..."
DUPLICATES=$(grep -n "const hasLimit" "$FILE" | wc -l)

if [ "$DUPLICATES" -gt 1 ]; then
    echo "⚠️ Encontradas $DUPLICATES declaraciones de hasLimit"
    echo ""
    echo "Líneas con hasLimit:"
    grep -n "const hasLimit" "$FILE"
    echo ""
    echo "⚠️ Necesitas editar el archivo manualmente y eliminar las declaraciones duplicadas"
    echo "   Debe quedar SOLO UNA declaración cerca de la línea 372"
    echo ""
    echo "Editar con: nano $FILE"
else
    echo "✅ Solo hay una declaración de hasLimit (correcto)"
fi
EOF

chmod +x /tmp/fix-haslimit.sh
/tmp/fix-haslimit.sh
```

---

## ✅ VERIFICACIÓN

Después de corregir, verifica que el backend inició correctamente:

```bash
# 1. Ver estado
pm2 status

# 2. Ver logs (debe aparecer "Servidor iniciado" y "Inicializando cron jobs")
pm2 logs dobacksoft-backend --lines 50

# 3. Buscar inicialización de cron jobs
pm2 logs dobacksoft-backend --lines 200 | grep -i "inicializando cron\|cron jobs de ingesta"
```

**Deberías ver:**
```
Servidor iniciado en 0.0.0.0:9998
🕐 Inicializando cron jobs del sistema
✅ Cron jobs de ingesta automática configurados (00:30, 01:30, 02:30, 03:30, 04:30)
✅ Todos los cron jobs inicializados correctamente
```

---

## 🔍 SI EL PROBLEMA PERSISTE

1. **Ver errores completos:**
   ```bash
   pm2 logs dobacksoft-backend --err --lines 50
   ```

2. **Verificar que el archivo está correcto:**
   ```bash
   grep -n "const hasLimit" /root/dobacksoft/backend/src/services/IngestionService.ts
   # Debe aparecer SOLO UNA línea
   ```

3. **Reinstalar dependencias:**
   ```bash
   cd /root/dobacksoft/backend
   npm install
   pm2 restart dobacksoft-backend
   ```

