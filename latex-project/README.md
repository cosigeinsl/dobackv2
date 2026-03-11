# DobackSoft LaTeX Project

Proyecto LaTeX completo con 6 plantillas profesionales para la documentación
de **DobackSoft StabilSafe V3** y uso genérico.

---

## Estructura

```
latex-project/
├── main.tex                  → Documento maestro (selector de plantilla)
├── build.ps1                 → Script de compilación (PowerShell)
├── config/
│   ├── packages.tex          → Paquetes LaTeX comunes
│   ├── colors.tex            → Paleta de colores DobackSoft
│   └── commands.tex          → Macros y comandos personalizados
├── templates/
│   ├── article.tex           → Artículo científico / técnico (2 columnas)
│   ├── report.tex            → Informe profesional con portada a color
│   ├── presentation.tex      → Presentación Beamer (16:9)
│   ├── thesis.tex            → Tesis / Memoria académica
│   ├── book.tex              → Libro / Manual técnico (doble página)
│   └── cv.tex                → Currículum Vitae (sidebar azul)
├── content/
│   ├── sections/
│   │   ├── introduccion.tex  → Sección de introducción (reutilizable)
│   │   └── geofences.tex     → Sección de geocercas (reutilizable)
│   └── bibliography.bib      → Referencias bibliográficas (BibLaTeX)
├── assets/
│   └── logo.pdf              → Logo DobackSoft (coloca aquí tu logo)
└── dist/                     → PDFs generados (creado al compilar)
    ├── article/
    ├── report/
    ├── presentation/
    ├── thesis/
    ├── book/
    └── cv/
```

---

## Requisitos

- **TeX Live** (recomendado) o **MiKTeX**
- **PowerShell** (Windows) para usar `build.ps1`
- Paquetes LaTeX necesarios (incluidos en TeX Live completo):
  `fontawesome5`, `tcolorbox`, `biblatex`, `biber`, `tikz`,
  `listings`, `booktabs`, `tabularx`, `lmodern`, `microtype`

### Instalar TeX Live (Windows)

```powershell
# Opción 1: TeX Live completo
# https://tug.org/texlive/acquire-netinstall.html

# Opción 2: MiKTeX (más ligero, descarga paquetes al vuelo)
# https://miktex.org/download
```

---

## Uso

### Compilar una plantilla

```powershell
# Desde la carpeta latex-project/
.\build.ps1                          # Informe (por defecto)
.\build.ps1 -Template article        # Artículo
.\build.ps1 -Template presentation   # Presentación Beamer
.\build.ps1 -Template thesis         # Tesis
.\build.ps1 -Template book           # Libro/Manual
.\build.ps1 -Template cv             # Currículum Vitae
```

### Compilar todas las plantillas

```powershell
.\build.ps1 -All
```

### Limpiar archivos auxiliares

```powershell
.\build.ps1 -Clean
```

### Compilar directamente con pdflatex

```powershell
# Desde la carpeta latex-project/
pdflatex templates/report.tex
biber report
pdflatex templates/report.tex
pdflatex templates/report.tex
```

---

## Plantillas

| Plantilla | Clase | Descripción |
|-----------|-------|-------------|
| `article` | `article` (2 col) | Artículo científico/técnico con resumen, KPIs, tablas de resultados |
| `report`  | `report`          | Informe mensual con portada corporativa a color, KPI cards, apéndices |
| `presentation` | `beamer` (16:9) | Presentación con tema Madrid personalizado en azul DobackSoft |
| `thesis`  | `book`            | Tesis/memoria con portada, declaración, abstract, 5 partes |
| `book`    | `book` (twoside)  | Manual de usuario con portada oscura, referencia API, glosario |
| `cv`      | `article`         | CV moderno con sidebar azul, barras de habilidades, experiencia |

---

## Personalización

### Colores (`config/colors.tex`)

Los colores siguen la paleta corporativa de DobackSoft:

| Variable | Hex | Uso |
|----------|-----|-----|
| `dbBlue` | `#1E3A5F` | Azul principal (portadas, títulos) |
| `dbAccent` | `#3182CE` | Acento (enlaces, highlights) |
| `kpiGood` | `#38A169` | KPI en rango bueno |
| `kpiWarn` | `#D69E2E` | KPI en aviso |
| `kpiCrit` | `#E53E3E` | KPI crítico |
| `sevLow` | `#68D391` | Evento leve |
| `sevCrit` | `#C53030` | Evento crítico |

### Macros útiles (`config/commands.tex`)

```latex
\infobox[Título]{Contenido}       % Caja informativa azul
\warnbox[Título]{Contenido}       % Caja de advertencia amarilla
\errorbox[Título]{Contenido}      % Caja de error roja
\successbox[Título]{Contenido}    % Caja de éxito verde
\codebox[Título]{Contenido}       % Caja de código

\kpicell{Etiqueta}{Valor}{color}  % Card de KPI compacta
\sevbadge{TEXTO}{color}           % Badge de severidad
\imgplaceholder[ancho]{Título}    % Placeholder de imagen

\moduloPanel                      % Referencia al módulo Panel
\moduloEstabilidad                % Referencia al módulo Estabilidad
% ... (todos los módulos del menú V3)
```

### Logo

Coloca tu logo en `assets/logo.pdf` (o `.png` / `.jpg`).
El informe y el libro lo usan en la cabecera.

---

## Proyectos relacionados

- **DobackSoft StabilSafe V3** — Backend: `backend/`
- **Frontend** — `frontend/`
- **Documentación del proyecto** — `docs/`
- **Script de inicio** — `iniciar.ps1` (raíz del proyecto)

---

*Generado por el equipo DobackSoft — Marzo 2026*
