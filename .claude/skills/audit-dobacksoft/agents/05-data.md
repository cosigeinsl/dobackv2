# Agent 5: Data Audit

## Pregunta Central
**What actually happens to data from birth to consumption?**

## Scope Real
```
backend/src/services/upload/           # Ingesta de archivos
  ├── UnifiedFileProcessorV2.ts       # Procesador unificado
  ├── SessionDetector.ts              # Detección de sesiones
  ├── SessionDetectorV2.ts           # Detector v2
  ├── PostProcessingValidator.ts      # Validación post-proceso
  └── TemporalCorrelator.ts           # Correlación temporal

backend/src/services/parsers/          # Parsers (CAN, GPS, etc.)
prisma/schema.prisma                   # Modelo de datos

backend/src/services/
  ├── EventService.ts                 # Eventos
  ├── Stability*.ts                   # Estabilidad
  ├── AdvancedKPIService.ts           # KPIs
  ├── AlertService.ts                 # Alertas
  └── *.ts                           # Otros servicios
```

## Áreas a Revisar
- Origen del dato (upload/parsers)
- Validación de entrada
- Normalización
- Transformación
- Enriquecimiento
- Persistencia (Prisma)
- Lectura y agregación
- Exposición (API)
- Pérdida semántica
- Corrupción
- Duplicación
- Trazabilidad E2E

## Criterios de Auditoría
- ¿Los parsers validan entrada antes de procesar?
- ¿Hay pérdida de información en transformaciones?
- ¿Los datos de GPS/CAN se integran correctamente?
- ¿Hay duplicación de datos en BD?
- ¿La trazabilidad permite seguir el dato de origen a destino?
- ¿Los errores en procesamiento se propagan bien?
- ¿Las queries Prisma tienen N+1?

## Dependencias
- Fase anterior: Agent 2, Agent 3
- Cross-validation: Agent 4 ↔ Agent 5, Agent 5 ↔ Agent 10
