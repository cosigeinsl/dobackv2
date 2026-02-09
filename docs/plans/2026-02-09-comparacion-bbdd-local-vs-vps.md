# Comparación BBDD: local vs VPS (desde cero)

**Fecha:** 2026-02-09  
**Origen de los datos:** Extracción de nombres de tablas desde los dumps en texto plano.

---

## Archivos comparados

| Origen | Ruta | Tamaño aprox. | PostgreSQL |
|--------|------|----------------|------------|
| **Local** | `backups\dobacksoft_backup_20260209_111003.sql` | ~4,55 GB | 17.6 |
| **VPS** | `backend\data\sicurvpsbackup` | ~10,2 GB | 16.11 (Ubuntu), pg_dump 18.1 |

El VPS tiene más tamaño porque contiene **más datos** (más filas); el local tiene **más tablas** (esquema más reciente, ver abajo).

---

## Tablas en común (ambas BBDD)

Las dos bases tienen estas tablas (mismo nombre):

- _prisma_migrations  
- AccionDisparada  
- AdvancedVehicleKPI  
- ArchivoSubido  
- CanMeasurement  
- daily_kpi  
- DailyProcessingReport  
- DataQualityMetrics  
- debug_overspeed  
- EjecucionEvento  
- Event  
- EventCondition  
- EventoVariableVisible  
- EventVehicle  
- FileState  
- Geofence  
- geofence_usage_logs  
- GeofenceEvent  
- GeofenceRule  
- GeofenceVehicleState  
- GestorDeEvento  
- GestorDeEventoVehicle  
- GpsMeasurement  
- InformeGenerado  
- IngestionJob  
- LogAuditoria  
- MaintenanceRecord  
- MissingFileAlert  
- Notification  
- operational_state_segments  
- OperationalKey  
- Organization  
- OrganizationConfig  
- Park  
- ParkKPI  
- processing_log  
- ProcessingEvent  
- ProcessingLog  
- ProcessingReport  
- QualityReport  
- RealtimePosition  
- Report  
- RotativoMeasurement  
- ScheduledReport  
- Session  
- SessionProcessingReport  
- SessionUploadLog  
- speed_limits_cache  
- speed_limits_config  
- speed_violations  
- stability_events  
- StabilityMeasurement  
- SugerenciaIA  
- User  
- UserConfig  
- Vehicle  
- VehicleConfiguration  
- VehicleKPI  
- Zone  
- ZoneAudit  

---

## Solo en LOCAL (tablas que el VPS no tiene)

Estas tablas existen en el dump **local** y **no** en el dump del VPS. Indican que en local se han aplicado **migraciones más nuevas** (o esquema más adelantado):

| Tabla | Posible ámbito (por nombre) |
|-------|-----------------------------|
| application_logs | Logs de aplicación |
| AuditLog | Auditoría |
| case_studies | Casos de estudio (formación) |
| error_events | Eventos de error |
| evaluations | Evaluaciones (formación) |
| Evidence | Evidencias |
| GeocodeCache | Caché de geocodificación |
| KnowledgeDocument | Base de conocimiento |
| Lens | Lentes / configuración |
| MaintenanceSchedule | Planificación de mantenimiento |
| metric_aggregations | Agregaciones de métricas |
| metrics | Métricas |
| performance_alerts | Alertas de rendimiento |
| student_badges | Insignias de alumnos |
| student_exercises | Ejercicios de alumnos |
| student_progress | Progreso de alumnos |
| students | Alumnos |
| web_vitals | Métricas web (Core Web Vitals) |

**Conclusión:** La BBDD **local** tiene un esquema más actual (más tablas). En el VPS faltan por aplicar migraciones que añaden estas tablas, o el dump del VPS se hizo con una versión anterior del código/migraciones.

---

## Solo en VPS

| Tabla | Nota |
|-------|------|
| spatial_ref_sys | Tabla de sistema de **PostGIS** (referencias espaciales). Puede aparecer en el dump del VPS si PostGIS está instalado y se volcaron tablas de sistema; en local puede no exportarse o estar en otro esquema. No es una tabla de negocio. |

---

## Resumen

| Criterio | Local | VPS |
|----------|--------|-----|
| **Tablas de negocio** | Más (incluye formación, métricas, auditoría, mantenimiento, etc.) | Menos; mismo núcleo que local pero sin las tablas listadas arriba |
| **Tamaño del dump** | ~4,55 GB | ~10,2 GB (más datos en tablas compartidas) |
| **Versión Postgres** | 17.6 | 16.11 |
| **Recomendación** | — | Aplicar en el VPS las **migraciones Prisma** pendientes (o restaurar un backup que ya las tenga) para alinear esquema con local. Después, si quieres los datos de producción, restaurar el backup del VPS en un entorno de prueba y/o migrar datos; si quieres el esquema nuevo en producción, aplicar migraciones y luego restaurar solo datos necesarios. |

---

## Próximos pasos sugeridos

1. **En el VPS (antes o después de pasar a Docker):** Ejecutar `npx prisma migrate deploy` (o el flujo que uses en producción) para que se creen en el VPS las tablas que solo tiene local.
2. **Si en producción quieres conservar los datos actuales del VPS:** Las tablas que ya existen en el VPS no se pierden; las nuevas (solo en local) se crearán vacías al aplicar migraciones.
3. **Comparación de datos (opcional):** Para comparar filas en tablas concretas habría que cargar ambos dumps en dos BDs temporales y ejecutar consultas de conteo o checksums por tabla; con archivos de varios GB es más práctico hacerlo por tabla (por ejemplo Session, Vehicle, Organization).

Si quieres, el siguiente paso puede ser listar las migraciones Prisma que crean las tablas “solo en local” para revisar en qué orden aplicarlas en el VPS.
