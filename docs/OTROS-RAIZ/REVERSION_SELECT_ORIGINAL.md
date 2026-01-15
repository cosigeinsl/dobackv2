# ✅ Reversión a Select Original

**Fecha**: 9 de Enero de 2026  
**Motivo**: Autocomplete causaba problemas de compatibilidad con filtros

---

## 🔄 Cambio Aplicado

He **revertido** los cambios de Autocomplete y **restaurado el Select original** que funcionaba.

### Antes (Autocomplete - problemático):
```typescript
<Autocomplete
  value={vehicles.find(v => v.id === vehicleId) || null}
  onChange={(_, newValue) => {
    updateFilters({ vehicles: newValue ? [newValue.id] : [] });
  }}
/>
```

### Ahora (Select - funcional):
```typescript
<Select
  value={filters.vehicles.length > 0 ? filters.vehicles[0] : ''}
  onChange={handleVehicleChange}
/>
```

## ✅ Funcionalidad Restaurada

1. **Parque**: Select original con `selectFireStation()`
2. **Vehículos**: Select original con `handleVehicleChange()`
3. **Altura fija**: 36px en ambos (alineados)
4. **Texto visible**: Negro, bold, 0.75rem
5. **Contador**: "Nombre +2" en múltiples vehículos

## 🧪 Para Validar

```powershell
# Reiniciar frontend
cd frontend
npm run dev
```

Después:
1. Selecciona un vehículo
2. El **Visor Operativo debería cargar** correctamente
3. Los **filtros deberían funcionar** como antes

---

**Estado**: ✅ Select original restaurado  
**Funcionalidad**: Igual que antes del cambio a Autocomplete
