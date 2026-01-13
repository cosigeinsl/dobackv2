# Plan Final v3: Ajustes Técnicos Aplicados

**Fecha:** 13 de enero de 2026  
**Base:** Plan Corregido v2 + 6 ajustes técnicos finales

---

## ✅ ESTADO: PLAN EJECUTABLE

El plan tiene **guardarraíles reales**:
- ✅ Factory canónica (detector único)
- ✅ Unidades fijas (m/s² siempre)
- ✅ SI sin inventos (si_raw + si_clamped, NO normalized)
- ✅ Severity base inmutable
- ✅ Cache por sesión
- ✅ Stack alineado (Prisma + Tailwind)

---

## 🔧 AJUSTES TÉCNICOS FINALES (6)

### 1. FASE -1: Idempotencia en Generación de Eventos

**Problema original:**
```typescript
// Test propuesto originalmente (MAL)
it('NO debe generar eventos duplicados', async () => {
    await detector1.detectEvents(sessionId);
    await detector2.detectEvents(sessionId);  // Ejecuta 2 veces
    
    const count = await prisma.stability_events.count({ 
        where: { session_id: sessionId } 
    });
    expect(count).toBe(expectedCount);  // ❌ Solo pasa por "magia"
});
```

**Problema:** El test ejecuta dos detectores y espera que no duplique, pero no hay protección real.

**✅ SOLUCIÓN: Implementar Idempotencia por Diseño**

**Opción A: Constraint Único + Upsert**
```sql
-- En Prisma schema
model stability_events {
  // ... campos existentes
  
  @@unique([session_id, timestamp, type], name: "unique_event_per_session")
}
```

```typescript
// En EventDetectorWithGPS.ts
await prisma.stability_events.upsert({
    where: {
        unique_event_per_session: {
            session_id: sessionId,
            timestamp: evento.timestamp,
            type: evento.type
        }
    },
    create: { /* datos evento */ },
    update: { /* actualizar si existe */ }
});
```

**Opción B: Flag de Generación + Early Return**
```typescript
// En Session model
model Session {
    // ... campos existentes
    eventsGeneratedAt DateTime?
    eventsGeneratedBy String?  // 'EventDetectorWithGPS' | 'AdvancedEventDetector'
}

// En detector
async detectEvents(sessionId: string) {
    const session = await prisma.session.findUnique({
        where: { id: sessionId },
        select: { eventsGeneratedAt: true }
    });
    
    if (session.eventsGeneratedAt) {
        console.warn(`Eventos ya generados para sesión ${sessionId}`);
        return;  // Early return
    }
    
    // ... generar eventos ...
    
    await prisma.session.update({
        where: { id: sessionId },
        data: { 
            eventsGeneratedAt: new Date(),
            eventsGeneratedBy: 'EventDetectorWithGPS'
        }
    });
}
```

**Opción C: Advisory Lock (Postgres)**
```typescript
// Más complejo, solo si realmente necesitas concurrencia
await prisma.$executeRaw`SELECT pg_advisory_lock(hashtext(${sessionId}))`;
try {
    // ... generar eventos ...
} finally {
    await prisma.$executeRaw`SELECT pg_advisory_unlock(hashtext(${sessionId}))`;
}
```

**Test Correcto:**
```typescript
describe('Event Generation Idempotency', () => {
    it('debe prevenir duplicación por constraint único', async () => {
        await detector.detectEvents(sessionId);
        
        // Intentar segunda vez (debería ser upsert, no error)
        await expect(detector.detectEvents(sessionId)).resolves.not.toThrow();
        
        // Verificar que no hay duplicados
        const events = await prisma.stability_events.groupBy({
            by: ['session_id', 'timestamp', 'type'],
            _count: true,
            having: { _count: { gt: 1 } }
        });
        expect(events).toHaveLength(0);  // Ningún duplicado
    });
    
    it('debe abortar si eventsGeneratedAt existe', async () => {
        // Marcar como generado
        await prisma.session.update({
            where: { id: sessionId },
            data: { eventsGeneratedAt: new Date() }
        });
        
        const result = await detector.detectEvents(sessionId);
        expect(result).toEqual({ skipped: true, reason: 'already_generated' });
    });
});
```

**RECOMENDACIÓN:** Opción B (flag) para MVP, luego Opción A (constraint) si hay concurrencia real.

---

## 🔧 AJUSTES ADICIONALES (A, B, C, D)

### A. GPS/Rotativo Lookup por Ventana (No Timestamp Exacto)

**Problema:** `gpsIndex.get(event.timestamp.getTime())` solo funciona si timestamps coinciden exactamente al milisegundo (casi nunca).

**✅ SOLUCIÓN: Búsqueda por Ventana Temporal**

```typescript
export class ContextualEngine {
    private readonly WINDOW_MS = 500;  // Configurable
    
    /**
     * Encuentra GPS más cercano dentro de ±500ms
     */
    private findClosestGPS(
        timestamp: Date,
        gpsData: GpsMeasurement[]
    ): GpsMeasurement | null {
        const eventTime = timestamp.getTime();
        let closest: GpsMeasurement | null = null;
        let minDiff = this.WINDOW_MS + 1;
        
        // Binary search optimizado (asume gpsData ordenado por timestamp)
        for (const gps of gpsData) {
            const diff = Math.abs(gps.timestamp.getTime() - eventTime);
            
            // Fuera de ventana
            if (diff > this.WINDOW_MS) {
                // Si ya pasamos la ventana y está ordenado, break early
                if (gps.timestamp.getTime() > eventTime + this.WINDOW_MS) break;
                continue;
            }
            
            // Dentro de ventana, mantener el más cercano
            if (diff < minDiff) {
                minDiff = diff;
                closest = gps;
            }
        }
        
        return closest;
    }
    
    // Similar para rotativo
    private findClosestRotativo(
        timestamp: Date,
        rotativoData: RotativoMeasurement[]
    ): RotativoMeasurement | null {
        // Misma lógica
    }
    
    // Usar en gatherFactors
    private async gatherFactors(
        event: StabilityEvent,
        cache: SessionCache
    ): Promise<ContextualFactors> {
        const factors: ContextualFactors = {};
        
        // ✅ CORREGIDO: Búsqueda por ventana
        const gps = this.findClosestGPS(event.timestamp, cache.gpsData);
        if (gps) factors.velocidad = gps.speed;
        
        const rotativo = this.findClosestRotativo(event.timestamp, cache.rotativoData);
        if (rotativo && rotativo.state > 0) {
            factors.modoEmergencia = true;
        }
        
        // Tipo vehículo (no temporal)
        if (cache.vehicleConfig?.mass > 8000) {
            factors.tipoVehiculo = 'pesado';
        }
        
        return factors;
    }
}
```

**Test:**
```typescript
it('debe encontrar GPS más cercano dentro de ventana', () => {
    const gpsData = [
        { timestamp: new Date('2025-01-01T10:00:00.000Z'), speed: 50 },
        { timestamp: new Date('2025-01-01T10:00:00.300Z'), speed: 55 },
        { timestamp: new Date('2025-01-01T10:00:00.700Z'), speed: 60 }
    ];
    
    const event = { timestamp: new Date('2025-01-01T10:00:00.350Z') };
    const closest = findClosestGPS(event.timestamp, gpsData);
    
    expect(closest.speed).toBe(55);  // 50ms de diferencia (más cercano)
});

it('debe devolver null si no hay GPS en ventana', () => {
    const gpsData = [
        { timestamp: new Date('2025-01-01T10:00:00.000Z'), speed: 50 }
    ];
    
    const event = { timestamp: new Date('2025-01-01T10:00:02.000Z') };  // 2s después
    const closest = findClosestGPS(event.timestamp, gpsData);
    
    expect(closest).toBeNull();  // Fuera de ventana ±500ms
});
```

---

### B. Baches: Umbral Canónico en m/s² (No Empezar con Gs)

**Problema:** `const azGs = Math.abs(m.az) / 9.81; if (azGs > 1.5)` rompe principio "backend siempre m/s²".

**✅ SOLUCIÓN: Define Umbral en m/s² Primero**

```typescript
// backend/src/utils/unitsConfig.ts
export const CANONICAL_UNITS = {
    ACCEL: 'm/s²',
    GYRO: '°/s',
    ANGLE: '°',
    SI: '[0,1]'
} as const;

// UMBRALES CANÓNICOS (en m/s²)
export const IMPACT_THRESHOLDS_MS2 = {
    LEVE: 14.7,      // 1.5g
    MODERADO: 19.6,  // 2.0g
    SEVERO: 24.5     // 2.5g
} as const;

// Si prefieres leerlo como g (solo para logs)
export const IMPACT_THRESHOLDS_G = {
    LEVE: 1.5,
    MODERADO: 2.0,
    SEVERO: 2.5
} as const;

// ImpactDetectorSimple.ts
export class ImpactDetectorSimple {
    
    async detectImpacts(measurements: StabilityMeasurement[]): Promise<ImpactEvent[]> {
        const impacts: ImpactEvent[] = [];
        
        for (const m of measurements) {
            const azAbs = Math.abs(m.az);  // En m/s²
            
            // ✅ CORRECTO: Comparar primero en m/s²
            if (azAbs > IMPACT_THRESHOLDS_MS2.LEVE) {
                // Clasificar tipo
                const tipo = this.classifyImpactType(azAbs);  // Recibe m/s²
                
                // Convertir a g SOLO para logging/detalles
                const azGs = azAbs / 9.81;
                
                impacts.push({
                    timestamp: m.timestamp,
                    tipo,
                    severidad: 'LEVE',
                    valores: {
                        az: m.az,           // m/s² (original)
                        azAbs: azAbs,       // m/s² (absoluto)
                        azGs: azGs,         // g (para logs)
                        accmag: m.accmag
                    }
                });
            }
        }
        
        return this.deduplicateSimple(impacts);
    }
    
    // ✅ CORRECTO: Recibe m/s², no g
    private classifyImpactType(azAbsMs2: number): string {
        if (azAbsMs2 > IMPACT_THRESHOLDS_MS2.SEVERO) {
            return 'IMPACTO_BACHE_SEVERO';
        }
        if (azAbsMs2 > IMPACT_THRESHOLDS_MS2.MODERADO) {
            return 'IMPACTO_BACHE_MODERADO';
        }
        return 'IMPACTO_BACHE_LEVE';
    }
}
```

**Beneficio:** Nadie puede confundir unidades si todos los umbrales están en m/s² desde el principio.

---

### C. Dedupe Baches: Mantener el Más Intenso (CORREGIDO)

**Problema:** Ya documentado en Ajuste 5, pero repetir aquí para claridad.

```typescript
private deduplicateSimple(impacts: ImpactEvent[]): ImpactEvent[] {
    const deduplicated: ImpactEvent[] = [];
    let lastImpact: ImpactEvent | null = null;
    
    for (const impact of impacts) {
        if (!lastImpact) {
            deduplicated.push(impact);
            lastImpact = impact;
            continue;
        }
        
        const timeDiff = impact.timestamp.getTime() - lastImpact.timestamp.getTime();
        
        if (timeDiff > 1000) {
            // Nuevo impacto (>1s)
            deduplicated.push(impact);
            lastImpact = impact;
        } else {
            // ✅ CORREGIDO: Dentro de 1s → mantener más intenso
            const currentIntensity = Math.abs(impact.valores.azAbs);
            const lastIntensity = Math.abs(lastImpact.valores.azAbs);
            
            if (currentIntensity > lastIntensity) {
                // Reemplazar último con más intenso
                deduplicated[deduplicated.length - 1] = impact;
                lastImpact = impact;
            }
            // Si no es más intenso, se descarta (correcto)
        }
    }
    
    return deduplicated;
}
```

---

### D. Prisma Index con JSON - Solución MVP Sin SQL Manual

**Problema:** `@@index([organizationId, trainingMetadata], where: ...)` no funciona como esperas.

**✅ SOLUCIÓN MVP (Sin SQL Manual):**

```prisma
// backend/prisma/schema.prisma
model Session {
    // ... campos existentes
    
    trainingMetadata Json?
    
    // ✅ CORRECTO: Solo indexar organizationId
    @@index([organizationId])
    // NO intentar indexar Json sin GIN manual
}
```

**Query en runtime (OK para volumen bajo):**
```typescript
const sessions = await prisma.session.findMany({
    where: {
        organizationId: orgId,  // Usa índice
        trainingMetadata: {
            path: ['driverProfile'],
            equals: 'novato'
        }  // Filtro sin índice (OK para <1000 sesiones)
    }
});
```

**✅ SOLUCIÓN PERFORMANCE (Con Columnas Normalizadas - Sin SQL Manual):**

```prisma
model Session {
    // ... campos existentes
    
    // Campos normalizados para búsqueda rápida
    trainingDriverProfile    String?  // 'novato' | 'intermedio' | 'experto'
    trainingLabel            String?  // 'Conductor A'
    trainingExerciseType     String?  // 'curvas_cerradas'
    
    // JSON para metadata extra
    trainingMetadata         Json?
    
    // Índices útiles
    @@index([organizationId, trainingDriverProfile])
    @@index([organizationId, trainingExerciseType])
}
```

**Migration:**
```bash
npx prisma migrate dev --name add_training_normalized_fields
```

**Query optimizada:**
```typescript
// Rápido: usa índice en columna normalizada
const sessions = await prisma.session.findMany({
    where: {
        organizationId: orgId,
        trainingDriverProfile: 'novato'  // Indexado, rápido
    }
});
```

---

## 🔍 AJUSTES DE CALIDAD ADICIONALES

### Fase -1: Upsert Strategy

**Opción A:** Upsert con `update: { details }` (refrescar)
- **Pro:** Última versión prevalece
- **Con:** Puede mutar historia si detector cambia

**Opción B:** Upsert con `update: {}` (do nothing)
- **Pro:** Inmutable, primera versión prevalece
- **Con:** No puede corregir eventos mal clasificados

**✅ RECOMENDACIÓN MVP:**
```typescript
await prisma.stability_events.upsert({
    where: { unique_event_per_session: { ... } },
    create: { /* datos completos */ },
    update: {}  // Do nothing si existe (inmutable)
});
```

Si necesitas reprocess, crear tabla `reprocessing_log` o flag `reprocessed_at`.

---

### Fase 4: Tests con Query Counter Real

**No:** `expect(queryCount).toBe(3)` (hardcoded)  
**Sí:** `expect(queryCount).toBeLessThanOrEqual(5)` + medición real

```typescript
// Prisma middleware para contar queries
let queryCount = 0;

prisma.$use(async (params, next) => {
    queryCount++;
    return next(params);
});

// Test
queryCount = 0;
await contextualEngine.adjustEventsForSession(sessionId);

expect(queryCount).toBeLessThanOrEqual(5);  // Margen para logging/telemetría
console.log(`Queries reales: ${queryCount}`);  // Para debugging
```

---

### Fase 0: Métricas SI

**No:** "SI negativos/cero <1%" (puede variar según conducción)  
**Sí:** "100% de SI negativos/cero clasificados correctamente"

**Test corregido:**
```typescript
it('debe clasificar SI=0 como GRAVE', () => {
    const validation = validateAndNormalizeSI(0);
    expect(validation.si_clamped).toBe(0);
    
    const severity = classifySeverity(validation);
    expect(severity).toBe('GRAVE');  // 0 <= 0.20
});

it('debe clasificar SI negativo como GRAVE', () => {
    const validation = validateAndNormalizeSI(-0.15);
    expect(validation.si_clamped).toBe(0);  // Clampeado
    
    const severity = classifySeverity(validation);
    expect(severity).toBe('GRAVE');
});

it('debe reportar ratio de SI anómalos', async () => {
    const stats = await validateCoherence();
    
    console.log(`SI negativos: ${stats.siNegative} (${stats.siNegativePercent}%)`);
    console.log(`SI cero: ${stats.siZero} (${stats.siZeroPercent}%)`);
    
    // NO fallar por ratio, solo verificar clasificación correcta
    expect(stats.siNegativeClassifiedCorrectly).toBe(100);  // %
    expect(stats.siZeroClassifiedCorrectly).toBe(100);      // %
});
```

---

### 2. FASE 0: Regla Porcentaje Sin Cap 120

**Problema original:**
```typescript
if (si_raw > 1.5 && si_raw <= 120) {
    si_raw = si_raw / 100;
}
```

Esto deja fuera valores como `150`, `200` (también porcentajes).

**✅ SOLUCIÓN CORREGIDA:**
```typescript
export function validateAndNormalizeSI(rawSi: unknown): SIValidationResult {
    let si_raw = Number(rawSi);
    const warnings: string[] = [];
    
    // 1. Validar número
    if (!Number.isFinite(si_raw)) {
        return {
            si_raw: -999,
            si_clamped: 0,
            is_valid: false,
            warnings: ['SI no es numero valido']
        };
    }
    
    // 2. REGLA PORCENTAJE: Si SI > 1.5 → asumir porcentaje (SIN CAP 120)
    if (si_raw > 1.5) {
        const original = si_raw;
        si_raw = si_raw / 100;
        warnings.push(`SI convertido desde porcentaje: ${original} → ${si_raw.toFixed(3)}`);
        
        // Si tras dividir SIGUE > 1.5, warning fuerte
        if (si_raw > 1.5) {
            warnings.push(`⚠️ SI tras conversión sigue > 1.5 (${si_raw}). Revisar dato.`);
        }
    }
    
    // 3. Caso especial: SI negativo (giro extremo)
    if (si_raw < 0) {
        warnings.push(`SI negativo (${si_raw.toFixed(3)}). Giro extremo. Clampeado a 0.`);
        return {
            si_raw,
            si_clamped: 0,
            is_valid: true,
            warnings
        };
    }
    
    // 4. Caso especial: SI = 0 (inclinación crítica exacta)
    if (si_raw === 0) {
        warnings.push('SI = 0. Inclinacion critica.');
        return {
            si_raw: 0,
            si_clamped: 0,
            is_valid: true,
            warnings
        };
    }
    
    // 5. CLAMP [0, 1] - SIMPLE Y DIRECTO
    const si_clamped = Math.min(Math.max(si_raw, 0), 1);
    
    if (si_raw > 1) {
        warnings.push(`SI > 1 (${si_raw.toFixed(3)}). Clampeado a 1.`);
    }
    
    return {
        si_raw,
        si_clamped,
        is_valid: true,
        warnings
    };
}

/**
 * CLASIFICAR SEVERIDAD - USA SIEMPRE si_clamped
 */
export function classifySeverity(siValidation: SIValidationResult): Severity {
    // NUNCA llamar a normalizeSI aquí
    // Usar directamente si_clamped que ya está en [0, 1]
    
    const si = siValidation.si_clamped;
    
    if (si <= SEVERITY_THRESHOLDS.GRAVE_MAX) {
        return 'GRAVE';
    } else if (si <= SEVERITY_THRESHOLDS.MODERADA_MAX) {
        return 'MODERADA';
    } else {
        return 'LEVE';
    }
}

/**
 * GUARDAR EN BD
 */
await prisma.stability_events.create({
    data: {
        // ...
        severity: classifySeverity(siValidation),
        details: {
            si: siValidation.si_clamped,      // Para compatibilidad
            si_raw: siValidation.si_raw,      // Para análisis
            si_warnings: siValidation.warnings // Para debug
        }
    }
});

/**
 * NOTA: Si normalizeSI existe en severity.ts, marcarlo deprecated:
 * 
 * @deprecated Usar validateAndNormalizeSI + classifySeverity en su lugar
 * Esta función se mantiene solo para compatibilidad con código legacy
 */
```

**Tests adicionales:**
```typescript
it('debe convertir SI = 150 desde porcentaje', () => {
    const result = validateAndNormalizeSI(150);
    expect(result.si_clamped).toBe(1);  // 150/100 = 1.5 → clamp a 1
    expect(result.warnings).toContain('SI convertido desde porcentaje: 150 → 1.500');
});

it('debe convertir SI = 200 y alertar', () => {
    const result = validateAndNormalizeSI(200);
    expect(result.si_clamped).toBe(1);
    expect(result.warnings.some(w => w.includes('sigue > 1.5'))).toBe(true);
});
```

---

### 3. Script de Coherencia: Incrementar siZero

**Problema original:**
```typescript
const stats = {
    siNegative: 0,
    siZero: 0,  // ❌ Declarado pero nunca incrementado
    siOutOfRange: 0,
    // ...
};
```

**✅ SOLUCIÓN CORREGIDA:**
```typescript
async function validateCoherence() {
    // ... código existente ...
    
    const stats = {
        total: 0,
        siNegative: 0,
        siZero: 0,
        siOutOfRange: 0,
        axesIncoherent: 0,
        siWarnings: 0
    };
    
    for (const event of events) {
        stats.total++;
        const details = event.details as any;
        
        // Validar SI
        const siValidation = validateAndNormalizeSI(details.si);
        
        if (!siValidation.is_valid) {
            console.error(`Evento ${event.id}: SI invalido`);
        }
        
        // Contadores específicos
        if (siValidation.warnings.some(w => w.includes('negativo'))) {
            stats.siNegative++;
        }
        
        // ✅ CORREGIDO: Incrementar siZero
        if (details.si === 0 || siValidation.si_raw === 0) {
            stats.siZero++;
        }
        
        if (siValidation.warnings.length > 0) {
            stats.siWarnings++;
        }
        
        // ... resto de validaciones ...
    }
    
    // Reporte final
    console.log('\n=== RESUMEN ===');
    console.log(`Total eventos validados: ${stats.total}`);
    console.log(`SI negativos: ${stats.siNegative} (${(stats.siNegative/stats.total*100).toFixed(1)}%)`);
    console.log(`SI = 0: ${stats.siZero} (${(stats.siZero/stats.total*100).toFixed(1)}%)`);  // ✅ Ahora reporta
    console.log(`SI con warnings: ${stats.siWarnings}`);
    console.log(`Ejes incoherentes: ${stats.axesIncoherent}`);
    
    // Criterios de éxito
    if (stats.siNegative + stats.siZero > stats.total * 0.01) {
        console.warn('⚠️ >1% eventos con SI=0 o negativo. Revisar.');
    }
    
    if (stats.axesIncoherent > stats.total * 0.05) {
        console.error('❌ >5% ejes incoherentes. VALIDACION FALLIDA.');
        process.exit(1);
    }
    
    console.log('\n✅ VALIDACION EXITOSA');
}
```

---

### 4. FASE 1: Queries turnDirection Corregidas

**Problema original:**
```sql
SELECT turn_direction, COUNT(*) 
FROM stability_events 
WHERE turn_direction IS NOT NULL OR turn_direction IS NULL  -- ❌ Siempre TRUE
GROUP BY turn_direction;
```

**✅ SOLUCIÓN: 2 Queries Claras**

**A) Distribución de Valores:**
```sql
-- Muestra distribución incluyendo NULL como string
SELECT 
    COALESCE(turn_direction, 'NULL') AS direction,
    COUNT(*) as total,
    ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER(), 2) AS percentage
FROM stability_events
GROUP BY turn_direction
ORDER BY total DESC;
```

**Ejemplo output esperado:**
```
direction | total | percentage
----------|-------|------------
derecha   | 4523  | 45.23
izquierda | 4201  | 42.01
frontal   | 876   | 8.76
recto     | 354   | 3.54
NULL      | 46    | 0.46
```

**B) Ratio NULL:**
```sql
-- Calcula % de eventos sin turnDirection
SELECT
    COUNT(*) as total_events,
    SUM(CASE WHEN turn_direction IS NULL THEN 1 ELSE 0 END) as null_count,
    ROUND(100.0 * SUM(CASE WHEN turn_direction IS NULL THEN 1 ELSE 0 END) / COUNT(*), 2) as null_percentage
FROM stability_events;
```

**Criterio de éxito:**
- `null_percentage < 5%` → ✅ Bueno
- `null_percentage > 10%` → ❌ Revisar detector

**En TypeScript (script de validación):**
```typescript
async function validateTurnDirection() {
    const distribution = await prisma.$queryRaw<Array<{
        direction: string | null,
        total: number,
        percentage: number
    }>>`
        SELECT 
            COALESCE(turn_direction, 'NULL') AS direction,
            COUNT(*)::int as total,
            ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER(), 2)::float AS percentage
        FROM stability_events
        GROUP BY turn_direction
        ORDER BY total DESC
    `;
    
    console.log('\n=== Distribución turnDirection ===');
    distribution.forEach(row => {
        console.log(`${row.direction.padEnd(10)} | ${row.total.toString().padStart(6)} | ${row.percentage.toFixed(2)}%`);
    });
    
    const nullRow = distribution.find(r => r.direction === 'NULL');
    const nullPercentage = nullRow?.percentage || 0;
    
    if (nullPercentage > 5) {
        console.error(`❌ ${nullPercentage}% eventos sin turnDirection (esperado <5%)`);
        process.exit(1);
    }
    
    console.log('✅ turnDirection cobertura OK');
}
```

---

### 5. FASE 3A: Dedupe Baches - Mantener el Más Intenso

**Problema original:**
```typescript
private deduplicateSimple(impacts: ImpactEvent[]): ImpactEvent[] {
    const deduplicated: ImpactEvent[] = [];
    let lastImpact: ImpactEvent | null = null;
    
    for (const impact of impacts) {
        if (!lastImpact) {
            deduplicated.push(impact);
            lastImpact = impact;
            continue;
        }
        
        const timeDiff = impact.timestamp.getTime() - lastImpact.timestamp.getTime();
        if (timeDiff > 1000) {
            deduplicated.push(impact);
            lastImpact = impact;
        }
        // ❌ Si timeDiff <= 1000, simplemente ignora el nuevo
        // No mantiene el más intenso
    }
    
    return deduplicated;
}
```

**✅ SOLUCIÓN CORREGIDA:**
```typescript
private deduplicateSimple(impacts: ImpactEvent[]): ImpactEvent[] {
    const deduplicated: ImpactEvent[] = [];
    let lastImpact: ImpactEvent | null = null;
    
    for (const impact of impacts) {
        if (!lastImpact) {
            deduplicated.push(impact);
            lastImpact = impact;
            continue;
        }
        
        const timeDiff = impact.timestamp.getTime() - lastImpact.timestamp.getTime();
        
        if (timeDiff > 1000) {
            // Más de 1s → es un impacto nuevo
            deduplicated.push(impact);
            lastImpact = impact;
        } else {
            // Dentro de 1s → mantener el más intenso
            const currentIntensity = Math.abs(impact.valores.az);
            const lastIntensity = Math.abs(lastImpact.valores.az);
            
            if (currentIntensity > lastIntensity) {
                // Reemplazar el último con el más intenso
                deduplicated[deduplicated.length - 1] = impact;
                lastImpact = impact;
            }
            // Si no es más intenso, simplemente lo ignoramos
        }
    }
    
    return deduplicated;
}
```

**Test:**
```typescript
describe('Impact Deduplication', () => {
    it('debe mantener el impacto más intenso dentro de 1s', async () => {
        const measurements = [
            { timestamp: new Date('2025-01-01T10:00:00.000Z'), az: 18.0 },  // 1.84g
            { timestamp: new Date('2025-01-01T10:00:00.500Z'), az: 26.0 },  // 2.65g (más intenso)
            { timestamp: new Date('2025-01-01T10:00:00.800Z'), az: 20.0 },  // 2.04g
            { timestamp: new Date('2025-01-01T10:00:02.000Z'), az: 19.0 }   // 1.94g (nuevo, >1s)
        ];
        
        const detector = new ImpactDetectorSimple();
        const impacts = await detector.detectImpacts(measurements);
        
        expect(impacts).toHaveLength(2);  // Primeros 3 fusionados, último separado
        expect(impacts[0].valores.az).toBe(26.0);  // El más intenso de los primeros 3
        expect(impacts[1].valores.az).toBe(19.0);  // El del segundo grupo
    });
});
```

---

### 6. FASE 6: Índice JSON en Prisma - Solución MVP

**Problema original:**
```prisma
model Session {
    trainingMetadata Json?
    
    @@index([organizationId, trainingMetadata])  // ❌ No funciona bien en Postgres
}
```

Prisma no genera índices GIN útiles sobre columnas JSON sin SQL manual.

**✅ SOLUCIÓN MVP (Sin SQL Manual):**

**Opción A: Solo Index organizationId (Recomendado para MVP)**
```prisma
model Session {
    // ... campos existentes
    
    trainingMetadata Json?
    
    // Solo indexar organizationId
    @@index([organizationId])
}
```

**Query en runtime:**
```typescript
// Filtrar por JSON sin índice (OK para volumen bajo de formación)
const sessions = await prisma.session.findMany({
    where: {
        organizationId: orgId,
        trainingMetadata: {
            path: ['driverProfile'],
            equals: 'novato'
        }
    }
});
```

**Opción B: Columnas Normalizadas (Si necesitas performance)**
```prisma
model Session {
    // ... campos existentes
    
    // Campos normalizados para búsqueda rápida
    trainingDriverProfile    String?  // 'novato' | 'intermedio' | 'experto'
    trainingLabel            String?  // 'Conductor A'
    trainingExerciseType     String?  // 'curvas_cerradas'
    
    // JSON para metadata extra
    trainingMetadata         Json?
    
    @@index([organizationId, trainingDriverProfile])
    @@index([organizationId, trainingExerciseType])
}
```

**Crear con Prisma migration:**
```bash
cd backend
npx prisma migrate dev --name add_training_normalized_fields
```

**Al guardar sesión de formación:**
```typescript
await prisma.session.create({
    data: {
        // ... campos normales
        
        // Campos normalizados
        trainingDriverProfile: 'novato',
        trainingLabel: 'Conductor A',
        trainingExerciseType: 'curvas_cerradas',
        
        // JSON con metadata adicional
        trainingMetadata: {
            driverProfile: 'novato',  // Duplicado, pero OK
            trainingLabel: 'Conductor A',
            exerciseType: 'curvas_cerradas',
            conditions: ['lluvia', 'noche'],  // Extra
            observations: 'Primera sesión...'  // Extra
        }
    }
});
```

**Query optimizada:**
```typescript
// Rápido: usa índice en columna normalizada
const sessions = await prisma.session.findMany({
    where: {
        organizationId: orgId,
        trainingDriverProfile: 'novato'  // Indexado
    }
});
```

**RECOMENDACIÓN:**
- **MVP:** Opción A (solo organizationId) - Volumen bajo, no crítico
- **Producción:** Opción B (columnas normalizadas) - Si hay >1000 sesiones/formación

---

## 📊 RESUMEN DE AJUSTES

| # | Ajuste | Impacto | Criticidad |
|---|--------|---------|------------|
| 1 | Idempotencia detector | Previene duplicados reales | 🔴 Alta |
| 2 | Porcentaje sin cap 120 | Maneja SI=150, 200 | 🟡 Media |
| 3 | Incrementar siZero | Stats correctos | 🟢 Baja |
| 4 | Queries turnDirection | Métricas precisas | 🟡 Media |
| 5 | Dedupe mantiene intenso | Baches correctos | 🟡 Media |
| 6 | Index JSON MVP | Performance formación | 🟢 Baja (MVP) |

---

## ✅ PLAN FINAL v3 - LISTO PARA EJECUTAR

**Todos los guardarraíles en su lugar:**
- ✅ Fase -1: Detector canónico con factory
- ✅ Fase 0: SI sin inventos (si_raw + si_clamped)
- ✅ Unidades fijas (m/s² siempre)
- ✅ Severity base inmutable
- ✅ Cache por sesión
- ✅ Stack alineado
- ✅ **6 ajustes técnicos aplicados**

**Próximo paso:** Ejecutar Fase -1 → Fase 0 → Validar → Fase 1

---

## 📝 CHECKLIST PRE-EJECUCIÓN

Antes de empezar Fase -1:
- [ ] Revisar este documento completo
- [ ] Confirmar approach idempotencia (Opción A/B/C)
- [ ] Confirmar approach índice JSON (Opción A/B)
- [ ] Validar stack (Prisma + Tailwind + TypeScript)
- [ ] Crear branch `feature/eventos-fase-minus1`

**Una vez confirmado → START FASE -1**
