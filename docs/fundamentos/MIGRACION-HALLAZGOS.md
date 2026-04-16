# Plan de migración Prisma — cierre de hallazgos H-01, H-02 y H-03

> **Documento para ejecución manual.** Los cambios en `prisma/schema.prisma` y la migración productiva los ejecuta el autor del proyecto. Este documento indica el diff exacto, el comando y la lista de verificación.

**Fecha:** 2026-04-16
**ADRs que lo motivan:**
- [`adr/0014-coeficientes-k-calculo-sif.md`](./adr/0014-coeficientes-k-calculo-sif.md) — eliminar `k1..k4` (Opción B)
- [`adr/0016-eliminar-observability-settings.md`](./adr/0016-eliminar-observability-settings.md) — eliminar `ObservabilitySettings`

Los cambios del subsistema experimental de detectors (ADR-0015) **ya están aplicados en código** — no requieren migración de BD porque los archivos eliminados no tenían correspondencia con tablas Prisma.

---

## 1. Qué va a cambiar en `prisma/schema.prisma`

### 1.1 Eliminación del modelo `ObservabilitySettings`

**Ubicación actual:** líneas 851-863 (aprox) del schema.

```prisma
// ELIMINAR BLOQUE COMPLETO
model ObservabilitySettings {
  id             String       @id
  organizationId String       @unique
  logging        Json
  metrics        Json
  alerts         Json
  retention      Json
  updatedAt      DateTime     @updatedAt
  createdAt      DateTime     @default(now())
  Organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)

  @@map("observability_settings")
}
```

**Relación inversa a eliminar en el modelo `Organization`:** buscar `ObservabilitySettings` en la definición de `Organization` y eliminar la línea del campo relacional correspondiente (p. ej. `ObservabilitySettings ObservabilitySettings[]` o similar).

### 1.2 Eliminación de `k1..k4` de `VehicleConfiguration`

**Ubicación actual:** líneas 1588-1591 del schema.

```prisma
// ELIMINAR LAS 4 LÍNEAS
  k1                  Float?    @default(1.15)
  k2                  Float?    @default(1.0)
  k3                  Float?    @default(0.7)
  k4                  Float?    @default(1.1)
```

El resto del modelo `VehicleConfiguration` se conserva sin cambios.

> ⚠️ **No eliminar** los campos `coeff`, `alpha`, `alphav`, `cgHeight`, `mass`, `maxSpeed`, `trackWidth`, `wheelbase`, `wheelbaseFrontal`. Estos son parámetros físicos con distinta trazabilidad; su destino se revisa por separado si en el futuro aparece un ADR específico.

---

## 2. Comandos de migración

### 2.1 Crear la migración

Desde la raíz del repo, con las variables de entorno de la BD de desarrollo cargadas:

```bash
cd backend
npx prisma migrate dev --name remove-unused-config
```

Prisma detectará los cambios del schema y generará automáticamente el SQL de:
- `DROP TABLE observability_settings`
- `ALTER TABLE vehicle_configuration DROP COLUMN k1, DROP COLUMN k2, DROP COLUMN k3, DROP COLUMN k4`

### 2.2 Generar el cliente Prisma actualizado

Si `migrate dev` no lo hizo automáticamente:

```bash
npx prisma generate --schema=../prisma/schema.prisma
```

### 2.3 Verificar que el backend compila

```bash
cd backend
npx tsc --noEmit
```

Esperado: **0 errores**. Si aparece algún error, es por un consumidor que la exploración automática no detectó; contactar antes de continuar.

### 2.4 Ejecutar tests

```bash
cd backend
npm test
```

Esperado: los 86 tests existentes siguen en verde.

---

## 3. Checklist de verificación post-migración

### En local (desarrollo)

- [ ] `prisma/schema.prisma` ya no contiene `model ObservabilitySettings`
- [ ] `prisma/schema.prisma` ya no contiene `k1`, `k2`, `k3`, `k4` en `VehicleConfiguration`
- [ ] Archivo de migración generado en `prisma/migrations/<timestamp>_remove_unused_config/migration.sql`
- [ ] Revisar el SQL generado — debe tener solo `DROP TABLE observability_settings;` y `ALTER TABLE ... DROP COLUMN k1/k2/k3/k4;` (y si Prisma detecta la relación inversa en Organization, también `DROP CONSTRAINT` relacionado)
- [ ] `npx tsc --noEmit` pasa sin errores
- [ ] `npm test` en backend pasa sin fallos nuevos
- [ ] Levantar el stack con `./iniciar.sh` y verificar que el backend arranca sin errores

### Antes de merge a producción

- [ ] Revisar que **ninguna organización productiva** tiene filas en `observability_settings` con contenido útil. Si las tiene, exportarlas antes por seguridad:
  ```sql
  COPY (SELECT * FROM observability_settings) TO '/tmp/observability_settings_backup.csv' CSV HEADER;
  ```
- [ ] Revisar si existe alguna consulta en `backend/src/scripts/` que referencie estas tablas o columnas (búsqueda: `grep -rn "observability_settings\|\.k1\|\.k2\|\.k3\|\.k4" backend/src/scripts/`)
- [ ] Auditar que los valores reales de `k1..k4` en la BD productiva son todos los defaults (`1.15, 1.0, 0.7, 1.1`). Si hay algún vehículo con valores atípicos, **pausar la migración y escalar**:
  ```sql
  SELECT COUNT(*) FROM vehicle_configuration
  WHERE k1 != 1.15 OR k2 != 1.0 OR k3 != 0.7 OR k4 != 1.1;
  ```
  Si devuelve `0` → migración segura. Si devuelve `>0` → los defaults actuales cambiarán el comportamiento del sistema para esos vehículos, reabrir ADR-0014.

### En producción

- [ ] Ejecutar backup manual adicional antes de aplicar la migración (complementario al `pg_dump` diario)
- [ ] Aplicar migración con `npx prisma migrate deploy`
- [ ] Verificar que el servicio backend arranca (healthcheck verde)
- [ ] Smoke test: login + carga de dashboard de una organización cualquiera

---

## 4. Rollback si algo falla

Si la migración falla a mitad o se detecta regresión tras aplicarla:

### Rollback en local

```bash
cd backend
npx prisma migrate resolve --rolled-back <nombre-migracion>
# Revertir los cambios en schema.prisma mediante git
git checkout prisma/schema.prisma
npx prisma generate --schema=../prisma/schema.prisma
```

### Rollback en producción

Si la migración llegó a aplicarse y hay que volver atrás:

1. Restaurar desde el backup manual del paso previo
2. Si no hay backup: aplicar migración inversa manualmente:
   ```sql
   -- Restaurar k1..k4
   ALTER TABLE vehicle_configuration
     ADD COLUMN k1 float DEFAULT 1.15,
     ADD COLUMN k2 float DEFAULT 1.0,
     ADD COLUMN k3 float DEFAULT 0.7,
     ADD COLUMN k4 float DEFAULT 1.1;
   -- Restaurar observability_settings (estructura)
   CREATE TABLE observability_settings (
     id             text PRIMARY KEY,
     organization_id text UNIQUE NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
     logging        jsonb NOT NULL,
     metrics        jsonb NOT NULL,
     alerts         jsonb NOT NULL,
     retention      jsonb NOT NULL,
     updated_at     timestamptz NOT NULL DEFAULT now(),
     created_at     timestamptz NOT NULL DEFAULT now()
   );
   ```
3. Revertir `schema.prisma` al estado previo y `npx prisma generate`

---

## 5. Después de aplicar la migración con éxito

Actualizar documentación:

- [ ] `docs/fundamentos/parametrizacion/ADMIN-PARAMETROS.md` §4 — retirar sección de `ObservabilitySettings`
- [ ] `docs/fundamentos/parametrizacion/ADMIN-PARAMETROS.md` §6 — retirar fila de `k1..k4`
- [ ] `docs/fundamentos/PLAN-CIERRE-HALLAZGOS.md` — marcar H-01, H-02, H-03 como **Cerrados**
- [ ] `docs/fundamentos/README.md` Historial — añadir entrada con fecha de aplicación
- [ ] Regenerar documentación autogenerada:
  ```bash
  bash docs/fundamentos/scripts/regenerate_all.sh
  ```

---

## 6. Dependencias y orden

- Los cambios en código del ADR-0015 (eliminación de archivos experimentales) **ya están aplicados** y no dependen de esta migración
- Los cambios del ADR-0014 y ADR-0016 van **juntos en una única migración Prisma** para reducir riesgos y minimizar ventanas de mantenimiento
- No hay dependencias cruzadas con otras migraciones pendientes al momento de redactar este plan

---

## 7. Resumen ejecutivo

| Elemento | Qué se hace | Ubicación en schema |
|---|---|---|
| `ObservabilitySettings` | Eliminar modelo completo | Líneas 851-863 |
| Relación inversa en `Organization` | Eliminar la línea de relación con `ObservabilitySettings` | Dentro del modelo `Organization` |
| `VehicleConfiguration.k1` | Eliminar columna | Línea 1588 |
| `VehicleConfiguration.k2` | Eliminar columna | Línea 1589 |
| `VehicleConfiguration.k3` | Eliminar columna | Línea 1590 |
| `VehicleConfiguration.k4` | Eliminar columna | Línea 1591 |

**Tiempo estimado:** 15 minutos en local + 10 minutos en producción si todo va bien.
**Riesgo:** bajo, siempre que la verificación previa de valores atípicos en `k1..k4` dé 0.
