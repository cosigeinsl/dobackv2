# Plan de Acción Inmediata: Mejoras DobackSoft

**Basado en:** `docs/AUDITORIA_ESTADO_ACTUAL_DOBACKSOFT.md`  
**Fecha:** 2025-01-XX  
**Prioridad:** Alta

---

## 🎯 OBJETIVO

Implementar las correcciones críticas identificadas en la auditoría para unificar el sistema y corregir discrepancias antes de añadir nuevas funcionalidades.

---

## 📋 TAREAS PRIORITARIAS (Alta Prioridad)

### TAREA 1: Verificar Dirección de Giro

**Problema:**
- Discrepancia entre firmware y DobackSoft en interpretación de `ax`
- Firmware: `ax > 0` = inclinación hacia DERECHA (riesgo vuelco DERECHA)
- DobackSoft: `ax > 0` = giro a DERECHA

**Acciones:**
1. [ ] Revisar datos reales de sesiones con eventos conocidos
2. [ ] Comparar `ax` vs `roll` en eventos de giro
3. [ ] Verificar con físicos/ingenieros la interpretación correcta
4. [ ] Decidir si usar `ax` o `roll` para determinar dirección
5. [ ] Documentar decisión en `backend/src/utils/imuAxesMapping.ts`
6. [ ] Actualizar `calcularDireccionManiobra()` si es necesario
7. [ ] Actualizar tests para reflejar decisión

**Archivos afectados:**
- `backend/src/services/EventDetectorWithGPS.ts` (función `calcularDireccionManiobra`)
- `backend/src/utils/imuAxesMapping.ts` (documentación)
- `backend/src/services/EventDetectorWithGPS.test.ts` (tests)

**Esfuerzo estimado:** 1-2 días  
**Responsable:** Por asignar

---

### TAREA 2: Unificar Detectores

**Problema:**
- Múltiples detectores activos en diferentes rutas
- `/api/generate-events/session/:id` → `EventDetectorWithGPS`
- `/api/generate-events` → `generateStabilityEventsForSession` (LEGACY)
- Inconsistencia en tipos de eventos generados

**Acciones:**
1. [ ] Decidir detector canónico (recomendado: `EventDetectorWithGPS`)
2. [ ] Actualizar `/api/generate-events` para usar `EventDetectorWithGPS`
3. [ ] Deprecar `generateStabilityEventsForSession` o marcarlo como legacy
4. [ ] Actualizar `UploadPostProcessor` para usar detector canónico
5. [ ] Actualizar `AutoSessionProcessor` para usar detector canónico
6. [ ] Actualizar `BulkProcessingService` para usar detector canónico
7. [ ] Documentar decisión en `EventDetectorFactory.ts`
8. [ ] Crear migración para regenerar eventos con detector canónico (opcional)

**Archivos afectados:**
- `backend/src/routes/generateEvents.ts`
- `backend/src/services/upload/UploadPostProcessor.ts`
- `backend/src/services/AutoSessionProcessor.ts`
- `backend/src/services/BulkProcessingService.ts`
- `backend/src/services/EventDetectorFactory.ts`

**Esfuerzo estimado:** 2-3 días  
**Responsable:** Por asignar

---

### TAREA 3: Corregir Unidades en Migración

**Problema:**
- Migración backfill (009) usa umbrales en mg (50, 200)
- Código actual usa umbrales en m/s² (0.5, 2.0)
- Inconsistencia puede causar errores en eventos antiguos

**Acciones:**
1. [ ] Verificar en qué unidades está `details->>'ax'` en BD actual
2. [ ] Si está en mg: Corregir migración para convertir a m/s²
3. [ ] Si está en m/s²: Corregir migración para usar umbrales correctos
4. [ ] Crear script de verificación para eventos existentes
5. [ ] Documentar conversión en comentarios de migración
6. [ ] Ejecutar migración corregida en desarrollo
7. [ ] Verificar resultados antes de producción

**Archivos afectados:**
- `database/migrations/009_add_turn_direction_fields.sql`
- Crear script de verificación: `scripts/verify_turn_direction_units.ts`

**Esfuerzo estimado:** 1 día  
**Responsable:** Por asignar

---

## 📊 TAREAS DE MEDIA PRIORIDAD (Siguiente Sprint)

### TAREA 4: Añadir SIF (Índice de Estabilidad Frontal)

**Problema:**
- Firmware calcula SIF, DobackSoft no
- Fórmula: `SIF = 1 - k1 * (phi1F/phi1critF)` donde `phi1F = abs(atan(ay/az))`

**Acciones:**
1. [ ] Añadir campo `sif` a `StabilityMeasurement` schema
2. [ ] Implementar cálculo de SIF en parser o servicio
3. [ ] Almacenar SIF en mediciones
4. [ ] Usar SIF para detectar eventos frontales
5. [ ] Añadir SIF a visualizaciones frontend
6. [ ] Añadir tests

**Esfuerzo estimado:** 2-3 días

---

### TAREA 5: Añadir Clasificación Descriptiva

**Problema:**
- GENERADOR INFORMES tiene 6 tipos descriptivos
- DobackSoft solo tiene tipos técnicos

**Acciones:**
1. [ ] Implementar función `classifyEventDescriptively()` basada en GENERADOR INFORMES
2. [ ] Añadir campo `classification` a `stability_events`
3. [ ] Integrar en `EventDetectorWithGPS`
4. [ ] Mostrar clasificación en frontend
5. [ ] Añadir a reportes

**Esfuerzo estimado:** 2-3 días

---

### TAREA 6: Añadir Generación Word

**Problema:**
- Solo se genera PDF
- GENERADOR INFORMES genera Word (.docx)

**Acciones:**
1. [ ] Instalar biblioteca `docx`
2. [ ] Crear servicio `WordReportBuilder.ts`
3. [ ] Implementar estructura similar a GENERADOR INFORMES
4. [ ] Incluir gráficas incrustadas
5. [ ] Añadir endpoint para descargar Word
6. [ ] Añadir opción en frontend

**Esfuerzo estimado:** 4-5 días

---

## ✅ CHECKLIST DE VERIFICACIÓN

### Antes de Implementar

- [ ] Revisar auditoría completa
- [ ] Asignar responsables
- [ ] Crear ramas de desarrollo
- [ ] Configurar entorno de pruebas

### Durante Implementación

- [ ] Seguir reglas DobackSoft (varios archivos por turno OK si el objetivo es común; PRs atómicos al integrar)
- [ ] Usar `logger` en lugar de `console.log`
- [ ] Usar `config/api.ts` para endpoints
- [ ] Incluir filtro `organizationId` en requests
- [ ] Escribir tests para nuevas funcionalidades

### Después de Implementar

- [ ] Ejecutar tests existentes
- [ ] Verificar en desarrollo
- [ ] Revisar código (code review)
- [ ] Actualizar documentación
- [ ] Desplegar en staging
- [ ] Verificar en staging
- [ ] Desplegar en producción

---

## 📈 MÉTRICAS DE ÉXITO

### Tarea 1 (Dirección de Giro)
- ✅ Decisión documentada sobre interpretación correcta
- ✅ Función actualizada y tests pasando
- ✅ Eventos existentes verificados

### Tarea 2 (Unificar Detectores)
- ✅ Un solo detector usado en todas las rutas
- ✅ Detector legacy deprecado o eliminado
- ✅ Eventos generados consistentes

### Tarea 3 (Unidades)
- ✅ Migración corregida
- ✅ Eventos existentes verificados
- ✅ Documentación actualizada

---

## 🚨 RIESGOS Y MITIGACIONES

### Riesgo 1: Cambiar dirección de giro puede afectar eventos existentes
**Mitigación:** Crear script de migración para actualizar eventos existentes

### Riesgo 2: Unificar detectores puede cambiar tipos de eventos
**Mitigación:** Comparar eventos antes/después, crear migración opcional

### Riesgo 3: Corregir unidades puede romper eventos antiguos
**Mitigación:** Verificar unidades actuales, crear script de verificación

---

## 📝 NOTAS

- Todas las tareas deben seguir las reglas DobackSoft
- Usar `iniciar.ps1` para iniciar sistema (no iniciar backend/frontend manualmente)
- Documentar decisiones técnicas en archivos correspondientes
- Mantener compatibilidad con datos existentes cuando sea posible

---

**Fin del plan de acción**
