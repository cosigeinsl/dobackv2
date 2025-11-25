# 🔍 Verificar Error en Deploy - Pasos de Diagnóstico

## 📋 Cómo Ver el Error Específico

### **1. Ver logs del workflow fallido:**

1. Ve a: https://github.com/hermoso92/dobackv2/actions
2. Click en el workflow **".github/workflows/deploy.yml"** que falló (el más reciente)
3. Click en el job **"🚀 Deploy a Producción"**
4. Expande cada step para ver el error específico

### **2. Errores más comunes:**

#### **Error: "Permission denied (publickey)"**
- **Causa:** Clave SSH privada incorrecta o no configurada
- **Solución:** Verificar que `SSH_PRIVATE_KEY` en GitHub contiene la clave privada completa

#### **Error: "deploy.sh: No such file or directory"**
- **Causa:** El script no existe en el servidor
- **Solución:** 
  ```bash
  scp scripts/utils/deploy-server.sh.example root@31.97.54.148:/root/dobacksoft/deploy.sh
  ssh root@31.97.54.148 "chmod +x /root/dobacksoft/deploy.sh"
  ```

#### **Error: "scp: No such file or directory"**
- **Causa:** Directorio de destino no existe
- **Solución:**
  ```bash
  ssh root@31.97.54.148 "mkdir -p /root/dobacksoft/backend /root/dobacksoft/frontend/dist"
  ```

#### **Error: "npm: command not found"**
- **Causa:** Node.js no instalado
- **Solución:**
  ```bash
  ssh root@31.97.54.148 "curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt install -y nodejs"
  ```

---

## 🔧 Verificación Rápida en el Servidor

Ejecuta estos comandos para verificar que todo está listo:

```bash
# 1. Verificar que deploy.sh existe
ssh root@31.97.54.148 "ls -la /root/dobacksoft/deploy.sh"

# 2. Verificar que .env existe
ssh root@31.97.54.148 "test -f /root/dobacksoft/.env && echo 'OK' || echo 'FALTA'"

# 3. Verificar Node.js
ssh root@31.97.54.148 "node --version && npm --version"

# 4. Verificar PM2
ssh root@31.97.54.148 "pm2 --version"

# 5. Verificar PostgreSQL
ssh root@31.97.54.148 "sudo systemctl status postgresql | head -3"
```

---

## 📝 Compartir el Error

Para diagnosticar mejor, necesito:

1. **El error específico del workflow** (copiar y pegar desde GitHub Actions)
2. **El step que falla** (¿Configurar SSH? ¿Copiar archivos? ¿Ejecutar deploy?)
3. **Los logs del servidor** (si es posible)

---

## 🚀 Solución Temporal: Deploy Manual

Mientras diagnosticamos, puedes hacer deploy manual:

```powershell
# Desde Windows
.\scripts\utils\deploy-ssh.ps1 -SSH_HOST "31.97.54.148"
```

Esto te permitirá ver el error en tiempo real y continuar trabajando mientras arreglamos el workflow automático.

