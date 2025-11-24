# ✅ Resumen de Configuración de Deploy - DobackSoft

## 🎯 Estado Actual

✅ **Clave SSH generada y configurada**
✅ **Clave pública copiada al servidor**
✅ **Conexión SSH funciona con IP directa: `31.97.54.148`**

---

## 📋 Secrets para GitHub

Configura estos secrets en: https://github.com/hermoso92/dobackv2/settings/secrets/actions

| Nombre | Valor | Notas |
|--------|-------|-------|
| **SSH_PRIVATE_KEY** | [Clave privada completa] | Ya está en tu portapapeles |
| **SSH_HOST** | `31.97.54.148` | **Usar IP directa** (el dominio no funciona para SSH) |
| **SSH_USER** | `root` | |
| **SSH_PORT** | `22` | |
| **APP_DIR** | `/root/dobacksoft` | |
| **PRODUCTION_API_URL** | `https://srv844849.hstgr.cloud:9998` | Puedes usar dominio aquí |
| **BACKEND_URL** | `https://srv844849.hstgr.cloud:9998` | Puedes usar dominio aquí |
| **FRONTEND_URL** | `https://srv844849.hstgr.cloud` | Puedes usar dominio aquí |

---

## 🔧 Comandos Útiles

### **Conectar al servidor:**
```powershell
ssh root@31.97.54.148
```

### **Probar conexión:**
```powershell
ssh root@31.97.54.148 "echo 'Conexion exitosa'"
```

### **Clonar repositorio en el servidor:**
```bash
# En el servidor
cd /root
git clone https://github.com/hermoso92/dobackv2.git dobacksoft
cd dobacksoft
```

---

## 📝 Próximos Pasos

### **1. Configurar Secrets en GitHub** ✅
- Ve a: https://github.com/hermoso92/dobackv2/settings/secrets/actions
- Añade los 8 secrets de la tabla arriba
- **IMPORTANTE:** Usa `31.97.54.148` para SSH_HOST (no el dominio)

### **2. Clonar repositorio en el servidor**
```bash
ssh root@31.97.54.148
cd /root
git clone https://github.com/hermoso92/dobackv2.git dobacksoft
```

### **3. Copiar script de deploy**
```powershell
# Desde Windows
scp scripts/utils/deploy-server.sh.example root@31.97.54.148:/root/dobacksoft/deploy.sh

# En el servidor, hacer ejecutable
ssh root@31.97.54.148 "chmod +x /root/dobacksoft/deploy.sh"
```

### **4. Configurar variables de entorno en el servidor**
```bash
# En el servidor
nano /root/dobacksoft/.env
```

Añadir:
```env
NODE_ENV=production
DATABASE_URL=postgresql://usuario:password@localhost:5432/dobacksoft
JWT_SECRET=tu_secret_jwt_muy_seguro
PRODUCTION_API_URL=https://srv844849.hstgr.cloud:9998
PORT=9998
```

### **5. Hacer primer push para activar deploy**
```powershell
# En Windows
git add .
git commit -m "🚀 Configurar deploy automático"
git push origin main
```

---

## ✅ Verificación

Después de configurar todo, verifica:

1. **Secrets en GitHub:** 8 secrets configurados
2. **Repositorio en servidor:** `/root/dobacksoft` existe
3. **Script deploy.sh:** Existe y es ejecutable
4. **Variables de entorno:** `.env` configurado
5. **GitHub Actions:** Workflow se ejecuta al hacer push

---

## 🚨 Notas Importantes

- **SSH_HOST:** Usa la IP `31.97.54.148` (no el dominio) para conexiones SSH
- **URLs públicas:** Puedes usar el dominio `srv844849.hstgr.cloud` para las URLs
- **Puerto SSH:** 22 (estándar)
- **Usuario:** root

---

## 📚 Documentación Relacionada

- [Guía de Despliegue Completa](./DESPLIEGUE_WINDOWS_A_UBUNTU_VPS.md)
- [Configuración de Secrets](./CONFIGURACION_SECRETS_GITHUB.md)
- [Configuración de GitHub Actions](./GITHUB_ACTIONS_SETUP.md)

