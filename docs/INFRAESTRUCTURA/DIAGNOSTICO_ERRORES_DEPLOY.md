# 🔍 Diagnóstico de Errores en Deploy Automático

## ❌ Errores Comunes y Soluciones

### **1. Error: "Permission denied (publickey)"**

**Causa:** La clave SSH privada no está configurada correctamente o no coincide con la pública en el servidor.

**Solución:**
1. Verifica que `SSH_PRIVATE_KEY` en GitHub contiene la clave privada COMPLETA (con líneas BEGIN y END)
2. Verifica que la clave pública está en el servidor:
   ```bash
   ssh root@31.97.54.148 "cat ~/.ssh/authorized_keys"
   ```
3. Si falta, añádela:
   ```bash
   ssh root@31.97.54.148
   echo "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIA/qbGlvPTJ3A1XeD4Bwn8iatz3ukWdqn2Hg+zFiqDwg ahermoso@rugexport.de" >> ~/.ssh/authorized_keys
   chmod 600 ~/.ssh/authorized_keys
   ```

---

### **2. Error: "deploy.sh: No such file or directory"**

**Causa:** El script `deploy.sh` no existe en el servidor.

**Solución:**
```bash
# Copiar script de deploy
scp scripts/utils/deploy-server.sh.example root@31.97.54.148:/root/dobacksoft/deploy.sh

# Hacer ejecutable
ssh root@31.97.54.148 "chmod +x /root/dobacksoft/deploy.sh"
```

---

### **3. Error: "scp: No such file or directory"**

**Causa:** El directorio de destino no existe en el servidor.

**Solución:**
```bash
# Crear directorios necesarios
ssh root@31.97.54.148 "mkdir -p /root/dobacksoft/backend /root/dobacksoft/frontend/dist"
```

---

### **4. Error: "npm: command not found"**

**Causa:** Node.js no está instalado en el servidor.

**Solución:**
```bash
ssh root@31.97.54.148
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
```

---

### **5. Error: "pm2: command not found"**

**Causa:** PM2 no está instalado globalmente.

**Solución:**
```bash
ssh root@31.97.54.148
npm install -g pm2
```

---

### **6. Error: "Database connection failed"**

**Causa:** PostgreSQL no está corriendo o las credenciales son incorrectas.

**Solución:**
```bash
# Verificar que PostgreSQL está corriendo
ssh root@31.97.54.148 "sudo systemctl status postgresql"

# Verificar conexión
ssh root@31.97.54.148 "sudo -u postgres psql -c 'SELECT version();'"

# Verificar archivo .env
ssh root@31.97.54.148 "cat /root/dobacksoft/.env"
```

---

### **7. Error: "Port 9998 already in use"**

**Causa:** El puerto 9998 ya está siendo usado por otro proceso.

**Solución:**
```bash
# Ver qué está usando el puerto
ssh root@31.97.54.148 "sudo lsof -i :9998"

# Detener proceso si es necesario
ssh root@31.97.54.148 "sudo kill -9 PID"
```

---

### **8. Error en Health Check**

**Causa:** El backend no está respondiendo o no está corriendo.

**Solución:**
```bash
# Verificar PM2
ssh root@31.97.54.148 "pm2 list"

# Ver logs
ssh root@31.97.54.148 "pm2 logs dobacksoft-backend --lines 50"

# Reiniciar manualmente si es necesario
ssh root@31.97.54.148 "cd /root/dobacksoft/backend && pm2 restart dobacksoft-backend"
```

---

## 🔍 Cómo Ver Logs Detallados

### **En GitHub Actions:**

1. Ve a: https://github.com/hermoso92/dobackv2/actions
2. Click en el workflow fallido
3. Click en el job que falló (ej: "Deploy a Producción")
4. Expande cada step para ver los logs detallados

### **En el Servidor:**

```bash
# Conectar al servidor
ssh root@31.97.54.148

# Ver logs de PM2
pm2 logs dobacksoft-backend --lines 100

# Ver logs del sistema
journalctl -u nginx -f

# Ver logs del deploy
cd /root/dobacksoft
tail -f logs/*.log
```

---

## ✅ Checklist de Verificación

Antes de reportar un error, verifica:

- [ ] Todos los secrets están configurados en GitHub (8 secrets)
- [ ] La clave SSH privada está completa (con BEGIN y END)
- [ ] La clave SSH pública está en `~/.ssh/authorized_keys` del servidor
- [ ] El directorio `/root/dobacksoft` existe en el servidor
- [ ] El script `deploy.sh` existe y es ejecutable
- [ ] Node.js está instalado (`node --version`)
- [ ] PM2 está instalado (`pm2 --version`)
- [ ] PostgreSQL está corriendo (`systemctl status postgresql`)
- [ ] El archivo `.env` existe y tiene las variables correctas
- [ ] Los puertos 9998 y 80 no están bloqueados

---

## 🆘 Si Nada Funciona

1. **Ejecutar deploy manualmente:**
   ```bash
   ssh root@31.97.54.148
   cd /root/dobacksoft
   ./deploy.sh
   ```

2. **Verificar cada paso manualmente:**
   - ¿Se clonó el repositorio?
   - ¿Se instalaron las dependencias?
   - ¿Se construyó el frontend?
   - ¿Se ejecutaron las migraciones?
   - ¿PM2 está corriendo?

3. **Revisar logs completos:**
   ```bash
   ssh root@31.97.54.148 "cd /root/dobacksoft && find . -name '*.log' -exec tail -50 {} \;"
   ```

---

## 📞 Información para Reportar Error

Si necesitas ayuda, proporciona:

1. **Logs del workflow de GitHub Actions** (copiar y pegar)
2. **Salida de comandos de verificación:**
   ```bash
   ssh root@31.97.54.148 "pm2 list && node --version && npm --version"
   ```
3. **Contenido de `.env`** (sin contraseñas):
   ```bash
   ssh root@31.97.54.148 "cat /root/dobacksoft/.env | grep -v PASSWORD"
   ```

