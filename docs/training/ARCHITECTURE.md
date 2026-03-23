# Training Module — Arquitectura

## Estructura de archivos

### Backend

```
backend/src/
├── config/
│   └── env.ts                    # TRAINING_DEV_LOGIN, config.training.devLoginEnabled
├── controllers/training/
│   ├── authController.ts         # health, rfidLogin, devLogin, me
│   ├── studentController.ts      # getRoutes, startSession, finishSession
│   ├── instructorController.ts   # getStudents, getStudentDetail, getSessionsList, getSessionSummary, PDF, invalidate
│   ├── sessionDataController.ts  # getGpsTrack, getMetrics, getSessionEvents
│   ├── adminController.ts        # reprocessSession, validateSession, getAuditLog, routes/users CRUD (org-scoped)
│   └── uploadController.ts       # uploadFiles (subida manual admin)
├── middleware/
│   └── trainingAuth.ts           # JWT training, trainingAuth, requireTrainingRole, req.trainingUser, req.trainingOrgId
├── routes/
│   └── training.ts               # Router montado en /api/training
├── services/
│   ├── TrainingService.ts        # Lógica negocio: rutas, sesiones, métricas, canary
│   ├── TrainingPDFService.ts     # Wrapper FormacionReportService para sesiones training
│   └── IngestionService.ts       # processGroup() — hook training (líneas ~984-1200)
└── services/upload/
    └── UnifiedFileProcessorV2.ts  # procesarArchivos(..., existingSessionId?) — merge en sesión existente
```

### Frontend

```
frontend/src/
├── config/
│   └── api.ts                    # TRAINING_ENDPOINTS, createTrainingAuthHeaders
├── contexts/
│   └── TrainingAuthContext.tsx   # training_token, training_user, loginRfid, loginDev, logout
├── components/
│   └── PrivateTrainingRoute.tsx  # Guard: redirige a /training/kiosk si no autenticado
├── pages/training/
│   ├── TrainingLayout.tsx        # Layout sin MainLayout, header, overflow-x: hidden
│   ├── KioskPage.tsx             # RFID input, "Modo pruebas" si VITE_TRAINING_DEV_LOGIN
│   ├── StudentPage.tsx           # Grid rutas (sin vehículo), routeUrl, RUNNING screen
│   ├── instructor/
│   │   ├── StudentsListPage.tsx  # Lista alumnos, filtro, links admin
│   │   ├── StudentDetailPage.tsx  # Sesiones clicables, badges, acciones
│   │   └── SessionDetailPage.tsx # Detalle sesión, audit log, Visor/PDF/Invalidar/Comparador
│   └── admin/
│   │   ├── AdminRoutesPage.tsx   # CRUD rutas, routeUrl, KMZ
│   │   ├── AdminUploadPage.tsx   # Subida manual (archivos test)
│   │   └── AuditLogPage.tsx      # Audit log paginado (ADMIN_TRAINING)
└── routes.tsx                     # Rutas /training/* bajo TrainingAuthProvider
```

### Prisma

```
prisma/
├── schema.prisma                 # TrainingUser, TrainingRfidCard, TrainingRoute, TrainingAuditLog
│                                 # Session: trainingRouteId, trainingStudentId, trainingStatus, ...
├── migrations/
│   └── 20260226000000_add_training_module/
└── seed.ts                       # R1..R20, instructor, admin, 2 alumnos, RFID, vehículo formación
```

## Flujo de autenticación

```
Kiosk (/training/kiosk)
  ├── RFID: POST /api/training/auth/rfid { uid }
  │   └── Valida tarjeta → token + me + routes
  └── Dev (si TRAINING_DEV_LOGIN=true): POST /api/training/auth/dev-login { identifier }
      └── Valida alumno → token + me + routes

Token → localStorage['training_token']
Headers: Authorization: Bearer <token>

Redirect por rol:
  ALUMNO → /training/student
  INSTRUCTOR / ADMIN_TRAINING → /training/instructor/students
```

## Flujo alumno (start/finish)

```
1. GET /api/training/student/routes
   → Rutas con trainingStatus (PROCESSED=DONE, null=PENDING, RUNNING, FINISHED, ERROR, INVALIDATED)

2. Si RUNNING existe → pantalla "Ruta en curso" (no crear otra)

3. POST /api/training/student/sessions/start { routeId, vehicleId }
   → Si RUNNING del alumno existe: devolver existente (reused: true)
   → Si no: crear Session type=TRAINING, trainingStatus=RUNNING

4. POST /api/training/student/sessions/:id/finish
   → RUNNING → FINISHED
   → Si canary > 0 (métricas ya existen): FINISHED → PROCESSED inmediato
```

## Flujo pipeline (training existingSession)

```
IngestionService.processGroup()
  → existingSession (vehicleId + date)
  → Si type=TRAINING && trainingRouteId!=null && status IN (RUNNING,FINISHED,ERROR):
      1. Org check
      2. Canary: stability_events OR speed_violations OR GpsMeasurement count > 0
      3. Si canary > 0: skip UploadPostProcessor, si FINISHED → PROCESSED, closeJobsOfficial
      4. Si canary = 0: procesarArchivos(..., existingSession.id) → merge
      5. UploadPostProcessor.process([sessionId])
      6. Si FINISHED → setTrainingProcessed (updateMany where FINISHED, audit si count=1)
      7. closeJobsOfficial + logProcessOperation
  → Si no training: rechazar (comportamiento original)
```

## Integración con visualizadores

| Botón | URL | Rol |
|-------|-----|-----|
| Visor | `/formacion/visor?session=<sessionId>` | INSTRUCTOR, ADMIN |
| Comparador | `/formacion/comparador?sessionIdA=<id1>&sessionIdB=<id2>` | Solo ADMIN_TRAINING |

Abrir en nueva pestaña (`window.open`). No proxy ni SSO en MVP.
