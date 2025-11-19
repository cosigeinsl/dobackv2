# 🔍 INSTRUCCIONES: VALIDACIÓN DE SUBIDA MASIVA

**Objetivo:** Verificar que después de borrar todo y hacer una subida masiva, todos los cálculos se realizan correctamente.

---

## 📋 PROCESO DE VALIDACIÓN

### Paso 1: Borrar Datos (Opcional)

Si quieres validar desde cero, puedes borrar datos específicos:

```sql
-- ⚠️ CUIDADO: Esto borra datos. Solo ejecutar si es necesario.
-- DELETE FROM stability_events WHERE session_id IN (SELECT id FROM "Session" WHERE "organizationId" = 'tu-org-id');
-- DELETE FROM operational_state_segments WHERE "sessionId" IN (SELECT id FROM "Session" WHERE "organizationId" = 'tu-org-id');
-- DELETE FROM "GpsMeasurement" WHERE "sessionId" IN (SELECT id FROM "Session" WHERE "organizationId" = 'tu-org-id');
-- DELETE FROM "StabilityMeasurement" WHERE "sessionId" IN (SELECT id FROM "Session" WHERE "organizationId" = 'tu-org-id');
-- DELETE FROM "RotativoMeasurement" WHERE "sessionId" IN (SELECT id FROM "Session" WHERE "organizationId" = 'tu-org-id');
```

**Nota:** No es necesario borrar datos para validar. El script valida el estado actual.

---

### Paso 2: Realizar Subida Masiva

1. Sube archivos a través del frontend o API
2. Espera a que se procesen completamente
3. Verifica logs para confirmar que no hay errores

---

### Paso 3: Ejecutar Validación

```bash
# Validar todas las sesiones de la organización
npx ts-node --esm backend/src/scripts/auditoria/validacion-subida-masiva.ts

# Validar un vehículo específico
npx ts-node --esm backend/src/scripts/auditoria/validacion-subida-masiva.ts <vehicleId>
```

---

## ✅ QUÉ VALIDA EL SCRIPT

### 1. Sesiones en BD
- ✅ Verifica que hay sesiones creadas
- ✅ Muestra las 10 más recientes

### 2. GPS Persistido
- ✅ Cuenta puntos GPS por sesión
- ✅ Identifica sesiones sin GPS
- ✅ Calcula promedio de GPS por sesión

### 3. Estabilidad Persistida
- ✅ Cuenta mediciones de estabilidad por sesión
- ✅ Identifica sesiones sin estabilidad
- ✅ Calcula promedio de mediciones por sesión

### 4. Rotativo Persistido
- ✅ Cuenta mediciones de rotativo por sesión
- ✅ Identifica sesiones sin rotativo
- ✅ Calcula promedio de mediciones por sesión

### 5. Segmentos Operacionales
- ✅ Cuenta segmentos por sesión
- ✅ Verifica distribución de claves (0, 1, 2, 3, 5)
- ✅ Identifica sesiones sin segmentos

### 6. Eventos de Estabilidad
- ✅ Cuenta eventos por sesión
- ✅ Verifica clasificación por severity (graves, moderadas, leves)
- ✅ Identifica eventos sin severity

### 7. KPIs Calculados
- ✅ Calcula distancia desde GPS (Haversine)
- ✅ Calcula tiempos desde segmentos operacionales
- ✅ Calcula eventos por severidad
- ✅ Valida que todos los cálculos son correctos

---

## 📊 INTERPRETACIÓN DE RESULTADOS

### ✅ Estado OK
- Todos los datos están presentes
- Todos los cálculos son correctos
- No hay discrepancias

### ⚠️ Estado WARNING
- Algunas sesiones sin datos (puede ser normal)
- Algunas sesiones sin segmentos (usar script de regeneración)
- Eventos sin severity (se calcula desde SI)

### ❌ Estado ERROR
- No hay datos en BD
- Errores en cálculos
- Datos inconsistentes

---

## 🔧 CORRECCIONES DISPONIBLES

### Si hay sesiones sin segmentos:

```bash
# Regenerar todas las sesiones sin segmentos
npx ts-node --esm backend/src/scripts/utils/regenerar-segmentos-sesiones.ts

# Regenerar una sesión específica
npx ts-node --esm backend/src/scripts/utils/regenerar-segmentos-sesiones.ts <sessionId>
```

---

## 📄 REPORTE GENERADO

El script genera un reporte en:
`docs/AUDITORIA/VALIDACION_SUBIDA_MASIVA.json`

**Contenido:**
- Timestamp de validación
- Resultados de cada validación
- Datos detallados por paso
- Discrepancias encontradas
- Resumen general

---

## ✅ RESULTADO ESPERADO

Después de una subida masiva correcta, deberías ver:

- ✅ Sesiones creadas
- ✅ GPS persistido en todas las sesiones
- ✅ Estabilidad persistida en la mayoría de sesiones
- ✅ Rotativo persistido en todas las sesiones
- ✅ Segmentos generados en la mayoría de sesiones
- ✅ Eventos generados en sesiones con inestabilidad
- ✅ KPIs calculados correctamente

**Si todo está OK, el sistema funciona a la perfección.**

---

**Última actualización:** 2025-11-18

