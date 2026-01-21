# 🔍 DIAGNÓSTICO: Por Qué Se Detiene el Proceso de Regeneración

**Fecha:** 16 de enero de 2026

---

## 📊 HALLAZGOS PRINCIPALES

### 1. **Estado Actual**
- ✅ **Sesiones procesadas:** 46/206 (22.3%)
- ❌ **Sesiones sin eventos:** 160 (77.7%)
- ⚠️ **Último evento procesado:** Hace 53946 minutos (37 días) - Datos antiguos

### 2. **Problema Identificado: Sesiones Grandes**

**10 Sesiones con >50,000 mediciones:**
- ❌ **9 sesiones SIN eventos** (no procesadas)
- ✅ **1 sesión CON eventos** (procesada correctamente)

**Sesiones problemáticas:**
1. `a6b9ebcd...` - **113,720 mediciones** ❌
2. `b8abae58...` - **100,844 mediciones** ❌
3. `349fa69d...` - **69,709 mediciones** ❌
4. `a7f77fa1...` - **66,466 mediciones** ❌
5. `8d2a36a2...` - **66,428 mediciones** ❌
6. `7e9569b2...` - **65,464 mediciones** ❌
7. `49e4258a...` - **62,768 mediciones** ❌
8. `91e97fc8...` - **62,579 mediciones** ❌
9. `033f8980...` - **61,408 mediciones** ❌

**Sesión procesada correctamente:**
- `3d85319f...` - **71,509 mediciones** ✅

### 3. **Sesiones Sin Datos de Estabilidad**
- 3 sesiones sin datos de estabilidad (no se pueden procesar)
- Tienen GPS y Rotativo, pero no StabilityMeasurement

---

## 🔴 CAUSA RAÍZ

**El proceso se detiene cuando encuentra sesiones grandes porque:**

1. **Timeout de 5 minutos es insuficiente**
   - Sesiones con 100K+ mediciones requieren más tiempo
   - El procesamiento de correlación GPS + Estabilidad es costoso
   - La detección de eventos en 100K muestras toma tiempo

2. **Procesamiento en paralelo agrava el problema**
   - 3 sesiones grandes simultáneas pueden saturar recursos
   - Mayor consumo de memoria
   - Posibles deadlocks en base de datos

3. **Errores silenciosos**
   - Los errores pueden no estar siendo capturados correctamente
   - El proceso puede estar fallando sin mostrar el error

---

## ✅ SOLUCIONES PROPUESTAS

### Solución 1: Timeout Dinámico (Recomendado)

**Aumentar timeout según tamaño de sesión:**
```typescript
// Calcular timeout basado en número de mediciones
const measurementCount = await prisma.stabilityMeasurement.count({
    where: { sessionId: session.id }
});

const timeout = measurementCount > 100000 
    ? 15 * 60 * 1000  // 15 minutos para sesiones grandes
    : measurementCount > 50000
    ? 10 * 60 * 1000  // 10 minutos para sesiones medianas
    : 5 * 60 * 1000;  // 5 minutos para sesiones normales
```

### Solución 2: Procesar Sesiones Grandes Secuencialmente

**Separar sesiones grandes del procesamiento paralelo:**
```typescript
// Identificar sesiones grandes
const largeSessions = sessions.filter(s => 
    measurementCounts.get(s.id) > 50000
);

// Procesar sesiones grandes de forma secuencial
for (const session of largeSessions) {
    await processSession(session);
}

// Procesar sesiones normales en paralelo
for (let i = 0; i < normalSessions.length; i += BATCH_SIZE) {
    // ... procesamiento paralelo
}
```

### Solución 3: Procesamiento en Chunks

**Procesar sesiones grandes en chunks:**
```typescript
// Para sesiones >100K, procesar en ventanas de tiempo
const CHUNK_SIZE = 10000; // 10K mediciones por chunk
const chunks = Math.ceil(measurementCount / CHUNK_SIZE);

for (let chunk = 0; chunk < chunks; chunk++) {
    const start = chunk * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, measurementCount);
    // Procesar solo este rango de mediciones
}
```

### Solución 4: Retry con Backoff Exponencial

**Reintentar sesiones que fallan:**
```typescript
async function processWithRetry(session, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            return await processSession(session);
        } catch (error) {
            if (attempt === maxRetries) throw error;
            const delay = Math.pow(2, attempt) * 1000; // 2s, 4s, 8s
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
}
```

---

## 🚀 PLAN DE ACCIÓN INMEDIATO

### Paso 1: Procesar Sesiones Grandes Individualmente

```bash
# Procesar cada sesión grande una por una con timeout aumentado
cd backend
npx ts-node -e "
import { EventDetectorWithGPS } from './src/services/EventDetectorWithGPS';
const detector = new EventDetectorWithGPS();
const sessionId = 'a6b9ebcd-...'; // Primera sesión grande
await detector.detectarYGuardarEventos(sessionId);
"
```

### Paso 2: Modificar Script de Regeneración

**Implementar:**
1. ✅ Detección de sesiones grandes
2. ✅ Timeout dinámico
3. ✅ Procesamiento secuencial para sesiones grandes
4. ✅ Mejor logging de errores
5. ✅ Retry logic

### Paso 3: Monitorear Progreso

```bash
# Verificar progreso después de procesar sesiones grandes
npx ts-node scripts/monitor_event_regeneration.ts
```

---

## 📋 CHECKLIST DE IMPLEMENTACIÓN

- [ ] Modificar script para detectar sesiones grandes
- [ ] Implementar timeout dinámico
- [ ] Separar procesamiento: grandes (secuencial) vs normales (paralelo)
- [ ] Añadir retry logic
- [ ] Mejorar logging de errores
- [ ] Procesar las 9 sesiones grandes manualmente
- [ ] Continuar con las 151 sesiones restantes

---

## ⏱️ ESTIMACIÓN DE TIEMPO

**Sesiones grandes (9 sesiones):**
- Tiempo estimado: 15-20 minutos por sesión
- Total: ~2-3 horas

**Sesiones normales (151 sesiones):**
- Tiempo estimado: 1-2 minutos por sesión (en paralelo)
- Total: ~1-2 horas

**Tiempo total estimado:** 3-5 horas

---

**Última actualización:** 16 de enero de 2026
