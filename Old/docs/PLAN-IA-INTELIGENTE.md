# 🧠 Plan: IA Inteligente + 34.1M Mediciones Reales

**Por Aether**  
**13 Abril 2026**

---

## 📊 Lo que tenemos AHORA

### Datos reales en PostgreSQL
| Tabla | Registros | Campos clave |
|-------|-----------|--------------|
| `StabilityMeasurement` | **34.1M** | ax, ay, az, gx, gy, gz, roll, pitch, yaw, si, sif, temperature, usciclo1-8 |
| `GpsMeasurement` | **3.2M** | latitude, longitude, speed, altitude, heading |
| `RotativoMeasurement` | ~500K | state, key |
| `CanMeasurement` | ~2M | can_id, can_data, timestamp |
| `Session` | **1,355** | startTime, endTime, vehicleId, weatherConditions |
| `Vehicle` | 4 activos | DOBACK000, bomberos CMadrid, parques Alcobendas/Rozas |

### IA ya configurada (NO usada para análisis de datos)
| Servicio | Estado | Uso actual |
|----------|--------|------------|
| `OpenAIResponsesService` | ✅ Activo | Chat genérico, no análisis de datos |
| `FleetMindService` | ✅ Activo | RAG de documentos, no telemetría |
| `EmbeddingService` | ✅ Activo | Vectorización de docs, no mediciones |
| `CostGuard` | ✅ Activo | Rate limiting |
| `PredictiveAlertEngine` | ⚠️ Parcial | Alertas por umbral, no predictivo real |

### Lo que NO estamos aprovechando
- ❌ **Análisis de patrones** en 34.1M mediciones
- ❌ **Correlaciones** entre eventos y condiciones (hora, ruta, clima, conductor)
- ❌ **Detección de anomalías** progresivas (degradación de sensores)
- ❌ **Predicción de fallos** basada en datos históricos
- ❌ **Base de conocimiento** que aprende de cada sesión
- ❌ **Auto-calibración** de umbrales basada en datos reales

---

## 🎯 Mi Plan: 5 Motores de IA

### Motor 1: 🔍 Pattern Detection Engine
**Objetivo:** Descubrir patrones que el ojo humano no ve en 34.1M mediciones.

**Qué detecta:**
- Correlación hora del día ↔ tipos de eventos
- Patrones de conducción por conductor
- Rutas con más incidentes
- Degradación progresiva de sensores (drift en ax/ay/az)
- Estacionalidad (lluvia ↔ eventos de estabilidad)

**Implementación:**
```typescript
// backend/src/services/ai/PatternDetectionEngine.ts
export class PatternDetectionEngine {
  async analyzePatterns(params: {
    vehicleId?: string;
    dateRange: { from: Date; to: Date };
    analysisType: 'correlation' | 'anomaly' | 'trend' | 'all';
  }): Promise<PatternResult[]> {
    // 1. Query agregada de datos (no 34M filas, sino estadísticas)
    const stats = await this.getAggregatedStats(params);
    
    // 2. Enviar a OpenAI con prompt estructurado
    const patterns = await this.aiService.analyze({
      data: stats,
      prompt: PATTERN_ANALYSIS_PROMPT
    });
    
    // 3. Guardar en tabla discovered_patterns
    await this.savePatterns(patterns);
    
    return patterns;
  }
}
```

**Query de ejemplo (agregada, no cruda):**
```sql
SELECT 
  EXTRACT(HOUR FROM timestamp) as hora,
  COUNT(*) as total_mediciones,
  AVG(si) as si_promedio,
  MAX(si) as si_max,
  COUNT(CASE WHEN si > 0.75 THEN 1 END) as eventos_high,
  COUNT(CASE WHEN isDRSHigh THEN 1 END) as drs_events,
  AVG(temperature) as temp_promedio
FROM "StabilityMeasurement"
WHERE "sessionId" IN (
  SELECT id FROM "Session" 
  WHERE "vehicleId" = 'doback-000'
  AND "startTime" BETWEEN '2026-03-01' AND '2026-04-13'
)
GROUP BY EXTRACT(HOUR FROM timestamp)
ORDER BY hora;
```

**Prompt para OpenAI:**
```
Eres un experto en análisis de datos vehiculares y telemetría de sensores IMU.

Analiza estos datos agregados de un camión de bomberos:
${JSON.stringify(aggregatedData)}

Patrones históricos conocidos:
${JSON.stringify(existingPatterns)}

Identifica:
1. **Correlaciones**: ¿Qué horas tienen más eventos? ¿Hay patrones por día de semana?
2. **Anomalías**: ¿Alguna hora/métrica se desvía del baseline?
3. **Tendencias**: ¿Hay degradación progresiva en sensores?
4. **Recomendaciones**: ¿Qué umbrales deberíamos ajustar?

Responde en JSON:
{
  "correlations": [{ "factor": "...", "impact": "...", "confidence": 0.0-1.0 }],
  "anomalies": [{ "metric": "...", "expected": ..., "actual": ..., "severity": "low|medium|high" }],
  "trends": [{ "metric": "...", "direction": "improving|degrading|stable", "rate": "..." }],
  "recommendations": [{ "action": "...", "reason": "...", "priority": 1-5 }]
}
```

---

### Motor 2: 🧠 Knowledge Base Engine
**Objetivo:** Base de conocimiento que aprende de cada sesión y mejora con el tiempo.

**Qué almacena:**
- Reglas aprendidas de cada sesión
- Correlaciones descubiertas
- Umbrales óptimos por tipo de ruta
- Errores comunes y soluciones
- "Si X entonces Y" aprendidos de datos

**Estructura:**
```sql
CREATE TABLE knowledge_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  rule_type VARCHAR(50), -- 'threshold', 'correlation', 'maintenance', 'anomaly'
  condition JSONB, -- {"si": ">0.75", "route": "highway", "hour": "8-10"}
  action VARCHAR(200), -- "alert_high", "schedule_maintenance", "ignore_normal"
  confidence DECIMAL(3,2), -- 0.00 - 1.00
  times_applied INTEGER DEFAULT 0,
  times_correct INTEGER DEFAULT 0,
  source VARCHAR(100), -- "pattern_detection", "manual", "predictive"
  discovered_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_knowledge_active ON knowledge_rules(organization_id, confidence) WHERE confidence > 0.7;
```

**Flujo de aprendizaje:**
```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  Nueva Sesión   │────▶│  Análisis IA     │────▶│  Nueva Regla    │
│  (upload)       │     │  (post-process)  │     │  (knowledge)    │
└─────────────────┘     └──────────────────┘     └─────────────────┘
                               │
                               ▼
                        ┌──────────────────┐
                        │  Validación      │
                        │  (3+ ocurrencias)│
                        └──────────────────┘
                               │
                               ▼
                        ┌──────────────────┐
                        │  Regla Activa    │
                        │  (confidence>0.8)│
                        └──────────────────┘
```

---

### Motor 3: 🚨 Intelligent Alerting Engine
**Objetivo:** Alertas que entienden contexto, no solo disparan umbral.

**Diferencia vs actual:**
| Actual | Nuevo |
|--------|-------|
| SI > 0.75 → Alerta | SI > 0.75 EN curva a 60km/h → Normal |
| Frenada fuerte → Alerta | Frenada fuerte en M-40 a las 8am → Esperado |
| DRS High → Alerta | DRS High en lluvia → Revisar neumáticos |

**Implementación:**
```typescript
export class IntelligentAlertEngine {
  async evaluateAlert(params: {
    event: StabilityEvent;
    session: Session;
    vehicle: Vehicle;
    context: {
      route?: string;
      weather?: string;
      hour?: number;
      conductor?: string;
    };
  }): Promise<AlertDecision> {
    // 1. Buscar reglas aplicables en knowledge base
    const applicableRules = await this.findRules(params);
    
    // 2. Consultar a OpenAI si no hay reglas claras
    if (applicableRules.length === 0) {
      return await this.aiEvaluate(params);
    }
    
    // 3. Aplicar reglas con confidence weight
    return this.applyRules(applicableRules, params);
  }
}
```

---

### Motor 4: 🔧 Predictive Maintenance Engine
**Objetivo:** Predecir fallos antes de que ocurran.

**Qué predice:**
- Probabilidad de fallo de suspensión (basado en patrones de roll/pitch)
- Desgaste de frenos (basado en patrones de frenada)
- Degradación de sensores IMU (basado en drift de calibración)
- Mantenimiento preventivo recomendado

**Estructura:**
```sql
CREATE TABLE vehicle_health_score (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES "Vehicle"(id),
  overall_score DECIMAL(5,2), -- 0-100
  engine_score DECIMAL(5,2),
  brakes_score DECIMAL(5,2),
  suspension_score DECIMAL(5,2),
  sensors_score DECIMAL(5,2),
  predicted_maintenance JSONB, -- [{"component": "frenos", "probability": 0.73, "eta_days": 14}]
  calculated_at TIMESTAMP DEFAULT NOW()
);
```

**Cálculo de health score:**
```typescript
// Basado en desviación del baseline por vehículo
const healthScore = {
  sensors: 100 - (sensorDrift * 100),  // Drift en ax/ay/az vs calibración
  brakes: 100 - (hardBrakeIncrease * 50), // Aumento de frenadas fuertes
  suspension: 100 - (rollPitchVariance * 30), // Varianza en roll/pitch
  overall: average([sensors, brakes, suspension])
};
```

---

### Motor 5: ⚙️ Auto-Calibration Engine
**Objetivo:** Ajustar umbrales automáticamente basándose en datos reales.

**Qué ajusta:**
- `SI_THRESHOLD` por tipo de ruta (urbana vs autopista)
- `DANGER_THRESHOLD` por hora del día
- `MIN_EPISODE_SAMPLES` por frecuencia de sensor
- Velocidades máximas por tramo

**Implementación:**
```typescript
export class AutoCalibrationEngine {
  async calibrate(params: {
    vehicleId: string;
    targetFalsePositiveRate: number; // 0.05 = 5%
    lookbackDays: number; // 30 días
  }): Promise<CalibrationResult> {
    // 1. Obtener eventos clasificados (true/false positives)
    const events = await this.getClassifiedEvents(params);
    
    // 2. Calcular umbrales óptimos por método de percentiles
    const optimalThresholds = this.calculateOptimalThresholds(events);
    
    // 3. Validar con holdout set
    const validation = this.validateThresholds(optimalThresholds, events);
    
    // 4. Si mejora > 10%, aplicar
    if (validation.improvement > 0.10) {
      await this.applyCalibration(params.vehicleId, optimalThresholds);
    }
    
    return { optimalThresholds, validation };
  }
}
```

---

## 📁 Estructura de archivos

```
backend/src/services/ai/
├── PatternDetectionEngine.ts     # Motor 1: Detección de patrones
├── KnowledgeBaseEngine.ts        # Motor 2: Base de conocimiento
├── IntelligentAlertEngine.ts     # Motor 3: Alertas inteligentes
├── PredictiveMaintenanceEngine.ts # Motor 4: Mantenimiento predictivo
├── AutoCalibrationEngine.ts      # Motor 5: Auto-calibración
├── prompts/
│   ├── pattern-analysis.txt      # Prompt para análisis de patrones
│   ├── knowledge-extraction.txt  # Prompt para extraer reglas
│   ├── alert-context.txt         # Prompt para evaluar alertas
│   └── maintenance-prediction.txt # Prompt para predecir fallos
└── types.ts                      # Tipos compartidos
```

```
backend/src/routes/ai-analysis.ts
├── POST /api/ai/analyze-patterns
├── POST /api/ai/predict-maintenance
├── POST /api/ai/knowledge/ingest
├── POST /api/ai/knowledge/query
├── POST /api/ai/smart-alert
├── POST /api/ai/auto-calibrate
├── GET  /api/ai/vehicle-health/:id
└── GET  /api/ai/fleet-insights
```

---

## 🗄️ Nuevas tablas Prisma

```prisma
model DiscoveredPattern {
  id             String   @id @default(dbgenerated("gen_random_uuid()"))
  organizationId String
  vehicleId      String?
  patternType    String   // 'correlation' | 'anomaly' | 'trend'
  title          String
  description    String
  confidence     Decimal  @db.Decimal(3, 2)
  evidence       Json     // Datos que soportan el patrón
  recommendation String?
  discoveredAt   DateTime @default(now())
  validUntil     DateTime?
  createdAt      DateTime @default(now())

  Organization Organization @relation(fields: [organizationId], references: [id])
  Vehicle      Vehicle?     @relation(fields: [vehicleId], references: [id])

  @@index([organizationId, patternType])
  @@index([vehicleId, discoveredAt])
}

model KnowledgeRule {
  id             String   @id @default(dbgenerated("gen_random_uuid()"))
  organizationId String
  ruleType       String   // 'threshold' | 'correlation' | 'maintenance'
  condition      Json     // {"si": ">0.75", "route": "highway"}
  action         String   // "alert_high" | "schedule_maintenance"
  confidence     Decimal  @db.Decimal(3, 2)
  timesApplied   Int      @default(0)
  timesCorrect   Int      @default(0)
  source         String   // "pattern_detection" | "manual" | "predictive"
  discoveredAt   DateTime @default(now())
  updatedAt      DateTime @default(now())

  Organization Organization @relation(fields: [organizationId], references: [id])

  @@index([organizationId, confidence])
  @@index([ruleType, confidence])
}

model VehicleHealthScore {
  id                    String   @id @default(dbgenerated("gen_random_uuid()"))
  vehicleId             String
  overallScore          Decimal  @db.Decimal(5, 2)
  engineScore           Decimal  @db.Decimal(5, 2)
  brakesScore           Decimal  @db.Decimal(5, 2)
  suspensionScore       Decimal  @db.Decimal(5, 2)
  sensorsScore          Decimal  @db.Decimal(5, 2)
  predictedMaintenance  Json?    // [{"component": "frenos", "probability": 0.73}]
  calculatedAt          DateTime @default(now())

  Vehicle Vehicle @relation(fields: [vehicleId], references: [id])

  @@index([vehicleId, calculatedAt])
}
```

---

## 🚀 Implementación paso a paso

### Fase 1: Pattern Detection (HOY)
1. ✅ Crear `PatternDetectionEngine.ts`
2. ✅ Crear query de datos agregados
3. ✅ Crear prompt para OpenAI
4. ✅ Crear endpoint `POST /api/ai/analyze-patterns`
5. ✅ Ejecutar con datos reales de DOBACK000

### Fase 2: Knowledge Base (MAÑANA)
1. Crear tabla `KnowledgeRule` en Prisma
2. Crear `KnowledgeBaseEngine.ts`
3. Crear endpoint `POST /api/ai/knowledge/ingest`
4. Integrar con post-procesamiento de sesiones

### Fase 3: Intelligent Alerting (DÍA 3)
1. Crear `IntelligentAlertEngine.ts`
2. Integrar con `UnifiedAlertsService.ts`
3. Crear endpoint `POST /api/ai/smart-alert`
4. Testear con eventos reales

### Fase 4: Predictive Maintenance (DÍA 4-5)
1. Crear tabla `VehicleHealthScore`
2. Crear `PredictiveMaintenanceEngine.ts`
3. Calcular health scores iniciales
4. Crear dashboard en frontend

### Fase 5: Auto-Calibration (DÍA 6-7)
1. Crear `AutoCalibrationEngine.ts`
2. Implementar cálculo de percentiles
3. Crear endpoint `POST /api/ai/auto-calibrate`
4. Integrar con FirmwareLab

---

## 💰 Costos estimados OpenAI

| Operación | Tokens | Costo estimado | Frecuencia |
|-----------|--------|----------------|------------|
| Pattern Analysis | ~5K | $0.015 | Por sesión |
| Knowledge Extraction | ~3K | $0.009 | Por sesión |
| Smart Alert | ~1K | $0.003 | Por evento |
| Health Score | ~2K | $0.006 | Diario |
| **Total mensual** | ~500K | **~$1.50** | 1000 sesiones/mes |

**Conclusión:** El costo es insignificante comparado con el valor.

---

## 📈 Valor esperado

### Para Bomberos CMadrid
- **Detección temprana** de fallos mecánicos (antes de que fallen en ruta)
- **Reducción de falsas alertas** (80% menos con contexto)
- **Mantenimiento preventivo** basado en datos, no en kilometraje
- **Aprendizaje continuo** del comportamiento de cada camión

### Para DobackSoft como producto
- **Diferenciación** vs competencia (nadie tiene esto)
- **Justificación de precio** (valor añadido real)
- **Escalabilidad** (cada flota aprende de sus datos)
- **Moat** (base de conocimiento acumulativa)

---

## 🎬 Próximo paso inmediato

**Ahora mismo:** Implementar `PatternDetectionEngine` y ejecutar con datos reales de DOBACK000.

```bash
# 1. Crear el motor
touch backend/src/services/ai/PatternDetectionEngine.ts

# 2. Crear el endpoint
touch backend/src/routes/ai-analysis.ts

# 3. Ejecutar análisis
curl -X POST http://localhost:9998/api/ai/analyze-patterns \
  -H "Content-Type: application/json" \
  -d '{"vehicleId": "doback-000", "analysisType": "all"}'
```

¿Empezamos? 🚀
