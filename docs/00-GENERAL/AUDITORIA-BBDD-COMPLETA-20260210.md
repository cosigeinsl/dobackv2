# Auditoría BBDD DobackSoft — Febrero 2026 (Completa)

**Fecha:** 10 de febrero de 2026  
**Tras:** Restore completo de backup, 16 usuarios, 6 orgs, 15 vehículos.

---

## 1. Estado general

| Comprobación | Resultado |
|--------------|-----------|
| Schema vs BD | Sin diferencias |
| Registros huérfanos (Vehicle, User, Session) | 0 |
| Migraciones | 1 (20260210000000_init) |

---

## 2. Inconsistencias detectadas

### 2.1 Ruta processing-stats — Tabla inexistente ✅ CORREGIDO

**Archivo:** `backend/src/routes/processing-stats.ts` línea ~104

**Problema:** La query raw usaba `FROM processing_logs` pero la tabla real es `"ProcessingLog"`.

**Corrección aplicada:** Cambiado a `FROM "ProcessingLog"` y simplificados los JOINs (eliminados casts ::text innecesarios).

---

### 2.2 Solapamiento ProcessingLog vs processing_log

| Tabla | Modelo Prisma | Uso |
|-------|---------------|-----|
| **ProcessingLog** | PascalCase | processing-stats (Prisma), ProcessingLogger |
| **processing_log** | snake_case | RouteProcessorService (raw SQL), VehicleDataDeletionService, clean-all |

Son dos tablas distintas con propósito similar (logs de procesamiento). Recomendación: documentar cuál usar para qué y valorar consolidación futura.

---

### 2.3 Tres modelos de KPI

| Modelo | Uso |
|--------|-----|
| VehicleKPI | Legacy, DEPRECATED (dashboard metrics) |
| AdvancedVehicleKPI | Dashboard KPIs avanzados |
| daily_kpi | Dashboard ejecutivo, tendencias |

Solapamiento funcional documentado en SSOT. No bloquea pero genera confusión.

---

### 2.4 Relaciones con onDelete poco claras

| Modelo | FK | Estado |
|--------|-----|--------|
| student_exercises | reviewed_by, student_id → User | `onDelete: NoAction` — impide borrar usuario si tiene ejercicios revisados |
| students | instructor_id → User | Sin onDelete — implícito Restrict |
| User | organizationId → Organization | Sin onDelete — Usuario puede quedar huérfano si se borra org |

---

### 2.5 User.organizationId nullable

El User puede tener `organizationId` null. Tras restore, todos los usuarios tienen org. Si se borra una Organization, los User no se actualizan automáticamente (no hay onDelete).

---

## 3. Mejoras recomendadas

### 3.1 Prioridad alta

1. **Corregir processing-stats.ts:** Cambiar `processing_logs` → `"ProcessingLog"` en la query raw.
2. **Índices:** Revisar queries lentas y añadir índices si procede.

### 3.2 Prioridad media

1. **Consolidar logs:** Definir si ProcessingLog o processing_log es el estándar; deprecar el otro.
2. **User → Organization:** Añadir `onDelete: SetNull` en User.organizationId para evitar fallos al borrar org.
3. **student_exercises:** Valorar `onDelete: SetNull` en reviewed_by para permitir borrar usuarios.

### 3.3 Prioridad baja

1. **VehicleKPI:** Marcar como deprecado en código y migrar a daily_kpi/AdvancedVehicleKPI.
2. **Modelos MUERTOS:** 20 modelos sin uso (ver SSOT). Limpieza opcional.

---

## 4. Correcciones aplicadas (feb 2026)

### 4.1 Plan auditoría anterior

- evaluations.instructor_id → onDelete: Restrict
- GeofenceEvent.sessionId + FK Session
- ArchivoSubido, AuditLog, EjecucionEvento, InformeGenerado, SessionUploadLog, SugerenciaIA → onDelete: Cascade en FK a Session
- GestorDeEvento → onDelete: Cascade en organizationId

### 4.2 Esta sesión
- **User.organizationId** → `onDelete: SetNull` (permite borrar Organization; usuarios quedan sin org)
- **student_exercises.reviewed_by** → `onDelete: SetNull` (permite borrar User que revisó ejercicios)
- **processing-stats.ts** → Query corregida: `processing_logs` → `"ProcessingLog"`

---

## 5. Checklist de verificación

```powershell
# Schema vs BD
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma

# Huérfanos
# SELECT count(*) FROM "Vehicle" v WHERE NOT EXISTS (SELECT 1 FROM "Organization" o WHERE o.id = v."organizationId");
```
