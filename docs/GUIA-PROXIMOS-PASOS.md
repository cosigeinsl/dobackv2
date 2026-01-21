# 📋 GUÍA DETALLADA: PRÓXIMOS PASOS RECOMENDADOS

**Fecha:** 2025-01-19  
**Objetivo:** Mejorar la calidad y confiabilidad del sistema DobackSoft V3

---

## 1. 🔄 APLICAR MIGRACIONES DE PRISMA

### ¿Qué son las migraciones?

Las migraciones de Prisma son scripts que sincronizan el schema de la base de datos con el código. Cuando cambias el schema (`prisma/schema.prisma`), necesitas aplicar esos cambios a la BD.

### ¿Por qué es necesario?

Los tests de integración están fallando porque:
- El schema de Prisma define columnas en **camelCase** (`organizationId`, `vehicleId`)
- La base de datos puede tener columnas en **snake_case** (`organization_id`, `vehicle_id`)
- O las migraciones no se han aplicado correctamente

### Cómo aplicarlas

#### Paso 1: Verificar el estado actual

```bash
cd backend
npx prisma migrate status
```

Esto te mostrará qué migraciones están aplicadas y cuáles faltan.

#### Paso 2: Aplicar migraciones

```bash
# Opción A: Desarrollo (crea nuevas migraciones si hay cambios)
npx prisma migrate dev

# Opción B: Solo aplicar migraciones existentes (producción/test)
npx prisma migrate deploy
```

#### Paso 3: Regenerar Prisma Client

```bash
npx prisma generate
```

### ⚠️ IMPORTANTE

- **En desarrollo:** Usa `migrate dev` (puede crear nuevas migraciones)
- **En producción/test:** Usa `migrate deploy` (solo aplica migraciones existentes)
- **Siempre regenera:** `prisma generate` después de cambios en el schema

### Verificación

```bash
# Verificar que Prisma Client esté generado
npx prisma validate

# Ver estructura de la BD
npx prisma studio
```

---

## 2. 🗄️ CONFIGURAR BD DE TEST SEPARADA

### ¿Por qué una BD separada?

Los tests de integración necesitan:
- **Aislamiento:** No afectar datos de desarrollo/producción
- **Limpieza:** Poder borrar y recrear datos sin miedo
- **Velocidad:** Ejecutarse rápidamente sin conflictos

### Opción A: Base de Datos PostgreSQL Separada (Recomendado)

#### Paso 1: Crear base de datos de test

```sql
-- Conectarse a PostgreSQL
psql -U postgres

-- Crear base de datos de test
CREATE DATABASE dobacksoft_test;

-- Verificar que se creó
\l
```

#### Paso 2: Configurar variables de entorno

Crear archivo `backend/.env.test`:

```env
# Base de datos de test
DATABASE_URL=postgresql://postgres:cosigein@localhost:5432/dobacksoft_test?schema=public

# Otras variables de test
JWT_SECRET=test-secret-key
NODE_ENV=test
```

#### Paso 3: Aplicar migraciones en BD de test

```bash
cd backend

# Aplicar migraciones en BD de test
DATABASE_URL=postgresql://postgres:cosigein@localhost:5432/dobacksoft_test?schema=public npx prisma migrate deploy

# O usar el archivo .env.test
cp .env.test .env
npx prisma migrate deploy
```

#### Paso 4: Configurar Jest para usar BD de test

Modificar `backend/jest.setup.ts`:

```typescript
// Usar BD de test si existe, sino usar la de desarrollo
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 
  'postgresql://postgres:cosigein@localhost:5432/dobacksoft_test?schema=public';
```

### Opción B: Docker para BD de Test (Alternativa)

#### Paso 1: Crear contenedor PostgreSQL para tests

```bash
# Crear contenedor de PostgreSQL para tests
docker run --name postgres-test \
  -e POSTGRES_PASSWORD=test123 \
  -e POSTGRES_DB=dobacksoft_test \
  -p 5433:5432 \
  -d postgres:15

# Verificar que está corriendo
docker ps
```

#### Paso 2: Configurar conexión

```env
# .env.test
DATABASE_URL=postgresql://postgres:test123@localhost:5433/dobacksoft_test?schema=public
```

### Opción C: Usar SQLite en Memoria (Solo para tests simples)

Modificar `prisma/schema.prisma` temporalmente para tests:

```prisma
datasource db {
  provider = "sqlite"
  url      = "file::memory:?cache=shared"
}
```

**⚠️ No recomendado:** SQLite tiene limitaciones y puede causar problemas con tipos de datos de PostgreSQL.

### Verificación

```bash
# Ejecutar tests de integración
cd backend
npm test -- --testPathPattern=integration

# Verificar que no afectan la BD de desarrollo
npx prisma studio --schema=prisma/schema.prisma
```

---

## 3. 🔧 REEMPLAZAR console.log CRÍTICOS

### ¿Qué archivos son críticos?

**CRÍTICOS (código de producción):**
- `backend/src/services/**/*.ts` - Servicios principales
- `backend/src/controllers/**/*.ts` - Controladores
- `backend/src/middleware/**/*.ts` - Middleware
- `backend/src/routes/**/*.ts` - Rutas

**NO CRÍTICOS (scripts de análisis):**
- `backend/src/scripts/**/*.ts` - Scripts de análisis/auditoría
- Estos pueden mantener `console.log` si es necesario

### Cómo reemplazar

#### Paso 1: Identificar archivos críticos con console.log

```bash
cd backend
# Buscar console.log en código de producción (excluyendo scripts)
grep -r "console\.log" src/services src/controllers src/middleware src/routes
```

#### Paso 2: Reemplazar manualmente

**ANTES:**
```typescript
console.log('Usuario autenticado:', user.email);
console.error('Error al procesar:', error);
```

**DESPUÉS:**
```typescript
import { logger } from '../utils/logger';

logger.info('Usuario autenticado', { email: user.email });
logger.error('Error al procesar', { error });
```

#### Paso 3: Usar el logger correctamente

```typescript
// ✅ CORRECTO
import { logger } from '../utils/logger';

// Info general
logger.info('Operación completada', { userId, action });

// Errores
logger.error('Error crítico', { error, context });

// Warnings
logger.warn('Advertencia', { message, data });

// Debug (solo en desarrollo)
logger.debug('Información de debug', { details });
```

#### Paso 4: Crear script de reemplazo automático (Opcional)

Crear `scripts/utils/reemplazar-console-logs.ps1`:

```powershell
# Script para reemplazar console.log por logger
# ⚠️ Revisar manualmente después de ejecutar

$files = Get-ChildItem -Path "backend\src\services" -Recurse -Include *.ts

foreach ($file in $files) {
    $content = Get-Content $file.FullName -Raw
    if ($content -match "console\.log") {
        Write-Host "Revisar: $($file.FullName)"
        # Aquí podrías hacer reemplazos automáticos, pero es mejor manual
    }
}
```

### Prioridad de reemplazo

1. **Alta:** Servicios críticos (AuthService, VehicleService, EventService)
2. **Media:** Controladores y middleware
3. **Baja:** Scripts de análisis (pueden mantener console.log)

### Verificación

```bash
# Verificar que no queden console.log en código crítico
cd backend
.\scripts\analisis\detectar-console-logs.ps1

# Revisar el reporte
cat temp\console-logs-report.json
```

---

## 4. 📝 HABILITAR TYPESCRIPT STRICT MODE

### ¿Qué es strict mode?

TypeScript strict mode activa todas las verificaciones de tipo estrictas:
- `strict: true` - Activa todas las verificaciones
- `noImplicitAny: true` - No permite `any` implícito
- `strictNullChecks: true` - Verifica null/undefined
- `strictFunctionTypes: true` - Verifica tipos de funciones

### ¿Por qué hacerlo gradualmente?

Activar `strict: true` de golpe puede causar **cientos de errores** porque el código actual no está preparado.

### Plan gradual

#### Fase 1: Habilitar verificaciones básicas

Modificar `backend/tsconfig.json`:

```json
{
  "compilerOptions": {
    "strict": false,  // Mantener false por ahora
    "noImplicitAny": true,  // ✅ Activar primero
    "strictNullChecks": false,  // Activar después
    "strictFunctionTypes": false,  // Activar después
    // ... resto de opciones
  }
}
```

#### Fase 2: Corregir errores de `noImplicitAny`

```bash
# Ver errores
cd backend
npm run build

# Corregir uno por uno
# Ejemplo:
# ANTES: function process(data) { ... }
# DESPUÉS: function process(data: ProcessData) { ... }
```

#### Fase 3: Activar `strictNullChecks`

```json
{
  "compilerOptions": {
    "noImplicitAny": true,
    "strictNullChecks": true,  // ✅ Activar ahora
    // ...
  }
}
```

Corregir errores agregando verificaciones de null:

```typescript
// ANTES
function getUser(id: string) {
  return users.find(u => u.id === id);  // Puede ser undefined
}

// DESPUÉS
function getUser(id: string): User | undefined {
  return users.find(u => u.id === id);
}

// O con verificación
function getUser(id: string): User {
  const user = users.find(u => u.id === id);
  if (!user) {
    throw new Error('User not found');
  }
  return user;
}
```

#### Fase 4: Activar `strict: true`

Una vez corregidos los errores anteriores:

```json
{
  "compilerOptions": {
    "strict": true,  // ✅ Activar todo
    // ...
  }
}
```

### Estrategia por archivo

1. **Empezar con archivos nuevos:** Todos los archivos nuevos deben cumplir strict mode
2. **Migrar servicios críticos:** AuthService, VehicleService, etc.
3. **Migrar controladores:** Uno por uno
4. **Migrar el resto:** Scripts, utils, etc.

### Configuración recomendada final

```json
{
  "compilerOptions": {
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true,
    "strictFunctionTypes": true,
    "strictBindCallApply": true,
    "strictPropertyInitialization": true,
    "noImplicitThis": true,
    "alwaysStrict": true,
    // ... resto
  }
}
```

### Verificación

```bash
# Ver errores de TypeScript
cd backend
npm run build

# Ver errores específicos
npx tsc --noEmit

# Ver errores con más detalle
npx tsc --noEmit --pretty
```

---

## 📊 RESUMEN DE PRIORIDADES

### Prioridad ALTA (Hacer primero)
1. ✅ **Aplicar migraciones de Prisma** - Soluciona tests de integración
2. ✅ **Configurar BD de test** - Permite ejecutar tests sin riesgo

### Prioridad MEDIA (Hacer después)
3. ✅ **Reemplazar console.log críticos** - Mejora debugging y sigue reglas
4. ✅ **Habilitar TypeScript strict mode** - Mejora calidad de código

---

## 🛠️ COMANDOS RÁPIDOS

```bash
# 1. Aplicar migraciones
cd backend
npx prisma migrate dev
npx prisma generate

# 2. Configurar BD de test
createdb dobacksoft_test
DATABASE_URL=postgresql://postgres:password@localhost:5432/dobacksoft_test npx prisma migrate deploy

# 3. Verificar console.log
.\scripts\analisis\detectar-console-logs.ps1

# 4. Verificar TypeScript
npm run build
npx tsc --noEmit
```

---

## 📚 RECURSOS ADICIONALES

- [Documentación de Prisma Migrations](https://www.prisma.io/docs/concepts/components/prisma-migrate)
- [TypeScript Strict Mode](https://www.typescriptlang.org/tsconfig#strict)
- [Guía de Logger](backend/src/utils/logger.ts)

---

**Última actualización:** 2025-01-19
