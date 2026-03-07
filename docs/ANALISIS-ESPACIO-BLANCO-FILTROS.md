# Análisis: Espacio en blanco y línea separadora en barra de filtros

## Resumen del problema

1. **Espacio en blanco excesivo** entre la barra de filtros y el contenido (Vehículos, cards, mapa).
2. **Línea separadora** gris debajo de los controles de filtros.
3. El espacio persiste tras varios intentos de corrección.

---

## Cadena de layout (de arriba a abajo)

```
1. Navigation (fixed, top: 0, height: 60px)
2. Filter bar (fixed, top: 60, height: filterBarHeight)
   ├── MainLayout Box (filter-bar-section)
   │   ├── borderBottom: 1px solid rgba(0,0,0,0.08)  ← LÍNEA 1
   │   └── Inner Box > GlobalFiltersBar
   │       └── borderBottom: 1px solid rgba(0,0,0,0.08)  ← LÍNEA 2 (duplicada)
   └── ResizeObserver mide altura → filterBarHeight
3. main-content (marginTop: 60 + filterBarHeight)
   └── Outlet → FilteredPageWrapper → TabPanel → BlackSpotsTab
       └── p-4 (16px) + filtros + SelectedFiltersBar + mapa
```

---

## Causas identificadas

### 1. Doble línea separadora
- **MainLayout.tsx** línea 151: `borderBottom: '1px solid rgba(0,0,0,0.08)'`
- **GlobalFiltersBar.tsx** línea 354: `borderBottom: '1px solid rgba(0,0,0,0.08)'`
- Resultado: dos bordes superpuestos o consecutivos.

### 2. Fallback de altura demasiado alto
- `filterBarHeight` inicial: 70px.
- Altura real típica en desktop: ~45–55px (controles + padding).
- Si ResizeObserver tarda o falla, se usa 70px → ~15px de hueco extra.
- Si la medición incluye espacio flex no visible, puede inflarse más.

### 3. Posible expansión flex
- El Box interno con `flex: 1` podría estar creciendo en altura en ciertos layouts.
- El contenedor padre usa `flexDirection: 'column'` y `justifyContent: 'flex-start'`.

### 4. DobackSoft-v2.css
- `body { background-color: var(--color-background) }` (#f5f7fa).
- Si hay huecos, el gris de fondo se hace visible.

---

## Correcciones aplicadas

1. **Eliminar ambas líneas separadoras**: `borderBottom: 'none'` en MainLayout y GlobalFiltersBar.
2. **Reducir fallback**: 70px → 52px (altura típica de una fila de controles).
3. **Quitar BUFFER del ResizeObserver**: de 2px a 0 (evitar inflar la medición).
4. **Evitar expansión flex**: `flexShrink: 0` y `minHeight: 0` en contenedores internos de la barra.
5. **Reducir padding en BlackSpotsTab**: `p-4` → `px-4 pt-2 pb-4` (menos espacio superior).
