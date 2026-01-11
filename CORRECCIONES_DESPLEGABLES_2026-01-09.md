# ✅ Correcciones Desplegables Parque y Vehículo

**Fecha**: 9 de Enero de 2026  
**Archivo modificado**: `frontend/src/components/filters/GlobalFiltersBar.tsx`  
**Problema reportado**: Nombres de desplegables no visibles o casi invisibles

---

## 🐛 Problemas Detectados y Corregidos

### 1. Texto Muy Pequeño y Difícil de Leer

**Antes**:
- `fontSize: 0.7rem` (10.5px) - demasiado pequeño
- `padding: 4px 8px` (Parque) y `2px 4px` (Vehículos) - muy ajustado
- Texto podía quedar oculto por el label o el icono

**Ahora** ✅:
- `fontSize: 0.75rem` (12px) - más legible
- `padding: 6px 32px 6px 10px` - espacio reservado para el icono a la derecha
- `minHeight: 20px` - altura mínima garantizada
- `WebkitTextFillColor: #000000` - forzar color negro en todos los navegadores
- `opacity: 1` y `visibility: visible` - garantizar visibilidad

### 2. Iconos y Labels Superpuestos

**Antes**:
- EndAdornment (flecha) en `right: 4px` - muy cerca del texto
- Label sin `zIndex` - podía quedar detrás del fieldset
- Padding del label `0 4px` - muy poco espacio

**Ahora** ✅:
- EndAdornment en `right: 6px` con `position: absolute` - separado del texto
- Label con `zIndex: 10` - siempre visible encima
- Padding del label `0 6px` - más destacado

### 3. Ancho Insuficiente

**Antes**:
- Parque: `minWidth: 120px` (relative) / `140px` (fixed)
- Vehículos: `minWidth: 140px` (relative) / `200px` (fixed)

**Ahora** ✅:
- Parque: `minWidth: 140px` (relative) / `160px` (fixed) - **+20px**
- Vehículos: `minWidth: 160px` (relative) / `220px` (fixed) - **+20px**
- Más espacio para textos largos ("Ambulancia 01 - 4780 KBZ")

### 4. Chips Poco Legibles (Modo Múltiple)

**Antes**:
- `fontSize: 0.65rem` - muy pequeño
- `height: 22px` - muy compacto
- Sin color de fondo distintivo

**Ahora** ✅:
- `fontSize: 0.7rem` - más legible
- `height: 24px` - más espacio
- `backgroundColor: #e3f2fd` (azul claro)
- `color: #1565c0` (azul oscuro)
- Icono de eliminar más grande (`fontSize: 1rem`)

---

## 📝 Cambios Aplicados

### Autocomplete Parque

```typescript
// TextField (renderInput)
InputLabelProps={{
  shrink: true,
  sx: {
    fontSize: '0.75rem !important',        // ✅ Antes: 0.75rem (sin cambio)
    fontWeight: 600,
    color: '#1e3a8a !important',
    transform: 'translate(14px, -9px) scale(0.75) !important',
    backgroundColor: '#ffffff !important',
    padding: '0 6px !important',           // ✅ Antes: '0 4px'
    zIndex: 10                             // ✅ NUEVO
  }
}}

sx={{
  '& .MuiInputBase-input': {
    fontSize: '0.75rem !important',        // ✅ Antes: 0.7rem
    fontWeight: '700 !important',
    color: '#000000 !important',
    WebkitTextFillColor: '#000000 !important',  // ✅ NUEVO
    opacity: '1 !important',                    // ✅ NUEVO
    visibility: 'visible !important',           // ✅ NUEVO
    padding: '6px 32px 6px 10px !important',    // ✅ Antes: '4px 8px'
    minHeight: '20px !important',               // ✅ NUEVO
    textOverflow: 'ellipsis !important',        // ✅ NUEVO
    overflow: 'hidden !important'               // ✅ NUEVO
  }
}}

// Autocomplete (sx)
sx={{
  minWidth: position === 'relative' ? '140px !important' : '160px !important',  // ✅ Antes: 120px/140px
  '& .MuiOutlinedInput-root': {
    paddingRight: '34px !important',       // ✅ NUEVO - espacio para icono
    '& fieldset': {
      borderColor: 'rgba(30, 58, 138, 0.3) !important'  // ✅ Añadido !important
    }
  },
  '& .MuiAutocomplete-input': {
    padding: '6px 8px 6px 10px !important',  // ✅ Antes: '4px 8px'
    fontSize: '0.75rem !important',           // ✅ Antes: 0.7rem
    WebkitTextFillColor: '#000000 !important', // ✅ NUEVO
    opacity: '1 !important',                   // ✅ NUEVO
    minHeight: '20px !important'               // ✅ NUEVO
  },
  '& .MuiAutocomplete-endAdornment': {
    right: '6px !important',                // ✅ Antes: '4px'
    position: 'absolute !important'         // ✅ NUEVO
  }
}}
```

### Autocomplete Vehículos

```typescript
// TextField (renderInput)
InputLabelProps={{
  shrink: true,
  sx: {
    fontSize: '0.75rem !important',        // ✅ Antes: 0.75rem (sin cambio)
    fontWeight: 600,
    color: '#1e3a8a !important',
    transform: 'translate(14px, -9px) scale(0.75) !important',
    backgroundColor: '#ffffff !important',
    padding: '0 6px !important',           // ✅ Antes: '0 4px'
    zIndex: 10                             // ✅ NUEVO
  }
}}

sx={{
  '& .MuiInputBase-input': {
    fontSize: '0.75rem !important',        // ✅ Antes: 0.7rem
    fontWeight: '700 !important',
    color: '#000000 !important',
    WebkitTextFillColor: '#000000 !important',  // ✅ NUEVO
    opacity: '1 !important',                    // ✅ NUEVO
    visibility: 'visible !important',           // ✅ NUEVO
    padding: '6px 32px 6px 10px !important',    // ✅ Antes: '4px 8px'
    minHeight: '20px !important',               // ✅ NUEVO
    textOverflow: 'ellipsis !important',        // ✅ NUEVO
    overflow: 'hidden !important'               // ✅ NUEVO
  }
}}

// Autocomplete (sx)
sx={{
  minWidth: position === 'relative' ? '160px !important' : '220px !important',  // ✅ Antes: 140px/200px
  '& .MuiOutlinedInput-root': {
    paddingRight: '34px !important',       // ✅ NUEVO - espacio para iconos
    '& fieldset': {
      borderColor: 'rgba(30, 58, 138, 0.3) !important'  // ✅ Añadido !important
    }
  },
  '& .MuiAutocomplete-input': {
    padding: '4px 8px !important',          // ✅ Antes: '2px 4px'
    fontSize: '0.75rem !important',         // ✅ Antes: 0.7rem
    WebkitTextFillColor: '#000000 !important', // ✅ NUEVO
    opacity: '1 !important',                   // ✅ NUEVO
    minHeight: '20px !important'               // ✅ NUEVO
  },
  '& .MuiAutocomplete-endAdornment': {
    right: '6px !important',                // ✅ Antes: '4px'
    position: 'absolute !important'         // ✅ NUEVO
  },
  '& .MuiChip-root': {
    height: '24px',                         // ✅ Antes: '22px'
    fontSize: '0.7rem',                     // ✅ Antes: '0.65rem'
    backgroundColor: '#e3f2fd !important',  // ✅ NUEVO
    color: '#1565c0 !important',            // ✅ NUEVO
    '& .MuiChip-label': {
      padding: '0 8px',                     // ✅ Antes: '0 6px'
      fontSize: '0.7rem'                    // ✅ NUEVO
    },
    '& .MuiChip-deleteIcon': {
      fontSize: '1rem',                     // ✅ NUEVO
      color: '#1565c0 !important'           // ✅ NUEVO
    }
  }
}}
```

---

## 🧪 Cómo Probar las Correcciones

### Test Visual Rápido

1. **Abrir cualquier página con filtros** (Panel de Control, Puntos Negros, etc.)

2. **Verificar Parque**:
   - ✅ Label "Parque" visible en azul, arriba del campo
   - ✅ Nombre del parque seleccionado visible en **negro y bold**
   - ✅ Icono de flecha visible a la derecha
   - ✅ No hay overlap entre texto, label e icono

3. **Verificar Vehículos**:
   - ✅ Label "Vehículos" visible en azul, arriba del campo
   - ✅ Nombre del vehículo visible en **negro y bold**
   - ✅ Si hay múltiples vehículos, chips visibles en **azul claro**
   - ✅ Input sigue visible pese a los chips

4. **Probar búsqueda**:
   - Hacer clic en "Parque"
   - Escribir "Roz" (parcial)
   - ✅ Aparece "Las Rozas" en opciones
   - Seleccionar "Las Rozas"
   - ✅ Se aplica el filtro (vehículos se actualizan)

5. **Probar Visor Operativo**:
   - Ir a Operaciones → Visor Operativo
   - Seleccionar un vehículo
   - Abrir DevTools Console (F12)
   - ✅ Debe aparecer: `"Cambiando vehículo seleccionado (single)"`
   - Seleccionar una fecha con datos
   - ✅ Timeline debe cargarse correctamente

### Test de Funcionalidad Completo

```bash
# Abrir DevTools Console (F12)
# Ejecutar en diferentes páginas:

# 1. Panel de Control (modo múltiple)
console.log("Testing: Panel de Control");
# Seleccionar 3 vehículos → Debe aparecer 3 chips azules

# 2. Puntos Negros (modo múltiple)
console.log("Testing: Puntos Negros");
# Buscar por matrícula "4780" → Debe filtrar opciones

# 3. Visor Operativo (modo single)
console.log("Testing: Visor Operativo");
# Cambiar vehículo → Debe aparecer log en console

# 4. Velocidad (modo múltiple)
console.log("Testing: Velocidad");
# Limpiar filtros → Debe resetear todo
```

### Comparación Antes/Después

| Aspecto | Antes ❌ | Después ✅ |
|---------|---------|-----------|
| **Tamaño de fuente** | 0.7rem (10.5px) | 0.75rem (12px) |
| **Padding input** | 4px 8px / 2px 4px | 6px 32px 6px 10px |
| **Ancho Parque** | 120px / 140px | 140px / 160px (+20px) |
| **Ancho Vehículos** | 140px / 200px | 160px / 220px (+20px) |
| **Chips** | 0.65rem, 22px | 0.7rem, 24px, azul claro |
| **Visibilidad forzada** | ❌ No | ✅ Sí (WebkitTextFillColor, opacity) |
| **zIndex label** | ❌ No | ✅ Sí (10) |
| **Posición icono** | Pegado al texto | Separado (6px) |

---

## 📸 Capturas Esperadas

### Parque (cerrado):
```
┌───────────────────────────────────┐
│ Parque                          ▲ │ ← Label (azul, arriba)
├───────────────────────────────────┤
│ Las Rozas                      ▼ │ ← Texto (negro, bold, 0.75rem)
└───────────────────────────────────┘
   ↑                              ↑
   10px padding             6px espacio icono
```

### Vehículos (múltiple con chips):
```
┌─────────────────────────────────────────────────┐
│ Vehículos                                     ▲ │ ← Label
├─────────────────────────────────────────────────┤
│ [Ambulancia 01 ✕] [Autobomba 02 ✕] Buscar... ▼│ ← Chips + Input
└─────────────────────────────────────────────────┘
   ↑ Azul claro (#e3f2fd)
   ↑ Texto azul oscuro (#1565c0)
   ↑ fontSize: 0.7rem (legible)
```

---

## ✅ Checklist de Validación

Después de reiniciar el frontend, verificar:

- [ ] **Parque**:
  - [ ] Label visible en azul, arriba
  - [ ] Texto seleccionado visible en negro y bold
  - [ ] Icono de flecha visible y separado del texto
  - [ ] Búsqueda funciona (filtrado case-insensitive)
  - [ ] Selección dispara log en console
  
- [ ] **Vehículos (single)**:
  - [ ] Label visible en azul, arriba
  - [ ] Texto seleccionado visible ("Nombre - Matrícula")
  - [ ] Búsqueda por nombre y matrícula funciona
  - [ ] Selección dispara log en console
  - [ ] Visor Operativo carga correctamente
  
- [ ] **Vehículos (múltiple)**:
  - [ ] Chips visibles en azul claro con texto azul oscuro
  - [ ] Se pueden seleccionar múltiples vehículos
  - [ ] Input sigue visible pese a los chips
  - [ ] Icono X de cada chip funciona
  - [ ] Búsqueda funciona con chips presentes

- [ ] **Funcionalidad General**:
  - [ ] updateFilters() se ejecuta correctamente
  - [ ] Backend recibe las peticiones (Network tab)
  - [ ] Componentes hijos se actualizan (Timeline, Mapas, etc.)
  - [ ] No hay errores en console
  - [ ] No hay overlaps visuales
  - [ ] Responsive (se ve bien en diferentes anchos)

---

## 🚀 Reiniciar para Aplicar Cambios

```powershell
# Reiniciar frontend
cd frontend
npm run dev

# O reiniciar todo el sistema
cd ..
.\iniciar.ps1
```

**IMPORTANTE**: Los cambios son solo en CSS/estilos, no hay cambios de lógica. Si los filtros seguían funcionando antes, seguirán funcionando ahora (pero más visibles).

---

## 🐛 Si Sigue Sin Verse Bien

### Revisar CSS Global

Puede haber conflicto con `global-filters-override.css`:

```bash
# Leer el archivo
cat frontend/src/styles/global-filters-override.css
```

Si hay reglas que sobrescriben los estilos de Autocomplete, pueden estar causando el problema.

### Forzar Recarga del Navegador

```bash
# En el navegador:
Ctrl + Shift + R (Windows/Linux)
Cmd + Shift + R (Mac)

# O limpiar cache:
Ctrl + Shift + Delete → Limpiar caché e imágenes
```

### Verificar con Inspect Element

1. Hacer clic derecho en el input del Autocomplete
2. "Inspeccionar elemento"
3. Verificar en la pestaña "Computed":
   - `font-size`: debe ser `12px` (0.75rem)
   - `font-weight`: debe ser `700`
   - `color`: debe ser `rgb(0, 0, 0)`
   - `padding`: debe ser `6px 32px 6px 10px`

Si los valores no coinciden, significa que hay CSS más específico sobrescribiendo los estilos.

---

## 📞 Debugging Adicional

Si el Visor Operativo sigue sin cargar:

```typescript
// Añadir más logs temporales en GlobalFiltersBar.tsx:

onChange={(_, newValue) => {
  console.log('🚨 AUTOCOMPLETE CHANGE FIRED');
  console.log('🚨 newValue:', newValue);
  console.log('🚨 singleVehicle:', singleVehicle);
  
  if (singleVehicle) {
    const vehicleId = newValue ? (newValue as any).id : '';
    console.log('🚨 vehicleId extraído:', vehicleId);
    logger.info('Cambiando vehículo seleccionado (single)', { vehicleId, vehicleName: newValue ? (newValue as any).name : null });
    updateFilters({ vehicles: vehicleId ? [vehicleId] : [] });
    console.log('🚨 updateFilters llamado');
  } else {
    // ...
  }
}}
```

Si los logs `🚨` no aparecen al seleccionar un vehículo, significa que el Autocomplete no está disparando `onChange`.

---

**Estado**: ✅ Cambios aplicados y listos para prueba

**Próximo paso**: Reiniciar frontend y validar con el checklist
