# Agent 13: System Operations

## Pregunta Central
**How do async operations, real-time, and scheduled jobs work?**

## Scope Real
```
backend/src/workers/          # BullMQ workers
backend/src/websocket/        # WebSocket handlers
backend/src/cron/             # node-cron jobs
backend/src/pdfEngine/        # Generación de PDFs
backend/src/controllers/CommandCenter*.ts
backend/src/services/CommandCenter*.ts
```

## Módulos a Auditar

### 1. BullMQ Workers
- ¿Los jobs tienen manejo de errores?
- ¿Hay retry logic?
- ¿Los jobs son idempotentes?
- ¿Hay dead letter queue?

### 2. WebSocket
- ¿La autenticación funciona bien?
- ¿Hay rate limiting?
- ¿Los eventos están bien estructurados?
- ¿Hay memory leaks?

### 3. Cron Jobs
- ¿Los jobs manejan errores?
- ¿Hay overlap protection?
- ¿Los jobs son pesados para el schedule?

### 4. PDF Engine
- ¿La generación es eficiente?
- ¿Hay timeouts?
- ¿Los PDFs se limpian del disco?

### 5. Command Center
- ¿Tiempo real funciona correctamente?
- ¿Hay backpressure?
- ¿La concurrencia está manejada?

## Criterios de Auditoría
- ¿Los workers tienen error handling?
- ¿Los WebSocket tienen auth?
- ¿Los cron jobs se solapan?
- ¿Los PDFs se limpian?
- ¿Hay memory leaks en tiempo real?

## Dependencias
- Fase anterior: Agent 4, Agent 8
- Cross-validation: Agent 7 ↔ Agent 13 (tests)
