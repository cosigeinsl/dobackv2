# 🔧 Solución: Error de Conexión SSH en Deploy

## ❌ Problema

El workflow "Deploy to Production" falla con el error:
```
❌ Error en conexión SSH
Error: Process completed with exit code 1
```

## 🔍 Causas Posibles

1. **SSH_PRIVATE_KEY no configurado correctamente**
   - El secret está vacío
   - El secret no tiene el formato correcto
   - El secret está en Repository Secrets en lugar de Environment Secrets

2. **Clave pública no está en el servidor**
   - La clave pública no está en `~/.ssh/authorized_keys` del servidor
   - Los permisos de `authorized_keys` son incorrectos

3. **Configuración incorrecta de secrets**
   - SSH_HOST incorrecto
   - SSH_PORT incorrecto
   - SSH_USER incorrecto

## ✅ Solución Paso a Paso

### Paso 1: Verificar que el Environment Existe

1. Ve a: https://github.com/hermoso92/dobackv2/settings/environments
2. Verifica que existe el environment **"production"**
3. Si NO existe, créalo:
   - Click en **"New environment"**
   - Nombre: `production`
   - Click en **"Configure environment"**

### Paso 2: Verificar y Configurar SSH_PRIVATE_KEY

1. Ve a: https://github.com/hermoso92/dobackv2/settings/environments/production
2. Busca el secret `SSH_PRIVATE_KEY`
3. Verifica que:
   - ✅ Está en **Environment secrets** (NO en Repository secrets)
   - ✅ Tiene contenido (no está vacío)
   - ✅ Empieza con `-----BEGIN OPENSSH PRIVATE KEY-----` o `-----BEGIN RSA PRIVATE KEY-----`
   - ✅ Termina con `-----END OPENSSH PRIVATE KEY-----` o `-----END RSA PRIVATE KEY-----`

#### Si no tienes la clave privada:

**Opción A: Generar nueva clave SSH (recomendado)**

```powershell
# En tu máquina Windows
ssh-keygen -t ed25519 -C "github-actions-deploy" -f $env:USERPROFILE\.ssh\id_ed25519_github_actions

# Copiar la clave privada al portapapeles
Get-Content $env:USERPROFILE\.ssh\id_ed25519_github_actions | Set-Clipboard

# Copiar la clave pública para agregarla al servidor
Get-Content $env:USERPROFILE\.ssh\id_ed25519_github_actions.pub | Set-Clipboard
```

**Opción B: Usar clave existente**

Si ya tienes una clave SSH que funciona:
```powershell
# Copiar clave privada al portapapeles
Get-Content $env:USERPROFILE\.ssh\id_ed25519 | Set-Clipboard
```

### Paso 3: Agregar Clave Pública al Servidor

**IMPORTANTE:** La clave pública debe estar en el servidor para que funcione.

1. **Obtener la clave pública:**
   ```powershell
   # Si generaste nueva clave:
   Get-Content $env:USERPROFILE\.ssh\id_ed25519_github_actions.pub | Set-Clipboard
   
   # Si usas clave existente:
   Get-Content $env:USERPROFILE\.ssh\id_ed25519.pub | Set-Clipboard
   ```

2. **Conectarte al servidor y agregar la clave:**
   ```bash
   # Conectarte al servidor (usa tu método actual)
   ssh root@31.97.54.148
   
   # Agregar la clave pública a authorized_keys
   echo "PEGA_AQUI_LA_CLAVE_PUBLICA" >> ~/.ssh/authorized_keys
   
   # Asegurar permisos correctos
   chmod 600 ~/.ssh/authorized_keys
   chmod 700 ~/.ssh
   ```

3. **Verificar que funciona:**
   ```bash
   # Desde tu máquina, probar conexión
   ssh -i $env:USERPROFILE\.ssh\id_ed25519_github_actions root@31.97.54.148
   ```

### Paso 4: Configurar el Secret en GitHub

1. Ve a: https://github.com/hermoso92/dobackv2/settings/environments/production
2. Si `SSH_PRIVATE_KEY` existe, edítalo
3. Si no existe, créalo con **"Add secret"**
4. **Name:** `SSH_PRIVATE_KEY`
5. **Secret:** Pega la clave privada completa (con BEGIN y END)
6. Click en **"Add secret"** o **"Update secret"**

### Paso 5: Verificar Otros Secrets

Asegúrate de que estos secrets estén configurados correctamente:

| Secret | Valor Esperado | Dónde Configurar |
|--------|---------------|------------------|
| `SSH_HOST` | `31.97.54.148` | Environment Secrets |
| `SSH_PORT` | `22` (o vacío) | Environment Secrets (opcional) |
| `SSH_USER` | `root` | Environment Secrets |
| `APP_DIR` | `/root/dobacksoft` | Environment Secrets |
| `BACKEND_URL` | `http://31.97.54.148:9998` | Environment Secrets |
| `FRONTEND_URL` | `http://31.97.54.148` | Environment Secrets |
| `PRODUCTION_API_URL` | `http://31.97.54.148:9998` | Environment Secrets |

**URL de configuración:** https://github.com/hermoso92/dobackv2/settings/environments/production

### Paso 6: Probar el Deploy

1. Haz un push a `main` (o ejecuta manualmente el workflow)
2. Ve a: https://github.com/hermoso92/dobackv2/actions
3. Busca el workflow "Deploy to Production"
4. Revisa los logs del paso "🔐 Configurar SSH"
5. Si sigue fallando, el nuevo diagnóstico mostrará más detalles del error

## 🔍 Diagnóstico Mejorado

El workflow ahora incluye diagnóstico mejorado que mostrará:

- ✅ Si la clave SSH tiene el formato correcto
- ✅ Si el servidor está accesible (puerto abierto)
- ✅ Detalles del error SSH
- ✅ Pasos específicos para resolver el problema

## ⚠️ Errores Comunes

### Error: "SSH_PRIVATE_KEY está vacío"
**Solución:** Configura el secret en Environment Secrets

### Error: "La clave SSH no tiene el formato correcto"
**Solución:** Asegúrate de incluir las líneas `-----BEGIN` y `-----END`

### Error: "Permission denied (publickey)"
**Solución:** La clave pública no está en el servidor. Agrega la clave pública a `~/.ssh/authorized_keys`

### Error: "Connection refused"
**Solución:** 
- Verifica que SSH_PORT sea correcto (normalmente 22)
- Verifica que el servidor esté accesible
- Verifica que el firewall permita conexiones SSH

## 📝 Notas Importantes

1. **NUNCA compartas la clave privada públicamente**
2. **La clave privada debe mantenerse secreta**
3. **Los Environment Secrets solo están disponibles cuando el workflow usa `environment: production`**
4. **La clave pública debe estar en el servidor para que funcione**

## ✅ Checklist Final

Antes de intentar el deploy nuevamente:

- [ ] Environment "production" existe
- [ ] `SSH_PRIVATE_KEY` está en Environment Secrets (con BEGIN/END)
- [ ] La clave pública está en `~/.ssh/authorized_keys` del servidor
- [ ] `SSH_HOST` = `31.97.54.148`
- [ ] `SSH_PORT` = `22` (o vacío)
- [ ] `SSH_USER` = `root`
- [ ] `APP_DIR` = `/root/dobacksoft`
- [ ] Todos los secrets están en **Environment Secrets**, NO en Repository Secrets
- [ ] Puedes conectarte manualmente al servidor con la clave SSH

---

**Última actualización:** 25 de noviembre, 2025

