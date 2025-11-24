# 🔍 Verificar Configuración SSH en Hostinger

## ✅ Pasos para Verificar en Hostinger

### **1. Verificar que SSH está activado:**

En el panel de Hostinger:
- Ve a **"Advanced"** o **"Avanzado"**
- Busca **"SSH Access"** o **"Acceso SSH"**
- Verifica que esté **activado/habilitado**

### **2. Verificar puerto SSH:**

En la misma sección, deberías ver:
- **Puerto SSH:** (puede ser 22, 2222, 22022, u otro)
- **IP del servidor**
- **Usuario SSH**

### **3. Verificar clave SSH añadida:**

En **"SSH Keys"** o **"Claves SSH"**:
- Deberías ver tu clave pública listada
- Verifica que el formato sea correcto

---

## 🔧 Si SSH sigue sin funcionar

### **Opción A: Usar Terminal Web de Hostinger**

1. En el panel de Hostinger, busca **"Terminal"** o **"Web Terminal"**
2. Accede a la terminal desde el navegador
3. Desde ahí puedes:
   - Clonar el repositorio
   - Configurar el deploy
   - Ejecutar comandos

### **Opción B: Usar SFTP/FileZilla**

Si SSH no funciona, puedes usar SFTP para:
- Subir archivos
- Configurar el servidor
- Aunque no podrás usar GitHub Actions con SSH

### **Opción C: Contactar Soporte Hostinger**

Pregunta específicamente:
- **¿Cuál es el puerto SSH configurado?**
- **¿Necesito activar SSH desde algún lugar?**
- **¿Hay restricciones de firewall que bloqueen mi IP?**

---

## 📋 Mientras tanto: Configurar GitHub Secrets

Aunque SSH no funcione aún, puedes configurar los secrets en GitHub:

1. Ve a: https://github.com/hermoso92/dobackv2/settings/secrets/actions
2. Añade estos secrets (excepto SSH_PRIVATE_KEY por ahora):

| Nombre | Valor |
|--------|-------|
| **SSH_HOST** | `srv844849.hstgr.cloud` |
| **SSH_USER** | `root` |
| **SSH_PORT** | `22` (o el que te diga Hostinger) |
| **APP_DIR** | `/root/dobacksoft` |
| **PRODUCTION_API_URL** | `https://srv844849.hstgr.cloud:9998` |
| **BACKEND_URL** | `https://srv844849.hstgr.cloud:9998` |
| **FRONTEND_URL** | `https://srv844849.hstgr.cloud` |

**SSH_PRIVATE_KEY** lo añadiremos cuando SSH funcione.

---

## 🎯 Alternativa: Deploy Manual

Si SSH no funciona, puedes usar deploy manual:

1. **Clonar repositorio en el servidor** (vía terminal web o SFTP)
2. **Usar scripts de deploy manual** desde Windows
3. **O configurar GitHub Actions para usar otro método**

¿Quieres que te ayude a configurar deploy manual mientras resolvemos SSH?

