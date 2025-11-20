# 🎯 Plan de Acción - Unificación Visual Completa

## 📋 Elementos Adicionales a Unificar

### 1. **RANKING/LISTAS DE ITEMS** 🔴 CRÍTICO

#### Puntos Negros
- Contenedor item: `rounded-lg`, `p-4`
- Badges severidad: `px-2 py-0.5 rounded text-xs`
- Número ranking: `text-2xl font-bold`

#### Velocidad
- Contenedor item: `rounded-lg`, `p-4`
- Badges severidad: `px-2 py-0.5 rounded text-xs`
- Número ranking: `text-2xl font-bold`

#### Sesiones
- Contenedor item: Material-UI `sx` con `borderRadius: '8px'`, `p: 2`
- Badges severidad: `padding: '2px 6px'`, `fontSize: '0.65rem'`, `borderRadius: '4px'`
- Número ranking: `fontSize: '1.5rem'`

**INCONSISTENCIA:**
- Badges: Tailwind `px-2 py-0.5 text-xs rounded` vs Material-UI `padding: '2px 6px' fontSize: '0.65rem' borderRadius: '4px'`
- Padding items: `p-4` vs `p: 2` (16px vs 8px)
- Border radius: `rounded-lg` (8px) vs `borderRadius: '8px'` (consistente pero diferente sintaxis)

**ACCIÓN:** Unificar badges a `px-2 py-0.5 rounded-lg text-xs` (equivalente a Tailwind estándar)

---

### 2. **MODALES** 🟡 IMPORTANTE

#### Puntos Negros
- Contenedor: `rounded-xl`, `shadow-2xl`, `max-w-4xl`
- Header: `p-6`, título `text-xl font-bold`
- Body: `p-6`
- Botón cerrar: `text-2xl font-bold`

#### Velocidad
- Contenedor: `rounded-xl`, `shadow-2xl`, `max-w-4xl`
- Header: `p-6`, título `text-xl font-bold`
- Body: `p-6`
- Botón cerrar: `text-2xl font-bold`

**ESTADO:** ✅ Consistente entre Puntos Negros y Velocidad

---

### 3. **BADGES/CHIPS DE SEVERIDAD** 🔴 CRÍTICO

#### Puntos Negros/Velocidad (Tailwind)
- `px-2 py-0.5 bg-red-100 text-red-700 rounded text-xs`
- `px-2 py-0.5 bg-orange-100 text-orange-700 rounded text-xs`
- `px-2 py-0.5 bg-yellow-100 text-yellow-700 rounded text-xs`

#### Sesiones (Material-UI)
- `padding: '2px 6px'`, `fontSize: '0.65rem'`, `borderRadius: '4px'`
- Colores: `backgroundColor: '${theme.palette.error.main}1A'`, `color: theme.palette.error.dark`

**INCONSISTENCIA:**
- Padding: `px-2 py-0.5` (8px 2px) vs `padding: '2px 6px'` (2px 6px)
- Font size: `text-xs` (0.75rem) vs `0.65rem`
- Border radius: `rounded` (4px) vs `borderRadius: '4px'` (4px) ✅

**ACCIÓN:** Unificar a `px-2 py-0.5 rounded-lg text-xs` (estándar Tailwind)

---

### 4. **ESTADOS DE LOADING** 🟡 IMPORTANTE

#### Puntos Negros
- Spinner: `animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500`
- Texto: `ml-2 text-slate-600`

#### Sesiones
- Spinner: `animate-spin rounded-full h-5 w-5 border-b-2 border-blue-500`
- Texto: `text-slate-600`

**INCONSISTENCIA:**
- Tamaño spinner: `h-8 w-8` vs `h-5 w-5`

**ACCIÓN:** Unificar a `h-5 w-5` (más pequeño, consistente con iconos)

---

### 5. **BOXES DE INFORMACIÓN** 🟢 MENOR

#### Velocidad (DGT)
- Contenedor: `bg-blue-50 border border-blue-200 rounded-xl p-4`
- Icono: `text-blue-600 text-xl`
- Título: `font-semibold text-blue-900 mb-2`
- Texto: `text-sm text-blue-800`

**ACCIÓN:** Verificar si hay otros boxes informativos similares y unificar

---

### 6. **REPORTES DIARIOS** 🟡 IMPORTANTE

#### Sesiones
- Contenedor: `p-6` (muy grande)
- Título: `text-lg font-semibold mb-4`
- Items: Revisar estilos

**ACCIÓN:** Unificar padding a `p-4` y título a `text-base`

---

### 7. **GRÁFICOS** 🟢 MENOR

#### Puntos Negros
- Card: `height: 400, minHeight: 400`
- Título: `variant="h6"`, `className="text-slate-700 font-semibold"`
- Contenido: `height: 340`

**ACCIÓN:** Revisar si hay inconsistencias en títulos y espaciados de gráficos

---

## 🎯 PRIORIDADES

### 🔴 CRÍTICO (Hacer ahora)
1. **Badges de severidad:** Unificar padding, font-size, border-radius
2. **Ranking items:** Unificar padding de contenedores

### 🟡 IMPORTANTE (Hacer después)
3. **Estados de loading:** Unificar tamaño de spinners
4. **Reportes diarios:** Unificar padding y títulos
5. **Gráficos:** Revisar títulos y espaciados

### 🟢 MENOR (Opcional)
6. **Boxes informativos:** Documentar y unificar si hay más
7. **Transiciones:** Verificar que todas usen `transition-all duration-200`

---

## 📐 ESTÁNDARES PROPUESTOS

### Badges/Chips
```css
/* Estándar unificado */
px-2 py-0.5 rounded-lg text-xs font-medium
/* Equivale a: */
padding: 2px 8px
border-radius: 8px
font-size: 0.75rem
```

### Ranking Items
```css
/* Contenedor item */
border border-slate-200 rounded-xl p-4
/* Número ranking */
text-2xl font-bold
/* Badges dentro */
px-2 py-0.5 rounded-lg text-xs
```

### Loading States
```css
/* Spinner */
animate-spin rounded-full h-5 w-5 border-b-2 border-blue-500
/* Texto */
text-sm text-slate-600
```

### Modales
```css
/* Contenedor */
rounded-xl shadow-2xl max-w-4xl
/* Header */
p-4 border-b border-slate-200
/* Título */
text-base font-bold
/* Body */
p-4
```


