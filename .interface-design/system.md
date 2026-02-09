# DobackSoft / StabilSafe — Sistema de interfaz

Decisiones de diseño aplicadas al Panel de Control y criterios para mantener consistencia en futuras sesiones.

---

## Dirección y sensación

- **Producto:** Panel operativo (flota, sesiones, claves operacionales, incidencias de estabilidad). Uso en contexto de control y supervisión.
- **Objetivo:** Claridad y jerarquía visual sin ruido. Lectura rápida de KPIs y estados. Sensación profesional y contenida, no decorativa.
- **Identidad:** Azul operativo (`#1e3a8a`) en cabeceras de bloque; texto e iconos en blanco. El color comunica “área de mando”, no decoración.

---

## Estrategia de profundidad

- **Enfoque único:** Sombra única suave + borde muy ligero (sin mezclar bordes fuertes con sombras fuertes).
- **Sombras:** Una capa suave, p. ej. `0 1px 3px rgba(0,0,0,0.06)` en tarjetas; `0 1px 2px rgba(0,0,0,0.04)` en barras de contexto.
- **Bordes:** Ligeros pero visibles cuando hace falta estructura. Uso de `border-slate-100` en tarjetas y barras; bajo cabeceras azules `border-white/20`.
- **Superficies:** Nivel 0 = base del panel (`bg-slate-50`). Nivel 1 = tarjetas y paneles (`bg-white`). La diferencia entre niveles es sutil pero perceptible (squint test).

---

## Unidad base de espaciado

- **Base:** 4px. Todos los espaciados como múltiplos (8, 12, 16, 20, 24).
- **Padding de contenido en bloques:** 24px (`p-6`).
- **Gap entre elementos en bloques:** 16px (`gap-4`).
- **Padding del grid del panel:** 16px (`theme.spacing(2)` o equivalente) en los cuatro lados.

---

## Patrones de componentes (Panel de Control)

### Bloque de panel (columnas KPI)

- Contenedor: `rounded-lg overflow-hidden flex flex-col bg-white border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.06)]`.
- Cabecera: fondo `#1e3a8a`, padding `px-6 py-4`, título `text-sm font-semibold uppercase tracking-wide text-white`, iconos `h-5 w-5 text-white`, separación bajo cabecera `border-b border-white/20`.
- Cuerpo: `p-6`, `gap-4` entre elementos.

### Barra de contexto (vehículos / fechas)

- Mismo lenguaje de elevación: `bg-white border border-slate-100` + sombra suave. `rounded-lg`, padding compacto (`py-2 px-3`).

### Contenedor del dashboard

- Área de pestañas: fondo base `bg-slate-50` para que las tarjetas blancas lean como elevadas. Aplicado en el contenedor principal del dashboard y en el contenido del tab de KPIs.

### Tokens centralizados (PANEL_UI)

- Los valores anteriores se mantienen en un objeto `PANEL_UI` (o equivalente) en el archivo del Panel de Control para no duplicar hex y clases. Cualquier cambio de “feel” (sombra, borde, color de cabecera) se hace ahí.

---

## Qué evitar

- Bordes duros o muy visibles (`border-slate-200` en superficies elevadas; preferir `border-slate-100` o equivalente suave).
- Saltos bruscos de superficie (p. ej. blanco puro sobre blanco puro sin base intermedia).
- Mezclar estrategias de profundidad (varias sombras fuertes + bordes gruesos).
- Colores de acento múltiples sin rol claro; el azul de cabecera es el acento de identidad del panel.

---

## Páginas alineadas (contexto manager / formación)

Todas usan base **#f8fafc** (slate-50) y, donde aplica, tarjetas con borde suave + sombra única.

| Ruta | Componente | Aplicado |
|------|------------|----------|
| `/login` | `Login.tsx` | Fondo `#f8fafc` (estado carga + vista principal). |
| `/dashboard` | `UnifiedDashboard` → tab 0 `KPIsTab` | Base `bg-slate-50`, PANEL_UI (bloques, barra, cabeceras #1e3a8a). |
| `/dashboard/puntos-negros` | `BlackSpotsTab` | Base `bg-slate-50` + `p-6`, filtros y bloques (mapa, ranking) con borde slate-100 y sombra suave. |
| `/dashboard/velocidad` | `SpeedAnalysisTab` | Idem: base, barra filtros, estadísticas, mapa y ranking. |
| `/dashboard/sesiones` | `SessionsSimpleView` | Idem: base, “Sesiones del día”, mapa y ranking. |
| `/formacion/visor` | `VisorFormacionPage` → `SessionsAndRoutesView` | Contenedor `bg-slate-50 p-6`; bloque “Exportar Word” con estilo panel. |
| `/formacion/casos` | `CasosEstudioPage` | Base `bgcolor: '#f8fafc'`; Paper de filtros con borde `#f1f5f9` y sombra suave. |
| `/formacion/comparador` | `ComparisonPage` | Base `bgcolor: '#f8fafc'`. |
| `/formacion/subida-manual` | `SubidaManualPage` | Base `#f8fafc`; Card principal con borde suave y sombra única. |

**Resumen:** Misma base de superficie en todas; tarjetas/paneles con elevación sutil (borde + sombra) en dashboard y formación. Login solo comparte base para coherencia al entrar.

---

*Última actualización: patrones aplicados al Panel de Control y a todas las páginas visibles por manager/formación. Mantener base #f8fafc y tarjetas con borde/sombra suave en nuevas vistas.*
