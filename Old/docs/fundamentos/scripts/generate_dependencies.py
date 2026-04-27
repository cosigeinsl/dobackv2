#!/usr/bin/env python3
"""
Genera mapa de dependencias entre módulos del backend analizando imports TypeScript.

Lee desde:
  - backend/src/controllers/*.ts
  - backend/src/services/*.ts (recursivo)
  - backend/src/middleware/*.ts
  - backend/src/routes/**/*.ts

Genera:
  - docs/fundamentos/_generated/dependencias.md

Salidas:
  1. Grafo controllers → services
  2. Grafo services → services (intra-capa)
  3. Servicios más utilizados (top consumidos)
  4. Servicios más consumidores (top acoplados)
  5. Potenciales "god files" (controllers con >10 dependencias de servicio)
  6. Servicios huérfanos (no importados desde ningún sitio — posible código muerto)

Sin dependencias externas.
"""
import re
import subprocess
from collections import defaultdict
from datetime import datetime
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_SRC = REPO_ROOT / "backend" / "src"
OUT_FILE = REPO_ROOT / "docs" / "fundamentos" / "_generated" / "dependencias.md"

NOW_ISO = datetime.now().strftime("%Y-%m-%d %H:%M")

IMPORT_RE = re.compile(r"""import\s+(?:type\s+)?(?:\{[^}]*\}|\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]+)['"]""")

# Mapear una ruta a "categoría" para agrupar
def categorize(path: Path) -> str:
    s = str(path.relative_to(BACKEND_SRC))
    if s.startswith("controllers/"):
        return "controller"
    if s.startswith("services/"):
        return "service"
    if s.startswith("middleware/"):
        return "middleware"
    if s.startswith("routes/"):
        return "route"
    if s.startswith("repositories/"):
        return "repository"
    if s.startswith("utils/"):
        return "util"
    if s.startswith("validators/") or s.startswith("types/") or s.startswith("config/"):
        return "infra"
    return "other"

def scan_files():
    """Devuelve dict: path_file -> { 'category': str, 'imports': [path_absoluto_resuelto] }"""
    ts_files = [p for p in BACKEND_SRC.rglob("*.ts") if "__tests__" not in str(p) and not p.name.endswith(".test.ts") and not p.name.endswith(".spec.ts")]
    result = {}
    for f in ts_files:
        try:
            text = f.read_text(encoding="utf-8", errors="replace")
        except Exception:
            continue
        imports = IMPORT_RE.findall(text)
        # Resolver imports relativos al módulo origen
        resolved = []
        for imp in imports:
            if imp.startswith("."):
                # Ruta relativa — resolver frente al dir del archivo
                base = (f.parent / imp).resolve()
                # Probar varias extensiones
                for ext in (".ts", ".tsx", "/index.ts"):
                    candidate = Path(str(base) + ext)
                    if candidate.exists():
                        resolved.append(candidate)
                        break
        result[f] = {
            "category": categorize(f),
            "imports": resolved,
        }
    return result

def build_graphs(files_data):
    # Quién importa a quién (source -> set(targets))
    imports_out = defaultdict(set)
    imports_in = defaultdict(set)

    for src, data in files_data.items():
        for target in data["imports"]:
            imports_out[src].add(target)
            imports_in[target].add(src)

    return imports_out, imports_in

def git_rev():
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"], cwd=REPO_ROOT
        ).decode().strip()
    except Exception:
        return "(sin git)"

def rel(p: Path) -> str:
    try:
        return str(p.relative_to(REPO_ROOT))
    except Exception:
        return str(p)

def main():
    print("Escaneando backend/src/...")
    files = scan_files()
    imports_out, imports_in = build_graphs(files)

    controllers = {p: d for p, d in files.items() if d["category"] == "controller"}
    services = {p: d for p, d in files.items() if d["category"] == "service"}
    middleware = {p: d for p, d in files.items() if d["category"] == "middleware"}
    routes = {p: d for p, d in files.items() if d["category"] == "route"}

    # ============================================================
    # Análisis 1: god files (controllers con >10 deps de servicio)
    # ============================================================
    god_controllers = []
    for ctrl, _ in controllers.items():
        svc_deps = [t for t in imports_out[ctrl] if files.get(t, {}).get("category") == "service"]
        if len(svc_deps) >= 8:
            god_controllers.append((ctrl, len(svc_deps), svc_deps))
    god_controllers.sort(key=lambda x: -x[1])

    # ============================================================
    # Análisis 2: servicios más importados (hubs)
    # ============================================================
    service_import_count = []
    for svc in services:
        count = len(imports_in[svc])
        service_import_count.append((svc, count))
    service_import_count.sort(key=lambda x: -x[1])

    # ============================================================
    # Análisis 3: servicios huérfanos (no importados desde ningún sitio)
    # ============================================================
    orphan_services = []
    for svc in services:
        if len(imports_in[svc]) == 0:
            orphan_services.append(svc)

    # ============================================================
    # Análisis 4: servicios más consumidores (acoplados hacia fuera)
    # ============================================================
    service_consumers = []
    for svc in services:
        # Cuenta de servicios que importa
        svc_deps = [t for t in imports_out[svc] if files.get(t, {}).get("category") == "service"]
        service_consumers.append((svc, len(svc_deps)))
    service_consumers.sort(key=lambda x: -x[1])

    # ============================================================
    # Escritura del reporte
    # ============================================================
    out = f"""<!-- AUTOGENERADO — no editar a mano. Regenerar con:
     python3 docs/fundamentos/scripts/generate_dependencies.py
     Última regeneración: {NOW_ISO} -->

# Mapa de dependencias del backend — autogenerado

**Fuente:** `backend/src/**/*.ts` (excluyendo tests) · **Commit:** `{git_rev()}` · **Generado:** {NOW_ISO}

**Totales:** {len(controllers)} controllers · {len(services)} services · {len(middleware)} middleware · {len(routes)} routes.

Este documento se construye analizando los `import ... from './...'` del código TypeScript, resolviendo solo rutas relativas. No detecta imports de paquetes externos (`@prisma/client`, `express`...) ni dinámicos.

Se utiliza para:
- Detectar controllers con demasiadas dependencias (candidatos a fragmentación)
- Identificar servicios "hub" (muy utilizados → cambios tienen gran impacto)
- Identificar servicios huérfanos (posible código muerto)
- Guiar decisiones de refactor (blast radius)

---

## 1. Controllers con mayor número de dependencias de servicio (potenciales god files)

"""

    if god_controllers:
        out += "Umbral: ≥8 servicios distintos importados directamente.\n\n"
        out += "| Controller | Nº services importados | Ejemplo de dependencias |\n"
        out += "|---|---|---|\n"
        for ctrl, n, deps in god_controllers[:15]:
            ctrl_name = Path(ctrl).name
            sample = ", ".join(Path(d).stem for d in list(deps)[:4])
            if len(deps) > 4:
                sample += f", … ({len(deps)-4} más)"
            out += f"| `{ctrl_name}` | **{n}** | {sample} |\n"
    else:
        out += "*Ningún controller supera el umbral de 8 servicios importados directamente.*\n"

    out += "\n---\n\n## 2. Servicios más utilizados (hubs de acoplamiento)\n\n"
    out += "Servicios importados desde el mayor número de otros módulos. Un cambio en estos servicios tiene gran blast radius.\n\n"
    out += "| Servicio | Importado por |\n"
    out += "|---|---|\n"
    for svc, count in service_import_count[:20]:
        if count > 0:
            out += f"| `{Path(svc).stem}` | {count} módulos |\n"

    out += "\n---\n\n## 3. Servicios con mayor acoplamiento hacia fuera\n\n"
    out += "Servicios que importan el mayor número de otros servicios. Candidatos a fragmentación o a introducción de abstracciones (patrón Facade).\n\n"
    out += "| Servicio | Servicios que importa |\n"
    out += "|---|---|\n"
    for svc, count in service_consumers[:15]:
        if count >= 3:
            out += f"| `{Path(svc).stem}` | {count} |\n"

    out += "\n---\n\n## 4. Servicios huérfanos (no importados desde ningún otro módulo del backend)\n\n"
    if orphan_services:
        out += f"**{len(orphan_services)} servicios sin consumidores internos detectados.** Posibles causas:\n"
        out += "- Se utilizan mediante mecanismos no detectables por imports estáticos (ej. factory, registro dinámico)\n"
        out += "- Son código muerto candidato a eliminar\n"
        out += "- Se utilizan solo desde tests (que hemos excluido)\n"
        out += "- Son entry points invocados por scripts externos\n\n"
        out += "| Servicio huérfano |\n"
        out += "|---|\n"
        for svc in sorted(orphan_services):
            out += f"| `{Path(svc).stem}` |\n"
    else:
        out += "*No se detectan servicios huérfanos.*\n"

    out += "\n---\n\n## Interpretación\n\n"
    out += "- **Controllers god files** → revisar si sus responsabilidades pueden dividirse por sub-dominio\n"
    out += "- **Services hub** → añadir tests de regresión defensivos; cualquier cambio afecta muchos consumidores\n"
    out += "- **Services con alto acoplamiento saliente** → evaluar si pueden descomponerse en servicios más pequeños\n"
    out += "- **Services huérfanos** → inspeccionar manualmente antes de considerar eliminación (puede ser uso dinámico)\n\n"
    out += "---\n\n*Limitación: el análisis es estático y estructural. No detecta dependencias transitivas completas ni imports dinámicos ni referencias vía strings.*\n"

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(out, encoding="utf-8")
    print(f"✓ Generado: {OUT_FILE.relative_to(REPO_ROOT)}")
    print(f"  - {len(controllers)} controllers, {len(services)} services, {len(middleware)} middleware, {len(routes)} routes")
    print(f"  - {len(god_controllers)} god controllers (≥8 deps)")
    print(f"  - {len(orphan_services)} services huérfanos")


if __name__ == "__main__":
    main()
