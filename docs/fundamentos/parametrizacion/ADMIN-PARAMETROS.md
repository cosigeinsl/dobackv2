# Parametrización — qué puede modificar un admin y qué efecto tiene

> Documento vivo. Inventario de los parámetros modificables en runtime del sistema, organizados por **ámbito** (sistema, organización, usuario, vehículo) y por **vía de modificación** (config persistente, admin panel, BD directa).

**Fecha de esta versión:** 2026-04-16
**Origen:** exploración automática del repo + revisión manual
**Estado:** primera versión; quedan `[pendiente]` marcados

## Índice

1. [Vías de modificación](#1-vías-de-modificación)
2. [Configuración a nivel sistema (`ConfigurationManager`)](#2-configuración-a-nivel-sistema-configurationmanager)
3. [Configuración a nivel organización (`OrganizationConfig`)](#3-configuración-a-nivel-organización-organizationconfig)
4. [Observabilidad a nivel organización (`ObservabilitySettings`)](#4-observabilidad-a-nivel-organización-observabilitysettings)
5. [Configuración a nivel usuario (`UserConfig`)](#5-configuración-a-nivel-usuario-userconfig)
6. [Configuración a nivel vehículo (`VehicleConfiguration`)](#6-configuración-a-nivel-vehículo-vehicleconfiguration)
7. [Límites de velocidad (`speed_limits_config`)](#7-límites-de-velocidad-speed_limits_config)
8. [Endpoints del panel admin](#8-endpoints-del-panel-admin)

---

## 1. Vías de modificación

Los parámetros del sistema pueden modificarse por tres vías:

| Vía | Persistencia | Scope | Quién puede |
|---|---|---|---|
| **Variables de entorno + `ConfigurationManager`** | Archivo `backend/config/doback-config.json` + env | Global | Operador (deploy) |
| **Admin panel (endpoints REST)** | PostgreSQL (modelos de configuración) | Por organización / usuario / vehículo | Rol `ADMIN`, `MANAGER` según caso |
| **BD directa** | PostgreSQL | Sistema o Organización | Solo vía migraciones o seed |

La recomendación general es **siempre modificar vía panel admin** cuando existe el endpoint, para mantener trazabilidad en `AuditLog`.

---

## 2. Configuración a nivel sistema (`ConfigurationManager`)

**Servicio:** `backend/src/services/ConfigurationManager.ts`
**Persistencia:** `backend/config/doback-config.json` (+ overrides vía variables de entorno con prefijo `DOBACK_`)
**Scope:** Global a la instancia del backend
**Modificación runtime:** `ConfigurationManager.updateConfig()` · `saveConfig()` lo persiste a disco

### Parámetros de entorno

| Variable | Tipo | Valor por defecto | Rango | Efecto |
|---|---|---|---|---|
| `DOBACK_ENVIRONMENT` | string | `development` | `[development, staging, production]` | Determina nivel de log y modo debug |
| `DOBACK_LOG_LEVEL` | string | `info` | `[error, warn, info, debug]` | Verbosidad de los logs del sistema |
| `DOBACK_DEBUG` | boolean | `NODE_ENV === 'development'` | true/false | Activa logging en nivel debug |

### Parámetros de procesamiento

| Variable | Tipo | Valor por defecto | Rango | Efecto |
|---|---|---|---|---|
| `DOBACK_MAX_FILE_SIZE` | number | `209 715 200` (200 MB) | > 0 | Tamaño máximo de fichero subible |
| `DOBACK_CHUNK_SIZE` | number | `32 768` (32 KB) | > 0 | Tamaño de chunk de procesamiento |
| `DOBACK_MAX_MEMORY` | number | `104 857 600` (100 MB) | > 0 | Memoria máxima para procesamiento |
| `DOBACK_TIMEOUT` | number | `30 000` ms | > 0 | Timeout de petición |
| `DOBACK_MAX_RETRIES` | number | `3` | ≥ 0 | Reintentos de operaciones fallidas |
| `DOBACK_RETRY_DELAY` | number | `1 000` ms | ≥ 0 | Espera entre reintentos |
| `DOBACK_CONCURRENT_STREAMS` | number | `3` | > 0 | Streams concurrentes máximos de procesamiento |

### Parámetros de base de datos

| Variable | Tipo | Valor por defecto | Rango | Efecto |
|---|---|---|---|---|
| `DOBACK_DB_TIMEOUT` | number | `10 000` ms | > 0 | Timeout de conexión a BD |
| `DOBACK_DB_QUERY_TIMEOUT` | number | `30 000` ms | > 0 | Timeout de query a BD |
| `DOBACK_DB_MAX_CONNECTIONS` | number | `10` | > 0 | Tamaño del pool de conexiones |
| `DOBACK_DB_RETRY_ATTEMPTS` | number | `3` | ≥ 0 | Reintentos de operación BD |

### Parámetros de observabilidad

| Variable | Tipo | Valor por defecto | Rango | Efecto |
|---|---|---|---|---|
| `DOBACK_ENABLE_METRICS` | boolean | `true` | true/false | Activa recolección de métricas |
| `DOBACK_ENABLE_HEALTH_CHECKS` | boolean | `true` | true/false | Activa endpoints de healthcheck |
| `DOBACK_METRICS_RETENTION` | number | `86 400 000` ms (24 h) | > 0 | Retención de métricas |
| `DOBACK_HEALTH_CHECK_INTERVAL` | number | `300 000` ms (5 min) | > 0 | Frecuencia de health check |

### Parámetros de mantenimiento de ficheros temporales

| Variable | Tipo | Valor por defecto | Rango | Efecto |
|---|---|---|---|---|
| `DOBACK_ENABLE_CLEANUP` | boolean | `true` | true/false | Activa limpieza automática de tmp |
| `DOBACK_MAX_FILE_AGE` | number | `86 400 000` ms (24 h) | > 0 | Edad máxima antes de limpieza |
| `DOBACK_CLEANUP_INTERVAL` | number | `3 600 000` ms (1 h) | > 0 | Frecuencia de comprobación |
| `DOBACK_MAX_TEMP_FILES` | number | `1 000` | > 0 | Ficheros temporales máximos antes de forzar limpieza |

---

## 3. Configuración a nivel organización (`OrganizationConfig`)

**Modelo Prisma:** `OrganizationConfig`
**Scope:** Una organización
**Modificación:** API admin (por ADMIN del sistema o MANAGER de la organización)

| Campo | Tipo | Valor por defecto | Efecto |
|---|---|---|---|
| `reportSchedule` | enum `ReportSchedule` | `MONTHLY` | Frecuencia de reportes automáticos: `MONTHLY`, `WEEKLY`, `DAILY` |
| `notificationSettings` | JSON | `{}` | Preferencias de canales/email. Lectura/escritura vía `AdminService.upsertOrgConfig()` (`AdminService.ts` líneas 154-169); sin validación Zod — objeto libre. **Estructura concreta pendiente de documentar con ejemplo real** |
| `stabilityThresholds` | JSON | `{}` | Umbrales de alerta de estabilidad de flota. Misma vía de lectura/escritura. **Estructura concreta pendiente de documentar** |
| `telemetryThresholds` | JSON | `{}` | Umbrales de alerta de telemetría. Misma vía. **Estructura pendiente** |
| `automatedReportsEnabled` | boolean | `false` | Activar/desactivar reportes automáticos |
| `automatedReportsFrequency` | string? | `null` | Intervalo de generación si activado |
| `automatedReportsRecipients` | string[] | `[]` | Lista de emails destinatarios |
| `fleetmindEnabled` | boolean | `true` | Activar/desactivar subsistema IA (FleetMind) |
| `fleetmindWeights` | JSON? | `null` | **Estructura conocida:** `{ severity: number, recency: number }`. Leído por `AlertScoringService.ts` líneas 173-184 con type-guard y fallback a `DEFAULTS`. El resto de propiedades, si existen, son ignoradas por el consumidor actual |

---

## 4. ~~Observabilidad a nivel organización (`ObservabilitySettings`)~~ — ELIMINADO

> ℹ️ **Eliminado (2026-04-16, ADR-0016).** El modelo `ObservabilitySettings` y toda su cadena (rutas, controller, service, API frontend, types, hooks React Query) han sido eliminados. El CRUD existía pero la UI nunca consumió los hooks `useObservabilitySettings` / `useUpdateObservabilitySettings`. Era código muerto end-to-end: cableado pero nunca conectado. La página de observabilidad (`/observability`, ADMIN only) sigue funcional — depende de logs, alerts, health, metrics y test suites, no de los settings eliminados.

---

## 5. Configuración a nivel usuario (`UserConfig`)

**Modelo Prisma:** `UserConfig`
**Scope:** Un usuario individual
**Modificación:** Cada usuario puede editar su propia configuración

| Campo | Tipo | Valor por defecto | Efecto |
|---|---|---|---|
| `notificationPreferences` | JSON | `{}` | Preferencias de canal/frecuencia de notificaciones `[pendiente: confirmar estructura]` |
| `reportPreferences` | JSON | `{}` | Formato y entrega de reportes `[pendiente: confirmar estructura]` |
| `language` | string | `"es"` | Idioma de la UI (ISO 639-1) |
| `timezone` | string | `"UTC"` | Zona horaria para display de timestamps |

---

## 6. Configuración a nivel vehículo (`VehicleConfiguration`)

**Modelo Prisma:** `VehicleConfiguration`
**Scope:** Un vehículo individual
**Modificación:** ADMIN del sistema o MANAGER de la organización; algunos campos son lectura desde el dispositivo

### Parámetros físicos (afectan cálculos de estabilidad directamente)

| Campo | Tipo | Valor por defecto | Efecto |
|---|---|---|---|
| `cgHeight` | Float | `1.6` m | Altura del centro de gravedad — **afecta SSF y DRS del `StabilityProcessor`** (ver algoritmos §2) |
| `mass` | Float | `12 000` kg | Masa del vehículo — afecta cálculos de aceleración/frenado |
| `maxSpeed` | Float | `120` km/h | Velocidad máxima del limitador |
| `trackWidth` | Float | `2.1` m | Anchura de vía — **afecta umbrales de vuelco (SSF)** |
| `wheelbase` | Float | `4.5` m | Distancia entre ejes — afecta sensibilidad de pitch |
| `wheelbaseFrontal` | Float | `1.1` m | Voladizo delantero |

### Coeficientes de cálculo de estabilidad

> ℹ️ **Nota (2026-04-16):** los campos `k1`, `k2`, `k3`, `k4` de `VehicleConfiguration` han sido **eliminados** del schema (ADR-0014 Opción B, hallazgos H-01 y H-02 cerrados). `sifCalculator.ts` ya usaba valores hardcoded y los campos de BD nunca tuvieron efecto real. Si en el futuro se requiere configurabilidad por vehículo de estos coeficientes, se implementará explícitamente con lectura desde la tabla correspondiente.

| Campo | Tipo | Valor por defecto | Efecto |
|---|---|---|---|
| `coeff` | Float? | `null` | Parámetro avanzado — sin uso detectado, probablemente reserva |
| `alpha`, `alphav` | Float? | `null` | Parámetros físicos avanzados — sin uso detectado |

### Umbrales de alerta

| Campo | Tipo | Valor por defecto | Efecto |
|---|---|---|---|
| `stabilityThresholds` | JSON | `{}` | Límites de roll/pitch/yaw para alerta `[pendiente: confirmar rango]` |
| `telemetryThresholds` | JSON | `{}` | Alertas de velocidad/aceleración/temperatura `[pendiente: confirmar rango]` |

### Mantenimiento y dispositivo

| Campo | Tipo | Valor por defecto | Efecto |
|---|---|---|---|
| `maintenanceSchedule` | JSON | `{}` | Intervalos de servicio y fechas de vencimiento `[pendiente: confirmar estructura]` |
| `firmwareVersion` | string? | `null` | Versión del firmware — **solo lectura, reportada por el dispositivo** |
| `calibrationDate` | DateTime? | `null` | Última fecha de calibración |

### Autenticación del dispositivo (WebSocket)

| Campo | Tipo | Valor por defecto | Efecto |
|---|---|---|---|
| `authToken` | string? | `null` | Token de auth WebSocket (hash bcrypt) — **gestionado por `POST /api/admin/devices/:vehicleId/token`** |
| `authTokenExpiresAt` | DateTime? | `null` | Expiración del token (`null` = nunca) |

---

## 7. Límites de velocidad (`speed_limits_config`)

**Tabla PostgreSQL:** `speed_limits_config`
**Scope:** Por combinación tipo de vía × tipo de vehículo × organización (o global si `organization_id = null`)

| Campo | Tipo | Notas |
|---|---|---|
| `road_type` | string | Clasificación de vía (`highway`, `urban`, `rural`, ...) |
| `vehicle_type` | string | Categoría de vehículo (`bus`, `truck`, `car`, ...) |
| `speed_limit` | int | Límite en km/h |
| `emergency_bonus` | int (default `0`) | Margen adicional durante emergencia (km/h) |
| `organization_id` | string? | Override por organización (`null` = default global) |

**Restricción de unicidad:** `(road_type, vehicle_type, organization_id)`

**Interacción con el pipeline:** `OverspeedProcessorService` usa esta tabla para determinar límites aplicables al detectar excesos de velocidad (ver algoritmos §8).

---

## 8. Endpoints del panel admin

Listado representativo de los 15 endpoints de `backend/src/routes/admin.ts` y `backend/src/routes/modules/admin.routes.ts`.

### Gestión de dispositivos

| Método + Path | Rol | Descripción |
|---|---|---|
| `POST /api/admin/devices/:vehicleId/token` | ADMIN/MANAGER | Generar o rotar token de auth WebSocket |
| `DELETE /api/admin/devices/:vehicleId/token` | ADMIN/MANAGER | Revocar token del dispositivo (fuerza reconexión) |
| `GET /api/admin/devices/:vehicleId/token/status` | ADMIN/MANAGER | Consultar validez/expiración del token |

### Operaciones de datos (rate-limited 1 petición / 5 min)

| Método + Path | Rol | Descripción |
|---|---|---|
| `POST /api/admin/delete-all-data` | ADMIN | Borrado total de datos de una organización |
| `POST /api/admin/delete-vehicle-data` | ADMIN | Borrado del histórico de un vehículo concreto |

> ⚠️ **Acciones destructivas.** Rate-limiting a 1/5 min es una primera barrera; se recomienda confirmación de doble factor antes de ejecutar en producción.

### Salud del sistema

| Método + Path | Rol | Descripción |
|---|---|---|
| `GET /api/admin/mission-control` | ADMIN | Dashboard de estado del sistema |
| `PUT /api/admin/maintenance-mode` | ADMIN | Activar/desactivar modo mantenimiento |

### Gestión de organizaciones

| Método + Path | Rol | Descripción |
|---|---|---|
| `GET /api/admin/organizations` | ADMIN | Listar todas las organizaciones |
| `GET /api/admin/operations/:organizationId` | ADMIN | Logs de actividad de una organización |

---

## 9. Hallazgos detectados durante la documentación

### 9.1 `ObservabilitySettings` no se usa

Definido en schema pero sin ningún consumidor en el backend. Dejar o eliminar con decisión explícita registrada en un ADR.

### 9.2 `k1`/`k4` de `VehicleConfiguration` no están conectados al cálculo real

`sifCalculator.ts` usa defaults hardcoded (`k1 = 1.15`, `k4 = 1.1`, `h = 1.3`) en lugar de leer de la BD por vehículo. Modificar estos campos vía admin actualmente **no afecta** al cálculo del SIF. Dos acciones posibles: o conectar `VehicleConfiguration` al calculador, o eliminar la configurabilidad del schema.

### 9.3 `k2` y `k3` no se usan en ningún sitio

Candidatos claros a eliminación.

### 9.4 `OverspeedProcessorService` sin tests

Documentado en `algoritmos/ESTABILIDAD-DETECCION.md` §11.1.

### 9.5 `ImprovedStabilityCalculator` es código muerto

Documentado en `algoritmos/ESTABILIDAD-DETECCION.md` §11.2.

## Pendientes

- [ ] Documentar estructura concreta (ejemplo JSON representativo) de `OrganizationConfig.notificationSettings`, `stabilityThresholds`, `telemetryThresholds`
- [ ] Listar los 15 endpoints completos de admin con método+path+rol requerido
- [ ] Documentar el endpoint `PUT /api/admin/maintenance-mode`: qué se desactiva concretamente durante el modo mantenimiento
- [ ] Decidir destino de los 5 hallazgos §9 y registrar acción (ADR o ticket)
