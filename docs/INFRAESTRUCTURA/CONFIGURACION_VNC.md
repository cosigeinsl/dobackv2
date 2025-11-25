# 🖥️ Configuración de VNC en Ubuntu (Producción)

Guía completa para configurar y usar VNC de forma segura en el servidor Ubuntu de DobackSoft.

---

## 📋 Índice

1. [Instalación y Configuración](#instalación-y-configuración)
2. [Conexión Segura mediante Túnel SSH](#conexión-segura-mediante-túnel-ssh)
3. [Configuración como Servicio Systemd](#configuración-como-servicio-systemd)
4. [Solución de Problemas](#solución-de-problemas)

---

## 🔧 Instalación y Configuración

### **Método Automático (Recomendado)**

Ejecuta el script de configuración desde Windows:

```powershell
# Desde la carpeta del proyecto
cd scripts/utils
.\configurar-y-conectar-vnc.ps1
```

Este script:
- ✅ Instala XFCE4 y TigerVNC si no están instalados
- ✅ Configura la contraseña VNC para el usuario `doback`
- ✅ Crea el archivo `xstartup` para XFCE
- ✅ Configura VNC como servicio systemd
- ✅ Inicia el servicio automáticamente
- ✅ Crea un túnel SSH para conexión segura

### **Método Manual**

Si prefieres configurar manualmente:

```bash
# 1. Conectar al servidor
ssh root@31.97.54.148

# 2. Copiar script de configuración
scp scripts/utils/configurar-vnc-completo.sh root@31.97.54.148:/root/

# 3. Ejecutar script
ssh root@31.97.54.148 "chmod +x /root/configurar-vnc-completo.sh && bash /root/configurar-vnc-completo.sh"
```

---

## 🔒 Conexión Segura mediante Túnel SSH

**IMPORTANTE:** VNC está configurado con `-localhost` para seguridad. Esto significa que **NO puedes conectarte directamente** desde fuera del servidor. Debes usar un **túnel SSH**.

### **Desde Windows (PowerShell)**

```powershell
# Crear túnel SSH
ssh -L 59000:localhost:5902 doback@31.97.54.148
```

**Explicación:**
- `-L 59000:localhost:5902`: Redirige el puerto local `59000` al puerto `5902` (VNC display :2) del servidor
- `doback@31.97.54.148`: Usuario y servidor

**Luego:**
1. Abre tu cliente VNC (TightVNC, RealVNC, UltraVNC)
2. Conéctate a: `localhost:59000`
3. Usa la contraseña: `cosigein2025?`

### **Desde Linux/macOS**

```bash
ssh -L 59000:localhost:5902 doback@31.97.54.148
```

### **Usando PuTTY (Windows)**

1. Abre PuTTY
2. Ve a **Connection → SSH → Tunnels**
3. **Source port:** `59000`
4. **Destination:** `localhost:5902`
5. Click **Add**
6. Conecta normalmente a `doback@31.97.54.148`
7. Abre tu cliente VNC y conéctate a `localhost:59000`

---

## ⚙️ Configuración como Servicio Systemd

VNC está configurado como servicio systemd para que se inicie automáticamente al arrancar el servidor.

### **Comandos Útiles**

```bash
# Ver estado del servicio
systemctl status vncserver@2.service

# Iniciar servicio
systemctl start vncserver@2.service

# Detener servicio
systemctl stop vncserver@2.service

# Reiniciar servicio
systemctl restart vncserver@2.service

# Ver logs
journalctl -u vncserver@2.service -f

# Habilitar inicio automático
systemctl enable vncserver@2.service

# Deshabilitar inicio automático
systemctl disable vncserver@2.service
```

### **Archivo de Configuración**

El servicio está definido en: `/etc/systemd/system/vncserver@.service`

**Características:**
- ✅ Se inicia automáticamente al arrancar el servidor
- ✅ Usa `-localhost` para seguridad (solo conexiones locales)
- ✅ Resolución: 1366x768
- ✅ Profundidad de color: 24 bits

---

## 🔍 Solución de Problemas

### **Problema: "Cannot connect to VNC server"**

**Causa:** El túnel SSH no está activo o el servicio VNC no está corriendo.

**Solución:**
```bash
# Verificar que el servicio está activo
systemctl status vncserver@2.service

# Si no está activo, iniciarlo
systemctl start vncserver@2.service

# Verificar que el puerto está escuchando
netstat -tlnp | grep 5902
# o
ss -tlnp | grep 5902
```

### **Problema: "Connection refused" al usar túnel SSH**

**Causa:** El puerto local está en uso o el túnel no se creó correctamente.

**Solución:**
```powershell
# Verificar si el puerto local está en uso (Windows)
Get-NetTCPConnection -LocalPort 59000

# Si está en uso, usar otro puerto
ssh -L 59001:localhost:5902 doback@31.97.54.148
```

### **Problema: "Authentication failed"**

**Causa:** Contraseña VNC incorrecta.

**Solución:**
```bash
# Cambiar contraseña VNC
su - doback
vncpasswd
# Ingresa la nueva contraseña
```

### **Problema: "Black screen" o escritorio no carga**

**Causa:** El archivo `xstartup` no está configurado correctamente.

**Solución:**
```bash
# Verificar archivo xstartup
cat /home/doback/.vnc/xstartup

# Si está mal, recrearlo
su - doback
cat > ~/.vnc/xstartup << 'EOF'
#!/bin/bash
unset SESSION_MANAGER
unset DBUS_SESSION_BUS_ADDRESS
[ -x /etc/vnc/xstartup ] && exec /etc/vnc/xstartup
[ -r $HOME/.Xresources ] && xrdb $HOME/.Xresources
x-window-manager &
startxfce4 &
EOF
chmod +x ~/.vnc/xstartup

# Reiniciar servicio
systemctl restart vncserver@2.service
```

### **Problema: "Service failed to start"**

**Causa:** Conflicto con sesión VNC existente o permisos incorrectos.

**Solución:**
```bash
# Detener todas las sesiones VNC
su - doback
vncserver -kill :2

# Verificar permisos
ls -la ~/.vnc/
chmod 600 ~/.vnc/passwd
chmod +x ~/.vnc/xstartup

# Reiniciar servicio
systemctl restart vncserver@2.service

# Ver logs detallados
journalctl -u vncserver@2.service -n 50
```

---

## 📊 Información de Conexión

| Parámetro | Valor |
|-----------|-------|
| **Usuario** | `doback` |
| **Display** | `:2` |
| **Puerto VNC** | `5902` (5900 + 2) |
| **Puerto Local (Túnel)** | `59000` (configurable) |
| **Contraseña** | `cosigein2025?` |
| **Entorno de Escritorio** | XFCE4 |
| **Resolución** | 1366x768 |
| **Profundidad de Color** | 24 bits |

---

## 🔐 Seguridad

### **¿Por qué usar `-localhost`?**

VNC no cifra las conexiones. Al usar `-localhost`, solo se permiten conexiones desde el mismo servidor. Luego, usas un túnel SSH cifrado para conectarte desde tu máquina local.

**Ventajas:**
- ✅ Conexión cifrada mediante SSH
- ✅ No necesitas abrir el puerto 5902 en el firewall
- ✅ Solo usuarios con acceso SSH pueden usar VNC
- ✅ Protección contra ataques de fuerza bruta

### **Recomendaciones Adicionales**

1. **Cambiar contraseña regularmente:**
   ```bash
   su - doback
   vncpasswd
   ```

2. **Usar claves SSH en lugar de contraseñas:**
   - Ya configurado en el servidor

3. **Limitar acceso SSH:**
   - Solo desde IPs conocidas (si es posible)

---

## 📝 Referencias

- [Guía DigitalOcean: VNC en Ubuntu 20.04](https://www.digitalocean.com/community/tutorials/how-to-install-and-configure-vnc-on-ubuntu-20-04)
- [Documentación TigerVNC](https://tigervnc.org/)
- [Documentación XFCE](https://xfce.org/)

---

**Última actualización:** 2025-11-24

