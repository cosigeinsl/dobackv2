# 🔍 Diagnóstico: Backend No Inicia Correctamente

## Problema Detectado

- ✅ El código está correcto (`initializeCronJobs()` se llama en línea 83)
- ❌ NO aparecen logs de "servidor iniciado" ni "inicializando cron"
- ❌ HAY ERRORES al cargar módulos

## Solución: Ver Errores Completos

```bash
# Ver todos los errores recientes
sudo pm2 logs dobacksoft-backend --err --lines 100 --nostream

# Ver el error completo (sin truncar)
sudo pm2 logs dobacksoft-backend --err --lines 200 --nostream | grep -A 20 "Error\|SyntaxError\|has already been declared"
```

## Errores Comunes y Soluciones

### Error: "has already been declared"
- **Causa**: Variable declarada dos veces
- **Solución**: Ya corregido en el código, pero el servidor tiene versión antigua
- **Fix**: Hacer `git pull` y reiniciar

### Error: "Cannot find module"
- **Causa**: Dependencias faltantes
- **Solución**: `cd /root/dobacksoft/backend && npm install`

### Error: "SyntaxError"
- **Causa**: Error de sintaxis en el código
- **Solución**: Verificar que el código está actualizado

## Comandos de Diagnóstico

```bash
# 1. Ver error completo
sudo pm2 logs dobacksoft-backend --err --lines 200 --nostream

# 2. Verificar que el código está actualizado
cd /root/dobacksoft
git status
git log --oneline -5

# 3. Si hay cambios pendientes, actualizar
git pull origin main

# 4. Reinstalar dependencias si es necesario
cd /root/dobacksoft/backend
npm install

# 5. Reiniciar backend
sudo pm2 restart dobacksoft-backend

# 6. Ver logs inmediatamente
sleep 3
sudo pm2 logs dobacksoft-backend --lines 50
```



