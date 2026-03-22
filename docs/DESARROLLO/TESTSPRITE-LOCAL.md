# TestSprite (local) — StabilSafe / DobackSoft

Configuración mínima para usar [TestSprite](https://www.testsprite.com) contra el monorepo sin commitear credenciales.

## Requisitos

1. **Stack en marcha** antes de generar o ejecutar pruebas: desde la raíz del repo, **`./iniciar.sh`** (Mac/Linux) o **`iniciar.ps1`** (Windows). Puertos fijos: frontend **5174**, backend **9998**.
2. **API key de TestSprite** solo en **Cursor → Settings → MCP → servidor TestSprite** (variable que indique la documentación del conector). No pegar la clave en el chat ni en archivos versionados.

## Config del proyecto en el repo

| Archivo | En git | Uso |
|--------|--------|-----|
| `.testsprite/config.example.json` | Sí | Plantilla con placeholders. |
| `.testsprite/config.json` | **No** (`.gitignore`) | Copia local con usuarios/contraseñas de **solo entorno dev**. |

```bash
cp .testsprite/config.example.json .testsprite/config.json
# Editar .testsprite/config.json con cuentas de prueba reales de tu BD local
```

El JSON suele incluir `projectType` (`frontend` o `backend`), `localPort` (**5174** para UI, **9998** para API), `testScope` (`codebase` / diff), `needLogin` y bloques `credentials` / `users` si la herramienta lo consume.

## Artefactos generados

- **`testsprite_tests/tmp/`** está en `.gitignore` (reportes, resúmenes, resultados efímeros).
- Tests u otros ficheros bajo `testsprite_tests/` que sí quieras versionar (p. ej. casos revisados a mano) deben vivir **fuera** de `tmp/`.

## Comprobaciones rápidas

- `curl -s -o /dev/null -w "%{http_code}" http://localhost:5174/` → esperable **200** cuando Vite sirve la SPA.
- `curl -s -o /dev/null -w "%{http_code}" http://localhost:9998/health` → **200** o **503** según salud del backend/BD.

## Referencias internas

- Inicio del sistema: [INICIAR-SISTEMA-COMPLETO.md](../00-INICIO/INICIAR-SISTEMA-COMPLETO.md)
- Puertos y reglas de agentes: [AGENTS.md](../../AGENTS.md) (raíz)
