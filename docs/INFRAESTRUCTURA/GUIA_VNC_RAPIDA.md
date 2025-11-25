# 🖥️ Guía Rápida: Iniciar VNC después de Reinicio

Guía rápida para iniciar VNC después de reiniciar el servidor.

---

## 📋 Índice

1. [Inicio Rápido (Recomendado)](#inicio-rápido-recomendado)
2. [Configurar Auto-Inicio](#configurar-auto-inicio)
3. [Inicio Manual](#inicio-manual)
4. [Solución de Problemas](#solución-de-problemas)

---

## 🚀 Inicio Rápido (Recomendado)

### **Desde Windows (PowerShell)**

```powershell
cd "C:\Users\Cosigein SL\Desktop\DobackSoft\scripts\utils"
.\iniciar-vnc-desde-windows-rapido.ps1
```

Este script:
- ✅ Verifica si VNC está corriendo
- ✅ Si no está, lo inicia automáticamente
- ✅ Crea el túnel SSH
- ✅ Te indica cómo conectarte

**Luego:**
1. Abre tu cliente VNC
2. Conéctate a: `localhost:59000`
3. Contraseña: `cosigein2025?`

### **Desde el Servidor (SSH)**

```bash
ssh root@31.97.54.148
bash /root/iniciar-vnc-rapido.sh
```

---

## ⚙️ Configurar Auto-Inicio

Para que VNC se inicie automáticamente al reiniciar el servidor:

### **Opción 1: Desde Windows**

```powershell
# Copiar script al servidor
scp scripts/utils/configurar-vnc-auto-inicio.sh root@31.97.54.148:/root/

# Ejecutar
ssh root@31.97.54.148 "chmod +x /root/configurar-vnc-auto-inicio.sh && bash /root/configurar-vnc-auto-inicio.sh"
```

### **Opción 2: Directamente en el Servidor**

```bash
ssh root@31.97.54.148
cd /root/dobacksoft
git pull origin main
chmod +x scripts/utils/configurar-vnc-auto-inicio.sh
bash scripts/utils/configurar-vnc-auto-inicio.sh
```

**Después de esto:**
- VNC se iniciará automáticamente al reiniciar el servidor
- Solo necesitarás crear el túnel SSH para conectarte

---

## 🔧 Inicio Manual

### **1. Iniciar VNC en el Servidor**

```bash
# Conectarse al servidor
ssh root@31.97.54.148

# Iniciar VNC
su - doback -c 'vncserver -kill :2 2>/dev/null || true'
sleep 2
su - doback -c 'vncserver :2 -geometry 1366x768 -depth 24 -localhost'
```

### **2. Crear Túnel SSH desde Windows**

```powershell
ssh -i "$env:USERPROFILE\.ssh\id_ed25519" -L 59000:localhost:5902 -C -N root@31.97.54.148
```

**O usar el script:**
```powershell
cd "C:\Users\Cosigein SL\Desktop\DobackSoft\scripts\utils"
.\conectar-vnc-tunel.ps1
```

### **3. Conectar con Cliente VNC**

- **Host:** `localhost:59000`
- **Contraseña:** `cosigein2025?`

---

## 🔍 Solución de Problemas

### **Problema: "VNC NO está corriendo"**

**Solución:**
```bash
# En el servidor
ssh root@31.97.54.148
bash /root/iniciar-vnc-rapido.sh
```

### **Problema: "Puerto 59000 en uso"**

**Solución:**
```powershell
# Cerrar conexión anterior
Get-Process | Where-Object {$_.ProcessName -like "*ssh*"} | Stop-Process

# O usar otro puerto
ssh -L 59001:localhost:5902 -C -N root@31.97.54.148
# Luego conectar a localhost:59001
```

### **Problema: "Cannot connect to VNC server"**

**Verificar:**
1. ¿VNC está corriendo en el servidor?
   ```bash
   ssh root@31.97.54.148 "ps aux | grep -E '[X]tigervnc.*:2' | grep doback"
   ```

2. ¿El túnel SSH está activo?
   ```powershell
   netstat -an | findstr "59000"
   ```

3. ¿El puerto 5902 está escuchando en el servidor?
   ```bash
   ssh root@31.97.54.148 "ss -tlnp | grep 5902"
   ```

### **Problema: "Session startup exited too early"**

**Solución:**
```bash
# Verificar archivo xstartup
ssh root@31.97.54.148 "cat /home/doback/.vnc/xstartup"

# Si está corrupto, recrearlo
ssh root@31.97.54.148 "bash /root/iniciar-vnc-rapido.sh"
```

### **Problema: VNC no inicia automáticamente después de reinicio**

**Solución:**
```bash
# Verificar que el servicio está habilitado
ssh root@31.97.54.148 "systemctl is-enabled vncserver@2.service"

# Si no está habilitado, configurarlo
ssh root@31.97.54.148 "bash /root/configurar-vnc-auto-inicio.sh"
```

---

## 📝 Comandos Útiles

### **En el Servidor:**

```bash
# Ver estado de VNC
ps aux | grep -E '[X]tigervnc.*:2' | grep doback

# Ver puerto
ss -tlnp | grep 5902

# Ver logs
tail -f /home/doback/.vnc/*:2.log

# Reiniciar VNC
systemctl restart vncserver@2.service

# Ver estado del servicio
systemctl status vncserver@2.service

# Ver logs del servicio
journalctl -u vncserver@2.service -f
```

### **Desde Windows:**

```powershell
# Verificar túnel SSH
netstat -an | findstr "59000"

# Crear túnel SSH
ssh -L 59000:localhost:5902 -C -N root@31.97.54.148

# Iniciar VNC y crear túnel (todo en uno)
.\iniciar-vnc-desde-windows-rapido.ps1
```

---

## 📊 Información de Conexión

| Parámetro | Valor |
|-----------|-------|
| **Usuario VNC** | `doback` |
| **Display** | `:2` |
| **Puerto VNC** | `5902` (localhost) |
| **Puerto Local (Túnel)** | `59000` |
| **Contraseña VNC** | `cosigein2025?` |
| **Servidor** | `31.97.54.148` |

---

## 🎯 Flujo Recomendado

### **Primera Vez:**
1. Configurar auto-inicio: `configurar-vnc-auto-inicio.sh`
2. Listo, VNC se iniciará automáticamente

### **Después de Reinicio:**
1. Ejecutar: `.\iniciar-vnc-desde-windows-rapido.ps1`
2. Conectar con cliente VNC a `localhost:59000`

### **Si VNC no inicia automáticamente:**
1. Ejecutar: `.\iniciar-vnc-desde-windows-rapido.ps1`
2. El script lo iniciará automáticamente

---

**Última actualización:** 2025-11-24

