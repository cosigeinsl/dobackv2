# 🚀 FORZAR DEPLOY CON CAMBIOS

## Problema Identificado

Los cambios están en el repositorio pero no en el VPS:
- ✅ Cambio de contraseña: commit `c3e115f` 
- ✅ Agrupación de ingesta: commit `23afb0c`
- ❌ No están desplegados en el VPS

## Solución: Forzar Nuevo Deploy

El deploy de GitHub Actions se ejecuta automáticamente, pero puede haber problemas de cache.

### Opción 1: Forzar deploy desde GitHub (Recomendado)

1. Ve a: https://github.com/hermoso92/dobackv2/actions
2. Selecciona "Deploy to Production"
3. Click en "Run workflow"
4. Selecciona la rama `main`
5. Click en "Run workflow"

### Opción 2: Hacer un commit vacío para forzar deploy

```powershell
git commit --allow-empty -m "chore: Forzar deploy con cambios de password e ingesta"
git push origin main
```

### Opción 3: Verificar que el build incluya los cambios

El workflow construye el frontend en el paso "Build Frontend". 
Verifica que este paso se ejecute correctamente y que use el código más reciente.

## Verificación Post-Deploy

Después del deploy, ejecuta:
```powershell
.\scripts\utils\Verificar Cambios VPS.bat
```

O verifica directamente en el navegador:
- Ve a "Mi Perfil" → Debe aparecer "Cambiar Contraseña"
- Ve a "Ingestión" → Debe agrupar archivos correctamente

