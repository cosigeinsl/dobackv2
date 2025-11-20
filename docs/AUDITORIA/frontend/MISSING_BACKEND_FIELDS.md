# ⚠️ CAMPOS FALTANTES EN BACKEND - FASE 10

**Fecha:** 2025-01-15  
**Objetivo:** Documentar cálculos que aún no tienen soporte en el backend y deben implementarse

---

## 📋 RESUMEN

Durante la corrección de los 72 cálculos NEGADOS, se identificaron varios casos donde el frontend realiza cálculos porque el backend no proporciona los valores agregados necesarios.

**Estado:** Estos cálculos están marcados con comentarios `❌ PROHIBIDO` y `TODO` en el código, pero se mantienen temporalmente para que la UI funcione.

---

## 🔴 CAMPOS CRÍTICOS FALTANTES

### **1. Resúmenes Diarios Agregados**

**Archivo:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`  
**Líneas:** 544-553, 575

**Cálculos que deben moverse al backend:**
- `totalDistanceKm` - Suma de distancias de sesiones por día/vehículo
- `totalDurationSeconds` - Suma de duraciones de sesiones por día/vehículo
- `avgSpeed` - Velocidad promedio correcta (distancia total / tiempo total, NO promedio de promedios)

**Endpoint necesario:**
```
GET /api/telemetry-v2/sessions/daily-summary
Query params: vehicleId, from, to
Response: {
  summaries: [{
    vehicleId: string,
    date: string,
    totalDistanceKm: number,  // ✅ Suma calculada en backend
    totalDurationSeconds: number,  // ✅ Suma calculada en backend
    avgSpeed: number,  // ✅ Calculado correctamente: distancia total / tiempo total
    maxSpeed: number,
    totalEvents: number,
    severity: { grave, moderada, leve }
  }]
}
```

**Prioridad:** ALTA  
**Razón:** El promedio de promedios (`avgSpeedSum / sessionCount`) es matemáticamente incorrecto. Debe calcularse como `distancia total / tiempo total`.

---

### **2. Porcentajes de Rotativo**

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/GeofencesReportTab.tsx`  
**Líneas:** 915, 920, 930

**Cálculos que deben moverse al backend:**
- `rotativoMissingPercentage` - Porcentaje de muestras sin rotativo
- `sessionClave2RotativoPercentage` - Porcentaje de rotativo en clave 2
- `sessionClave5RotativoPercentage` - Porcentaje de rotativo en clave 5

**Endpoint necesario:**
```
GET /api/kpis/geofences-report/session/:sessionId
Response: {
  ...
  rotativoMissingPercentage: number,  // ✅ Ya calculado (0-100)
  sessionClave2RotativoPercentage: number | null,  // ✅ Ya calculado (0-100)
  sessionClave5RotativoPercentage: number | null,  // ✅ Ya calculado (0-100)
  ...
}
```

**Prioridad:** MEDIA  
**Razón:** Actualmente el backend devuelve `rotativoMissingRatio` (0-1) y el frontend multiplica por 100. El backend debe devolver directamente el porcentaje (0-100).

---

### **3. Agregaciones de Geofences Report**

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/hooks/useDashboardExport.ts`  
**Líneas:** 776, 832, 456

**Cálculos que deben moverse al backend:**
- `distance` - Suma de distancias por vehículo en reporte de geofences
- `rotativoRatio` - Porcentaje de rotativo por clave operativa
- `rotativoRatio` - Porcentaje de rotativo en excesos de velocidad

**Endpoint necesario:**
```
GET /api/kpis/geofences-report
Response: {
  vehicles: [{
    ...
    totalDistanceKm: number,  // ✅ Suma calculada en backend
    resumen: [{
      ...
      rotativoPercentage: number,  // ✅ Ya calculado (0-100)
    }]
  }]
}
```

**Prioridad:** MEDIA  
**Razón:** Estas agregaciones deberían calcularse en el backend para mantener consistencia.

---

### **4. Tiempo Máximo de Rotativo**

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/GeofencesReportTab.tsx`  
**Línea:** 337

**Cálculo que debe moverse al backend:**
- `longestRotativoOnMinutes` - Duración máxima de intervalo con rotativo encendido

**Endpoint necesario:**
```
GET /api/kpis/geofences-report/session/:sessionId
Response: {
  ...
  longestRotativoOnMinutes: number,  // ✅ Ya calculado
  ...
}
```

**Prioridad:** BAJA  
**Razón:** Es un cálculo simple que puede mantenerse en frontend si no afecta métricas críticas.

---

## 📊 RESUMEN DE PRIORIDADES

| Prioridad | Campo | Archivo | Línea |
|-----------|-------|---------|-------|
| **ALTA** | `totalDistanceKm`, `totalDurationSeconds`, `avgSpeed` (resúmenes diarios) | `SessionsAndRoutesView.tsx` | 544-553, 575 |
| **MEDIA** | `rotativoMissingPercentage`, `sessionClave2RotativoPercentage` | `GeofencesReportTab.tsx` | 915, 920 |
| **MEDIA** | `distance`, `rotativoRatio` (geofences report) | `useDashboardExport.ts` | 776, 832, 456 |
| **BAJA** | `longestRotativoOnMinutes` | `GeofencesReportTab.tsx` | 337 |

---

## ✅ ACCIONES RECOMENDADAS

1. **Implementar endpoint de resúmenes diarios** (Prioridad ALTA)
   - Calcular `totalDistanceKm`, `totalDurationSeconds` en backend
   - Calcular `avgSpeed` correctamente: `distancia total / tiempo total`

2. **Modificar endpoints de geofences** (Prioridad MEDIA)
   - Devolver porcentajes (0-100) en lugar de ratios (0-1)
   - Agregar `totalDistanceKm` por vehículo

3. **Actualizar frontend** (Después de backend)
   - Eliminar todos los cálculos marcados con `❌ PROHIBIDO`
   - Usar valores del backend directamente

---

**Documento generado:** `docs/AUDITORIA/frontend/MISSING_BACKEND_FIELDS.md`  
**Fecha:** 2025-01-15

