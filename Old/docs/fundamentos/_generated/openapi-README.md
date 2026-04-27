<!-- AUTOGENERADO — no editar a mano. Regenerar con:
     python3 docs/fundamentos/scripts/generate_openapi.py
     Última regeneración: 2026-04-16 01:48 -->

# OpenAPI spec autogenerado — README

**Fuente:** `backend/src/routes/**/*.ts` · **Commit:** `a039dbfb` · **Generado:** 2026-04-16 01:48

**Endpoints detectados:** 801

## Archivos en esta carpeta

- [`openapi.yaml`](./openapi.yaml) — Especificación OpenAPI 3.1.0 (esqueleto)
- [`openapi-README.md`](./openapi-README.md) — este documento

## Cobertura del spec

Este spec es un **contrato mínimo**, útil como:
- Visibilidad de la superficie HTTP completa del sistema (método + path)
- Base para clientes externos (apps móviles, scripts de test E2E, integradores)
- Punto de partida para introducir tipado de request/response (`tsoa` o anotaciones manuales)

**Lo que NO incluye (por limitación del extractor automático):**
- Schemas de request/response bodies
- Query parameters (solo path parameters, detectados por sintaxis `:param`)
- Códigos de respuesta específicos por endpoint (todos reciben 200/401/403 genéricos)
- Seguridad aplicada por endpoint (todos los endpoints en producción requieren `authenticate` + `requireOrg`, pero no se anota aquí)

**Para obtener un spec completo**, integrar `tsoa` o `express-oas-generator` en el build del backend.

## Distribución por método HTTP

| Método | Nº endpoints |
|---|---|
| `GET` | 446 |
| `POST` | 247 |
| `PUT` | 54 |
| `DELETE` | 47 |
| `PATCH` | 7 |

**Total:** 801

## Distribución por tag (dominio)

| Tag | Nº endpoints |
|---|---|
| `training` | 46 |
| `observability` | 25 |
| `vehicle` | 24 |
| `users` | 24 |
| `ingestion` | 22 |
| `organizations` | 21 |
| `ai` | 21 |
| `telemetry-v2` | 20 |
| `auth` | 20 |
| `uploads` | 19 |
| `stability` | 17 |
| `gestorDeEventos` | 16 |
| `processingTracking` | 16 |
| `deliverables` | 16 |
| `admin` | 15 |
| `realTimeGeofence` | 14 |
| `alertEscalation` | 13 |
| `geofencesAPI` | 12 |
| `emergencyReports` | 12 |
| `geofences` | 11 |
| `panel` | 11 |
| `notificaciones` | 11 |
| `pushNotifications` | 11 |
| `event` | 11 |
| `maintenance` | 11 |
| `automaticUpload` | 11 |
| `sessions` | 11 |
| `pdfEngine` | 10 |
| `emergencyDashboard` | 10 |
| `intelligentAlerts` | 10 |
| *(otros 75 tags)* | 310 |

## Próximos pasos sugeridos

1. Validar el YAML con un linter OpenAPI (`spectral lint openapi.yaml` o similar)
2. Importar en un visualizador (Swagger UI, Redoc) para navegar la API
3. Integrar `tsoa` o anotaciones en controllers para generar spec completo con tipos
4. Añadir este archivo a la CI para detectar si cambian las rutas sin actualizar la doc
