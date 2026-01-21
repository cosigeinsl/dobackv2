# 🔄 Regenerar Eventos con Detección Frontal

## 📋 Contexto

Después de implementar SIF y la detección de eventos frontales, los eventos existentes no incluyen los nuevos tipos:
- `RIESGO_VUELCO_FRONTAL` (cuando SI > SIF)
- `VUELCO_FRONTAL_CRITICO` (cuando SIF < 0.17)

## 🚀 Opciones para Regenerar Eventos

### Opción 1: Script TypeScript (Recomendado)

```bash
# Regenerar eventos para todas las sesiones (sin cambios, solo simulación)
npx ts-node scripts/regenerate_events_with_frontal_detection.ts --dry-run

# Regenerar eventos para primeras 10 sesiones (prueba)
npx ts-node scripts/regenerate_events_with_frontal_detection.ts --limit=10 --force

# Regenerar eventos para todas las sesiones (producción)
npx ts-node scripts/regenerate_events_with_frontal_detection.ts --force
```

**Parámetros:**
- `--dry-run`: Solo simula, no hace cambios
- `--force`: Elimina eventos existentes y regenera
- `--limit=N`: Limita a N sesiones (útil para pruebas)

### Opción 2: API Endpoint (Por Sesión)

```bash
# Regenerar eventos para una sesión específica
POST http://localhost:9998/api/generate-events/session/{sessionId}
Content-Type: application/json
Authorization: Bearer YOUR_TOKEN
X-Organization-Id: YOUR_ORG_ID

{
  "force": true
}
```

### Opción 3: API Endpoint (Masivo)

```bash
# Regenerar eventos para todas las sesiones de la organización
POST http://localhost:9998/api/generate-events
Content-Type: application/json
Authorization: Bearer YOUR_TOKEN
X-Organization-Id: YOUR_ORG_ID

{
  "force": true
}
```

## ⚠️ Consideraciones

1. **Tiempo de ejecución**: Regenerar eventos para muchas sesiones puede tomar tiempo
2. **Datos existentes**: Con `force=true`, se eliminan eventos existentes antes de regenerar
3. **Recomendación**: Empezar con `--limit=10` para probar

## 📊 Verificación Post-Regeneración

Después de regenerar, verificar:

```bash
npx ts-node scripts/verify_sif_implementation.ts
```

O consultar directamente:

```sql
-- Ver eventos frontales detectados
SELECT 
    type,
    COUNT(*) as cantidad,
    severity
FROM stability_events
WHERE type LIKE '%FRONTAL%'
GROUP BY type, severity
ORDER BY cantidad DESC;
```

## 🎯 Resultado Esperado

Después de regenerar, deberías ver:
- Eventos con tipo `RIESGO_VUELCO_FRONTAL`
- Eventos con tipo `VUELCO_FRONTAL_CRITICO`
- Estos eventos aparecerán en el frontend y en los reportes

---

**Nota**: Los nuevos archivos subidos automáticamente generarán eventos frontales sin necesidad de regenerar.
