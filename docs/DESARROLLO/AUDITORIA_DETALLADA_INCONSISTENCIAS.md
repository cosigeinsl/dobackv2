# 🔍 Auditoría Detallada de Inconsistencias Visuales

## 📊 Análisis Elemento por Elemento

### 1. **FILTROS (GlobalFiltersBar)**

#### Puntos Negros
- ❌ **NO USA GlobalFiltersBar directamente visible**
- Usa `useGlobalFilters()` hook internamente
- Filtros probablemente en otro lugar

#### Velocidad  
- ✅ **Contenedor de filtros propio:**
  - Contenedor: `bg-white rounded-xl shadow-sm border border-slate-200 p-4`
  - Título: `text-lg font-semibold`
  - Icono: `h-5 w-5`
  - Padding contenedor: `p-4`

#### Sesiones
- ✅ **Usa GlobalFiltersBar con:**
  - Contenedor: `bg-white rounded-xl shadow-sm border border-slate-200 p-4`
  - `position="relative"` → minWidth: `120px`, height: `32px`, fontSize: `0.7rem`, gap: `8px`
  - Padding contenedor: `p-4`

#### KPIs
- ❌ **NO USA GlobalFiltersBar visible**
- Usa `useGlobalFilters()` hook internamente

**INCONSISTENCIA CRÍTICA:**
- Velocidad tiene contenedor de filtros propio con título grande (`text-lg`)
- Sesiones usa GlobalFiltersBar con `position="relative"` (más pequeño)
- Puntos Negros y KPIs no muestran filtros visibles

---

### 2. **CARDS DE ESTADÍSTICAS**

#### Puntos Negros (CORREGIDO)
- ✅ Padding: `p-4`
- ✅ Border radius: `rounded-xl`
- ✅ Título: `text-sm font-medium`
- ✅ Valor: `text-2xl font-bold`
- ✅ Gap: `gap-4`

#### Velocidad
- ✅ Padding: `p-4`
- ✅ Border radius: `rounded-xl`
- ✅ Título: `text-sm font-medium`
- ✅ Valor: `text-2xl font-bold`
- ✅ Gap: `gap-4`

**ESTADO:** ✅ Unificado

---

### 3. **CONTENEDORES DE MAPAS**

#### Puntos Negros (CORREGIDO)
- ✅ Padding: `p-4`
- ✅ Border radius: `rounded-xl`
- ✅ Gap: `gap-4`
- Título: `text-base font-semibold`
- Icono: `h-5 w-5`

#### Sesiones (CORREGIDO)
- ✅ Padding: `p-4`
- ✅ Border radius: `rounded-xl`
- ✅ Gap: `gap-4`
- Título: `text-base font-semibold`
- Icono: `h-5 w-5`

**ESTADO:** ✅ Unificado

---

### 4. **MENSAJES DE ERROR/SIN DATOS**

#### Puntos Negros
- Contenedor: `bg-blue-50 border border-blue-200 rounded-lg p-2`
- Icono: `h-4 w-4`
- Texto: `text-xs`
- Padding: `p-2` (muy pequeño)

#### Velocidad
- Contenedor: `bg-red-50 border border-red-200 rounded-lg p-6`
- Icono: `h-6 w-6`
- Título: `text-lg font-semibold`
- Texto: `text-sm`
- Padding: `p-6` (muy grande)

#### KPIs
- Contenedor: `bg-blue-50 border border-blue-200 rounded-lg p-2`
- Icono: `h-4 w-4`
- Texto: `text-xs`
- Padding: `p-2` (muy pequeño)

**INCONSISTENCIA:**
- Padding: `p-2` (Puntos Negros, KPIs) vs `p-6` (Velocidad)
- Tamaño icono: `h-4 w-4` vs `h-6 w-6`
- Tamaño texto: `text-xs` vs `text-sm`/`text-lg`

---

### 5. **BOTONES**

#### Velocidad (botón reintentar)
- Clase: `px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium`

#### Puntos Negros (botones de filtros)
- Revisar estilos de botones internos

**NECESITA REVISIÓN:** Comparar todos los botones

---

### 6. **TÍTULOS DE SECCIONES**

#### Puntos Negros
- ✅ `text-base font-semibold` (CORREGIDO)
- ✅ Icono: `h-5 w-5` (CORREGIDO)

#### Velocidad (Filtros)
- `text-lg font-semibold` (más grande)
- Icono: `h-5 w-5`

#### Sesiones
- ✅ `text-base font-semibold` (CORREGIDO)
- ✅ Icono: `h-5 w-5` (CORREGIDO)

**INCONSISTENCIA:**
- Velocidad usa `text-lg` para título de filtros vs `text-base` en otros

---

### 7. **ESPACIADO ENTRE SECCIONES**

#### Puntos Negros
- Contenedor principal: Revisar `space-y-*`

#### Velocidad
- Contenedor principal: `space-y-6`

#### Sesiones
- Contenedor principal: `space-y-6`

**INCONSISTENCIA:**
- Puntos Negros puede tener diferente espaciado

---

### 8. **PADDING DE CONTENEDORES PRINCIPALES**

#### Puntos Negros
- Revisar padding del contenedor principal

#### Velocidad
- Contenedor: `p-6`

#### Sesiones
- Contenedor: `p-6`

**NECESITA REVISIÓN:** Verificar padding de contenedores principales

---

## 🎯 PRIORIDADES DE CORRECCIÓN

### 🔴 CRÍTICO
1. **Filtros:** Unificar tamaño y estilo (Velocidad vs Sesiones)
2. **Mensajes de error:** Unificar padding y tamaños (p-2 vs p-6)

### 🟡 IMPORTANTE
3. **Títulos de secciones:** Unificar `text-lg` → `text-base` en Velocidad
4. **Espaciado entre secciones:** Verificar `space-y-*`
5. **Padding contenedores principales:** Verificar `p-6` vs otros

### 🟢 MENOR
6. **Botones:** Revisar estilos consistentes
7. **Iconos:** Verificar tamaños en todos los contextos


