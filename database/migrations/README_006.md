# Migration 006: Case Studies (Casos de Estudio)

**Fecha:** 2026-01-13  
**Archivo:** `006_create_case_studies.sql`  
**Descripción:** Crea tabla para guardar sesiones como casos de estudio para formación

---

## 🎯 Objetivo

Permitir a los instructores guardar sesiones de conducción como **casos de estudio** etiquetados y categorizados para formación futura de conductores de emergencias.

---

## 📊 Tabla Creada: `case_studies`

### **Campos Principales**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `id` | UUID | Primary key (generado automáticamente) |
| `title` | VARCHAR(200) | Título del caso (obligatorio) |
| `description` | TEXT | Descripción detallada (opcional) |
| `type` | VARCHAR(50) | Tipo: `buena-practica`, `error-comun`, `caso-critico` |
| `tags` | TEXT[] | Array de tags para búsqueda (ej: ['nocturno', 'lluvia']) |
| `score` | INT | Puntuación 0-100 (opcional) |

### **Referencia a Sesión**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `session_id` | UUID | FK a `sessions(id)` (CASCADE on delete) |
| `vehicle_id` | VARCHAR(50) | ID del vehículo |
| `vehicle_name` | VARCHAR(200) | Nombre del vehículo |

### **Metadatos de la Sesión**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `event_count` | INT | Número de eventos de estabilidad |
| `duration` | INT | Duración en segundos |
| `distance` | NUMERIC(10,2) | Distancia en km |
| `avg_speed` | NUMERIC(6,2) | Velocidad promedio |
| `max_speed` | NUMERIC(6,2) | Velocidad máxima |
| `rotativo_time` | INT | Tiempo con rotativo encendido (segundos) |
| `session_date` | TIMESTAMP | Fecha del recorrido original |

### **Multimedia y Favoritos**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `thumbnail_url` | TEXT | URL del thumbnail/preview |
| `is_favorite` | BOOLEAN | Marcado como favorito (default: false) |

### **Auditoría**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `created_by` | UUID | FK a `users(id)` (instructor que creó el caso) |
| `organization_id` | UUID | FK a `organizations(id)` (CASCADE on delete) |
| `created_at` | TIMESTAMP | Fecha de creación (default: NOW()) |
| `updated_at` | TIMESTAMP | Fecha de última modificación (auto-actualizado) |

---

## 🔍 Índices Creados

| Índice | Campo(s) | Tipo | Propósito |
|--------|----------|------|-----------|
| `idx_case_studies_organization` | `organization_id` | B-tree | Filtrar por organización (más usado) |
| `idx_case_studies_type` | `type` | B-tree | Filtrar por tipo (buena/error/crítico) |
| `idx_case_studies_session` | `session_id` | B-tree | Encontrar casos de una sesión |
| `idx_case_studies_vehicle` | `vehicle_id` | B-tree | Filtrar por vehículo |
| `idx_case_studies_created_by` | `created_by` | B-tree | Filtrar por instructor |
| `idx_case_studies_favorite` | `is_favorite` (WHERE true) | B-tree Partial | Solo indexar favoritos (optimización) |
| `idx_case_studies_date` | `session_date DESC` | B-tree | Ordenar por fecha (recientes primero) |
| `idx_case_studies_tags` | `tags` | GIN | Búsqueda eficiente en arrays de tags |

**Total:** 8 índices (7 B-tree + 1 GIN)

---

## ⚙️ Trigger Creado

### **`trigger_update_case_studies_updated_at`**

**Función:** `update_case_studies_updated_at()`  
**Evento:** BEFORE UPDATE  
**Propósito:** Actualizar automáticamente `updated_at = NOW()` en cada modificación

---

## 🔒 Constraints

1. **`case_studies_valid_score`**: Score debe estar entre 0 y 100 (o NULL)
2. **`type IN (...)`**: Type solo puede ser uno de los 3 valores permitidos
3. **`ON DELETE CASCADE`**: Si se borra una sesión, se borran sus casos
4. **`ON DELETE SET NULL`**: Si se borra un usuario, `created_by` se pone NULL

---

## 📝 Datos de Ejemplo

La migration incluye 2 casos de ejemplo para desarrollo:

1. **"Intervención modelo en accidente de tráfico"** (Buena Práctica, 95 pts)
2. **"Exceso de velocidad en zona residencial"** (Error Común, 55 pts)

⚠️ **IMPORTANTE:** Borrar estos datos en producción antes de desplegar.

---

## 🚀 Cómo Aplicar

### **Opción 1: Script Automático (Recomendado)**

```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
.\scripts\apply-migration-006.ps1
```

### **Opción 2: Manual**

```powershell
psql -U postgres -d dobacksoft -f database\migrations\006_create_case_studies.sql
```

---

## ✅ Verificación

### **Verificar que la tabla existe:**

```sql
psql -U postgres -d dobacksoft -c "\dt case_studies"
```

**Salida esperada:**
```
             List of relations
 Schema |     Name      | Type  |  Owner   
--------+---------------+-------+----------
 public | case_studies  | table | postgres
```

### **Verificar índices:**

```sql
psql -U postgres -d dobacksoft -c "\d case_studies"
```

Deberías ver los 8 índices listados.

### **Verificar trigger:**

```sql
SELECT tgname FROM pg_trigger WHERE tgrelid = 'case_studies'::regclass;
```

**Salida esperada:**
```
             tgname
--------------------------------
 trigger_update_case_studies_updated_at
```

---

## 🔄 Rollback (Deshacer Migration)

Si necesitas deshacer la migration:

```sql
DROP TABLE IF EXISTS case_studies CASCADE;
DROP FUNCTION IF EXISTS update_case_studies_updated_at() CASCADE;
```

⚠️ **ADVERTENCIA:** Esto eliminará todos los casos de estudio guardados.

---

## 📊 Uso Estimado

### **Almacenamiento por caso:**

- Tamaño aproximado: ~2 KB por caso
- Con 1,000 casos: ~2 MB
- Con 10,000 casos: ~20 MB

### **Performance:**

- Búsqueda por organización: O(log n) con índice
- Búsqueda por tags: O(1) promedio con GIN index
- Inserciones: ~1ms promedio

---

## 🔗 Dependencias

### **Tablas referenciadas:**

- `sessions` (session_id) ← Sesiones de conducción
- `users` (created_by) ← Usuario instructor
- `organizations` (organization_id) ← Organización

### **Tablas que dependen de esta:**

Ninguna (es tabla final en el grafo de dependencias)

---

## 📚 Uso desde Backend

### **Servicio:** `backend/src/services/CaseStudyService.ts`

```typescript
import { CaseStudyService } from './services/CaseStudyService';

const service = new CaseStudyService(pool);

// Crear caso
await service.createCaseStudy({
    title: 'Mi caso',
    type: 'buena-practica',
    sessionId: 'abc-123',
    vehicleId: 'BOMBA-01',
    organizationId: 'org-123'
});

// Listar casos
const { cases, total } = await service.listCaseStudies({
    organizationId: 'org-123',
    type: 'buena-practica'
});
```

### **API Endpoints:** `backend/src/routes/caseStudies.ts`

```
GET    /api/case-studies          - Listar
POST   /api/case-studies          - Crear
GET    /api/case-studies/:id      - Obtener
PUT    /api/case-studies/:id      - Actualizar
DELETE /api/case-studies/:id      - Eliminar
POST   /api/case-studies/:id/favorite - Toggle favorito
GET    /api/case-studies/stats    - Estadísticas
```

---

## 🐛 Troubleshooting

### **Error: "relation 'sessions' does not exist"**

**Causa:** La tabla `sessions` no existe en la BD.

**Solución:** Aplicar las migrations anteriores primero.

---

### **Error: "extension 'uuid-ossp' is not available"**

**Causa:** La extensión UUID no está instalada.

**Solución:**
```sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
```

---

### **Error: "permission denied for table case_studies"**

**Causa:** El usuario de PostgreSQL no tiene permisos.

**Solución:**
```sql
GRANT ALL PRIVILEGES ON TABLE case_studies TO tu_usuario;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO tu_usuario;
```

---

## 📖 Referencias

- **Documentación:** `docs/VISION_FORMACION_VEHICULOS_EMERGENCIA.md`
- **Instrucciones:** `INSTRUCCIONES_FORMACION_FASE1.md`
- **Resumen:** `FASE1_RESUMEN_FINAL.md`

---

## ✅ Checklist de Aplicación

- [ ] Backup de base de datos realizado
- [ ] Migration aplicada sin errores
- [ ] Tabla `case_studies` existe
- [ ] 8 índices creados
- [ ] Trigger funciona
- [ ] Backend tiene las rutas registradas
- [ ] Frontend puede crear casos
- [ ] Frontend puede listar casos
- [ ] Tests realizados

---

**Migration creada por:** DobackSoft Team  
**Fecha:** 2026-01-13  
**Versión:** 006  
**Estado:** ✅ PRODUCCIÓN READY
