# 🔓 Abrir Puerto VNC en Hostinger

El puerto 5902 está bloqueado por el firewall de Hostinger. Necesitas abrirlo desde el panel de control.

---

## 📋 Pasos para Abrir el Puerto 5902

### **1. Acceder al Panel de Hostinger**

1. Ve a: https://hpanel.hostinger.com/
2. Inicia sesión con tus credenciales

### **2. Abrir Firewall/Red**

1. Busca la sección **"Firewall"** o **"Network"** o **"Security"**
2. O busca tu VPS en la lista y haz clic en **"Manage"**

### **3. Agregar Regla de Firewall**

1. Busca **"Firewall Rules"** o **"Port Rules"** o **"Inbound Rules"**
2. Haz clic en **"Add Rule"** o **"Add Port"**
3. Configura:
   - **Puerto:** `5902`
   - **Protocolo:** `TCP`
   - **Acción:** `Allow` o `Permit`
   - **Origen:** `0.0.0.0/0` (todas las IPs) o tu IP específica
4. Guarda la regla

### **4. Verificar**

Después de agregar la regla, espera 1-2 minutos y prueba conectarte de nuevo a:
- `31.97.54.148:2` o `31.97.54.148:5902`

---

## 🔍 Alternativa: Verificar en el Panel

Si no encuentras la opción de firewall, busca:
- **"Security"** → **"Firewall"**
- **"Network"** → **"Ports"**
- **"VPS Settings"** → **"Firewall"**
- **"Advanced"** → **"Firewall Rules"**

---

## ⚠️ Si No Puedes Abrir el Puerto

Si no puedes abrir el puerto en Hostinger, usa el túnel SSH:

```powershell
cd "C:\Users\Cosigein SL\Desktop\DobackSoft\scripts\utils"
.\conectar-vnc-persistente.ps1
```

Luego conéctate a `localhost:59000` con tu cliente VNC.

---

**Nota:** Algunos proveedores de VPS bloquean ciertos puertos por seguridad. Si Hostinger no permite abrir el puerto 5902, el túnel SSH es la única opción.

