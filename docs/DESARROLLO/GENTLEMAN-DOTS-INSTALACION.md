# Gentleman.Dots en el entorno DobackSoft

[Gentleman.Dots](https://github.com/Gentleman-Programming/Gentleman.Dots) instala/configura el stack de **Gentleman Programming** (Neovim, shell, dots). Tras ejecutar el instalador, la **TUI/CLI de Gentleman** queda disponible en tu máquina para que “responda” en terminal (no forma parte del runtime de DobackSoft: es herramienta **opcional** de desarrollo).

**Recomendación:** no descargues `gentleman.dots` en la **raíz del repo** ni lo commitees; usa el script del repo o una carpeta temporal/`~/Downloads`.

---

## Opción A — Script del repo (macOS / Linux)

Desde la raíz de `dobackv2`:

```bash
chmod +x scripts/setup/install-gentleman-dots.sh
./scripts/setup/install-gentleman-dots.sh
```

El script detecta SO y arquitectura, descarga el binario en un directorio temporal y ejecuta `./gentleman.dots`.

---

## Opción B — Descarga manual por plataforma

### macOS Apple Silicon

```bash
curl -fsSL https://github.com/Gentleman-Programming/Gentleman.Dots/releases/latest/download/gentleman-installer-darwin-arm64 -o gentleman.dots
chmod +x gentleman.dots
./gentleman.dots
```

### macOS Intel

```bash
curl -fsSL https://github.com/Gentleman-Programming/Gentleman.Dots/releases/latest/download/gentleman-installer-darwin-amd64 -o gentleman.dots
chmod +x gentleman.dots
./gentleman.dots
```

### Linux x86_64

```bash
curl -fsSL https://github.com/Gentleman-Programming/Gentleman.Dots/releases/latest/download/gentleman-installer-linux-amd64 -o gentleman.dots
chmod +x gentleman.dots
./gentleman.dots
```

### Linux ARM64 (Raspberry Pi, etc.)

```bash
curl -fsSL https://github.com/Gentleman-Programming/Gentleman.Dots/releases/latest/download/gentleman-installer-linux-arm64 -o gentleman.dots
chmod +x gentleman.dots
./gentleman.dots
```

---

## Después de instalar

Sigue el asistente interactivo del instalador. Para el día a día de **DobackSoft**, el inicio del stack sigue siendo `iniciar.ps1` (Windows) o `./iniciar.sh` (macOS/Linux); Gentleman.Dots no sustituye ese flujo.

---

## Windows

Este repo no incluye instalador Windows para Gentleman.Dots; revisa releases y documentación del proyecto upstream si añaden binario para Windows.

---

## Cursor / agentes (Gentleman + DobackSoft)

- **Siempre activo:** **`.cursor/rules/gentleman-dobacksoft.mdc`** (`alwaysApply: true`) — tono Gentleman + prioridad de reglas DobackSoft en cada conversación.
- **Skill ampliada:** **`.cursor/skills/gentleman-dobacksoft/SKILL.md`** (instalación, globs al abrir guía/script).

DobackSoft (API, tenant, puertos, `iniciar`) manda sobre la configuración local de dots.
