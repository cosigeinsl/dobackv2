# 🚀 REINICIAR PARA ACTIVAR DATOS REALES

## ⚠️ IMPORTANTE

El **widget de Salud de Flota NO aparece** porque el backend aún no tiene las nuevas rutas cargadas.

---

## ✅ SOLUCIÓN: REINICIAR BACKEND

```powershell
# Opción 1: Reiniciar todo (recomendado)
.\iniciar.ps1

# Opción 2: Solo reiniciar backend
# 1. Cerrar ventana del backend (Ctrl+C)
# 2. Ejecutar:
cd backend
npm run dev
```

---

## 🔍 QUÉ ESPERAR DESPUÉS DEL REINICIO

### Widget de Salud de Flota aparecerá con:
- ✅ Vehículos Activos HOY (calculado desde BD real)
- ✅ Disponibilidad % (calculado desde BD real)
- ✅ Tiempo Respuesta (mock temporal)
- ✅ Comparativas: AYER, SEMANA, OBJETIVO

### Widget de ROI mostrará:
- ✅ Ahorros reales (basados en sesiones últimas)
- ✅ Costes reales (basados en eventos de estabilidad)
- ✅ ROI calculado desde datos reales

---

## 📊 LAYOUT COMPLETO (4 WIDGETS)

```
┌────────────────────────────────────────────────┐
│          🔴 ALERTAS CRÍTICAS (3)              │
├───────────────────────┬────────────────────────┤
│  🚗 SALUD DE FLOTA   │  🧠 PREDICCIONES IA   │
│  (HOY vs AYER etc)   │  (72h adelante)       │
├───────────────────────┴────────────────────────┤
│          💰 IMPACTO ECONÓMICO ROI             │
└────────────────────────────────────────────────┘
```

---

## 🐛 SI SIGUE SIN APARECER

### Verifica en DevTools (F12):
1. Pestaña **Console** → busca errores de JavaScript
2. Pestaña **Network** → busca llamada a `/api/executive-dashboard/fleet-health`
   - Si aparece **404** → Backend no reinició correctamente
   - Si aparece **500** → Error en el servicio
   - Si no aparece → Frontend no está llamando

### Logs del Backend:
```powershell
# Ver últimas líneas del log
Get-Content backend\*.log -Tail 50
```

---

## 📝 ENDPOINTS QUE DEBEN FUNCIONAR

```http
GET /api/executive-dashboard/fleet-health
→ Devuelve métricas de salud de flota

GET /api/executive-dashboard/roi
→ Devuelve métricas de ROI económico
```

---

## ✅ CHECKLIST POST-REINICIO

- [ ] Backend arrancó sin errores
- [ ] Frontend recargado (F5)
- [ ] Aparecen 4 widgets (no solo 3)
- [ ] Salud de Flota muestra datos
- [ ] DevTools Network muestra llamadas exitosas (200 OK)

---

**REINICIA AHORA CON `.\iniciar.ps1`** 🚀
