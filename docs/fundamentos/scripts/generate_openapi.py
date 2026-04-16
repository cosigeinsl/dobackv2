#!/usr/bin/env python3
"""
Genera un esqueleto OpenAPI 3.1.0 a partir de los archivos de ruta del backend.

Lee desde:
  - backend/src/routes/**/*.ts
  - backend/src/routes/index.ts (para descubrir el prefijo montado de cada archivo)

Genera:
  - docs/fundamentos/_generated/openapi.yaml
  - docs/fundamentos/_generated/openapi-README.md (explicación)

LIMITACIONES ASUMIDAS:
- No extrae tipos de parámetros/body (requiere AST completo). Sólo método + path + tag.
- Los paths detectados son tal como aparecen en los `router.METHOD('...')`. El prefijo real
  de cada ruta se infiere de `routes/index.ts` cuando es posible.
- La especificación resultante es un CONTRATO MÍNIMO útil para:
  • Dar visibilidad de la superficie HTTP del sistema
  • Servir de base para clientes externos (web, móvil, tests E2E)
  • Detectar endpoints huérfanos o duplicados

Sin dependencias externas (solo stdlib).
"""
import re
import subprocess
from collections import defaultdict
from datetime import datetime
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
ROUTES_DIR = REPO_ROOT / "backend" / "src" / "routes"
OUT_YAML = REPO_ROOT / "docs" / "fundamentos" / "_generated" / "openapi.yaml"
OUT_README = REPO_ROOT / "docs" / "fundamentos" / "_generated" / "openapi-README.md"

NOW_ISO = datetime.now().strftime("%Y-%m-%d %H:%M")

ROUTE_DECL_RE = re.compile(
    r"""router\.(get|post|put|patch|delete)\s*\(\s*['"]([^'"]+)['"]""",
    re.MULTILINE,
)

# Patrón para detectar el montaje en routes/index.ts
MOUNT_RE = re.compile(
    r"""router\.use\s*\(\s*['"]([^'"]+)['"]\s*,[^)]*\)""",
    re.MULTILINE,
)


def git_rev():
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"], cwd=REPO_ROOT
        ).decode().strip()
    except Exception:
        return "unknown"


def discover_mount_prefixes() -> dict:
    """Lee routes/index.ts para inferir qué prefijo se monta cada archivo de ruta.
    Devuelve { import_basename: prefix } — ej { 'vehiclesRoutes': '/vehicles' }
    """
    index_file = ROUTES_DIR / "index.ts"
    if not index_file.exists():
        return {}
    text = index_file.read_text(encoding="utf-8", errors="replace")
    # Patrón: import X from './Y'; ... router.use('/prefix', ...X);
    import_re = re.compile(
        r"""import\s+(\w+)\s+from\s+['"]\./(?:modules/)?([\w\-.]+)['"]""",
        re.MULTILINE,
    )
    imports = {m.group(1): m.group(2) for m in import_re.finditer(text)}

    # Ahora buscar router.use('/prefix', ..., IMPORT_NAME)
    mount_re = re.compile(
        r"""router\.use\s*\(\s*['"]([^'"]+)['"][^;]*?(\w+Routes?|auth|\w+Router)\b""",
        re.DOTALL,
    )
    prefixes = {}
    for m in mount_re.finditer(text):
        prefix, name = m.group(1), m.group(2)
        if name in imports:
            prefixes[imports[name]] = prefix
    return prefixes


def tag_for_file(path: Path) -> str:
    """Asigna un tag OpenAPI basado en el nombre del archivo."""
    name = path.stem
    name = re.sub(r"[.-]routes?$", "", name, flags=re.IGNORECASE)
    name = re.sub(r"Routes?$", "", name)
    return name.strip("-_") or "general"


def scan_routes():
    """Recorre routes/ y devuelve lista de endpoints con su tag y mount."""
    prefixes = discover_mount_prefixes()
    ts_files = [
        p for p in ROUTES_DIR.rglob("*.ts")
        if "__tests__" not in str(p) and not p.name.endswith(".test.ts")
        and p.name != "index.ts"
    ]

    endpoints = []
    for f in ts_files:
        try:
            text = f.read_text(encoding="utf-8", errors="replace")
        except Exception:
            continue
        matches = ROUTE_DECL_RE.findall(text)
        if not matches:
            continue
        stem = f.stem
        rel_to_routes = f.relative_to(ROUTES_DIR)
        mount_key = str(rel_to_routes).replace(".ts", "")
        if mount_key.startswith("modules/"):
            mount_key = mount_key[len("modules/"):]
        prefix = prefixes.get(mount_key, "")
        tag = tag_for_file(f)
        for method, path in matches:
            # Path final: prefijo + path, con /api añadido al principio
            full_path = "/api" + prefix + path if prefix else "/api" + path
            # Normalizar dobles barras
            full_path = re.sub(r"/+", "/", full_path)
            # Convertir :param a {param} (notación OpenAPI)
            full_path = re.sub(r":(\w+)", r"{\1}", full_path)
            endpoints.append({
                "method": method.upper(),
                "path": full_path,
                "tag": tag,
                "source_file": str(rel_to_routes),
                "mounted": bool(prefix),
            })
    return endpoints


def build_openapi_yaml(endpoints):
    """Construye YAML OpenAPI 3.1.0 básico."""
    # Agrupar por path para que cada path tenga un objeto con sus métodos
    by_path = defaultdict(dict)
    all_tags = set()

    for ep in endpoints:
        method = ep["method"].lower()
        path = ep["path"]
        tag = ep["tag"]
        all_tags.add(tag)

        # Si hay parámetros {x} en el path, declararlos
        params = re.findall(r"\{(\w+)\}", path)
        param_entries = []
        for p in params:
            param_entries.append({
                "name": p,
                "in": "path",
                "required": True,
                "schema": {"type": "string"},
            })

        op = {
            "tags": [tag],
            "summary": f"{ep['method']} {path}",
            "description": f"Defined in `{ep['source_file']}`",
            "responses": {
                "200": {"description": "Successful response"},
                "401": {"description": "Unauthorized"},
                "403": {"description": "Forbidden"},
            },
        }
        if param_entries:
            op["parameters"] = param_entries

        # Evitar colisiones (mismo path+method en varios archivos)
        if method in by_path[path]:
            # Añadir al description que hay conflicto
            existing = by_path[path][method]
            existing["description"] += f" | ALSO defined in `{ep['source_file']}`"
        else:
            by_path[path][method] = op

    # Construir YAML manualmente (sin pyyaml, evitamos dep externa)
    lines = [
        "openapi: 3.1.0",
        "info:",
        "  title: DobackSoft StabilSafe API",
        "  version: 3.0.0",
        f"  description: |",
        f"    Contrato OpenAPI extraído automáticamente de `backend/src/routes/**`.",
        f"    AUTOGENERADO el {NOW_ISO} (commit {git_rev()}).",
        f"    Este spec cubre método + path. No incluye tipos de request/response",
        f"    (pendiente de anotación explícita o integración tsoa).",
        "servers:",
        "  - url: http://localhost:9998",
        "    description: Desarrollo local",
        "  - url: https://api.dobacksoft.com",
        "    description: Producción (placeholder)",
        "tags:",
    ]
    for tag in sorted(all_tags):
        lines.append(f"  - name: {tag}")
    lines.append("paths:")

    for path in sorted(by_path.keys()):
        lines.append(f"  {path!r}:".replace("'", '"'))
        for method in ["get", "post", "put", "patch", "delete"]:
            if method not in by_path[path]:
                continue
            op = by_path[path][method]
            lines.append(f"    {method}:")
            tags_str = ", ".join(op["tags"])
            lines.append(f"      tags: [{tags_str}]")
            lines.append(f"      summary: {yaml_escape(op['summary'])}")
            lines.append(f"      description: {yaml_escape(op['description'])}")
            if "parameters" in op:
                lines.append("      parameters:")
                for p in op["parameters"]:
                    lines.append(f"        - name: {p['name']}")
                    lines.append(f"          in: {p['in']}")
                    lines.append(f"          required: {str(p['required']).lower()}")
                    lines.append(f"          schema:")
                    lines.append(f"            type: {p['schema']['type']}")
            lines.append("      responses:")
            for code, resp in op["responses"].items():
                lines.append(f"        \"{code}\":")
                lines.append(f"          description: {yaml_escape(resp['description'])}")

    lines.append("components:")
    lines.append("  securitySchemes:")
    lines.append("    BearerAuth:")
    lines.append("      type: http")
    lines.append("      scheme: bearer")
    lines.append("      bearerFormat: JWT")
    lines.append("    CookieAuth:")
    lines.append("      type: apiKey")
    lines.append("      in: cookie")
    lines.append("      name: access_token")

    return "\n".join(lines) + "\n"


def yaml_escape(s: str) -> str:
    """Escapar caracteres problemáticos en strings YAML inline."""
    # Si contiene : o empieza con - / caracteres especiales, envolver en comillas
    if re.search(r"[:\[\]{}#,&*!|>'\"%@`]", s) or s.startswith("-") or s.startswith("?"):
        return '"' + s.replace('"', '\\"') + '"'
    return s


def build_readme(endpoints):
    total = len(endpoints)
    by_tag = defaultdict(int)
    by_method = defaultdict(int)
    for ep in endpoints:
        by_tag[ep["tag"]] += 1
        by_method[ep["method"]] += 1

    tags_sorted = sorted(by_tag.items(), key=lambda x: -x[1])

    out = f"""<!-- AUTOGENERADO — no editar a mano. Regenerar con:
     python3 docs/fundamentos/scripts/generate_openapi.py
     Última regeneración: {NOW_ISO} -->

# OpenAPI spec autogenerado — README

**Fuente:** `backend/src/routes/**/*.ts` · **Commit:** `{git_rev()}` · **Generado:** {NOW_ISO}

**Endpoints detectados:** {total}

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
"""
    for method, count in sorted(by_method.items(), key=lambda x: -x[1]):
        out += f"| `{method}` | {count} |\n"

    out += f"\n**Total:** {total}\n\n"
    out += "## Distribución por tag (dominio)\n\n"
    out += "| Tag | Nº endpoints |\n"
    out += "|---|---|\n"
    for tag, count in tags_sorted[:30]:
        out += f"| `{tag}` | {count} |\n"

    if len(tags_sorted) > 30:
        remaining = sum(c for _, c in tags_sorted[30:])
        out += f"| *(otros {len(tags_sorted)-30} tags)* | {remaining} |\n"

    out += "\n## Próximos pasos sugeridos\n\n"
    out += "1. Validar el YAML con un linter OpenAPI (`spectral lint openapi.yaml` o similar)\n"
    out += "2. Importar en un visualizador (Swagger UI, Redoc) para navegar la API\n"
    out += "3. Integrar `tsoa` o anotaciones en controllers para generar spec completo con tipos\n"
    out += "4. Añadir este archivo a la CI para detectar si cambian las rutas sin actualizar la doc\n"

    return out


def main():
    endpoints = scan_routes()
    yaml_content = build_openapi_yaml(endpoints)
    readme_content = build_readme(endpoints)

    OUT_YAML.parent.mkdir(parents=True, exist_ok=True)
    OUT_YAML.write_text(yaml_content, encoding="utf-8")
    OUT_README.write_text(readme_content, encoding="utf-8")

    print(f"✓ Generado: {OUT_YAML.relative_to(REPO_ROOT)}")
    print(f"✓ Generado: {OUT_README.relative_to(REPO_ROOT)}")
    print(f"  - {len(endpoints)} endpoints extraídos")


if __name__ == "__main__":
    main()
