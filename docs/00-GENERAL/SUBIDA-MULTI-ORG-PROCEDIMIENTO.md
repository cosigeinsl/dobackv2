# Procedimiento de Subida Multi-Organización

**Fecha:** 2026-02-10  
**Objetivo:** Guía para subir datos de varias organizaciones (ej. 6 meses de Madrid, otras ciudades) de forma segura y correcta.

---

## Endpoints de subida

| Endpoint | Uso | organizationId |
|----------|-----|----------------|
| `POST /api/upload-unified/unified` | **Recomendado** | `req.orgId` (requireOrg) |
| `POST /api/sesion/upload` | Alternativo (formulario 4 archivos) | `req.orgId` (requireOrg) |
| `POST /api/admin/process-all-cmadrid`, `POST /api/admin/regenerate-all-events` | Batch servidor/scripts (ADMIN/MANAGER) | `requireOrg` + JWT (`uploadOps` vía `admin.ts`) |

**Todos los endpoints protegidos** usan `authenticate` + `requireOrg`, por lo que `organizationId` se asigna automáticamente según el usuario y el contexto.

---

## Flujo por rol

### Usuario MANAGER

- Solo puede subir a **su propia organización**.
- No se puede especificar `organizationId` en query/body.
- `req.orgId` = `user.organizationId`.

### Usuario ADMIN

- Puede subir a **cualquier organización**.
- Para subir a otra org: añadir `?organizationId=UUID` en la URL, o enviar header `X-Organization-ID: UUID`.
- Ejemplo: `POST /api/upload-unified/unified?organizationId=xxx-xxx-xxx`

---

## Procedimiento recomendado para subida masiva

### 1. Preparar base de datos limpia

```powershell
# Desde raíz del proyecto
npx prisma migrate status --schema=prisma/schema.prisma

# Si hay migraciones pendientes
cd backend
npm run prisma:migrate

# Opcional: reset completo (desarrollo/staging)
npx prisma migrate reset --schema=../prisma/schema.prisma
# Ejecuta seed automáticamente
```

### 2. Crear organizaciones destino

- Madrid, otras ciudades, org "solo ascensos", etc.
- Activar `formacionHabilitada` en Admin para las orgs que usen formación.
- **Carpetas de ingesta:** Para subida masiva por carpeta, crear subcarpetas bajo `INGESTION_DATA_FOLDER` (o `backend/data/datosDoback`): `CMadrid/`, `demo/`, `Formacion/`. El nombre debe coincidir con el mapeo en `IngestionService.getFolderNameForOrganization` (CMadrid, Demo, Formación).

### 3. Crear usuarios por organización

- Un ADMIN global (puede subir a cualquier org).
- MANAGER por org (solo suben a su org).

### 4. Auditoría previa (opcional)

```powershell
cd backend
npm run audit:case-studies-org
```

Comprueba que no hay `case_studies` con `organization_id` NULL. Si los hay, ejecutar con `--fix`.

### 5. Subir datos por lote

**Opción A: Frontend (Usuario MANAGER)**

- Iniciar sesión como MANAGER de la org correspondiente.
- Ir a la página de subida.
- Subir archivos (formato Doback: `TIPO_DOBACK###_YYYYMMDD.txt`).

**Opción B: cURL (Usuario ADMIN)**

```bash
# Subir a Madrid (reemplazar ORG_ID_MADRID y JWT)
curl -X POST "http://localhost:9998/api/upload-unified/unified?organizationId=ORG_ID_MADRID" \
  -H "Authorization: Bearer JWT_TOKEN" \
  -F "files=@ESTABILIDAD_DOBACK028_20250801.txt" \
  -F "files=@GPS_DOBACK028_20250801.txt" \
  -F "files=@ROTATIVO_DOBACK028_20250801.txt"
```

**Opción C: Script automatizado**

- Iterar por carpetas/orgs y llamar al endpoint con el `organizationId` correcto.
- Usar el mismo JWT de un usuario ADMIN.

### 6. Verificación post-subida

```powershell
cd backend
npm run validate:post-upload
```

- Muestra sesiones por organización.
- Detecta sesiones huérfanas (sin Vehicle/User válido).
- Comprobar también en Panel o en la API filtrando por `organizationId`.

---

## Garantías de integridad

- **Session:** Siempre tiene `organizationId` (obligatorio en schema).
- **case_studies:** `organization_id` obligatorio desde migración 20260210160000.
- **students, evaluations, student_exercises:** Siempre tienen `organization_id`.

Todas las rutas de subida usan `req.orgId` asignado por `requireOrg`; no se lee `organizationId` de query/body en handlers salvo para el override de ADMIN.

---

## Referencias

- [API_UPLOAD.md](../API_UPLOAD.md) — Especificación detallada del endpoint
- [FORMACION-ORGANIZACIONES-ANALISIS.md](FORMACION-ORGANIZACIONES-ANALISIS.md) — Modelo de formación
- [AGENTS.md](../../AGENTS.md) — Reglas de multi-tenant y auth
