# 🔐 Valores Completos de Secrets para GitHub Actions Deploy

## 📋 Lista Completa de Secrets Requeridos

Todos estos secrets deben estar configurados en **Environment Secrets** del environment **"production"**.

**URL de configuración:** https://github.com/hermoso92/dobackv2/settings/environments/production

---

## ✅ Secrets Obligatorios

### 1. SSH_PRIVATE_KEY
**Nombre del secret:** `SSH_PRIVATE_KEY`  
**Tipo:** Environment Secret  
**Valor:** Tu clave privada SSH completa

```
-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW
QyNTUxOQAAACAP6mxpbz0ydwNV3g+AcJ/Imrc97pFnap9h4PsxYqg8IAAAAJjpBZO56QWT
uQAAAAtzc2gtZWQyNTUxOQAAACAP6mxpbz0ydwNV3g+AcJ/Imrc97pFnap9h4PsxYqg8IA
AAAEBbM/ZZ1XgBdGOOtftH6vuuCcS+/+TvWKMWZ4gMlXu74g/qbGlvPTJ3A1XeD4Bwn8ia
tz3ukWdqn2Hg+zFiqDwgAAAAFWFoZXJtb3NvQHJ1Z2V4cG9ydC5kZQ==
-----END OPENSSH PRIVATE KEY-----
```

**⚠️ IMPORTANTE:**
- Debe incluir las líneas `-----BEGIN` y `-----END`
- Debe ser la clave **privada**, no la pública
- Copia todo el contenido completo, incluyendo saltos de línea

---

### 2. SSH_HOST
**Nombre del secret:** `SSH_HOST`  
**Tipo:** Environment Secret  
**Valor:** `31.97.54.148`

**Nota:** IP directa del servidor (más confiable que el dominio)

---

### 3. SSH_PORT
**Nombre del secret:** `SSH_PORT`  
**Tipo:** Environment Secret (Opcional)  
**Valor:** `22`

**Nota:** Si no lo configuras, el workflow usará el puerto 22 por defecto

---

### 4. SSH_USER
**Nombre del secret:** `SSH_USER`  
**Tipo:** Environment Secret  
**Valor:** `root`

---

### 5. APP_DIR
**Nombre del secret:** `APP_DIR`  
**Tipo:** Environment Secret  
**Valor:** `/root/dobacksoft`

---

### 6. BACKEND_URL
**Nombre del secret:** `BACKEND_URL`  
**Tipo:** Environment Secret  
**Valor:** `http://31.97.54.148:9998`

---

### 7. FRONTEND_URL
**Nombre del secret:** `FRONTEND_URL`  
**Tipo:** Environment Secret  
**Valor:** `http://31.97.54.148`

---

### 8. PRODUCTION_API_URL
**Nombre del secret:** `PRODUCTION_API_URL`  
**Tipo:** Environment Secret  
**Valor:** `http://31.97.54.148:9998`

---

## 📝 Resumen Rápido (Copy-Paste)

| Secret | Valor |
|--------|-------|
| `SSH_PRIVATE_KEY` | (Tu clave privada completa con BEGIN/END) |
| `SSH_HOST` | `31.97.54.148` |
| `SSH_PORT` | `22` (opcional) |
| `SSH_USER` | `root` |
| `APP_DIR` | `/root/dobacksoft` |
| `BACKEND_URL` | `http://31.97.54.148:9998` |
| `FRONTEND_URL` | `http://31.97.54.148` |
| `PRODUCTION_API_URL` | `http://31.97.54.148:9998` |

---

## 🔧 Cómo Configurarlos

### Paso 1: Ir a Environment Secrets
1. Ve a: https://github.com/hermoso92/dobackv2/settings/environments
2. Si no existe "production", créalo:
   - Click en **"New environment"**
   - Nombre: `production`
   - Click en **"Configure environment"**

### Paso 2: Agregar cada Secret
1. En la sección **"Environment secrets"**, click en **"Add secret"**
2. Para cada secret:
   - **Name:** El nombre del secret (ej: `SSH_HOST`)
   - **Secret:** El valor (ej: `31.97.54.148`)
   - Click en **"Add secret"**

### Paso 3: Verificar
- Asegúrate de que todos los secrets estén en **"Environment secrets"**
- **NO** los pongas en **"Repository secrets"**

---

## ⚠️ Errores Comunes

### Error 1: "SSH_PRIVATE_KEY no está configurado"
**Causa:** El secret está en Repository Secrets en lugar de Environment Secrets  
**Solución:** Muévelo a Environment Secrets del environment "production"

### Error 2: "Todos los secrets tienen el mismo valor"
**Causa:** Se copió el mismo valor a todos los secrets  
**Solución:** Edita cada secret individualmente con su valor correcto

### Error 3: "Environment production no existe"
**Causa:** El environment no fue creado  
**Solución:** Créalo en Settings → Environments → New environment

---

## ✅ Checklist Final

Antes de hacer deploy, verifica:

- [ ] Environment "production" existe
- [ ] `SSH_PRIVATE_KEY` está en Environment Secrets (con BEGIN/END)
- [ ] `SSH_HOST` = `31.97.54.148`
- [ ] `SSH_PORT` = `22` (o dejarlo vacío)
- [ ] `SSH_USER` = `root`
- [ ] `APP_DIR` = `/root/dobacksoft`
- [ ] `BACKEND_URL` = `http://31.97.54.148:9998`
- [ ] `FRONTEND_URL` = `http://31.97.54.148`
- [ ] `PRODUCTION_API_URL` = `http://31.97.54.148:9998`
- [ ] Todos están en **Environment Secrets**, NO en Repository Secrets

---

**Última actualización:** 25 de noviembre, 2025

