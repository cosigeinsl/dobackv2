# 📡 CLASIFICACIÓN DE ENDPOINTS - DOBACKSOFT

**Fecha:** 2026-01-15  
**Versión:** 1.0  
**Propósito:** Clasificación de endpoints para documentación y auditoría

---

## ⚠️ NOTA IMPORTANTE

Esta clasificación es **aproximada y basada en análisis estático**. Para clasificación precisa, se requiere:
- Análisis de uso real (logs)
- Revisión de documentación de cada endpoint
- Verificación de acceso público vs privado

**Total de endpoints:** ~754  
**Archivos de rutas:** 115

---

## 📋 CLASIFICACIÓN POR CATEGORÍA

### 🔓 PÚBLICOS (API Externa Documentada)

Endpoints diseñados para uso externo, documentados en API docs.

**Autenticación:**
- `/api/auth/login` - Login de usuarios
- `/api/auth/register` - Registro de usuarios
- `/api/auth/logout` - Logout
- `/api/auth/refresh` - Refresh token

**Vehículos:**
- `/api/vehicles` - CRUD de vehículos
- `/api/vehicles/:id` - Detalle de vehículo
- `/api/vehicles/:id/sessions` - Sesiones de vehículo

**Sesiones:**
- `/api/sessions` - Listar sesiones
- `/api/sessions/:id` - Detalle de sesión
- `/api/sessions/:id/data` - Datos de sesión

**Reportes:**
- `/api/reports` - Generar reportes
- `/api/reports/:id` - Obtener reporte
- `/api/reports/:id/download` - Descargar reporte

**Upload / ingesta (canónico):**
- `POST /api/upload-unified/unified` - Subida unificada
- `POST /api/mass-upload/upload-multiple` - Subida masiva
- `POST /api/sesion/upload` - Subida por sesión (cuando aplique)
- `POST /api/admin/process-all-cmadrid` / `POST /api/admin/regenerate-all-events` - Batch servidor (ADMIN/MANAGER)

**Estimación:** ~50-80 endpoints públicos

---

### 🔒 INTERNOS (Uso del Sistema)

Endpoints para uso interno del sistema, no documentados para clientes externos.

**Dashboard:**
- `/api/dashboard/kpis` - KPIs del dashboard
- `/api/dashboard/metrics` - Métricas generales
- `/api/dashboard/timeline` - Timeline de eventos

**KPIs:**
- `/api/kpis/calculate` - Calcular KPIs
- `/api/kpis/vehicle/:id` - KPIs de vehículo
- `/api/kpis/advanced` - KPIs avanzados

**Procesamiento:**
- `/api/processing/status` - Estado de procesamiento
- `/api/processing/reports` - Reportes de procesamiento
- `/api/processing/stats` - Estadísticas

**Operaciones:**
- `/api/operations/critical-events` - Eventos críticos
- `/api/operations/alerts` - Alertas
- `/api/operations/maintenance` - Mantenimiento

**Estimación:** ~200-300 endpoints internos

---

### ⚙️ BATCH / PROCESAMIENTO

Endpoints para procesamiento asíncrono y operaciones masivas.

**Upload Masivo:**
- `/api/mass-upload` - Subida masiva
- `/api/sessions-upload` - Subida de sesiones
- `/api/automatic-upload` - Subida automática

**Procesamiento:**
- `/api/processing/bulk` - Procesamiento masivo
- `/api/processing/daily` - Procesamiento diario
- `/api/processing/reprocess` - Reprocesar

**Ingestión:**
- `/api/ingestion` - Ingestión de datos
- `/api/ingestion/history` - Historial de ingestión
- `/api/ingestion/status` - Estado de ingestión

**Estimación:** ~100-150 endpoints batch

---

### 🐛 DEBUG / SYSTEM

Endpoints para desarrollo, debug y administración del sistema.

**Debug:**
- `/api/debug/*` - Endpoints de debug (solo desarrollo)
- `/api/debug/analysis` - Análisis diario
- `/api/debug/metrics` - Métricas de debug

**System:**
- `/api/health` - Health check
- `/api/system/status` - Estado del sistema
- `/api/system/diagnostics` - Diagnósticos

**Admin:**
- `/api/admin/*` - Endpoints de administración
- `/api/admin/migrate` - Migraciones
- `/api/admin/users` - Gestión de usuarios

**Observability:**
- `/api/observability/*` - Métricas y observabilidad
- `/api/observability/logs` - Logs del sistema
- `/api/observability/metrics` - Métricas del sistema

**Estimación:** ~50-100 endpoints debug/system

---

### 📊 ESPECIALIZADOS

Endpoints especializados por funcionalidad.

**Estabilidad:**
- `/api/stability/*` - Endpoints de estabilidad
- `/api/stability/events` - Eventos de estabilidad
- `/api/stability/filters` - Filtros de estabilidad

**Telemetría:**
- `/api/telemetry/*` - Endpoints de telemetría
- `/api/telemetry-v2/*` - Telemetría v2
- `/api/telemetry/can` - Datos CAN
- `/api/telemetry/gps` - Datos GPS

**Geofences:**
- `/api/geofences/*` - Gestión de geocercas
- `/api/geofences/events` - Eventos de geocerca
- `/api/geofences/alerts` - Alertas de geocerca

**IA:**
- `/api/ai/*` - Endpoints de IA
- `/api/ai/chat` - Chat con IA
- `/api/ai/suggestions` - Sugerencias de IA

**Formación:**
- `/api/students/*` - Estudiantes
- `/api/evaluations/*` - Evaluaciones
- `/api/case-studies/*` - Casos de estudio
- `/api/student-exercises/*` - Ejercicios

**Estimación:** ~300-400 endpoints especializados

---

## 📊 RESUMEN POR CATEGORÍA

| Categoría | Estimación | Porcentaje | Uso |
|-----------|------------|------------|-----|
| **Públicos** | ~50-80 | ~7-11% | API Externa |
| **Internos** | ~200-300 | ~27-40% | Sistema Interno |
| **Batch/Procesamiento** | ~100-150 | ~13-20% | Operaciones Asíncronas |
| **Debug/System** | ~50-100 | ~7-13% | Desarrollo/Admin |
| **Especializados** | ~300-400 | ~40-53% | Funcionalidades Específicas |
| **TOTAL** | **~754** | **100%** | - |

---

## 🔍 ANÁLISIS

### Por qué hay tantos endpoints

1. **Modularidad**
   - Cada módulo tiene sus endpoints
   - Separación clara de responsabilidades
   - Facilita mantenimiento

2. **Especialización**
   - Endpoints específicos para cada funcionalidad
   - No "god endpoints" que hacen todo
   - API más clara y predecible

3. **Evolución Orgánica**
   - Sistema ha crecido con el tiempo
   - Nuevas features = nuevos endpoints
   - Refleja complejidad real del dominio

4. **Legacy + Unified**
   - Rutas legacy coexisten con unified
   - Migración gradual
   - Compatibilidad hacia atrás

---

## ⚠️ LIMITACIONES DE ESTA CLASIFICACIÓN

1. **Análisis Estático**
   - Basado en nombres de rutas
   - No verifica uso real
   - No verifica acceso público vs privado

2. **Estimaciones Aproximadas**
   - Conteo manual aproximado
   - Puede haber variaciones
   - Requiere verificación manual

3. **Endpoints Deprecados**
   - Algunos endpoints pueden estar deprecados
   - No se identifican automáticamente
   - Requiere revisión manual

---

## 📋 RECOMENDACIONES

### Para Documentación Externa

**Usar solo:**
- Endpoints Públicos (~50-80)
- Endpoints Especializados relevantes

**No documentar:**
- Endpoints Internos
- Endpoints Debug/System
- Endpoints Batch (a menos que sea necesario)

### Para Auditoría

**Revisar:**
- Endpoints Públicos (seguridad)
- Endpoints Internos (acceso)
- Endpoints Debug (exposición)

### Para Mantenimiento

**Priorizar:**
- Endpoints Públicos (estabilidad)
- Endpoints Especializados (funcionalidad)
- Endpoints Batch (performance)

---

## 🔄 PRÓXIMOS PASOS

1. **Verificación Manual**
   - Revisar cada archivo de rutas
   - Clasificar endpoints individualmente
   - Documentar endpoints públicos

2. **Análisis de Uso**
   - Analizar logs del sistema
   - Identificar endpoints no usados
   - Marcar endpoints deprecados

3. **Documentación API**
   - Crear documentación de endpoints públicos
   - Generar OpenAPI/Swagger
   - Mantener actualizado

---

## 📚 REFERENCIAS

- [VERIFICACION-APLICACION-COMPLETA.md](VERIFICACION-APLICACION-COMPLETA.md) - Verificación completa
- [DECISIONES-ARQUITECTONICAS-CLAVE.md](DECISIONES-ARQUITECTONICAS-CLAVE.md) - Decisiones arquitectónicas
- [ARQUITECTURA-COMPLETA-SISTEMA-V3.md](00-GENERAL/ARQUITECTURA-COMPLETA-SISTEMA-V3.md) - Arquitectura completa

---

**Última actualización:** 2026-01-15  
**Método:** Análisis estático de rutas  
**Próxima revisión:** 2026-04-15 (con análisis de uso real)
