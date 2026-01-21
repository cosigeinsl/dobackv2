# ⚡ EJECUTA ESTO URGENTEMENTE

El backend NO está corriendo correctamente. Necesito que **TÚ** lo inicies manualmente.

---

## 🚨 PASO 1: DETENER TODO

Abre PowerShell en la carpeta del proyecto y ejecuta:

```powershell
Get-Process -Name "node" -ErrorAction SilentlyContinue | Stop-Process -Force
```

---

## 🚀 PASO 2: INICIAR CON EL SCRIPT OFICIAL

```powershell
.\iniciar.ps1
```

**Espera 30 segundos** hasta que arranquen backend y frontend.

---

## 🧪 PASO 3: PROBAR PUNTOS NEGROS

1. Ve a la página de **Puntos Negros**
2. **Recarga con Ctrl+Shift+R**
3. Abre la consola (F12)
4. **COPIA Y ENVÍAME** el error COMPLETO si sigue fallando

---

## 📋 VERIFICACIÓN

### ✅ Debe aparecer en el backend:
```
info: Servidor iniciado en 0.0.0.0:9998
```

### ❌ NO debe aparecer:
```
error de sintaxis en o cerca de «[»
```

---

## 🔍 SI SIGUE FALLANDO

Envíame EXACTAMENTE:
1. **Última línea del backend** que mencione "hotspots" o "ranking"
2. **Error completo de la consola del navegador** (F12)
3. **Captura de la ventana backend** con los últimos mensajes

---

**EJECUTA `.\iniciar.ps1` AHORA Y ESPERA 30 SEGUNDOS.**

Después prueba Puntos Negros y dime qué pasa.
