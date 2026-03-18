# Guía de auditoría multi-tenant — StabilSafe V3

**Versión:** 1.0  
**Objetivo:** Detectar fugas de aislamiento entre organizaciones (`organizationId` / `req.orgId`) en handlers, servicios, SQL crudo y workers.  
**Relacionado:** [SSOT-INVARIANTES-DOMINIO-V3.md](SSOT-INVARIANTES-DOMINIO-V3.md) (MT-1 a MT-3), plan unificado §3.10.

---

## 1. Regla de oro

Todo listado de datos de negocio debe estar acotado por la organización del contexto actual (HTTP: `req.orgId`; jobs: `organizationId` explícito en el job o derivado de entidad padre).

---

## 2. Búsquedas automáticas (desde raíz del repo)

**Script integrado (routes):** desde `backend`:

```bash
npm run audit:tenant-routes-hints
```

(Ignora apariciones en comentarios `//` en la misma línea; revisar bloques `/* */` y archivos fuera de `routes/` a mano.)

Ejecutar en PowerShell o bash y **revisar manualmente** cada hallazgo (falsos positivos frecuentes en migraciones y tests).

### 2.1 SQL crudo sin filtro obvio

```bash
# Archivos con queryRaw / executeRaw (revisar que incluyan org o session acotada)
rg "\$queryRaw|\$executeRaw" backend/src --glob "*.ts"
```

Patrones a vigilar:

- `SELECT` amplios sin `WHERE organization_id = ...` o join a `Session`/`Vehicle` con org.
- `Unsafe` solo en scripts; en rutas de producto debe evitarse.

### 2.2 Handlers que lean organizationId de query/body

```bash
rg "req\.query\.organizationId|req\.body\.organizationId" backend/src/routes --glob "*.ts"
```

**Esperado:** casi ningún uso fuera de middleware o rutas ADMIN documentadas.

### 2.3 findMany / findFirst en servicios compartidos

Revisar servicios usados por rutas públicas o por workers: que el `where` incluya cadena hasta `organizationId` o `session.organizationId`.

Workers a revisar de forma prioritaria:

- `backend/src/workers/reportWorker.ts`
- Cualquier consumer que reciba solo `reportId` o `userId` sin org (debe resolver org desde el reporte).

---

## 3. Checklist manual por PR (muestra)

| Pregunta | Sí / No |
| -------- | ------- |
| ¿La ruta nueva usa `authenticate` + `requireOrg`? | |
| ¿Todas las consultas Prisma filtran por org o por FK que implica org única? | |
| ¿Hay `$queryRaw`? ¿Incluye parámetro de org? | |
| ¿Exportación CSV/PDF usa los mismos filtros que la vista? | |

---

## 4. Endurecimiento CI (recomendación)

- Job que falle si se añade `req.query.organizationId` en `backend/src/routes` salvo lista blanca en `requireOrg` o archivos exentos documentados.
- Opcional: contador de `$queryRawUnsafe` en `backend/src` (excl. scripts) → umbral 0 en rutas.

---

## 5. Frecuencia sugerida

- **Cada PR** que toque rutas o repositorios multi-tenant: checklist §3.
- **Trimestral:** pasada completa §2 + revisión de workers nuevos.

---

*Documento operativo; actualizar lista blanca si el proyecto la define por escrito.*
