# 🔍 Guía de Verificación: SIF (Índice de Estabilidad Frontal)

## 📋 Resumen de Implementación

SIF (Índice de Estabilidad Frontal) ha sido implementado en:
- ✅ Backend: Cálculo, almacenamiento y detección de eventos
- ✅ Frontend: Visualización en gráficos
- ✅ Base de datos: Campo `sif` en `StabilityMeasurement`

---

## 🗄️ 1. Verificar en Base de Datos

### Consulta SQL Directa

```sql
-- Verificar que SIF se está guardando en mediciones
SELECT 
    id,
    timestamp,
    si,
    sif,  -- ✅ Campo nuevo
    ay,   -- Aceleración longitudinal (usada para calcular SIF)
    az,   -- Aceleración vertical (usada para calcular SIF)
    session_id
FROM stability_measurement
WHERE sif IS NOT NULL
ORDER BY timestamp DESC
LIMIT 20;
```

### Verificar eventos frontales detectados

```sql
-- Verificar eventos con riesgo de vuelco frontal
SELECT 
    id,
    timestamp,
    type,
    severity,
    si,
    turn_direction,
    lateral_accel,
    longitudinal_accel
FROM stability_events
WHERE type LIKE '%FRONTAL%' OR type LIKE '%VUELCO_FRONTAL%'
ORDER BY timestamp DESC
LIMIT 20;
```

---

## 🌐 2. Verificar en Frontend

### Opción 1: Página de Estabilidad (Recomendado)

1. **Navegar a:** `http://localhost:5174/estabilidad` (o la URL de tu frontend)
2. **Seleccionar:**
   - Un vehículo
   - Una sesión con datos de estabilidad
3. **En el gráfico:**
   - Abrir el selector de variables
   - Buscar en "Métricas de Estabilidad"
   - Activar **"Índice de Estabilidad Frontal (SIF)"**
   - Debería aparecer una línea naranja en el gráfico

### Opción 2: Comparador de Sesiones

1. **Navegar a:** `http://localhost:5174/comparacion` (si existe)
2. **Seleccionar dos sesiones**
3. **Verificar que SIF aparece como variable disponible**

---

## 🔧 3. Verificar en Backend (API)

### Endpoint: Obtener Mediciones de Estabilidad

```bash
# Obtener mediciones de una sesión (debe incluir sif)
GET http://localhost:9998/api/sessions/{sessionId}/stability-measurements

# Ejemplo con curl:
curl -X GET "http://localhost:9998/api/sessions/abc123/stability-measurements" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "X-Organization-Id: YOUR_ORG_ID"
```

**Respuesta esperada:**
```json
{
  "success": true,
  "data": [
    {
      "id": "...",
      "timestamp": "2025-01-15T10:00:00Z",
      "si": 0.85,
      "sif": 0.92,  // ✅ Campo nuevo
      "ax": 0.5,
      "ay": -2.1,
      "az": 9.81,
      ...
    }
  ]
}
```

### Endpoint: Eventos de Estabilidad

```bash
# Verificar eventos frontales detectados
GET http://localhost:9998/api/stability-events?limit=50

# Filtrar solo eventos frontales:
GET http://localhost:9998/api/stability-events?type=RIESGO_VUELCO_FRONTAL
```

**Respuesta esperada:**
```json
{
  "success": true,
  "data": [
    {
      "id": "...",
      "type": "RIESGO_VUELCO_FRONTAL,FRENADA_SEVERA",
      "severity": "GRAVE",
      "si": 0.15,
      "timestamp": "2025-01-15T10:05:00Z",
      ...
    }
  ]
}
```

---

## 🧪 4. Verificar con Scripts

### Script de Verificación de SIF

Crear archivo: `scripts/verify_sif.ts`

```typescript
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function verifySIF() {
    console.log('🔍 Verificando implementación de SIF...\n');

    // 1. Verificar que hay mediciones con SIF
    const measurementsWithSIF = await prisma.stabilityMeasurement.count({
        where: { sif: { not: null } }
    });

    console.log(`📊 Mediciones con SIF: ${measurementsWithSIF}`);

    // 2. Verificar eventos frontales
    const frontalEvents = await prisma.stability_events.count({
        where: {
            type: { contains: 'FRONTAL' }
        }
    });

    console.log(`🚨 Eventos frontales detectados: ${frontalEvents}`);

    // 3. Mostrar ejemplos
    const examples = await prisma.stabilityMeasurement.findMany({
        where: { sif: { not: null } },
        take: 5,
        orderBy: { timestamp: 'desc' },
        select: {
            id: true,
            timestamp: true,
            si: true,
            sif: true,
            ay: true,
            az: true
        }
    });

    console.log('\n📋 Ejemplos de mediciones con SIF:');
    examples.forEach((m, i) => {
        console.log(`${i + 1}. SI: ${m.si?.toFixed(3)}, SIF: ${m.sif?.toFixed(3)}, ay: ${m.ay?.toFixed(2)}, az: ${m.az?.toFixed(2)}`);
    });

    await prisma.$disconnect();
}

verifySIF().catch(console.error);
```

**Ejecutar:**
```bash
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
npx ts-node scripts/verify_sif.ts
```

---

## 📊 5. Verificar Cálculo de SIF

### Test Manual del Cálculo

```typescript
// Probar el cálculo directamente
import { calculateSIF } from './backend/src/utils/sifCalculator';

// Ejemplo: Frenada fuerte (ay negativo grande)
const result = calculateSIF({
    ay: -4.5,  // Frenada de 4.5 m/s²
    az: 9.81,  // Gravedad
    k1: 1.15,
    k4: 1.1,
    h: 1.3
});

console.log('SIF calculado:', result);
// Debería mostrar: { sif: ~0.65, phi1F: ~0.43 rad, ... }
```

---

## ✅ Checklist de Verificación

### Backend
- [ ] Campo `sif` existe en tabla `stability_measurement`
- [ ] Mediciones nuevas tienen `sif` calculado
- [ ] Eventos con tipo `RIESGO_VUELCO_FRONTAL` se detectan
- [ ] Eventos con tipo `VUELCO_FRONTAL_CRITICO` se detectan cuando SIF < 0.17

### Frontend
- [ ] Variable "Índice de Estabilidad Frontal (SIF)" aparece en selector
- [ ] Línea naranja de SIF se muestra en gráfico
- [ ] SIF tiene valores entre 0 y 1
- [ ] SIF se actualiza correctamente al cambiar de sesión

### API
- [ ] Endpoint de mediciones devuelve campo `sif`
- [ ] Endpoint de eventos muestra eventos frontales
- [ ] Datos de correlación incluyen `sif`

---

## 🐛 Solución de Problemas

### Problema: SIF es null en todas las mediciones

**Causa:** Mediciones antiguas no tienen SIF calculado.

**Solución:**
1. Subir un archivo nuevo de estabilidad
2. O ejecutar script de recálculo (si existe)

### Problema: SIF no aparece en frontend

**Causa:** Datos no incluyen SIF o mapper no lo procesa.

**Solución:**
1. Verificar que el backend devuelve `sif` en la respuesta
2. Verificar que `stabilityDataMapper.ts` incluye `sif`
3. Limpiar caché del navegador

### Problema: No se detectan eventos frontales

**Causa:** Condiciones no se cumplen (SI > SIF o SIF < 0.17).

**Solución:**
1. Verificar que hay mediciones con SI > SIF
2. Verificar que hay mediciones con SIF < 0.17
3. Revisar logs del backend para ver detección

---

## 📝 Notas

- **SIF se calcula automáticamente** al parsear archivos de estabilidad
- **SIF se almacena** en cada medición nueva
- **Eventos frontales** se detectan durante la generación de eventos
- **Visualización** requiere seleccionar la variable en el gráfico

---

**Última actualización:** 2025-01-XX
