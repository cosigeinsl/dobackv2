# Rutas de formación por organización

**Problema H3:** Si un alumno no ve rutas, suele ser porque no existen rutas para su organización.

## Causa

- `GET /api/training/student/routes` filtra por `organizationId` del alumno.
- Las rutas se crean por `organizationId` en `TrainingRoute`.
## Solución (desde 2026-02-26)

El seed `prisma/seed-training.ts` **crea rutas R1..R20 para todas las orgs que tengan alumnos**:

```bash
cd backend && npx ts-node prisma/seed-training.ts
```

- Si hay orgs con `TrainingUser` rol ALUMNO → crea rutas en cada una.
- Si no hay ninguna → usa org Formación/Demo por defecto.

**Alternativa manual:** Admin → Rutas de formación, crear rutas para la org deseada.

## Verificación

```sql
-- Rutas por org
SELECT o.name, COUNT(tr.id) as rutas
FROM "Organization" o
LEFT JOIN "TrainingRoute" tr ON tr."organizationId" = o.id AND tr.active = true
WHERE EXISTS (SELECT 1 FROM "TrainingUser" tu WHERE tu."organizationId" = o.id AND tu.role = 'ALUMNO')
GROUP BY o.id, o.name;
```

Si una org tiene alumnos pero 0 rutas, los alumnos no verán ninguna ruta disponible.
