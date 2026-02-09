# Contexto para agentes — Base de datos / Prisma / Migraciones

Subagentes que toquen schema Prisma, migraciones o modelos deben seguir estas reglas. Ver también `backend/AGENTS.md` y raíz `AGENTS.md`.

---

## Prisma y schema

- **Schema:** `prisma/schema.prisma` en la raíz del repo. El cliente se genera con `prisma generate --schema=../prisma/schema.prisma` desde `backend` (o desde raíz con `--schema=prisma/schema.prisma`).
- **Cliente:** importar desde `backend/src/lib/prisma` (o la ruta que use el proyecto). No instanciar PrismaClient en múltiples sitios (singleton).

---

## Naming y convenciones

- Modelos en PascalCase. Campos en camelCase. Tablas en snake_case si Prisma las mapea (según `@@map`).
- Relaciones con organización: modelos que pertenecen a una org deben tener `organizationId` (o equivalente) e índices para consultas por organización.
- Índices/unique: añadir índices para filtros frecuentes (organizationId, vehicleId, fechas); constraints únicos donde la regla de negocio lo exija (evitar duplicados).

---

## Migraciones

- **Nunca** cerrar un PR con migraciones pendientes sin aplicar o sin revisar. Antes de merge: `npx prisma migrate status --schema=prisma/schema.prisma` sin migraciones "pending" no intencionadas.
- Crear migraciones con `prisma migrate dev` (desarrollo); en CI/producción usar `prisma migrate deploy`. No editar migraciones ya aplicadas en historial compartido.
- Comandos desde raíz: `npx prisma migrate status --schema=prisma/schema.prisma`; desde backend: `npm run prisma:migrate` (dev), `npm run prisma:generate` (cliente).

---

## Patrones de deduplicación

- **Eventos de geocerca / eventos genéricos:** si existen tablas de eventos que se pueden duplicar (p. ej. mismo vehículo, misma geocerca, mismo instante), definir constraints únicos o índices únicos compuestos (organizationId, vehicleId, geofenceId, timestamp, …) según regla de negocio, y manejar conflictos en aplicación (upsert o ignorar duplicados) para evitar filas repetidas.
- Documentar en comentarios del schema o en docs cualquier regla de dedupe aplicada.
