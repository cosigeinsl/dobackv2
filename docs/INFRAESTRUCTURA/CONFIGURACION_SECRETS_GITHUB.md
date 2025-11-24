# 🔐 Configuración de Secrets en GitHub - DobackSoft

Guía para configurar los secrets necesarios para el deploy automático.

---

## 📋 Secrets Necesarios

### **Información del Servidor:**
- **SSH_HOST:** `srv844849.hstgr.cloud`
- **SSH_USER:** `root`
- **SSH_PORT:** `22` (por defecto)
- **APP_DIR:** `/root/dobacksoft` (o `/home/deploy/dobacksoft` si creas usuario deploy)

---

## ⚠️ IMPORTANTE: Clave SSH Privada vs Pública

**La clave que compartiste parece ser la CLAVE PÚBLICA:**
```
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAICHIUv3f2RTTUJPZE8P2zFCecaXEgMhX2F++0QZI0sNj jlopezcosigein.es
```

**Para GitHub Actions necesitas la CLAVE PRIVADA**, que se ve así:
```
-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW...
[muchas líneas más]
-----END OPENSSH PRIVATE KEY-----
```

---

## 🔧 Paso 1: Obtener la Clave Privada SSH

### **Opción A: Si ya tienes la clave privada en tu Windows**

```powershell
# Buscar archivos de clave SSH
Get-ChildItem C:\Users\$env:USERNAME\.ssh\*id_ed25519* | Select-Object Name, FullName

# Ver contenido de la clave privada (si existe)
Get-Content C:\Users\$env:USERNAME\.ssh\id_ed25519
```

### **Opción B: Generar nueva clave SSH específica para deploy**

```powershell
# Generar nueva clave SSH
ssh-keygen -t ed25519 -C "github-actions-deploy" -f C:\Users\$env:USERNAME\.ssh\github_actions_deploy

# NO usar contraseña (presionar Enter cuando pregunte)
```

**Luego copiar la clave pública al servidor:**

```powershell
# Mostrar clave pública
Get-Content C:\Users\$env:USERNAME\.ssh\github_actions_deploy.pub

# Copiar al servidor (usando contraseña temporalmente)
type C:\Users\$env:USERNAME\.ssh\github_actions_deploy.pub | ssh root@srv844849.hstgr.cloud "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys && chmod 700 ~/.ssh"
```

**Cuando pida contraseña, usar:** `Cosigein2025?`

### **Opción C: Usar la clave existente del servidor**

Si la clave pública que compartiste ya está en el servidor, necesitas encontrar la clave privada correspondiente en tu máquina Windows.

---

## 📋 Paso 2: Configurar Secrets en GitHub

1. Ve a tu repositorio: https://github.com/hermoso92/dobackv2
2. Click en **Settings**
3. En el menú lateral: **Secrets and variables** → **Actions**
4. Click en **"New repository secret"**

### **Secret 1: SSH_PRIVATE_KEY**

```
Nombre: SSH_PRIVATE_KEY
Valor: [Pega aquí el contenido COMPLETO de tu clave privada SSH]

Formato esperado:
-----BEGIN OPENSSH PRIVATE KEY-----
[contenido]
-----END OPENSSH PRIVATE KEY-----
```

**Para obtener el valor en Windows:**
```powershell
# Si generaste nueva clave:
Get-Content C:\Users\$env:USERNAME\.ssh\github_actions_deploy | Set-Clipboard

# O si usas clave existente:
Get-Content C:\Users\$env:USERNAME\.ssh\id_ed25519 | Set-Clipboard
```

### **Secret 2: SSH_HOST**

```
Nombre: SSH_HOST
Valor: srv844849.hstgr.cloud
```

### **Secret 3: SSH_USER**

```
Nombre: SSH_USER
Valor: root
```

### **Secret 4: SSH_PORT** (opcional)

```
Nombre: SSH_PORT
Valor: 22
```

### **Secret 5: APP_DIR**

```
Nombre: APP_DIR
Valor: /root/dobacksoft
```

### **Secret 6: PRODUCTION_API_URL**

```
Nombre: PRODUCTION_API_URL
Valor: https://srv844849.hstgr.cloud:9998
# O si tienes dominio: https://api.tudominio.com
```

### **Secret 7: BACKEND_URL**

```
Nombre: BACKEND_URL
Valor: https://srv844849.hstgr.cloud:9998
# O si tienes dominio: https://api.tudominio.com
```

### **Secret 8: FRONTEND_URL**

```
Nombre: FRONTEND_URL
Valor: https://srv844849.hstgr.cloud
# O si tienes dominio: https://tudominio.com
```

---

## ✅ Verificar Configuración

### **Lista de Secrets que debes tener:**

- [ ] SSH_PRIVATE_KEY
- [ ] SSH_HOST
- [ ] SSH_USER
- [ ] APP_DIR
- [ ] PRODUCTION_API_URL
- [ ] BACKEND_URL
- [ ] FRONTEND_URL
- [ ] SSH_PORT (opcional)

---

## 🧪 Probar Conexión SSH

### **Desde Windows (PowerShell):**

```powershell
# Probar conexión con clave privada
ssh -i C:\Users\$env:USERNAME\.ssh\github_actions_deploy root@srv844849.hstgr.cloud

# O si usas clave por defecto:
ssh root@srv844849.hstgr.cloud
```

**Si funciona, deberías poder conectarte sin contraseña.**

---

## 📝 Notas Importantes

1. **NUNCA compartas la clave privada públicamente**
2. **La clave privada debe mantenerse secreta**
3. **GitHub Actions usará la clave privada automáticamente**
4. **Una vez configurado, no necesitarás la contraseña para deploy**

---

## 🚀 Siguiente Paso

Una vez configurados los secrets:
1. Clonar repositorio en el servidor
2. Configurar script de deploy
3. Hacer primer push para activar deploy automático

