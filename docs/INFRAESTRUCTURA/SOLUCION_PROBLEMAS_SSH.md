# 🔧 Solución de Problemas SSH - Connection Timeout

## ❌ Error: "Connection timed out"

Este error significa que no puedes conectarte al servidor por SSH. Posibles causas:

---

## 🔍 Diagnóstico

### **1. Verificar que el servidor está accesible:**

```powershell
# Probar ping
ping srv844849.hstgr.cloud

# Probar puerto SSH específico
Test-NetConnection -ComputerName srv844849.hstgr.cloud -Port 22
```

### **2. Verificar puerto SSH:**

Muchos servidores usan puertos SSH no estándar (2222, 22022, etc.)

**Pregunta a tu proveedor de hosting:**
- ¿Cuál es el puerto SSH configurado?
- ¿Hay algún firewall que bloquee conexiones?

---

## ✅ Soluciones

### **Opción 1: Usar puerto SSH diferente**

Si el servidor usa un puerto diferente (ej: 2222):

```powershell
# Especificar puerto con -p
type "C:\Users\Cosigein SL\.ssh\id_ed25519.pub" | ssh -p 2222 root@srv844849.hstgr.cloud "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys && chmod 700 ~/.ssh"
```

### **Opción 2: Usar panel de control del hosting**

Si tienes acceso al panel de control (cPanel, Plesk, etc.):

1. **Buscar "SSH Keys" o "Claves SSH"**
2. **Añadir clave pública manualmente:**
   - Copia el contenido de `id_ed25519.pub`
   - Pégala en el panel de control
   - Guarda

### **Opción 3: Usar FileZilla o WinSCP**

Si tienes acceso FTP/SFTP:

1. **Conectar con FileZilla/WinSCP**
2. **Navegar a:** `/root/.ssh/` (o `/home/root/.ssh/`)
3. **Crear/editar archivo:** `authorized_keys`
4. **Añadir la clave pública:**
   ```
   ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIA/qbGlvPTJ3A1XeD4Bwn8iatz3ukWdqn2Hg+zFiqDwg ahermoso@rugexport.de
   ```
5. **Ajustar permisos:**
   - `authorized_keys`: 600
   - `.ssh`: 700

### **Opción 4: Acceso desde panel de hosting**

Muchos proveedores ofrecen:
- **Terminal web** (consola en el navegador)
- **SSH desde panel de control**

Busca en tu panel de hosting:
- "Terminal"
- "SSH Access"
- "Web Terminal"
- "Console"

---

## 📋 Configuración Manual en el Servidor

Si puedes acceder al servidor de otra forma, ejecuta estos comandos:

```bash
# Crear directorio .ssh
mkdir -p ~/.ssh

# Añadir clave pública
echo "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIA/qbGlvPTJ3A1XeD4Bwn8iatz3ukWdqn2Hg+zFiqDwg ahermoso@rugexport.de" >> ~/.ssh/authorized_keys

# Ajustar permisos
chmod 600 ~/.ssh/authorized_keys
chmod 700 ~/.ssh
```

---

## 🔄 Alternativa: Usar HTTPS en lugar de SSH

Si SSH no funciona, puedes usar **HTTPS con Personal Access Token** para GitHub:

1. **Clonar con HTTPS:**
   ```bash
   git clone https://github.com/hermoso92/dobackv2.git
   ```

2. **Para GitHub Actions, usar deploy manual:**
   - En lugar de SSH, usar scripts de deploy manual
   - O configurar GitHub Actions para usar tokens

---

## 📞 Contactar Soporte del Hosting

Si nada funciona, contacta a tu proveedor de hosting (Hostinger) y pregunta:

1. **¿Cuál es el puerto SSH configurado?**
2. **¿Hay restricciones de firewall?**
3. **¿Cómo puedo acceder por SSH?**
4. **¿Ofrecen terminal web o consola?**

---

## ✅ Una vez resuelto

Cuando puedas conectarte por SSH, verifica:

```powershell
ssh root@srv844849.hstgr.cloud "echo 'Conexion exitosa'"
```

Si funciona sin contraseña, continúa con la configuración de GitHub Secrets.

