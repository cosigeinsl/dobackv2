#!/usr/bin/env python3
"""
Regenera la documentación autogenerada de `docs/fundamentos/_generated/`.

Lee desde:
  - prisma/schema.prisma          -> modelo de datos (modelos + enums)
  - backend/src/routes/**/*.ts    -> catálogo de endpoints
  - docker-compose.yml            -> configuración de despliegue

Genera:
  - docs/fundamentos/_generated/modelo-datos.md
  - docs/fundamentos/_generated/endpoints.md
  - docs/fundamentos/_generated/despliegue.md

Uso:
    python3 docs/fundamentos/scripts/generate_docs.py

Sin dependencias externas (solo stdlib).
"""
import os
import re
import subprocess
from datetime import datetime
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
OUT_DIR = REPO_ROOT / "docs" / "fundamentos" / "_generated"
OUT_DIR.mkdir(parents=True, exist_ok=True)

NOW_ISO = datetime.now().strftime("%Y-%m-%d %H:%M")
NOW_DATE = datetime.now().strftime("%Y-%m-%d")

HEADER = f"""<!-- AUTOGENERADO — no editar a mano. Regenerar con:
     python3 docs/fundamentos/scripts/generate_docs.py
     Última regeneración: {NOW_ISO} -->

"""


def git_rev():
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"], cwd=REPO_ROOT
        ).decode().strip()
    except Exception:
        return "(sin git)"


# =============================================================
# 1. MODELO DE DATOS
# =============================================================
def generate_modelo_datos():
    schema_path = REPO_ROOT / "prisma" / "schema.prisma"
    content = schema_path.read_text(encoding="utf-8")

    models = re.findall(r"^model (\w+)", content, re.MULTILINE)
    enums = re.findall(r"^enum (\w+)", content, re.MULTILINE)

    # Agrupación curada por dominio (la misma que en el Anexo A del TFG).
    # Si un modelo nuevo no entra en ningún grupo, irá a "Otros".
    DOMAIN_GROUPS = [
        ("Multi-tenant y usuarios", {
            "Organization", "OrganizationConfig", "User", "UserConfig", "AuditLog",
        }),
        ("Flota y vehículos", {
            "Vehicle", "VehicleConfiguration", "VehicleKPI", "AdvancedVehicleKPI",
            "Park", "ParkKPI", "Zone", "ZoneAudit",
        }),
        ("Sesiones y mediciones de telemetría", {
            "Session", "GpsMeasurement", "CanMeasurement", "StabilityMeasurement",
            "RotativoMeasurement", "SessionUploadLog",
        }),
        ("Eventos de estabilidad", {
            "Event", "EventCondition", "EventVehicle", "EventoVariableVisible",
            "EventSnapshot", "stability_events", "SpeedViolation",
        }),
        ("Gestor de eventos", {
            "GestorDeEvento", "GestorDeEventoVehicle", "AccionDisparada",
            "EjecucionEvento", "Evidence",
        }),
        ("Geocercas y zonas", {
            "Geofence", "GeofenceRule", "GeofenceEvent",
            "GeofenceVehicleState", "geofence_usage_logs",
        }),
        ("Alertas y notificaciones", {
            "Alert", "AlertRule", "Notification", "MissingFileAlert",
            "performance_alerts",
        }),
        ("Reportes y entregables", {
            "Report", "ScheduledReport", "InformeGenerado", "DailyReview",
            "WeeklyReport", "QualityReport", "DailyProcessingReport",
            "DeliverableVehicle",
        }),
        ("Ingesta y procesamiento", {
            "IngestionJob", "IngestionHistory", "ArchivoSubido", "FileState",
            "ProcessingEvent", "ProcessingLog", "ProcessingReport",
            "PipelineStep", "ExpectedVsActualComparison", "processing_log",
        }),
        ("Indicadores y KPIs globales", {
            "daily_kpi", "metric_aggregations", "metrics",
            "OperationalStateSegment",
        }),
        ("Subsistema de inteligencia artificial", {
            "KnowledgeDocument", "SugerenciaIA", "AIUsageLog", "Lens",
        }),
        ("Mantenimiento e incidencias", {
            "MaintenanceRecord", "MaintenanceSchedule", "Incident",
        }),
        ("Cartografía y límites de velocidad", {
            "road_speed_limits", "speed_limits_cache", "speed_limits_config",
            "debug_overspeed", "spatial_ref_sys", "GeocodeCache",
        }),
        ("Casos de estudio y evaluaciones", {
            "case_studies", "evaluations", "SessionEvaluation",
        }),
        ("Observabilidad y calidad", {
            "ObservabilitySettings", "error_events", "application_logs",
            "web_vitals", "DataQualityMetrics",
        }),
        ("Subsistema de formación", {
            "TrainingUser", "TrainingRfidCard", "TrainingRoute", "TrainingKiosk",
            "TrainingAuditLog", "TrainingUploadLog", "TrainingExamConfig",
            "TrainingSession", "TrainingEvaluationRule", "conductor_badges",
            "conductor_exercises", "conductor_progress", "conductores",
        }),
        ("Tiempo real y claves operativas", {
            "RealtimePosition", "OperationalKey",
        }),
    ]

    mapped = set()
    out = HEADER
    out += "# Modelo de datos — inventario completo autogenerado\n\n"
    out += f"**Fuente:** `prisma/schema.prisma` · **Commit:** `{git_rev()}` · **Generado:** {NOW_ISO}\n\n"
    out += f"**Totales:** {len(models)} modelos · {len(enums)} enums.\n\n"
    out += "Este documento lista la totalidad de entidades del esquema agrupadas por dominio funcional. "
    out += "Para el subconjunto representativo utilizado en el diagrama UML ver la Figura 2 del TFG (§5.2.3). "
    out += "Para el esquema crudo ver `prisma/schema.prisma`.\n\n"
    out += "## Modelos por dominio\n\n"
    out += "| Dominio | Nº modelos | Entidades |\n"
    out += "|---|---|---|\n"
    for domain, expected in DOMAIN_GROUPS:
        present = [m for m in models if m in expected]
        mapped.update(present)
        if present:
            out += f"| {domain} | {len(present)} | {', '.join(present)} |\n"

    unclassified = [m for m in models if m not in mapped]
    if unclassified:
        out += f"| **Otros (sin clasificar)** | {len(unclassified)} | {', '.join(unclassified)} |\n"
        out += "\n> ⚠️  Los modelos listados como 'Otros' no están asignados a ningún dominio funcional. "
        out += "Actualizar `DOMAIN_GROUPS` en `docs/fundamentos/scripts/generate_docs.py` para reclasificarlos.\n"

    out += f"\n## Enums ({len(enums)})\n\n"
    for e in sorted(enums):
        out += f"- `{e}`\n"

    out += "\n---\n\n"
    out += "*Este inventario se actualiza automáticamente. Para añadir semántica a cada entidad, editar `FUNDAMENTOS-PROYECTO.md` o crear documento específico por dominio.*\n"

    (OUT_DIR / "modelo-datos.md").write_text(out, encoding="utf-8")
    return len(models), len(enums), len(unclassified)


# =============================================================
# 2. ENDPOINTS
# =============================================================
def generate_endpoints():
    routes_dir = REPO_ROOT / "backend" / "src" / "routes"
    route_files = list(routes_dir.rglob("*.ts"))
    route_files = [f for f in route_files if "__tests__" not in str(f) and "registry" not in str(f)]

    # Contar endpoints por archivo
    pattern = re.compile(r"router\.(get|post|put|patch|delete)\s*\(")

    per_file = []
    total = 0
    for rf in route_files:
        try:
            text = rf.read_text(encoding="utf-8")
        except Exception:
            continue
        count = len(pattern.findall(text))
        if count > 0:
            per_file.append((rf.relative_to(REPO_ROOT), count))
            total += count

    per_file.sort(key=lambda x: -x[1])

    out = HEADER
    out += "# Catálogo de endpoints REST — autogenerado\n\n"
    out += f"**Fuente:** `backend/src/routes/**/*.ts` · **Commit:** `{git_rev()}` · **Generado:** {NOW_ISO}\n\n"
    out += f"**Totales:** {total} endpoints REST en {len(per_file)} archivos de ruta.\n\n"
    out += "Detalle de métodos HTTP, paths exactos y middlewares aplicados: consultar cada archivo en el repositorio.\n\n"
    out += "## Densidad por archivo\n\n"
    out += "| Archivo | Endpoints |\n"
    out += "|---|---|\n"
    top = per_file[:25]
    for path, count in top:
        out += f"| `{path}` | {count} |\n"
    if len(per_file) > 25:
        remaining = sum(c for _, c in per_file[25:])
        out += f"| *(otros {len(per_file)-25} archivos)* | {remaining} |\n"

    # Módulos consolidados
    modules_dir = routes_dir / "modules"
    if modules_dir.exists():
        modules = sorted(modules_dir.glob("*.ts"))
        out += f"\n## Módulos consolidados en `routes/modules/` ({len(modules)})\n\n"
        for m in modules:
            try:
                text = m.read_text(encoding="utf-8")
                count = len(pattern.findall(text))
                out += f"- `{m.name}` — {count} endpoints\n"
            except Exception:
                pass

    out += "\n---\n\n"
    out += "*El recuento es el número de declaraciones `router.(get|post|put|patch|delete)(...)` detectadas. "
    out += "No desglosa por middleware ni por path porque esa información requiere parseo AST, no textual.*\n"

    (OUT_DIR / "endpoints.md").write_text(out, encoding="utf-8")
    return total, len(per_file)


# =============================================================
# 3. DESPLIEGUE
# =============================================================
def generate_despliegue():
    compose_path = REPO_ROOT / "docker-compose.yml"
    try:
        compose = compose_path.read_text(encoding="utf-8")
    except Exception:
        compose = ""

    # Extraer servicios del compose (parseo heurístico sin yaml lib)
    services = []
    in_services = False
    current = None
    for line in compose.splitlines():
        if line.startswith("services:"):
            in_services = True
            continue
        # Cualquier otra sección top-level (volumes:, networks:, configs:, secrets:)
        # cierra la sección de servicios
        if in_services and re.match(r"^[a-z]+:\s*$", line):
            in_services = False
            continue
        if in_services:
            # Servicio top-level: 2 espacios de indentación + nombre + :
            m = re.match(r"^  (\w[\w-]*):$", line)
            if m:
                current = {"name": m.group(1), "image": None, "mem_limit": None,
                           "ports": [], "healthcheck": False}
                services.append(current)
            elif current:
                s = line.strip()
                if s.startswith("image:"):
                    current["image"] = s.split(":", 1)[1].strip()
                elif s.startswith("mem_limit:"):
                    current["mem_limit"] = s.split(":", 1)[1].strip()
                elif s.startswith("- ") and '"127.0.0.1' in s or (':' in s and '->' in s):
                    current["ports"].append(s.lstrip("- ").strip().strip('"'))
                elif s == "healthcheck:":
                    current["healthcheck"] = True

    out = HEADER
    out += "# Configuración de despliegue — autogenerado\n\n"
    out += f"**Fuente:** `docker-compose.yml` · **Commit:** `{git_rev()}` · **Generado:** {NOW_ISO}\n\n"
    out += f"**Servicios definidos:** {len(services)}\n\n"
    out += "## Servicios Docker\n\n"
    out += "| Servicio | Imagen | Memoria | Healthcheck |\n"
    out += "|---|---|---|---|\n"
    for s in services:
        img = s["image"] or "(build local)"
        mem = s["mem_limit"] or "—"
        hc = "sí" if s["healthcheck"] else "no"
        out += f"| `{s['name']}` | `{img}` | {mem} | {hc} |\n"

    out += "\n## Variables de entorno obligatorias\n\n"
    out += "El patrón `${VAR:?mensaje}` en `docker-compose.yml` impide el arranque si la variable falta.\n\n"
    out += "Detectadas en este snapshot:\n\n"
    mandatory = set(re.findall(r"\$\{([A-Z_]+):\?[^}]*\}", compose))
    for v in sorted(mandatory):
        out += f"- `{v}`\n"

    out += "\n## Volúmenes persistentes\n\n"
    volumes = re.findall(r"^volumes:\n([\s\S]*?)(?=^\S|\Z)", compose, re.MULTILINE)
    if volumes:
        vols = re.findall(r"^  (\w[\w-]*):", volumes[0], re.MULTILINE)
        for v in vols:
            out += f"- `{v}`\n"

    out += "\n---\n\n"
    out += "*Para el detalle de healthchecks, comandos de arranque y configuración interna, consultar `docker-compose.yml`.*\n"

    (OUT_DIR / "despliegue.md").write_text(out, encoding="utf-8")
    return len(services), len(mandatory)


# =============================================================
# README del directorio _generated
# =============================================================
def generate_readme_generated():
    out = f"""# Documentación autogenerada

> **No editar a mano.** Los archivos de esta carpeta se regeneran automáticamente desde el código. Ver sección "Cómo regenerar".

**Última regeneración (módulo `generate_docs.py`):** {NOW_ISO} (commit `{git_rev()}`)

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
"""
    (OUT_DIR / "README.md").write_text(out, encoding="utf-8")


# =============================================================
if __name__ == "__main__":
    print(f"Regenerando documentación en {OUT_DIR}\n")

    models_n, enums_n, unclassified_n = generate_modelo_datos()
    print(f"  modelo-datos.md: {models_n} modelos ({unclassified_n} sin clasificar), {enums_n} enums")

    endpoints_n, files_n = generate_endpoints()
    print(f"  endpoints.md: {endpoints_n} endpoints en {files_n} archivos")

    services_n, vars_n = generate_despliegue()
    print(f"  despliegue.md: {services_n} servicios, {vars_n} variables obligatorias")

    generate_readme_generated()
    print(f"  README.md del directorio _generated")

    print("\n✓ Documentación regenerada")
