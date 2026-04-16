# Documentación autogenerada

> **No editar a mano.** Los archivos de esta carpeta se regeneran automáticamente desde el código. Ver sección "Cómo regenerar".

**Última regeneración (módulo `generate_docs.py`):** 2026-04-16 01:48 (commit `a039dbfb`)

## Archivos

| Archivo | Fuente | Script generador |
|---|---|---|
| [`modelo-datos.md`](./modelo-datos.md) | `prisma/schema.prisma` | `generate_docs.py` |
| [`endpoints.md`](./endpoints.md) | `backend/src/routes/**/*.ts` | `generate_docs.py` |
| [`despliegue.md`](./despliegue.md) | `docker-compose.yml` | `generate_docs.py` |
| [`dependencias.md`](./dependencias.md) | `backend/src/**/*.ts` (imports) | `generate_dependencies.py` |
| [`openapi.yaml`](./openapi.yaml) | `backend/src/routes/**/*.ts` | `generate_openapi.py` |
| [`openapi-README.md`](./openapi-README.md) | (explicativo) | `generate_openapi.py` |

## Cómo regenerar

**Opción 1 — regenerar todo en un comando:**

```bash
bash docs/fundamentos/scripts/regenerate_all.sh
```

**Opción 2 — regenerar parcialmente:**

```bash
# Modelo de datos + endpoints + despliegue
python3 docs/fundamentos/scripts/generate_docs.py

# Mapa de dependencias del backend
python3 docs/fundamentos/scripts/generate_dependencies.py

# Spec OpenAPI desde las rutas
python3 docs/fundamentos/scripts/generate_openapi.py
```

Todos los scripts usan solo Python 3 stdlib. Sin dependencias externas.

## Cuándo regenerar

- **Tras cambios en `prisma/schema.prisma`** (nuevas entidades/enums)
- **Tras añadir nuevas rutas** en `backend/src/routes/`
- **Tras cambios en `docker-compose.yml`** (nuevos servicios, cambios de memoria)
- **Tras refactors significativos** en `backend/src/services/` (para actualizar mapa de dependencias)
- **Antes de cada release mayor**, como parte de la checklist

## Automatización pendiente

Integrar `regenerate_all.sh` en CI como paso de verificación: si el código cambia pero la documentación generada no, CI falla. Línea futura.
