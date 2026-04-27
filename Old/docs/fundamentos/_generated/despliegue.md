<!-- AUTOGENERADO — no editar a mano. Regenerar con:
     python3 docs/fundamentos/scripts/generate_docs.py
     Última regeneración: 2026-04-16 01:48 -->

# Configuración de despliegue — autogenerado

**Fuente:** `docker-compose.yml` · **Commit:** `a039dbfb` · **Generado:** 2026-04-16 01:48

**Servicios definidos:** 6

## Servicios Docker

| Servicio | Imagen | Memoria | Healthcheck |
|---|---|---|---|
| `db` | `(build local)` | — | sí |
| `valhalla` | `ghcr.io/nilsnolde/docker-valhalla/valhalla:3.5.1` | 4g | sí |
| `redis` | `redis:7-alpine` | — | sí |
| `backend` | `${BACKEND_IMAGE:-ghcr.io/hermoso92/dobacksoft-backend:3.0.0}` | 2g | sí |
| `frontend` | `${FRONTEND_IMAGE:-ghcr.io/hermoso92/dobacksoft-frontend:3.0.0}` | 512m | sí |
| `db-backup` | `postgres:17-alpine` | 256m | no |

## Variables de entorno obligatorias

El patrón `${VAR:?mensaje}` en `docker-compose.yml` impide el arranque si la variable falta.

Detectadas en este snapshot:

- `JWT_REFRESH_SECRET`
- `JWT_SECRET`
- `REDIS_PASSWORD`

## Volúmenes persistentes

- `dobacksoft_pgdata`
- `dobacksoft_redis`
- `valhalla_data`

---

*Para el detalle de healthchecks, comandos de arranque y configuración interna, consultar `docker-compose.yml`.*
