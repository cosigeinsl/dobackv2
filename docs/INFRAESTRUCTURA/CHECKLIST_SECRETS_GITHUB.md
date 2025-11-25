# ✅ Checklist de Verificación de Secrets en GitHub

## 🔐 Verificar que Todos los Secrets Están Configurados

Ve a: https://github.com/hermoso92/dobackv2/settings/secrets/actions

Debes tener **8 secrets** configurados:

### **1. SSH_PRIVATE_KEY** ⚠️ **CRÍTICO**
- **Valor:** Clave privada SSH completa
- **Formato:** Debe empezar con `-----BEGIN OPENSSH PRIVATE KEY-----`
- **Debe terminar con:** `-----END OPENSSH PRIVATE KEY-----`
- **Verificar:** Click en el secret → Ver que tiene múltiples líneas

### **2. SSH_HOST**
- **Valor:** `31.97.54.148`
- **Verificar:** Es la IP directa (no el dominio)

### **3. SSH_USER**
- **Valor:** `root`
- **Verificar:** Usuario correcto del servidor

### **4. SSH_PORT** (opcional)
- **Valor:** `22`
- **Verificar:** Puerto SSH estándar

### **5. APP_DIR**
- **Valor:** `/root/dobacksoft`
- **Verificar:** Ruta donde está clonado el repositorio

### **6. PRODUCTION_API_URL**
- **Valor:** `https://srv844849.hstgr.cloud:9998`
- **Verificar:** URL completa del backend

### **7. BACKEND_URL**
- **Valor:** `https://srv844849.hstgr.cloud:9998`
- **Verificar:** Misma que PRODUCTION_API_URL

### **8. FRONTEND_URL**
- **Valor:** `https://srv844849.hstgr.cloud`
- **Verificar:** URL del frontend (sin puerto)

---

## 🔍 Cómo Verificar SSH_PRIVATE_KEY

### **Opción 1: Desde Windows**

```powershell
# Ver tu clave privada
Get-Content "$env:USERPROFILE\.ssh\id_ed25519"

# Debe mostrar algo como:
# -----BEGIN OPENSSH PRIVATE KEY-----
# b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW
# ... (más líneas) ...
# -----END OPENSSH PRIVATE KEY-----
```

### **Opción 2: Verificar en GitHub**

1. Ve a: https://github.com/hermoso92/dobackv2/settings/secrets/actions
2. Click en **SSH_PRIVATE_KEY**
3. Click en **"Update"** (no cambiar nada, solo ver)
4. Verifica que:
   - Empieza con `-----BEGIN OPENSSH PRIVATE KEY-----`
   - Tiene múltiples líneas
   - Termina con `-----END OPENSSH PRIVATE KEY-----`

---

## 🚨 Problemas Comunes

### **Problema: "Permission denied (publickey)"**

**Causa:** La clave privada no coincide con la pública en el servidor.

**Solución:**
1. Verificar clave pública en servidor:
   ```bash
   ssh root@31.97.54.148 "cat ~/.ssh/authorized_keys"
   ```
2. Debe contener:
   ```
   ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIA/qbGlvPTJ3A1XeD4Bwn8iatz3ukWdqn2Hg+zFiqDwg ahermoso@rugexport.de
   ```
3. Si no está, añadirla:
   ```bash
   ssh root@31.97.54.148
   echo "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIA/qbGlvPTJ3A1XeD4Bwn8iatz3ukWdqn2Hg+zFiqDwg ahermoso@rugexport.de" >> ~/.ssh/authorized_keys
   chmod 600 ~/.ssh/authorized_keys
   ```

### **Problema: "Host key verification failed"**

**Causa:** El servidor no está en known_hosts.

**Solución:** El workflow ya incluye `ssh-keyscan`, debería funcionar automáticamente.

### **Problema: "Connection timed out"**

**Causa:** El servidor no es accesible desde GitHub Actions.

**Solución:** 
- Verificar que `SSH_HOST` es `31.97.54.148` (IP directa)
- Verificar que el puerto 22 está abierto
- Verificar firewall del servidor

---

## ✅ Verificación Final

Después de verificar todos los secrets, ejecuta este test:

```bash
# Desde tu Windows, probar que la clave funciona
ssh root@31.97.54.148 "echo 'Test OK'"
```

Si funciona sin pedir contraseña, los secrets deberían funcionar en GitHub Actions.

---

## 📞 Si Sigue Fallando

1. **Ver logs del workflow:**
   - Ve a: https://github.com/hermoso92/dobackv2/actions
   - Click en el workflow fallido
   - Expande el step "🔐 Configurar SSH"
   - Copia el error completo

2. **Verificar manualmente:**
   ```bash
   # Probar conexión desde tu máquina
   ssh root@31.97.54.148 "echo 'OK'"
   ```

3. **Compartir información:**
   - El error específico del workflow
   - El step que falla
   - Resultado del test manual

