# Sistema de Entregables - DobackSoft V3

## Descripción

El Sistema de Entregables es un módulo completo de DobackSoft V3 que permite gestionar las revisiones diarias de datos por vehículo e informes semanales de actividad, según el [Documento de Entregables y Normas de Trabajo](../ENTREGABLES-NORMAS-TRABAJO.md).

## Arquitectura

### Componentes

```
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (React)                         │
│  DeliverablesDashboard.tsx → Página principal de gestión    │
│  └─ API: deliverables.ts → Cliente HTTP para endpoints      │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    BACKEND (Express)                         │
│  routes/deliverables.ts → Endpoints REST API                │
│  controllers/deliverablesController.ts → Lógica handlers    │
│  services/DeliverablesService.ts → Lógica de negocio        │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    DATABASE (Prisma)                         │
│  DeliverableVehicle → Catálogo de vehículos a revisar       │
│  DailyReview → Revisiones diarias por vehículo              │
│  Incident → Incidencias detectadas                          │
│  WeeklyReport → Reportes semanales generados                │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    INTEGRACIÓN (Opcional)                    │
│  scripts/trello-deliverables-sync.ts → Sincronización       │
│  └─ Sincroniza revisiones, incidencias y reportes con       │
│     listas de Trello para gestión visual                    │
└─────────────────────────────────────────────────────────────┘
```

### Modelos de Datos (Prisma)

#### DeliverableVehicle
```prisma
model DeliverableVehicle {
  id              String   @id @default(uuid())
  name            String
  licensePlate    String
  identifier      String
  organizationId  String
  active          Boolean  @default(true)
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  
  dailyReviews    DailyReview[]
  incidents       Incident[]
  
  @@unique([identifier, organizationId])
}
```

#### DailyReview
```prisma
model DailyReview {
  id                String            @id @default(uuid())
  reviewDate        DateTime          @db.Date
  vehicleId         String
  fileUploaded      DeliverableStatus @default(REVISAR)
  fileSizeStatus    DeliverableStatus @default(REVISAR)
  stabilityStatus   DeliverableStatus @default(REVISAR)
  eventsStatus      DeliverableStatus @default(REVISAR)
  gpsStatus         DeliverableStatus @default(REVISAR)
  rotativeStatus    DeliverableStatus @default(REVISAR)
  canStatus         DeliverableStatus @default(REVISAR)
  overallStatus     DeliverableStatus @default(REVISAR)
  incidentsText     String?
  actionsText       String?
  reviewedBy        String?
  reviewedAt        DateTime?
  organizationId    String
  
  DeliverableVehicle DeliverableVehicle
  
  @@unique([vehicleId, reviewDate])
}
```

#### Incident
```prisma
model Incident {
  id              String          @id @default(uuid())
  vehicleId       String
  date            DateTime        @db.Date
  severity        IncidentSeverity
  description     String
  action          String?
  status          IncidentStatus  @default(OPEN)
  createdAt       DateTime        @default(now())
  updatedAt       DateTime        @updatedAt
  closedAt        DateTime?
  closedBy        String?
  organizationId  String
  
  DeliverableVehicle DeliverableVehicle
}
```

#### WeeklyReport
```prisma
model WeeklyReport {
  id               String   @id @default(uuid())
  weekStartDate    DateTime @db.Date
  weekEndDate      DateTime @db.Date
  workSummary      String
  incidentsSummary String
  openIncidents    String
  workPlan         String
  generatedBy      String?
  generatedAt      DateTime @default(now())
  organizationId   String
  
  @@unique([organizationId, weekStartDate])
}
```

## API Endpoints

Todos los endpoints requieren autenticación (`authenticate` + `requireOrg`).

### Vehículos

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/deliverables/vehicles` | Listar vehículos de entregables |
| POST | `/api/deliverables/vehicles` | Crear vehículo (ADMIN) |
| PUT | `/api/deliverables/vehicles/:id` | Actualizar vehículo (ADMIN) |
| DELETE | `/api/deliverables/vehicles/:id` | Eliminar vehículo (ADMIN) |

### Revisiones Diarias

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/deliverables/reviews?date=2024-01-15&vehicleId=xxx` | Obtener revisiones |
| POST | `/api/deliverables/reviews` | Crear/actualizar revisión |

**Body POST /reviews:**
```json
{
  "vehicleId": "uuid",
  "reviewDate": "2024-01-15",
  "fileUploaded": "OK",
  "fileSizeStatus": "OK",
  "stabilityStatus": "OK",
  "eventsStatus": "REVISAR",
  "gpsStatus": "OK",
  "rotativeStatus": "OK",
  "canStatus": "OK",
  "incidentsText": "Eventos de estabilidad no procesados",
  "actionsText": "Revisar procesamiento de eventos"
}
```

### Dashboard

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/deliverables/dashboard?date=2024-01-15` | Dashboard de estado del día |

**Respuesta:**
```json
{
  "success": true,
  "data": {
    "totalVehicles": 20,
    "okCount": 15,
    "revisarCount": 3,
    "errorCount": 1,
    "pendingCount": 1,
    "openIncidents": 5,
    "isDeadlinePassed": false,
    "deadlineTime": "13:00",
    "vehicles": [...]
  }
}
```

### Incidencias

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/deliverables/incidents?status=OPEN&vehicleId=xxx` | Obtener incidencias |
| POST | `/api/deliverables/incidents` | Crear incidencia |
| PUT | `/api/deliverables/incidents/:id` | Actualizar incidencia |

### Reportes Semanales

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/deliverables/weekly-report` | Obtener reporte semanal actual |
| GET | `/api/deliverables/weekly-reports?startDate=2024-01-01` | Listar reportes semanales |
| PUT | `/api/deliverables/weekly-report/:id` | Actualizar reporte semanal |

### Utilidades

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/deliverables/daily-report` | Generar reporte diario automático |
| GET | `/api/deliverables/vehicle-history/:vehicleId` | Historial de vehículo |
| POST | `/api/deliverables/sync-vehicles` | Sincronizar vehículos desde flota (ADMIN) |

## Frontend

### Página: DeliverablesDashboard

**Ruta:** `/deliverables`

**Funcionalidades:**
- Dashboard con conteo de vehículos por estado (OK/Revisar/Error/Pendiente)
- Indicador de deadline (13:00h)
- Lista de vehículos con su estado actual
- Formulario de revisión diaria por vehículo
- Panel de incidencias abiertas
- Historial de revisiones por vehículo

### Components

- Status badges con colores (verde=OK, amarillo=Revisar, rojo=Error)
- Tabla de vehículos sortable y filtrable
- Modal de creación/edición de revisión
- Timeline de historial de revisiones

## Scripts de Integración

### Trello Sync

**Archivo:** `scripts/trello-deliverables-sync.ts`

**Funcionalidad:**
- Sincroniza revisiones diarias como tarjetas en lista "Revisión Diaria"
- Sincroniza incidencias abiertas como tarjetas en lista "Incidencias Abiertas"
- Sincroniza reportes semanales como tarjetas en lista "Reportes Semanales"
- Actualiza tarjetas existentes si ya existen

**Configuración:**
1. Copiar `scripts/.env.trello.example` a `scripts/.env.trello`
2. Configurar variables:
   - `TRELLO_API_KEY` - API Key de Trello
   - `TRELLO_TOKEN` - Token de Trello
   - `TRELLO_BOARD_ID` - ID del board
   - `DOBACK_ORG_ID` - ID de organización
   - `DOBACK_AUTH_TOKEN` - Token de autenticación

**Ejecución:**
```bash
# Manual
npx ts-node scripts/trello-deliverables-sync.ts

# Con PowerShell
.\scripts\sync-trello-deliverables.ps1

# Programado (Task Scheduler diario a las 13:00)
schtasks /create /tn "DobackSyncTrello" /tr "powershell -File C:\path\to\sync-trello-deliverables.ps1" /sc daily /st 13:00
```

## Lógica de Evaluación

### Estados (DeliverableStatus)

| Estado | Significado | Color |
|--------|-------------|-------|
| OK | Todo correcto | 🟢 Verde |
| REVISAR | Requiere revisión | 🟡 Amarillo |
| ERROR | Error detectado | 🔴 Rojo |

### Cálculo de Estado Global

```typescript
function calculateOverallStatus(
  fileUploaded: DeliverableStatus,
  fileSizeStatus: DeliverableStatus,
  stabilityStatus: DeliverableStatus,
  eventsStatus: DeliverableStatus,
  gpsStatus: DeliverableStatus,
  rotativeStatus: DeliverableStatus,
  canStatus: DeliverableStatus
): DeliverableStatus {
  const statuses = [fileUploaded, fileSizeStatus, stabilityStatus, 
                    eventsStatus, gpsStatus, rotativeStatus, canStatus];
  
  // Si todos son OK → OK
  if (statuses.every(s => s === DeliverableStatus.OK)) {
    return DeliverableStatus.OK;
  }
  
  // Si alguno es ERROR → ERROR
  if (statuses.some(s => s === DeliverableStatus.ERROR)) {
    return DeliverableStatus.ERROR;
  }
  
  // Si hay alguno REVISAR → REVISAR
  return DeliverableStatus.REVISAR;
}
```

### Parámetros de Revisión

| Parámetro | Descripción | Criterios |
|-----------|-------------|-----------|
| fileUploaded | ¿Se subió archivo hoy? | OK si hay archivo, ERROR si no |
| fileSizeStatus | ¿Tamaño correcto? | OK si dentro de rango, REVISAR si fuera |
| stabilityStatus | Calidad datos estabilidad | OK si >90%, REVISAR si 50-90%, ERROR si <50% |
| eventsStatus | Eventos detectados | OK si procesados, REVISAR si pendientes |
| gpsStatus | Calidad datos GPS | OK si señal buena, REVISAR si intermitente |
| rotativeStatus | Estado rotativo | OK si funciona, ERROR si falla |
| canStatus | Datos CAN | OK si recibidos, ERROR si ausentes |

## Flujo de Trabajo

### Diario (antes de 13:00h)

1. **Verificar subida de archivos** → Actualizar `fileUploaded`
2. **Revisar tamaño de archivos** → Actualizar `fileSizeStatus`
3. **Evaluar calidad estabilidad** → Actualizar `stabilityStatus`
4. **Verificar eventos** → Actualizar `eventsStatus`
5. **Comprobar GPS** → Actualizar `gpsStatus`
6. **Verificar rotativo** → Actualizar `rotativeStatus`
7. **Validar CAN** → Actualizar `canStatus`
8. **Registrar incidencias** (si las hay)
9. **Definir acciones** (si las hay)
10. **Sincronizar con Trello** (automático o manual)

### Semanal (último día laboral antes de 14:00h)

1. **Revisar resumen de la semana** en dashboard
2. **Generar reporte semanal** (automático)
3. **Actualizar incidencias pendientes**
4. **Definir plan de trabajo para próxima semana**
5. **Sincronizar con Trello** (automático o manual)

## Variables de Entorno

| Variable | Descripción | Default |
|----------|-------------|---------|
| `DATABASE_URL` | URL de PostgreSQL | Requerida |
| `TRELLO_API_KEY` | API Key de Trello | Opcional |
| `TRELLO_TOKEN` | Token de Trello | Opcional |

## Troubleshooting

### Dashboard no muestra datos

1. Verificar que hay vehículos en `DeliverableVehicle`
2. Verificar `organizationId` en request
3. Verificar autenticación

### Trello sync falla

1. Verificar variables de entorno en `.env.trello`
2. Verificar permisos de API Key y Token
3. Verificar que el board ID es correcto

### Deadline no funciona

1. El deadline está hardcodeado a 13:00h
2. Zona horaria del servidor afecta el cálculo
3. Verificar `isDeadlinePassed` en respuesta del dashboard

## Testing

```bash
# Test API endpoints
curl http://localhost:9998/api/deliverables/dashboard \
  -H "Authorization: Bearer TOKEN" \
  -H "X-Organization-ID: ORG_ID"

# Test Trello sync
cd scripts
npx ts-node trello-deliverables-sync.ts
```

## Referencias

- [Documento de Entregables y Normas de Trabajo](../ENTREGABLES-NORMAS-TRABAJO.md)
- [Schema Prisma](../prisma/schema.prisma)
- [Backend AGENTS.md](../backend/AGENTS.md)
- [Frontend AGENTS.md](../frontend/AGENTS.md)
