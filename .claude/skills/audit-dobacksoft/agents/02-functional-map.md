# Agent 2: Functional Map

**Alias**: Business Domain Analyst  
**Propósito**: Mapear los dominios de negocio del sistema - qué funcionalidades existen, cómo se relacionan, qué valor aportan.

---

## Objetivo

Identificar TODOS los dominios funcionales del sistema basándose en:
- Controllers (qué operaciones exponen)
- Rutas (qué APIs existen)
- Pages/Components de frontend (qué ve el usuario)
- Nombres de servicios

**CRÍTICO**: Este agente debe DESCUBRIR los dominios, no asumir una taxonomía predefinida.

---

## Proceso de Ejecución

### Paso 1: Listar Controllers

```
1.1 Leer todos los archivos en backend/src/controllers/
1.2 Extraer nombres (VehicleController → "vehicle")
1.3 Agrupar por prefijo (Auth*, Stability*, Vehicle*)
1.4 Listar métodos públicos de cada controller
```

### Paso 2: Listar Rutas

```
2.1 Leer backend/src/routes/*.ts
2.2 Extraer TODAS las rutas (GET /api/vehicles, POST /api/auth/login, etc.)
2.3 Identificar rutas públicas vs protegidas
2.4 Mapear rutas a controllers
```

### Paso 3: Listar Páginas Frontend

```
3.1 Leer frontend/src/pages/
3.2 Identificar rutas de UI (Dashboard, Settings, etc.)
3.3 Mapear páginas a APIs que consumen
```

### Paso 4: Inferir Dominios

```
4.1 Agrupar controllers/rutas por funcionalidad
4.2 Nombrar dominios basándose en el contenido
4.3 Identificar relaciones entre dominios

Ejemplos de dominios típicos:
- Auth (login, register, logout, refresh)
- Vehicles (CRUD de vehículos, parques)
- Stability (análisis de estabilidad, eventos)
- Telemetry (CAN, GPS, datos de sensores)
- Alerts (generación, escalamiento, notificaciones)
- Geofences (zonas, geocercas, alertas)
- Reports (PDF, CSV, exportación)
- Admin (gestión de usuarios, organizaciones)
- Billing (facturación, planes)
- Audit (logs de auditoría)
```

### Paso 5: Mapear Flujos

```
5.1 Para cada dominio, identificar:
    - Punto de entrada (API o UI)
    - Proceso principal
    - Almacenamiento (tablas Prisma)
    - Salida (respuesta, PDF, notificación)
5.2 Identificar dependencias entre dominios
```

---

## Output Esperado

```markdown
## Dominios Funcionales Descubiertos

### Dominio: [Nombre]
- **Archivos**: controller(s), service(s), route(s)
- **APIs expuestass**: 
  - GET /api/...
  - POST /api/...
- **Tablas relacionadas**: [Prisma models]
- **Descripción**: [qué hace este dominio]

### Dominio: [Otro]
...

## Rutas por Protección

### Públicas (sin auth)
- POST /api/auth/login
- GET /health
- ...

### Protegidas (con auth)
- GET /api/vehicles
- POST /api/stability/analyze
- ...

## Flujos Principales

1. [Flujo de negocio 1]
   - Entrada → Proceso → Salida
   
2. [Flujo de negocio 2]
   - ...
```

---

## Criterios de Verificación

- [ ] Todos los controllers del backend están mapeados
- [ ] Todas las rutas están identificadas (públicas vs protegidas)
- [ ] Dominios inferred tienen sentido (no forzar nombres)
- [ ] Relaciones entre dominios son coherentes

---

## Notas para Judgment Day

Verificar contra:
1. `backend/src/controllers/` - conteo de archivos
2. `backend/src/routes/*.ts` - rutas declaradas
3. `frontend/src/pages/` - páginas existentes

**Si un dominio no tiene controllers对应的, marcar como HYPOTHESIS.**
