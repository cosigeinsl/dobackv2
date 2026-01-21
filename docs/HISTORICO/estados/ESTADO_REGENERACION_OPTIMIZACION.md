# 🔄 Optimización de Regeneración de Eventos

## Estado Actual

- **Progreso:** 19.4% (40/206 sesiones)
- **Problema:** Proceso muy lento, procesando secuencialmente
- **Tiempo estimado:** Si cada sesión tarda ~30 segundos, total: ~1.5 horas

## Soluciones Propuestas

### 1. Procesamiento en Paralelo (Recomendado)

Modificar el script para procesar múltiples sesiones en paralelo:

```typescript
// Procesar en lotes de 5 sesiones en paralelo
const BATCH_SIZE = 5;
for (let i = 0; i < sessions.length; i += BATCH_SIZE) {
    const batch = sessions.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map(async (session) => {
        // Procesar sesión
    }));
}
```

### 2. Procesar Solo Sesiones Sin Eventos

Filtrar sesiones que ya tienen eventos si no se usa `--force`:

```typescript
const sessionsWithoutEvents = await prisma.session.findMany({
    where: {
        organizationId,
        stability_events: { none: {} }
    }
});
```

### 3. Procesar Solo Sesiones Recientes

Limitar a sesiones de los últimos N días:

```typescript
const sessions = await prisma.session.findMany({
    where: {
        organizationId,
        startTime: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } // Últimos 7 días
    }
});
```

### 4. Usar API Endpoint en Lugar de Script Directo

El script puede estar más lento porque compila TypeScript en cada ejecución. Usar el endpoint API `/api/generate-events/session/:id` que ya está compilado.

## Comando Rápido para Continuar

```bash
# Procesar solo las sesiones restantes (166 sesiones)
cd backend
npx ts-node src/scripts/regenerar-datos-sesiones.ts a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26 --force --only-events
```

## Monitoreo

```bash
# Ver progreso en tiempo real
npx ts-node scripts/monitor_event_regeneration.ts
```
