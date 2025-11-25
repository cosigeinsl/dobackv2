# 🚀 Estado del Deploy Automático - GitHub Actions

**Fecha:** 25 de noviembre, 2025  
**Estado:** ⚠️ Configurado pero requiere verificación

---

## ✅ Lo que está configurado

### 1. Workflow de Deploy
- ✅ Archivo `.github/workflows/deploy.yml` existe
- ✅ Se ejecuta automáticamente en push a `main`
- ✅ También se puede ejecutar manualmente desde GitHub

### 2. Proceso de Deploy
El workflow hace lo siguiente:
1. **Build:** Compila frontend y backend
2. **SSH:** Se conecta al servidor VPS
3. **Copia archivos:** Sube backend y frontend al servidor
4. **Ejecuta deploy.sh:** Ejecuta el script de deploy en el servidor
5. **Verifica:** Comprueba que los servicios estén funcionando

---

## ⚠️ Lo que falta verificar

### 1. Secrets de GitHub (CRÍTICO)

Debes configurar estos secrets en:
**https://github.com/hermoso92/dobackv2/settings/secrets/actions**

#### Secrets requeridos:

| Secret | Valor esperado | Estado |
|--------|---------------|--------|
| `SSH_PRIVATE_KEY` | Clave privada SSH completa | ❓ Verificar |
| `SSH_HOST` | `srv844849.hstgr.cloud` | ❓ Verificar |
| `SSH_USER` | `root` | ❓ Verificar |
| `APP_DIR` | `/root/dobacksoft` | ❓ Verificar |
| `PRODUCTION_API_URL` | `https://srv844849.hstgr.cloud:9998` | ❓ Verificar |
| `BACKEND_URL` | `https://srv844849.hstgr.cloud:9998` | ❓ Verificar |
| `FRONTEND_URL` | `https://srv844849.hstgr.cloud` | ❓ Verificar |

**📖 Guía completa:** `docs/INFRAESTRUCTURA/CONFIGURACION_SECRETS_GITHUB.md`

### 2. Script deploy.sh en el servidor

El workflow intenta ejecutar:
```bash
/root/dobacksoft/deploy.sh
```

**Verificar si existe:**
```bash
ssh root@srv844849.hstgr.cloud 'ls -la /root/dobacksoft/deploy.sh'
```

**Si no existe, crear desde:**
- `scripts/utils/deploy-server.sh.example` (copiar y adaptar)

### 3. Verificar ejecuciones

**Ver en GitHub Actions:**
1. Ve a: https://github.com/hermoso92/dobackv2/actions
2. Busca el workflow **"Deploy to Production"**
3. Verifica si se ejecutó después de tu último push a `main`
4. Si falló, revisa los logs para ver el error específico

---

## 🔍 Cómo verificar el estado

### Opción 1: Script de verificación local
```powershell
.\scripts\utils\verificar-deploy-github-actions.ps1
```

### Opción 2: Verificar en GitHub
1. Ve a: https://github.com/hermoso92/dobackv2/actions
2. Busca ejecuciones del workflow "Deploy to Production"
3. Revisa los logs de cada step

### Opción 3: Verificar secrets
1. Ve a: https://github.com/hermoso92/dobackv2/settings/secrets/actions
2. Verifica que todos los secrets estén configurados
3. **IMPORTANTE:** No puedes ver los valores, solo si existen

---

## 🚨 Problemas comunes

### Error: "SSH connection failed"
**Causa:** `SSH_PRIVATE_KEY` no configurado o incorrecto  
**Solución:** 
- Verificar que la clave privada esté completa (incluye `-----BEGIN` y `-----END`)
- Verificar que la clave pública esté en `~/.ssh/authorized_keys` del servidor

### Error: "deploy.sh no existe"
**Causa:** El script no está en el servidor  
**Solución:** 
- Crear el script desde `scripts/utils/deploy-server.sh.example`
- Asegurar que tenga permisos de ejecución: `chmod +x deploy.sh`

### Error: "Permission denied"
**Causa:** Problemas de permisos en el servidor  
**Solución:** 
- Verificar que `SSH_USER` tenga permisos en `APP_DIR`
- Verificar permisos del script: `chmod +x deploy.sh`

---

## ✅ Checklist de verificación

Antes de hacer push a `main`, verifica:

- [ ] Todos los secrets están configurados en GitHub
- [ ] La clave SSH funciona (probar conexión manual)
- [ ] El script `deploy.sh` existe en el servidor
- [ ] El script `deploy.sh` tiene permisos de ejecución
- [ ] El directorio `APP_DIR` existe en el servidor
- [ ] PM2 está instalado en el servidor (para backend)
- [ ] Nginx está configurado (para frontend)

---

## 📊 Flujo completo

```
Push a main
    ↓
GitHub Actions: CI - Build y Tests
    ↓ (si pasa)
GitHub Actions: Deploy to Production
    ↓
1. Build frontend y backend
    ↓
2. Conectar SSH al servidor
    ↓
3. Copiar archivos al servidor
    ↓
4. Ejecutar deploy.sh en servidor
    ↓
5. Verificar servicios
    ↓
✅ Deploy completado
```

---

## 🔧 Próximos pasos

1. **Verificar secrets:** Configurar todos los secrets en GitHub
2. **Verificar script:** Asegurar que `deploy.sh` existe en el servidor
3. **Probar deploy:** Hacer un push de prueba a `main` y verificar logs
4. **Monitorear:** Revisar logs del workflow en GitHub Actions

---

**Última actualización:** 25 de noviembre, 2025

