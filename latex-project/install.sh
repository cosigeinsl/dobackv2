#!/usr/bin/env bash
# ============================================================
# install.sh — Instala el proyecto LaTeX en el servidor Linux
# Ejecutar en el servidor: bash <(curl -sL URL) o bash install.sh
# ============================================================
set -euo pipefail

GREEN='\033[0;32m'; CYAN='\033[0;36m'; NC='\033[0m'
info() { echo -e "${CYAN}[INFO]${NC} $*"; }
ok()   { echo -e "${GREEN}[OK]${NC}   $*"; }

DEST="$HOME/latex-project"

info "Creando estructura en $DEST ..."
mkdir -p "$DEST"/{config,templates,content/sections,assets,dist}

# ============================================================
# config/colors.tex
# ============================================================
cat > "$DEST/config/colors.tex" << 'COLORS'
\definecolor{dbBlue}{HTML}{1E3A5F}
\definecolor{dbLightBlue}{HTML}{2B6CB0}
\definecolor{dbAccent}{HTML}{3182CE}
\definecolor{dbSky}{HTML}{EBF8FF}
\definecolor{dbGreen}{HTML}{276749}
\definecolor{dbLightGreen}{HTML}{C6F6D5}
\definecolor{dbYellow}{HTML}{744210}
\definecolor{dbLightYellow}{HTML}{FEFCBF}
\definecolor{dbRed}{HTML}{742A2A}
\definecolor{dbLightRed}{HTML}{FED7D7}
\definecolor{dbOrange}{HTML}{C05621}
\definecolor{dbDark}{HTML}{1A202C}
\definecolor{dbDarkGray}{HTML}{2D3748}
\definecolor{dbGray}{HTML}{718096}
\definecolor{dbLightGray}{HTML}{E2E8F0}
\definecolor{dbVeryLight}{HTML}{F7FAFC}
\definecolor{dbWhite}{HTML}{FFFFFF}
\definecolor{kpiGood}{HTML}{38A169}
\definecolor{kpiWarn}{HTML}{D69E2E}
\definecolor{kpiCrit}{HTML}{E53E3E}
\definecolor{kpiNeutral}{HTML}{4A5568}
\definecolor{sevLow}{HTML}{68D391}
\definecolor{sevMed}{HTML}{F6AD55}
\definecolor{sevHigh}{HTML}{FC8181}
\definecolor{sevCrit}{HTML}{C53030}
COLORS
ok "config/colors.tex"

# ============================================================
# config/packages.tex
# ============================================================
cat > "$DEST/config/packages.tex" << 'PACKAGES'
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[spanish]{babel}
\usepackage{lmodern}
\usepackage{microtype}
\usepackage{geometry}
\usepackage{xcolor}
\input{config/colors.tex}
\usepackage{graphicx}
\usepackage{float}
\usepackage{subcaption}
\usepackage{tikz}
\usetikzlibrary{shapes.geometric,arrows.meta,positioning,calc}
\usepackage{booktabs}
\usepackage{tabularx}
\usepackage{longtable}
\usepackage{multirow}
\usepackage{array}
\usepackage{colortbl}
\usepackage{amsmath}
\usepackage{amssymb}
\usepackage{listings}
\lstset{
  basicstyle=\ttfamily\small,
  keywordstyle=\color{dbBlue}\bfseries,
  commentstyle=\color{dbGray}\itshape,
  stringstyle=\color{dbGreen},
  numbers=left, numberstyle=\tiny\color{dbGray},
  frame=single, rulecolor=\color{dbLightGray},
  breaklines=true, captionpos=b,
  showstringspaces=false, tabsize=2,
}
\usepackage[colorlinks=true,linkcolor=dbBlue,citecolor=dbGreen,urlcolor=dbAccent]{hyperref}
\usepackage[backend=biber,style=ieee]{biblatex}
\addbibresource{content/bibliography.bib}
\usepackage{fancyhdr}
\usepackage{lastpage}
\usepackage{enumitem}
\usepackage{tcolorbox}
\tcbuselibrary{skins,breakable,listings}
\usepackage{fontawesome5}
\usepackage{acronym}
\usepackage{makeidx}
\makeindex
\usepackage{lipsum}
\usepackage{datetime2}
\usepackage{calc}
PACKAGES
ok "config/packages.tex"

# ============================================================
# config/commands.tex
# ============================================================
cat > "$DEST/config/commands.tex" << 'COMMANDS'
\newcommand{\proyectoNombre}{DobackSoft}
\newcommand{\proyectoVersion}{StabilSafe V3}
\newcommand{\proyectoURL}{https://dobacksoft.com}

\newtcolorbox{infobox}[1][Información]{
  colback=dbSky,colframe=dbLightBlue,fonttitle=\bfseries\color{dbBlue},
  title=#1,breakable,arc=4pt,left=6pt,right=6pt}
\newtcolorbox{warnbox}[1][Advertencia]{
  colback=dbLightYellow,colframe=dbYellow,fonttitle=\bfseries\color{dbYellow},
  title=\faExclamationTriangle\ #1,breakable,arc=4pt,left=6pt,right=6pt}
\newtcolorbox{errorbox}[1][Error crítico]{
  colback=dbLightRed,colframe=dbRed,fonttitle=\bfseries\color{dbRed},
  title=\faTimes\ #1,breakable,arc=4pt,left=6pt,right=6pt}
\newtcolorbox{successbox}[1][OK]{
  colback=dbLightGreen,colframe=dbGreen,fonttitle=\bfseries\color{dbGreen},
  title=\faCheck\ #1,breakable,arc=4pt,left=6pt,right=6pt}
\newtcolorbox{codebox}[1][Código]{
  colback=dbVeryLight,colframe=dbLightGray,fonttitle=\bfseries\color{dbDarkGray},
  title=\faCode\ #1,breakable,arc=4pt,left=6pt,right=6pt}

\newcommand{\kpicell}[3]{%
  \begin{tcolorbox}[colback=#3!10,colframe=#3,boxrule=1pt,arc=6pt,
    width=0.22\linewidth,nobeforeafter,left=4pt,right=4pt,top=4pt,bottom=4pt,halign=center]
    \centering{\footnotesize\color{dbGray}#1}\\[2pt]{\large\bfseries\color{#3}#2}
  \end{tcolorbox}}

\newcommand{\sevbadge}[2]{\colorbox{#2}{\small\bfseries\color{white}\ #1\ }}
\newcommand{\version}[1]{\texttt{v#1}}
\newcommand{\moduloPanel}{\textbf{\faHome\ Panel de Control}}
\newcommand{\moduloEstabilidad}{\textbf{\faChartBar\ Estabilidad}}
\newcommand{\moduloTelemetria}{\textbf{\faBroadcastTower\ Telemetría}}
\newcommand{\moduloIA}{\textbf{\faRobot\ Inteligencia Artificial}}
\newcommand{\moduloGeo}{\textbf{\faMap\ Geofences}}
\newcommand{\moduloOps}{\textbf{\faWrench\ Operaciones}}
\newcommand{\moduloReportes}{\textbf{\faChartLine\ Reportes}}
\newcommand{\moduloAdmin}{\textbf{\faCog\ Administración}}
\newcommand{\imgplaceholder}[2][10cm]{%
  \begin{center}\begin{tikzpicture}
    \draw[dbLightGray,fill=dbVeryLight,rounded corners=4pt](0,0)rectangle(#1,4cm);
    \node[color=dbGray] at (#1/2,2cm) {\large\faImage\ #2};
  \end{tikzpicture}\end{center}}
COMMANDS
ok "config/commands.tex"

# ============================================================
# content/sections/introduccion.tex
# ============================================================
cat > "$DEST/content/sections/introduccion.tex" << 'INTRO'
DobackSoft StabilSafe V3 es una plataforma multi-tenant de análisis
de estabilidad y telemetría vehicular (CAN/GPS). Su objetivo principal
es proporcionar a las organizaciones de flotas herramientas avanzadas
para la monitorización continua, análisis de incidencias y toma de
decisiones basada en datos.

\begin{infobox}[Core vendible]
\begin{itemize}[leftmargin=*,topsep=2pt,itemsep=2pt]
  \item Flota de vehículos por organización (multi-tenant)
  \item Ingesta y procesamiento de archivos (sesiones/eventos CAN/GPS)
  \item KPIs operativos: estabilidad, telemetría, geofences
  \item Reportes programados y exportación PDF en 1 clic
\end{itemize}
\end{infobox}
INTRO
ok "content/sections/introduccion.tex"

# ============================================================
# content/sections/geofences.tex
# ============================================================
cat > "$DEST/content/sections/geofences.tex" << 'GEO'
Las geocercas permiten definir perímetros virtuales sobre el mapa
geográfico y asociar eventos automáticos a la entrada o salida de
vehículos en dichas zonas.

\subsection*{Tipos de geocercas}
\begin{itemize}[leftmargin=*]
  \item \textbf{Polígono:} área definida por coordenadas GPS (ray casting sobre PostGIS)
  \item \textbf{Círculo:} zona circular por centro y radio en metros
  \item \textbf{Ruta:} corredor lineal con ancho configurable
\end{itemize}

\begin{warnbox}[Violaciones detectadas]
Se detectaron \textbf{14 violaciones} en geocercas activas durante el período analizado.
\end{warnbox}
GEO
ok "content/sections/geofences.tex"

# ============================================================
# content/bibliography.bib
# ============================================================
cat > "$DEST/content/bibliography.bib" << 'BIB'
@article{can-bus-analysis,
  author  = {García, Juan and Martínez, Ana},
  title   = {Analysis of CAN Bus Data for Vehicle Stability Monitoring},
  journal = {IEEE Transactions on Vehicular Technology},
  year    = {2024}, volume = {73}, pages = {5201--5214},
}
@book{multitenant-architecture,
  author    = {Fowler, Martin},
  title     = {Patterns of Enterprise Application Architecture},
  publisher = {Addison-Wesley}, year = {2002},
}
@misc{prisma-orm,
  author = {{Prisma}},
  title  = {Prisma ORM for Node.js and TypeScript},
  year   = {2026}, url = {https://www.prisma.io},
}
BIB
ok "content/bibliography.bib"

# ============================================================
# templates/report.tex  (plantilla principal — informe)
# ============================================================
cat > "$DEST/templates/report.tex" << 'REPORT'
\documentclass[11pt,a4paper]{report}
\geometry{top=2.5cm,bottom=2.5cm,left=3cm,right=2.5cm}
\input{config/packages.tex}
\input{config/commands.tex}
\pagestyle{fancy}\fancyhf{}
\fancyhead[L]{\small\color{dbGray}\proyectoNombre\ — \proyectoVersion}
\fancyhead[R]{\small\color{dbGray}\nouppercase{\leftmark}}
\fancyfoot[C]{\small\color{dbGray}Pág.\ \thepage\ / \pageref{LastPage}}
\renewcommand{\headrulewidth}{0.4pt}
\hypersetup{pdftitle={Informe — DobackSoft StabilSafe V3}}

\begin{document}

%--- Portada ---
\begin{titlepage}
\pagecolor{dbBlue}\color{white}\vspace*{2cm}
\begin{center}
  {\fontsize{42}{50}\selectfont\bfseries DobackSoft}\\[4pt]
  {\Large StabilSafe V3}\\[2cm]
  {\color{dbLightGray}\rule{10cm}{1pt}}\\[1cm]
  {\Huge\bfseries Informe de Operaciones}\\[0.5cm]
  {\large Análisis mensual de flota — Marzo 2026}\\[2cm]
  {\color{dbLightGray}\rule{10cm}{1pt}}\\[1cm]
  \begin{tabular}{rl}
    \textbf{Organización:} & Bomberos de Madrid \\
    \textbf{Período:}      & 01/03/2026 — 31/03/2026 \\
    \textbf{Generado:}     & \today \\
    \textbf{Versión:}      & \version{3.2.1} \\
  \end{tabular}
\end{center}
\vfill
\begin{center}{\small\color{dbLightGray}\faGlobe\ \proyectoURL}\end{center}
\end{titlepage}
\nopagecolor\clearpage

\tableofcontents\clearpage

%--- Resumen ejecutivo ---
\chapter{Resumen Ejecutivo}

\begin{infobox}[Puntos clave del período]
\begin{itemize}[leftmargin=*,topsep=2pt,itemsep=2pt]
  \item \textbf{94,7\%} de disponibilidad de flota \sevbadge{OK}{sevLow}
  \item \textbf{3 eventos críticos} detectados (−28\% respecto al mes anterior)
  \item \textbf{487.320 km} totales analizados
  \item \textbf{12 vehículos} con mantenimiento preventivo pendiente
\end{itemize}
\end{infobox}

\vspace{0.4cm}
\noindent
\kpicell{Disponibilidad}{94,7\%}{kpiGood}~
\kpicell{Km totales}{487.320}{kpiNeutral}~
\kpicell{Críticos}{3}{kpiWarn}~
\kpicell{Activos}{98/100}{kpiGood}

\vspace{0.5cm}
\input{content/sections/introduccion.tex}

%--- Estabilidad ---
\chapter{Análisis de Estabilidad}

\section{Eventos por severidad}
\begin{table}[H]\centering
\caption{Distribución de eventos — Marzo 2026}
\begin{tabularx}{\textwidth}{Xrrrr}
\toprule
\textbf{Vehículo} & \textbf{Leves} & \textbf{Moderados} & \textbf{Graves} & \textbf{Críticos}\\
\midrule
DOBACK-001 & 45 & 12 & 3 & 0 \\
DOBACK-002 & 38 &  8 & 1 & 1 \\
DOBACK-003 & 67 & 21 & 8 & 2 \\
\midrule
\rowcolor{dbSky}\textbf{Total} & \textbf{150} & \textbf{41} & \textbf{12} & \textbf{3}\\
\bottomrule
\end{tabularx}
\end{table}

\begin{warnbox}[Atención]
El vehículo DOBACK-003 acumula el 62\% de los eventos graves.
Se recomienda revisión inmediata de suspensión.
\end{warnbox}

%--- Geocercas ---
\chapter{Geocercas y Operaciones}
\input{content/sections/geofences.tex}

\begin{errorbox}[Alertas sin resolver]
\begin{enumerate}[leftmargin=*,topsep=2pt,itemsep=2pt]
  \item DOBACK-003 — Exceso de velocidad reiterado en zona escolar
  \item DOBACK-007 — Salida de geocerca sin registro
\end{enumerate}
\end{errorbox}

%--- Conclusiones ---
\chapter{Conclusiones}

\begin{successbox}[Resultado del período]
Las alertas automáticas de geocercas redujeron las violaciones un 34\%
respecto al trimestre anterior.
\end{successbox}

\section{Próximos pasos}
\begin{enumerate}[leftmargin=*]
  \item Revisión técnica urgente de DOBACK-003
  \item Sesión formativa para conductores con más de 5 eventos graves/mes
  \item Actualización a \version{3.3.0} programada para abril 2026
\end{enumerate}

\printbibliography[heading=bibintoc]
\end{document}
REPORT
ok "templates/report.tex"

# ============================================================
# templates/article.tex
# ============================================================
cat > "$DEST/templates/article.tex" << 'ARTICLE'
\documentclass[11pt,a4paper,twocolumn]{article}
\geometry{top=2.5cm,bottom=2.5cm,left=2cm,right=2cm,columnsep=0.8cm}
\input{config/packages.tex}
\input{config/commands.tex}
\pagestyle{fancy}\fancyhf{}
\fancyhead[L]{\small\color{dbGray}\proyectoNombre}
\fancyhead[R]{\small\color{dbGray}\nouppercase{\leftmark}}
\fancyfoot[C]{\small\color{dbGray}Pág. \thepage/\pageref{LastPage}}
\renewcommand{\headrulewidth}{0.4pt}

\begin{document}
\twocolumn[{\begin{center}
  {\color{dbBlue}\rule{\linewidth}{2pt}}\\[6pt]
  {\LARGE\bfseries\color{dbDark}Análisis de Estabilidad Vehicular mediante Telemetría CAN/GPS}\\[4pt]
  {\large\color{dbGray}Plataforma \proyectoNombre\ — \proyectoVersion}\\[4pt]
  \textit{Equipo DobackSoft} \quad|\quad Madrid, España\\[6pt]
  {\color{dbBlue}\rule{\linewidth}{2pt}}\\[10pt]
  \begin{minipage}{\linewidth}\small
    \textbf{Resumen.} Este artículo presenta la arquitectura y metodología de análisis
    de estabilidad vehicular de DobackSoft StabilSafe V3. La plataforma multi-tenant
    ingiere datos CAN/GPS, calcula KPIs y genera reportes automáticos con exportación PDF.\\[4pt]
    \textbf{Palabras clave:} estabilidad vehicular, CAN bus, GPS, KPIs, multi-tenant.
  \end{minipage}\vspace{10pt}
\end{center}}]

\section{Introducción}
\input{content/sections/introduccion.tex}

\section{Arquitectura}
El backend (Node.js + TypeScript) expone una API REST en el puerto \texttt{9998}.
El frontend (React + Vite) corre en el puerto \texttt{5174}.

\section{KPIs Operativos}
\begin{table}[H]\centering\small
\caption{KPIs principales}
\begin{tabular}{lll}
\toprule\textbf{Categoría}&\textbf{KPI}&\textbf{Unidad}\\\midrule
Disponibilidad & Tiempo activo & \% \\
               & Km recorridos & km \\
Seguridad      & Eventos leves & n \\
               & Eventos críticos & n \\
Operaciones    & Tiempo rotativo & h \\
\bottomrule
\end{tabular}
\end{table}

\section{Metodología}
\begin{infobox}[Nota técnica]
El cálculo de estabilidad se realiza sobre segmentos GPS a 1 Hz con
suavizado de 5 puntos. Los umbrales son configurables por organización.
\end{infobox}

Clasificación de severidad:
\begin{itemize}[leftmargin=*,topsep=2pt,itemsep=1pt]
  \item \sevbadge{LEVE}{sevLow} $|a|<0.3\,g$
  \item \sevbadge{MODERADA}{sevMed} $0.3\leq|a|<0.6\,g$
  \item \sevbadge{GRAVE}{sevHigh} $0.6\leq|a|<0.9\,g$
  \item \sevbadge{CRÍTICA}{sevCrit} $|a|\geq0.9\,g$
\end{itemize}

\section{Resultados}
\begin{table}[H]\centering\small
\caption{Resumen Q4 2025}
\begin{tabular}{lr}\toprule
\textbf{Métrica}&\textbf{Valor}\\\midrule
Sesiones procesadas & 12.847 \\
Km analizados & 487.320 \\
Eventos totales & 3.421 \\
Disponibilidad media & 94,7\% \\
\bottomrule\end{tabular}
\end{table}

\section{Conclusiones}
DobackSoft StabilSafe V3 demuestra que el análisis continuo de telemetría
CAN/GPS reduce incidentes graves en flotas de emergencias.
\begin{successbox}[Trabajo futuro]
Integración de IA predictiva para anticipar fallos mecánicos.
\end{successbox}

\printbibliography[heading=bibintoc]
\end{document}
ARTICLE
ok "templates/article.tex"

# ============================================================
# templates/cv.tex
# ============================================================
cat > "$DEST/templates/cv.tex" << 'CV'
\documentclass[10pt,a4paper]{article}
\geometry{top=1.5cm,bottom=1.5cm,left=1.5cm,right=1.5cm}
\usepackage[utf8]{inputenc}\usepackage[T1]{fontenc}
\usepackage[spanish]{babel}\usepackage{lmodern}\usepackage{microtype}
\usepackage{xcolor}\usepackage{graphicx}\usepackage{fontawesome5}
\usepackage{tabularx}\usepackage{enumitem}\usepackage{hyperref}
\usepackage{tikz}\usepackage{tcolorbox}\tcbuselibrary{skins}
\usepackage{calc}\usepackage{geometry}
\input{config/colors.tex}
\pagestyle{empty}
\setlength{\parskip}{0pt}\setlength{\parindent}{0pt}
\newlength{\sideW}\setlength{\sideW}{0.32\textwidth}
\newlength{\mainW}\setlength{\mainW}{0.63\textwidth}
\newcommand{\cvsec}[1]{\vspace{8pt}{\bfseries\color{dbSky}\large #1}\\[-2pt]{\color{dbAccent}\rule{\sideW}{1pt}}\\[4pt]}
\newcommand{\mainsec}[1]{\vspace{10pt}{\bfseries\color{dbBlue}\large #1}\\[-2pt]{\color{dbLightBlue}\rule{\mainW}{1.5pt}}\\[6pt]}
\newcommand{\cventry}[4]{\noindent\begin{tabular}{@{}p{0.65\mainW}p{0.32\mainW}@{}}
  {\bfseries\color{dbDark}#1}&{\small\color{dbGray}\flushright#3}\\{\small\itshape\color{dbLightBlue}#2}&\\
  \end{tabular}\\[2pt]{\small #4}\\[5pt]}
\newcommand{\skillbar}[3]{\noindent{\small\color{dbSky}#1}\\[1pt]
  \begin{tikzpicture}\fill[dbGray!30](0,0)rectangle(\sideW,5pt);
  \fill[#3](0,0)rectangle(#2*\sideW/100,5pt);\end{tikzpicture}\\[4pt]}

\begin{document}
\noindent
\begin{tikzpicture}[remember picture,overlay]
  \fill[dbBlue](current page.north west)rectangle($(current page.south west)+(\sideW+1.5cm,0)$);
\end{tikzpicture}
\noindent
\begin{minipage}[t]{\sideW}\color{white}
\begin{center}
  \begin{tikzpicture}\clip(0,0)circle(1.6cm);
  \fill[dbLightBlue!40](-1.6,-1.6)rectangle(1.6,1.6);
  \node at(0,0){\LARGE\faUser};\end{tikzpicture}\\[6pt]
  {\Large\bfseries Nombre Apellidos}\\[3pt]
  {\small\color{dbSky}Ingeniero de Software Senior}\\[2pt]
  {\footnotesize\color{dbLightGray}DobackSoft Team}
\end{center}\vspace{6pt}
\cvsec{Contacto}{\small
  \faEnvelope\ nombre@dobacksoft.com\\[2pt]
  \faPhone\ +34 600 000 000\\[2pt]
  \faMapMarker\ Madrid, España\\[2pt]
  \faGithub\ github.com/usuario\\
}\vspace{4pt}
\cvsec{Tecnologías}
\skillbar{TypeScript / JavaScript}{92}{dbAccent}
\skillbar{Node.js / Express}{88}{dbAccent}
\skillbar{React + Vite}{85}{dbAccent}
\skillbar{PostgreSQL / Prisma}{82}{dbLightBlue}
\skillbar{Telemetría CAN/GPS}{90}{kpiGood}
\vspace{4pt}
\cvsec{Idiomas}
{\small\color{dbSky}\textbf{Español} \hfill Nativo\\[2pt]
\textbf{Inglés} \hfill C1\\[2pt]
\textbf{Francés} \hfill B2\\}
\end{minipage}\hfill
\begin{minipage}[t]{\mainW}
\mainsec{Perfil Profesional}
{\small Ingeniero de software especializado en arquitecturas multi-tenant para
análisis de telemetría vehicular. Contribuidor principal de DobackSoft StabilSafe V3.}
\mainsec{Experiencia}
\cventry{Ingeniero Senior}{DobackSoft — Madrid}{2022 — Presente}{%
  Desarrollo de StabilSafe V3. Backend (API REST, KPIs, geocercas),
  frontend (React + Tailwind) y pipeline CI/CD.}
\cventry{Desarrollador Full-Stack}{TechFleet Solutions — Barcelona}{2020 — 2022}{%
  Telemetría GPS para flotas de transporte urbano.}
\cventry{Desarrollador Junior}{StartApp Labs — Madrid}{2018 — 2020}{%
  Aplicaciones web SaaS con Node.js y React.}
\mainsec{Formación}
\cventry{Máster en Ingeniería del Software}{UPM Madrid}{2017 — 2018}{%
  TFM: Arquitectura IoT para telemetría vehicular. Nota: 9,2/10.}
\cventry{Grado en Ingeniería Informática}{UAM Madrid}{2013 — 2017}{%
  Especialización en Sistemas Distribuidos.}
\mainsec{Certificaciones}
\begin{tabular}{@{}ll@{}}
  AWS Certified Developer — Associate & 2024 \\
  PostgreSQL Professional (2ndQuadrant) & 2023 \\
  Scrum Master Certified & 2021 \\
\end{tabular}
\end{minipage}
\end{document}
CV
ok "templates/cv.tex"

# ============================================================
# build.sh
# ============================================================
cat > "$DEST/build.sh" << 'BUILDSH'
#!/usr/bin/env bash
set -euo pipefail
RED='\033[0;31m';GREEN='\033[0;32m';YELLOW='\033[1;33m';CYAN='\033[0;36m';BLUE='\033[0;34m';NC='\033[0m'
info(){ echo -e "${CYAN}[INFO]${NC} $*"; }
ok(){   echo -e "${GREEN}[OK]${NC}   $*"; }
warn(){ echo -e "${YELLOW}[WARN]${NC} $*"; }
err(){  echo -e "${RED}[ERR]${NC}  $*"; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

TEMPLATE="report"; ENGINE="pdflatex"; CLEAN=false; ALL=false
TEMPLATES=(article report cv)

for arg in "$@"; do
  case "$arg" in
    --clean|-c) CLEAN=true ;;
    --all|-a)   ALL=true ;;
    --help|-h)
      echo "Uso: $0 [article|report|cv] [--all] [--clean]"; exit 0 ;;
    -*) err "Opción desconocida: $arg"; exit 1 ;;
    *)  TEMPLATE="$arg" ;;
  esac
done

check_latex(){
  if ! command -v "$ENGINE" &>/dev/null; then
    err "No se encontró pdflatex."
    info "  sudo apt install -y texlive-latex-extra texlive-fonts-recommended texlive-lang-spanish biber fonts-font-awesome"
    exit 1
  fi
  info "Motor: $("$ENGINE" --version 2>&1 | head -1)"
}

clean_project(){
  info "Limpiando auxiliares..."
  find . -name "*.aux" -o -name "*.log" -o -name "*.toc" -o -name "*.out" \
         -o -name "*.bbl" -o -name "*.bcf" -o -name "*.blg" -o -name "*.run.xml" \
         -o -name "*.nav" -o -name "*.snm" | xargs rm -f 2>/dev/null || true
  ok "Limpieza completada."
}

build_template(){
  local name="$1"
  local tex="templates/${name}.tex"
  local outdir="dist/${name}"
  local pdf="${outdir}/${name}.pdf"
  [[ -f "$tex" ]] || { err "No existe: $tex"; return 1; }
  mkdir -p "$outdir"
  info "Compilando: $name ..."
  "$ENGINE" -interaction=nonstopmode -output-directory="$outdir" "$tex" \
    > "${outdir}/${name}.log" 2>&1 || true
  if grep -q "backend=biber" "${outdir}/${name}.aux" 2>/dev/null; then
    biber --input-directory="$outdir" "$name" >> "${outdir}/${name}.log" 2>&1 || true
    "$ENGINE" -interaction=nonstopmode -output-directory="$outdir" "$tex" \
      >> "${outdir}/${name}.log" 2>&1 || true
  fi
  "$ENGINE" -interaction=nonstopmode -output-directory="$outdir" "$tex" \
    >> "${outdir}/${name}.log" 2>&1 || true
  if [[ -f "$pdf" ]]; then
    ok "Generado: $pdf ($(du -sh "$pdf" | cut -f1))"
  else
    err "Falló: $name — revisa dist/${name}/${name}.log"
    tail -20 "${outdir}/${name}.log" 2>/dev/null || true
    return 1
  fi
}

echo -e "\n${BLUE}=== DobackSoft LaTeX — Build ===${NC}\n"
check_latex; mkdir -p dist
$CLEAN && { clean_project; exit 0; }

if $ALL; then
  ok_n=0; fail_n=0
  for t in "${TEMPLATES[@]}"; do build_template "$t" && ((ok_n++)) || ((fail_n++)); done
  echo -e "\nResultado: ${ok_n} OK, ${fail_n} errores"
  find dist -name "*.pdf" | sort | while read -r f; do echo -e "  ${CYAN}$f${NC}"; done
  exit $([[ $fail_n -gt 0 ]] && echo 1 || echo 0)
fi

valid=false
for t in "${TEMPLATES[@]}"; do [[ "$TEMPLATE" == "$t" ]] && valid=true && break; done
$valid || { err "Plantilla desconocida: '$TEMPLATE'. Disponibles: ${TEMPLATES[*]}"; exit 1; }

build_template "$TEMPLATE" && {
  echo ""; ok "PDF listo en: dist/${TEMPLATE}/${TEMPLATE}.pdf"
}
BUILDSH
chmod +x "$DEST/build.sh"
ok "build.sh"

# ============================================================
echo ""
ok "======================================"
ok " Proyecto instalado en: $DEST"
ok "======================================"
echo ""
info "Para compilar:"
echo "  cd ~/latex-project"
echo "  ./build.sh report      # informe"
echo "  ./build.sh article     # artículo"
echo "  ./build.sh cv          # curriculum"
echo "  ./build.sh --all       # todo"
echo ""
