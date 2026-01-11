# 🔍 Análisis Exhaustivo: Desplegables Parque y Vehículo

**Fecha**: 9 de Enero de 2026  
**Componente**: `GlobalFiltersBar.tsx`  
**Enfoque**: Revisión visual y funcional de Autocomplete

---

## 📋 Estado Actual del Código

### 1. Autocomplete Parque (líneas 465-554)

**Configuración básica**:
```typescript
<Autocomplete
  value={fireStations.find((s: any) => s.id === selectedFireStation) || null}
  options={fireStations}
  getOptionLabel={(station: any) => station?.name || ''}
  onChange={(_, station) => {
    logger.info('Cambiando parque seleccionado', { ... });
    selectFireStation(station?.id || '');
  }}
/>
```

**Estilos aplicados**:
- `fontSize: '0.7rem'` en input
- `fontWeight: '700'` (bold)
- `color: '#000000'` explícito
- `height: '32px'` en root
- Label con `shrink: true` (siempre flotante)

**Posibles problemas detectados**:
1. ✅ `getOptionLabel` devuelve cadena vacía cuando `station` es null → OK
2. ⚠️ Input puede parecer vacío visualmente si el texto es muy pequeño
3. ⚠️ Padding `4px 8px` puede ser muy ajustado para texto bold

### 2. Autocomplete Vehículos (líneas 557-695)

**Configuración básica**:
```typescript
<Autocomplete
  multiple={!singleVehicle}
  value={...} // lógica compleja single/multiple
  options={vehicles}
  getOptionLabel={(vehicle: any) => {
    const name = vehicle.name || vehicle.identifier || 'Vehículo';
    const plate = vehicle.licensePlate || vehicle.identifier || '';
    return plate ? `${name} - ${plate}` : name;
  }}
  onChange={(_, newValue) => {
    // Lógica single vs multiple
    updateFilters({ vehicles: [...] });
  }}
/>
```

**Estilos aplicados**:
- `fontSize: '0.7rem'` en input
- `fontWeight: '700'` (bold)
- `color: '#000000'` explícito
- `minHeight: '32px'` (permite crecer con chips)
- `minWidth: '200px'` (más ancho que Parque)

**Posibles problemas detectados**:
1. ⚠️ En modo múltiple, los chips pueden hacer overflow
2. ⚠️ Input puede tener `padding: '2px 4px'` muy pequeño
3. ⚠️ `getOptionLabel` devuelve texto largo ("Nombre - Matrícula")

---

## 🐛 Problemas Identificados

### Problema 1: Texto No Visible o Muy Pequeño

**Síntomas**:
- Usuario reporta que "casi no se ven los nombres"
- Posiblemente el texto aparece gris/transparente
- Puede ser por conflicto de estilos con CSS global

**Posibles causas**:
1. **Padding insuficiente**: `4px 8px` es muy poco para texto bold de 0.7rem
2. **Conflicto con CSS global**: `global-filters-override.css` puede estar aplicando estilos contradictorios
3. **Label ocupando espacio del input**: Si el label no se retrae correctamente, puede cubrir el texto
4. **Endadornment mal posicionado**: Las flechas (popupIndicator) pueden tapar el texto

**Evidencia en código**:
```typescript
// Parque - Input padding
'& .MuiAutocomplete-input': {
  padding: '4px 8px !important',  // ⚠️ Muy pequeño
  fontSize: '0.7rem !important',
  fontWeight: '700 !important',
  color: '#000000 !important'
}

// Vehículos - Input padding
'& .MuiAutocomplete-input': {
  padding: '2px 4px !important',  // ⚠️ AÚN MÁS PEQUEÑO
  fontSize: '0.7rem !important',
  fontWeight: '700 !important',
  color: '#000000 !important'
}
```

### Problema 2: Visor Operativo No Carga

**Síntomas**:
- No se genera log en backend al cambiar vehículo
- Timeline no se actualiza

**Posibles causas**:
1. **Autocomplete no dispara onChange**: Si el componente está mal configurado, puede no llamar al callback
2. **updateFilters() no se ejecuta**: El hook puede tener un problema
3. **Valor del Autocomplete no sincroniza**: La prop `value` puede no estar bien calculada

**Evidencia en código**:
```typescript
// ✅ Logs añadidos en onChange
onChange={(_, newValue) => {
  logger.info('Cambiando vehículo seleccionado (single)', { 
    vehicleId, 
    vehicleName 
  });
  updateFilters({ vehicles: vehicleId ? [vehicleId] : [] });
}}
```

**Verificación necesaria**:
1. Abrir DevTools Console (F12)
2. Cambiar vehículo en el filtro
3. Debe aparecer log: "Cambiando vehículo seleccionado"
4. Si NO aparece → Autocomplete no está funcionando
5. Si SÍ aparece pero no carga → problema en backend/hook

### Problema 3: Estilos Inconsistentes

**Síntomas**:
- Algunos desplegables se ven bien, otros no
- Puede variar según la página (Panel, Visor Operativo, etc.)

**Posibles causas**:
1. **Prop `position`**: Los estilos cambian según `position='fixed'` o `position='relative'`
2. **CSS global conflictivo**: `global-filters-override.css` puede estar aplicando reglas que sobrescriben los inline styles
3. **Especificidad insuficiente**: Los estilos inline pueden no tener suficiente `!important`

**Evidencia en código**:
```typescript
// Estilos cambian según position
minWidth: position === 'relative' ? '120px !important' : '140px !important',

// Algunos estilos SIN !important
'& fieldset': {
  borderColor: 'rgba(30, 58, 138, 0.3)'  // ⚠️ Sin !important
}
```

---

## 🔧 Soluciones Propuestas

### Solución 1: Aumentar Padding y Tamaño de Texto

**Para Parque**:
```typescript
'& .MuiAutocomplete-input': {
  padding: '6px 32px 6px 10px !important',  // ✅ Más espacio (derecha para icono)
  fontSize: '0.75rem !important',            // ✅ Ligeramente más grande
  fontWeight: '700 !important',
  color: '#000000 !important',
  minHeight: '20px !important'               // ✅ Altura mínima garantizada
}
```

**Para Vehículos**:
```typescript
'& .MuiAutocomplete-input': {
  padding: '6px 32px 6px 10px !important',  // ✅ Más espacio
  fontSize: '0.75rem !important',            // ✅ Ligeramente más grande
  fontWeight: '700 !important',
  color: '#000000 !important',
  minHeight: '20px !important'               // ✅ Altura mínima
}
```

### Solución 2: Mejorar Posicionamiento de Endadornment

**Problema**: Las flechas (popupIndicator) pueden tapar el texto

**Solución**:
```typescript
'& .MuiAutocomplete-endAdornment': {
  right: '6px !important',           // ✅ Más separación del borde
  top: 'calc(50% - 12px) !important',
  position: 'absolute !important'    // ✅ Asegurar posición absoluta
}
```

### Solución 3: Verificar y Forzar Visibilidad del Input

**Añadir estilos adicionales para garantizar visibilidad**:
```typescript
'& .MuiInputBase-input': {
  fontSize: '0.75rem !important',
  fontWeight: '700 !important',
  color: '#000000 !important',
  WebkitTextFillColor: '#000000 !important',  // ✅ Forzar color en webkit
  opacity: '1 !important',                     // ✅ Forzar opacidad
  visibility: 'visible !important',            // ✅ Forzar visibilidad
  textOverflow: 'ellipsis !important',         // ✅ Truncar si es muy largo
  overflow: 'hidden !important'
}
```

### Solución 4: Añadir Renderizado Personalizado (renderOption)

**Para mejor control visual de las opciones**:
```typescript
renderOption={(props, option) => (
  <li {...props} style={{ fontSize: '0.75rem', padding: '8px 12px' }}>
    <Box component="span" sx={{ fontWeight: 600, color: '#000000' }}>
      {option.name}
    </Box>
  </li>
)}
```

### Solución 5: Mejorar Label

**Asegurar que el label no interfiere con el input**:
```typescript
InputLabelProps={{
  shrink: true,  // ✅ Siempre flotante (no dentro del input)
  sx: {
    fontSize: '0.75rem !important',
    fontWeight: 600,
    color: '#1e3a8a !important',
    transform: 'translate(14px, -9px) scale(0.75) !important',  // ✅ Siempre arriba
    backgroundColor: '#ffffff !important',
    padding: '0 6px !important',  // ✅ Más padding para destacar
    zIndex: 10  // ✅ Por encima del fieldset
  }
}}
```

---

## 🧪 Plan de Testing

### Test 1: Verificar Visibilidad del Texto

**Pasos**:
1. Abrir cualquier página con filtros (ej: Panel de Control)
2. Hacer clic en el desplegable "Parque"
3. **Verificar**: ¿Se ve el nombre del parque seleccionado en negro y bold?
4. Hacer clic en el desplegable "Vehículos"
5. **Verificar**: ¿Se ve el nombre del vehículo seleccionado?
6. Escribir "Rozas" en Parque
7. **Verificar**: ¿Aparecen opciones filtradas?

**Resultado esperado**:
- ✅ Texto negro, bold, tamaño 0.75rem
- ✅ Sin overlaps con label o iconos
- ✅ Placeholder visible cuando no hay selección

### Test 2: Verificar Funcionalidad de Búsqueda

**Pasos**:
1. Abrir desplegable "Parque"
2. Escribir "Roz" (parcial)
3. **Verificar**: Aparece "Las Rozas" en las opciones
4. Seleccionar "Las Rozas"
5. **Verificar**: Se aplica el filtro (vehículos se filtran)
6. Abrir desplegable "Vehículos"
7. Escribir "4780" (matrícula parcial)
8. **Verificar**: Aparecen vehículos con esa matrícula
9. Seleccionar un vehículo
10. **Verificar**: Console log "Cambiando vehículo seleccionado"

**Resultado esperado**:
- ✅ Búsqueda case-insensitive funciona
- ✅ Selección dispara onChange
- ✅ Filtros se actualizan correctamente

### Test 3: Verificar Visor Operativo

**Pasos**:
1. Ir a "Visor Operativo" (menú Operaciones)
2. Seleccionar un parque
3. **Verificar**: Console log "Cambiando parque seleccionado"
4. Seleccionar un vehículo
5. **Verificar**: Console log "Cambiando vehículo seleccionado (single)"
6. Seleccionar una fecha con datos
7. **Verificar**: Timeline carga correctamente
8. **Verificar**: Backend genera log de carga de sesiones

**Resultado esperado**:
- ✅ Logs en console del frontend
- ✅ Timeline se actualiza
- ✅ Backend procesa la petición (Network tab)

### Test 4: Verificar Modo Múltiple (Vehículos)

**Pasos**:
1. Ir a "Panel de Control" o "Puntos Negros" (modo múltiple)
2. Abrir desplegable "Vehículos"
3. Seleccionar 2-3 vehículos
4. **Verificar**: Aparecen chips con nombres
5. **Verificar**: Console log "Cambiando vehículos seleccionados (multiple)"
6. Escribir en el input para buscar otro vehículo
7. **Verificar**: Input sigue visible pese a los chips

**Resultado esperado**:
- ✅ Chips visibles y legibles
- ✅ Input no se oculta
- ✅ Se pueden seleccionar/deseleccionar vehículos

---

## 🎨 Mockup Visual Esperado

### Parque (cerrado):
```
┌─────────────────────────────────────┐
│ Parque                              │ ← Label (azul, 0.75rem, arriba)
├─────────────────────────────────────┤
│ Las Rozas                        ▼ │ ← Input (negro, bold, 0.75rem)
└─────────────────────────────────────┘
```

### Parque (abierto):
```
┌─────────────────────────────────────┐
│ Parque                              │
├─────────────────────────────────────┤
│ Rozas_________________________    ▲│ ← Escribiendo...
├─────────────────────────────────────┤
│ ┌─────────────────────────────────┐ │
│ │ Las Rozas                       │ │ ← Opciones filtradas
│ └─────────────────────────────────┘ │
└─────────────────────────────────────┘
```

### Vehículos (single):
```
┌─────────────────────────────────────┐
│ Vehículos                           │ ← Label
├─────────────────────────────────────┤
│ Ambulancia 01 - 4780 KBZ         ▼ │ ← Input (nombre + matrícula)
└─────────────────────────────────────┘
```

### Vehículos (múltiple):
```
┌───────────────────────────────────────────────┐
│ Vehículos                                     │ ← Label
├───────────────────────────────────────────────┤
│ [Amb 01 X] [Autobomba X] Buscar...         ▼ │ ← Chips + Input
└───────────────────────────────────────────────┘
```

---

## 📊 Checklist de Validación

### Aspecto Visual
- [ ] Texto del input es **negro** (#000000)
- [ ] Tamaño de fuente es **0.75rem** (legible)
- [ ] Peso de fuente es **bold** (700)
- [ ] Label está **arriba** (no dentro del input)
- [ ] Label es **azul** (#1e3a8a)
- [ ] Icono de flecha está **visible** y **a la derecha**
- [ ] No hay **overlap** entre texto, label e icono
- [ ] Border es **visible** (rgba(30, 58, 138, 0.3))
- [ ] Hover cambia border a más oscuro
- [ ] Focus añade border azul (#1e3a8a, 2px)

### Funcionalidad
- [ ] Hacer clic abre el dropdown
- [ ] Escribir filtra las opciones
- [ ] Seleccionar una opción actualiza el valor
- [ ] onChange dispara **log en console**
- [ ] updateFilters() se ejecuta correctamente
- [ ] Backend recibe la petición (Network tab)
- [ ] Componentes hijos (Timeline, Mapas, etc.) se actualizan
- [ ] Limpiar filtros resetea a valor inicial

### Casos Edge
- [ ] ¿Qué pasa si no hay opciones? → Muestra "Sin resultados"
- [ ] ¿Qué pasa si hay 100+ opciones? → Scroll funciona
- [ ] ¿Qué pasa si el nombre es muy largo? → Ellipsis (...)
- [ ] ¿Qué pasa en modo múltiple con 10 chips? → Scroll horizontal o wrap

---

## 🚀 Implementación de Mejoras

Voy a aplicar las soluciones propuestas en el código ahora mismo.

**Archivos a modificar**:
1. `frontend/src/components/filters/GlobalFiltersBar.tsx`

**Cambios a aplicar**:
1. ✅ Aumentar padding del input a `6px 32px 6px 10px`
2. ✅ Aumentar fontSize a `0.75rem`
3. ✅ Añadir `minHeight: '20px'` al input
4. ✅ Mejorar posicionamiento de endAdornment
5. ✅ Forzar estilos de visibilidad (WebkitTextFillColor, opacity, etc.)
6. ✅ Mejorar padding del label a `0 6px`
7. ✅ Añadir zIndex al label para evitar overlaps

---

**Estado**: 🔄 Pendiente de aplicar cambios

