# Plan: IA + 34.1M Mediciones Reales

**Por Aether**  
**13 Abril 2026, 04:15 AM**

---

## Lo que tenemos

### Datos reales en la BD
- **34.1M mediciones** de estabilidad (roll, pitch, yaw, ax, ay, az)
- **1,355 sesiones** de conducción
- **385K vías OSM** importadas
- **4 camiones activos** (Bomberos CMadrid, parques Alcobendas + Rozas)
- **Eventos de estabilidad** categorizados (frenadas, curvas, aceleraciones)

### IA ya configurada
- **OpenAI API Key** en `.env`
- **OpenAIResponsesService** — Servicio completo con streaming
- **FleetMindService** — RAG con embeddings
- **EmbeddingService** — Vectorización de documentos
- **CostGuard** — Rate limiting y spending caps

### Lo que NO estamos aprovechando
- **Análisis predictivo** con datos históricos
- **Detección de patrones** anómalos
- **Correlación** entre eventos y condiciones
- **Base de conocimiento** aprendida de los datos

---

## Mi Plan: 5 Iniciativas

### 1. 🔍 Pattern Detection Engine

**Qué:** Analizar los 34.1M mediciones para encontrar patrones que el ojo humano no ve.

**Cómo:**
```
POST /api/ai/analyze-patterns
{
  "vehicleId": "doback-000",
  "dateRange": { from: "2026-03-01", to: "2026-04-13" },
  "analysisType": "anomaly_detection"
}
```

**Qué detecta:**
- Correlación entre hora del día y eventos
- Patrones de conducción por conductor
- Degradación progresiva de sensores
- Rutas con más incidentes

**Archivo:** `backend/src/services/ai/PatternDetectionEngine.ts`

---

### 2. 🧠 Predictive Maintenance

**Qué:** Predecir fallos antes de que ocurran basándose en datos históricos.

**Cómo:**
```
POST /api/ai/predict-maintenance
{
  "vehicleId": "v-001",
  "horizon": "7d"  // Próximos 7 días
}
```

**Qué predice:**
- Probabilidad de fallo de suspensión
- Desgaste de frenos basado en patrones de frenada
- Degradación de sensores IMU
- Mantenimiento preventivo recomendado

**Archivo:** `backend/src/services/ai/PredictiveMaintenanceEngine.ts`

---

### 3. 📊 Knowledge Base Inteligente

**Qué:** Base de conocimiento que aprende de cada sesión y mejora con el tiempo.

**Cómo:**
```
POST /api/ai/knowledge/ingest
{
  "sessionId": "s-123",
  "learnings": [
    "Frenada en curva a 45km/h generó evento HIGH",
    "Sensor izquierdo muestra drift de 0.02 rad/s"
  ]
}
```

**Qué almacena:**
- Reglas aprendidas de cada sesión
- Correlaciones descubiertas
- Umbrales óptimos por tipo de ruta
- Errores comunes y soluciones

**Archivo:** `backend/src/services/ai/KnowledgeBaseEngine.ts`

---

### 4. 🚨 Intelligent Alerting

**Qué:** Alertas que no solo disparan umbral, sino que entienden contexto.

**Cómo:**
```
POST /api/ai/smart-alert
{
  "vehicleId": "v-001",
  "event": { type: "BRAKE", severity: "HIGH", si: 0.72 },
  "context": {
    "route": "M-40 km 12",
    "weather": "lluvia",
    "time": "08:30",
    "conductor": "Carlos"
  }
}
```

**Qué evalúa:**
- ¿Es normal esta frenada para esta ruta/hora/clima?
- ¿Es el conductor o es la condición de la vía?
- ¿Hay patrón recurrente que indica problema mecánico?
- ¿Escalar o solo registrar?

**Archivo:** `backend/src/services/ai/IntelligentAlertEngine.ts`

---

### 5. 📈 Auto-Calibration

**Qué:** Ajustar umbrales automáticamente basándose en datos reales.

**Cómo:**
```
POST /api/ai/auto-calibrate
{
  "vehicleId": "doback-000",
  "targetFalsePositiveRate": 0.05  // 5% máximo
}
```

**Qué ajusta:**
- MIN_EPISODE_SAMPLES óptimo
- SI_THRESHOLD por tipo de ruta
- DANGER_THRESHOLD por hora del día
- Velocidades máximas por tramo

**Archivo:** `backend/src/services/ai/AutoCalibrationEngine.ts`

---

## Implementación

### Fase 1: Pattern Detection (Esta semana)

**Lunes-Martes:**
- Crear `PatternDetectionEngine.ts`
- Query para extraer datos agregados de la BD
- Llamada a OpenAI con datos estructurados
- Guardar patrones en tabla `discovered_patterns`

**Miércoles:**
- Endpoint `POST /api/ai/analyze-patterns`
- Frontend: tab "Patrones" en FirmwareLab
- Ejecutar con datos reales de DOBACK000

### Fase 2: Knowledge Base (Semana 2)

**Jueves-Viernes:**
- Crear `KnowledgeBaseEngine.ts`
- Tabla `knowledge_rules` en BD
- API de ingest y query
- Frontend: tab "Base de Conocimiento"

### Fase 3: Predictive (Semana 3)

**Semana siguiente:**
- `PredictiveMaintenanceEngine.ts`
- Entrenamiento con datos históricos
- API de predicciones
- Frontend: dashboard predictivo

---

## Estructura de Datos

### Tabla: discovered_patterns
```sql
CREATE TABLE discovered_patterns (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL,
  vehicle_id UUID,
  pattern_type VARCHAR(50), -- 'correlation', 'anomaly', 'trend'
  title VARCHAR(200),
  description TEXT,
  confidence DECIMAL(3,2), -- 0.00 - 1.00
  evidence JSONB, -- Datos que soportan el patrón
  recommendation TEXT,
  discovered_at TIMESTAMP,
  valid_until TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);
```

### Tabla: knowledge_rules
```sql
CREATE TABLE knowledge_rules (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL,
  rule_type VARCHAR(50), -- 'threshold', 'correlation', 'maintenance'
  condition JSONB, -- {"si": "<0.75", "route": "highway", "speed": ">80"}
  action VARCHAR(200), -- "alert_high", "schedule_maintenance"
  confidence DECIMAL(3,2),
  source VARCHAR(100), -- "pattern_detection", "manual", "predictive"
  times_applied INTEGER DEFAULT 0,
  times_correct INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### Tabla: vehicle_health_score
```sql
CREATE TABLE vehicle_health_score (
  id UUID PRIMARY KEY,
  vehicle_id UUID NOT NULL,
  overall_score DECIMAL(5,2), -- 0-100
  engine_score DECIMAL(5,2),
  brakes_score DECIMAL(5,2),
  suspension_score DECIMAL(5,2),
  sensors_score DECIMAL(5,2),
  predicted_maintenance JSONB,
  calculated_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);
```

---

## Queries para OpenAI

### Ejemplo: Pattern Detection
```typescript
const prompt = `
Eres un experto en análisis de datos vehiculares.

Analiza estos datos de estabilidad de un camión de bomberos:

Sesiones recientes (últimos 7 días):
${JSON.stringify(sessions)}

Eventos detectados:
${JSON.stringify(events)}

Patrones históricos conocidos:
${JSON.stringify(existingPatterns)}

Identifica:
1. Correlaciones entre hora del día y tipos de eventos
2. Anomalías comparado con el baseline
3. Tendencias de degradación
4. Recomendaciones de calibración

Responde en JSON estructurado.
`;
```

---

## Endpoints a Crear

| Endpoint | Método | Descripción |
|----------|--------|-------------|
| `/api/ai/analyze-patterns` | POST | Analizar patrones en datos |
| `/api/ai/predict-maintenance` | POST | Predecir fallos |
| `/api/ai/knowledge/ingest` | POST | Ingestar learnings |
| `/api/ai/knowledge/query` | POST | Consultar base de conocimiento |
| `/api/ai/smart-alert` | POST | Evaluar alerta con contexto |
| `/api/ai/auto-calibrate` | POST | Auto-ajustar umbrales |
| `/api/ai/vehicle-health/:id` | GET | Health score de vehículo |
| `/api/ai/fleet-insights` | GET | Insights de toda la flota |

---

## El Flujo Completo

```
┌─────────────────────────────────────────────────────────────┐
│                    34.1M MEDICIONES                         │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│              PATTERN DETECTION ENGINE                       │
│  • Correlaciones hora/evento                                │
│  • Anomalías vs baseline                                    │
│  • Tendencias de degradación                                │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│              KNOWLEDGE BASE ENGINE                          │
│  • Reglas aprendidas                                        │
│  • Umbrales óptimos                                         │
│  • Correlaciones descubiertas                               │
└────────────────────┬────────────────────────────────────────┘
                     │
          ┌──────────┼──────────┐
          ▼          ▼          ▼
┌──────────────┐ ┌──────────────┐ ┌──────────────┐
│  PREDICTIVE  │ │  INTELLIGENT │ │ AUTO-CALIB   │
│  MAINTENANCE │ │  ALERTING    │ │ ENGINE       │
│              │ │              │ │              │
│ • Fallos     │ │ • Contexto   │ │ • Umbrales   │
│ • Desgaste   │ │ • Rutas      │ │ • Por ruta   │
│ • Preventivo │ │ • Conductores│ │ • Por hora   │
└──────────────┘ └──────────────┘ └──────────────┘
          │          │          │
          └──────────┼──────────┘
                     ▼
┌─────────────────────────────────────────────────────────────┐
│              FIRMWARE LAB / DASHBOARD                       │
│  • Health scores de vehículos                               │
│  • Alertas inteligentes                                     │
│  • Predicciones de mantenimiento                            │
│  • Patrones descubiertos                                    │
└─────────────────────────────────────────────────────────────┘
```

---

## Lo que voy a hacer AHORA

1. **Crear el PatternDetectionEngine** — El más impactante
2. **Crear el endpoint** `/api/ai/analyze-patterns`
3. **Actualizar FirmwareLab** con tab de patrones
4. **Ejecutar con datos reales** de la BD

¿Empezamos? 🚀
