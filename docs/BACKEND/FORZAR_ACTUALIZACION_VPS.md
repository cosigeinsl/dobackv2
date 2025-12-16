# 🔧 Forzar Actualización Completa en VPS

## Problema

El servidor tiene código antiguo con errores que ya están corregidos en el repositorio.

## Solución: Forzar Actualización

```bash
cd /root/dobacksoft

# 1. Guardar cambios locales (si los hay)
git stash

# 2. Forzar actualización desde main
git fetch origin
git reset --hard origin/main

# 3. Verificar que los archivos están actualizados
grep -n "const hasLimit" backend/src/services/IngestionService.ts | wc -l
# Debe mostrar: 1 (solo una declaración)

# 4. Reiniciar backend
sudo pm2 restart dobacksoft-backend

# 5. Verificar
sleep 5
sudo pm2 logs dobacksoft-backend --lines 50 | grep -i "servidor iniciado\|inicializando cron\|error.*hasLimit"
```

## Si Hay Cambios Locales Importantes

Si tienes cambios locales que quieres conservar:

```bash
cd /root/dobacksoft

# 1. Ver qué cambios hay
git status

# 2. Guardar cambios en stash
git stash save "Cambios locales antes de actualizar"

# 3. Actualizar
git fetch origin
git reset --hard origin/main

# 4. Si necesitas recuperar cambios:
# git stash pop
```


