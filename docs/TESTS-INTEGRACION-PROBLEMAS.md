# ⚠️ PROBLEMAS CON TESTS DE INTEGRACIÓN

**Fecha:** 2025-01-19  
**Estado:** Requiere atención

---

## 🔴 PROBLEMA IDENTIFICADO

Los tests de integración están fallando con errores de Prisma:

```
Raw query failed. Code: `42703`. Message: `no existe la columna «organization_id»`
Raw query failed. Code: `42703`. Message: `no existe la columna «vehicle_id»`
```

### Causa Raíz

1. **Schema de Prisma usa camelCase:** `organizationId`, `vehicleId`
2. **Base de datos puede tener snake_case:** `organization_id`, `vehicle_id`
3. **Migraciones no aplicadas o desincronizadas**

### Tests Afectados

- `auth.integration.test.ts`
- `vehicles.integration.test.ts`
- `events.integration.test.ts`
- `upload-to-events.test.ts`
- `EventDetectorWithGPS.test.ts`

---

## 🔧 SOLUCIONES POSIBLES

### Opción 1: Aplicar Migraciones (Recomendado)

```bash
cd backend
npx prisma migrate dev
npx prisma generate
```

### Opción 2: Usar Base de Datos de Test Separada

1. Crear base de datos de test:
```sql
CREATE DATABASE dobacksoft_test;
```

2. Configurar `DATABASE_URL` en `.env.test`:
```
DATABASE_URL=postgresql://postgres:password@localhost:5432/dobacksoft_test
```

3. Aplicar migraciones en BD de test:
```bash
npx prisma migrate deploy --schema=./prisma/schema.prisma
```

### Opción 3: Usar Mocks en Tests de Integración

Convertir tests de integración a usar mocks de Prisma en lugar de BD real.

---

## 📋 CHECKLIST DE VERIFICACIÓN

- [ ] Verificar que las migraciones estén aplicadas
- [ ] Verificar que `DATABASE_URL` esté configurado correctamente
- [ ] Verificar que Prisma Client esté generado (`npx prisma generate`)
- [ ] Verificar que la base de datos tenga las columnas correctas
- [ ] Ejecutar `npm test` para verificar que los tests pasen

---

## 🚨 NOTA IMPORTANTE

Los tests de integración **requieren una base de datos real configurada**. Si no tienes acceso a una BD de test, considera:

1. **Usar Docker para BD de test:**
```bash
docker run --name postgres-test -e POSTGRES_PASSWORD=test -p 5433:5432 -d postgres
```

2. **O convertir estos tests a unit tests con mocks**

---

**Última actualización:** 2025-01-19
