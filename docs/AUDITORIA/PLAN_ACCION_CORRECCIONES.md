# 🔧 PLAN DE ACCIÓN - CORRECCIONES AUDITORÍA

**Fecha:** 2025-11-17  
**Prioridad:** Alta, Media, Baja

Este documento detalla el plan de acción para corregir las inconsistencias detectadas en la auditoría técnica.

---

## 🔴 ALTA PRIORIDAD

### 1. Verificar Filtro organizationId en stability.ts

**Problema:** El endpoint `stability.ts` puede no tener filtro `organizationId`, lo que podría permitir exposición de datos entre organizaciones.

**Impacto:** 🔴 **CRÍTICO** - Seguridad de datos

**Acción:**
1. Revisar `backend/src/routes/stability.ts`
2. Verificar que todos los queries incluyan `organizationId`
3. Agregar middleware de validación si falta
4. Probar con usuarios de diferentes organizaciones

**Archivos a revisar:**
- `backend/src/routes/stability.ts`
- `backend/src/middleware/validateOrganization.ts`

**Estimación:** 1-2 horas

**Responsable:** Desarrollador backend

---

### 2. Verificar Filtro organizationId en panel.ts

**Problema:** Similar al anterior, `panel.ts` puede no tener filtro `organizationId`.

**Impacto:** 🔴 **CRÍTICO** - Seguridad de datos

**Acción:**
1. Revisar `backend/src/routes/panel.ts`
2. Verificar que todos los queries incluyan `organizationId`
3. Agregar middleware de validación si falta
4. Probar con usuarios de diferentes organizaciones

**Archivos a revisar:**
- `backend/src/routes/panel.ts`
- `backend/src/middleware/validateOrganization.ts`

**Estimación:** 1-2 horas

**Responsable:** Desarrollador backend

---

## 🟡 MEDIA PRIORIDAD

### 3. Unificar calculateVehicleKPI para usar Segmentos

**Problema:** `calculateVehicleKPI.ts` calcula tiempos desde puntos GPS en lugar de usar segmentos operacionales, lo que puede causar discrepancias.

**Impacto:** 🟡 **MEDIO** - Consistencia de datos

**Acción:**
1. Revisar `backend/src/services/calculateVehicleKPI.ts`
2. Modificar para usar `operational_state_segments` en lugar de calcular desde GPS
3. Usar las mismas funciones que `KPICalculationService`:
   - `calculateTimeInParkFromSegments()`
   - `calculateTimeInWorkshopFromSegments()`
4. Actualizar cálculo de Clave 2 y 5 para usar segmentos
5. Probar con datos reales y comparar resultados

**Código actual (líneas 122-148):**
```typescript
// ❌ Calcula desde puntos GPS
for (let i = 0; i < gpsPoints.length - 1; i++) {
    const intervalo = (p2.timestamp.getTime() - p1.timestamp.getTime()) / 60000;
    // ... cálculo por zona
}
```

**Código propuesto:**
```typescript
// ✅ Usar segmentos operacionales
const timeInPark = await this.calculateTimeInParkFromSegments(sessionIds);
const timeInWorkshop = await this.calculateTimeInWorkshopFromSegments(sessionIds);
const clave2 = await this.calculateClave2FromSegments(sessionIds);
const clave5 = await this.calculateClave5FromSegments(sessionIds);
```

**Archivos a modificar:**
- `backend/src/services/calculateVehicleKPI.ts`

**Archivos de referencia:**
- `backend/src/services/KPICalculationService.ts` (líneas 434-472)

**Estimación:** 3-4 horas

**Responsable:** Desarrollador backend

**Nota:** Verificar que no se rompa compatibilidad con código que usa este servicio.

---

### 4. Documentar Fórmulas Centralizadas

**Problema:** Las fórmulas están dispersas en el código sin documentación centralizada.

**Impacto:** 🟡 **MEDIO** - Mantenibilidad

**Acción:**
1. ✅ **COMPLETADO** - Ver `docs/AUDITORIA/FORMULAS_CENTRALIZADAS.md`
2. Crear referencia en código principal
3. Agregar comentarios JSDoc en funciones críticas
4. Actualizar documentación cuando se modifiquen fórmulas

**Archivos:**
- ✅ `docs/AUDITORIA/FORMULAS_CENTRALIZADAS.md` (creado)

**Estimación:** 1 hora (ya completado)

---

## 🟢 BAJA PRIORIDAD

### 5. Completar Exportación PDF

**Problema:** La exportación PDF puede estar incompleta para algunas pestañas (panel, estabilidad, telemetría, sesiones).

**Impacto:** 🟢 **BAJO** - Funcionalidad incompleta

**Acción:**
1. Revisar `backend/src/routes/pdfExport.ts`
2. Identificar qué pestañas no tienen exportación
3. Implementar exportación para pestañas faltantes
4. Probar exportación en todas las pestañas

**Archivos a revisar:**
- `backend/src/routes/pdfExport.ts`
- `frontend/src/components/*/ExportButton.tsx` (si existe)

**Estimación:** 4-6 horas

**Responsable:** Desarrollador full-stack

---

### 6. Corregir Script de Auditoría (CanMeasurement)

**Problema:** El script de auditoría tiene error al acceder a `CanMeasurement`.

**Impacto:** 🟢 **MUY BAJO** - Solo afecta al script de auditoría

**Acción:**
1. Revisar nombre del modelo en Prisma schema
2. Corregir acceso en `scripts/auditoria/auditoria-completa.ts`
3. Probar script nuevamente

**Archivos a modificar:**
- `scripts/auditoria/auditoria-completa.ts` (línea ~467)

**Estimación:** 15 minutos

**Responsable:** Desarrollador backend

---

## 📋 CHECKLIST DE IMPLEMENTACIÓN

### Fase 1: Seguridad (Alta Prioridad)
- [ ] Revisar `stability.ts` y agregar filtro `organizationId` si falta
- [ ] Revisar `panel.ts` y agregar filtro `organizationId` si falta
- [ ] Probar con usuarios de diferentes organizaciones
- [ ] Documentar cambios

### Fase 2: Consistencia (Media Prioridad)
- [ ] Modificar `calculateVehicleKPI.ts` para usar segmentos
- [ ] Probar con datos reales
- [ ] Comparar resultados antes/después
- [ ] Actualizar tests si existen

### Fase 3: Funcionalidad (Baja Prioridad)
- [ ] Completar exportación PDF
- [ ] Corregir script de auditoría
- [ ] Documentar mejoras

---

## 🧪 PLAN DE PRUEBAS

### Pruebas de Seguridad
1. Crear dos organizaciones de prueba
2. Crear usuarios en cada organización
3. Verificar que no pueden ver datos de la otra organización
4. Probar endpoints: `/api/stability/*`, `/api/panel/*`

### Pruebas de Consistencia
1. Seleccionar sesión con datos completos
2. Calcular KPIs con método antiguo (GPS)
3. Calcular KPIs con método nuevo (segmentos)
4. Comparar resultados
5. Verificar que diferencias sean mínimas (<5%)

### Pruebas de Funcionalidad
1. Probar exportación PDF en todas las pestañas
2. Verificar que PDFs se generan correctamente
3. Verificar que contienen datos esperados

---

## 📊 MÉTRICAS DE ÉXITO

### Seguridad
- ✅ 100% de endpoints con filtro `organizationId`
- ✅ 0 casos de exposición de datos entre organizaciones

### Consistencia
- ✅ `calculateVehicleKPI` usa segmentos operacionales
- ✅ Diferencias <5% entre métodos antiguo y nuevo
- ✅ Todos los servicios usan las mismas fórmulas base

### Funcionalidad
- ✅ Exportación PDF disponible en todas las pestañas
- ✅ Scripts de auditoría funcionan correctamente

---

## 📝 NOTAS

- Todas las correcciones deben ser probadas antes de merge
- Documentar cambios en CHANGELOG
- Actualizar documentación si es necesario
- Considerar impacto en código existente

---

**Última actualización:** 2025-11-17  
**Próxima revisión:** Después de implementar correcciones de alta prioridad

