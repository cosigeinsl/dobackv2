# 🔧 Cómo Corregir Environment Secrets - Deploy Automático

## ❌ Problema Actual

El workflow "Deploy to Production" no encuentra los secrets porque:
- Los secrets están en "Environment secrets" pero algunos tienen valores incorrectos
- `SSH_PRIVATE_KEY` parece estar vacío o no configurado correctamente

## ✅ Solución Paso a Paso

### Paso 1: Verificar que el Environment Existe

1. Ve a: https://github.com/hermoso92/dobackv2/settings/environments
2. Verifica que existe el environment **"production"**
3. Si NO existe, créalo:
   - Click en **"New environment"**
   - Nombre: `production`
   - Click en **"Configure environment"**

### Paso 2: Verificar y Corregir los Secrets

1. Ve a: https://github.com/hermoso92/dobackv2/settings/environments/production
2. Verifica cada secret y corrige los valores:

#### Secret 1: SSH_PRIVATE_KEY
- **Valor actual:** (probablemente vacío o incorrecto)
- **Valor correcto:** Tu clave privada SSH completa
- **Formato esperado:**
  ```
  -----BEGIN OPENSSH PRIVATE KEY-----
  [muchas líneas de contenido]
  -----END OPENSSH PRIVATE KEY-----
  ```
- **Cómo obtenerla en Windows:**
  ```powershell
  # Si tienes la clave en tu máquina:
  Get-Content C:\Users\$env:USERNAME\.ssh\id_ed25519 | Set-Clipboard
  ```

#### Secret 2: SSH_HOST
- **Valor actual:** `srv844849.hstgr.cloud` ⚠️ (funciona, pero IP es más confiable)
- **Valor recomendado:** `31.97.54.148` ✅ (IP directa, más confiable para SSH)
- **Alternativa:** `srv844849.hstgr.cloud` (dominio, también funciona)
- **Acción:** Usar `31.97.54.148` para mayor confiabilidad

#### Secret 2.5: SSH_PORT (Opcional)
- **Valor recomendado:** `22` ✅ (puerto por defecto SSH)
- **Nota:** Si no se configura, el workflow usará el puerto 22 automáticamente
- **Solo configurar si:** Tu servidor usa un puerto SSH diferente (ej: 2222)
- **Acción:** Dejar vacío o configurar `22` si usas el puerto estándar

#### Secret 3: SSH_USER
- **Valor actual:** `srv844849.hstgr.cloud` ❌ (incorrecto)
- **Valor correcto:** `root`
- **Acción:** Editar y cambiar a `root`

#### Secret 4: APP_DIR
- **Valor actual:** `srv844849.hstgr.cloud` ❌ (incorrecto)
- **Valor correcto:** `/root/dobacksoft`
- **Acción:** Editar y cambiar a `/root/dobacksoft`

#### Secret 5: BACKEND_URL
- **Valor actual:** `srv844849.hstgr.cloud` ❌ (incorrecto)
- **Valor recomendado:** `http://31.97.54.148:9998` ✅ (IP directa)
- **Alternativa:** `https://srv844849.hstgr.cloud:9998` (dominio con HTTPS)
- **Acción:** Usar `http://31.97.54.148:9998` (más confiable)

#### Secret 6: FRONTEND_URL
- **Valor actual:** `srv844849.hstgr.cloud` ❌ (parcialmente incorrecto)
- **Valor recomendado:** `http://31.97.54.148` ✅ (IP directa)
- **Alternativa:** `https://srv844849.hstgr.cloud` (dominio con HTTPS)
- **Acción:** Usar `http://31.97.54.148` (más confiable)

#### Secret 7: PRODUCTION_API_URL
- **Valor actual:** `srv844849.hstgr.cloud` ❌ (incorrecto)
- **Valor recomendado:** `http://31.97.54.148:9998` ✅ (IP directa)
- **Alternativa:** `https://srv844849.hstgr.cloud:9998` (dominio con HTTPS)
- **Acción:** Usar `http://31.97.54.148:9998` (más confiable)

### Paso 3: Verificar SSH_PRIVATE_KEY

El secret más crítico es `SSH_PRIVATE_KEY`. Debe ser la **clave privada completa**, no la pública.

**Síntomas de clave incorrecta:**
- El secret está vacío
- El secret contiene solo la clave pública (empieza con `ssh-ed25519`)
- El secret no incluye `-----BEGIN` y `-----END`

**Cómo verificar que tienes la clave privada:**
```powershell
# En Windows, verificar contenido:
Get-Content C:\Users\$env:USERNAME\.ssh\id_ed25519

# Debe empezar con:
# -----BEGIN OPENSSH PRIVATE KEY-----
# Y terminar con:
# -----END OPENSSH PRIVATE KEY-----
```

### Paso 4: Probar el Deploy

Una vez corregidos todos los secrets:

1. Haz un push a `main` (o espera al siguiente push)
2. Ve a: https://github.com/hermoso92/dobackv2/actions
3. Busca el workflow "Deploy to Production"
4. Verifica que ahora encuentra todos los secrets

## 🔍 Verificación Rápida

### Checklist de Secrets:

- [ ] `SSH_PRIVATE_KEY` - Clave privada completa (con BEGIN/END)
- [ ] `SSH_HOST` - `31.97.54.148` ✅ (IP directa, más confiable)
- [ ] `SSH_PORT` - `22` ✅ (opcional, por defecto 22)
- [ ] `SSH_USER` - `root` (no `srv844849.hstgr.cloud`)
- [ ] `APP_DIR` - `/root/dobacksoft` (no `srv844849.hstgr.cloud`)
- [ ] `BACKEND_URL` - `http://31.97.54.148:9998` ✅ (IP directa)
- [ ] `FRONTEND_URL` - `http://31.97.54.148` ✅ (IP directa)
- [ ] `PRODUCTION_API_URL` - `http://31.97.54.148:9998` ✅ (IP directa)

## ⚠️ Problemas Comunes

### Problema 1: "SSH_PRIVATE_KEY no está configurado"
**Causa:** El secret está vacío o no existe  
**Solución:** Copiar la clave privada completa al secret

### Problema 2: "Todos los secrets tienen el mismo valor"
**Causa:** Se copió el mismo valor a todos los secrets  
**Solución:** Editar cada secret individualmente con su valor correcto

### Problema 3: "Environment production no existe"
**Causa:** El environment no fue creado  
**Solución:** Crear el environment "production" en Settings → Environments

## 📝 Notas Importantes

1. **NUNCA compartas la clave privada públicamente**
2. **La clave privada debe mantenerse secreta**
3. **GitHub Actions usará la clave automáticamente una vez configurada**
4. **Los environment secrets solo están disponibles cuando el workflow usa `environment: production`**
5. **IP vs Dominio:**
   - **IP directa (`31.97.54.148`):** Más confiable, no depende de DNS
   - **Dominio (`srv844849.hstgr.cloud`):** Más profesional, pero puede tener problemas de DNS
   - **Recomendación:** Usar IP directa para `SSH_HOST` y URLs para mayor confiabilidad

---

**Última actualización:** 25 de noviembre, 2025

