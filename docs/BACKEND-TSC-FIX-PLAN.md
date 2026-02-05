# Plan: corregir errores TypeScript en backend (tsc --noEmit)

**Objetivo:** Dejar el backend sin errores al ejecutar `npx tsc --noEmit` en la carpeta `backend`.

**Proyecto:** DobackSoft (backend Node/TypeScript, Prisma, Express).

---

## Cómo comprobar errores (PowerShell)

```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft\backend"; npx tsc --noEmit 2>&1 | Select-Object -First 80
```

En PowerShell no uses `&&`; usa `;` entre comandos.

---

## Reglas del proyecto (obligatorias)

- Un archivo por cambio cuando sea posible; diffs agrupados.
- No hardcodear URLs; usar `frontend/src/config/api.ts` en front y equivalente en back.
- No usar `console.log`; usar `logger` del backend.
- Backend puerto 9998, frontend 5174; no iniciar servidores automáticamente.
- TypeScript estricto; evitar `any` sin justificación.

---

## Fases ya completadas (no repetir)

### Fase 1: Prisma schema
- Modelo `OperationalStateSegment` con `@@map("operational_state_segments")`.
- Modelos `Alert` y `AlertRule` añadidos; migración creada.
- Referencias actualizadas a `prisma.operationalStateSegment`; raw SQL corregido en `KPIsRepository.ts` y demás.

### Fase 2: User/RequestUser en Express
- `RequestUser` definido en `src/types/auth.ts`.
- `Express.Request` extendido con `user?: RequestUser`.
- Middleware de permisos usando `RequestUser`.

### Fase 3: KPIs exports
- `src/services/kpis/index.ts`: exports desde `KPIsCalculatorService`; tipos `StatesResult`, `EventDetail`, `SummaryResult`/`KPISummary` definidos/exportados.

### Fase 4: Severidad
- `eventDetector.ts` y `speedAnalyzer.ts` alineados con `utils/severity.ts`.

### Fase 5: Prisma includes/relations
- `vehicle` → `Vehicle`, `session` → `Session`, `gpsMeasurements` → `GpsMeasurement`, etc. en controladores, servicios y rutas.
- Acceso a propiedades corregido (ej. `session.Vehicle`).

### Fase 6: Prisma CreateInput (connect)
- `SessionService`, `VehicleService`, `UserService`: uso de `connect` para relaciones en lugar de scalars.

### Fase 7 (parcial)
- Algunos fixes puntuales ya hechos (UnifiedAlertsService, chart.ts, tipos telemetría, gestorDeEventos, etc.).

---

## Chunks pendientes (hacer de uno en uno)

Cada chunk es independiente. **Haz solo un chunk por sesión**; al terminar, marca `[x]` y guarda. Si la sesión se cancela, en la siguiente di «sigue el plan» y el agente hará el siguiente chunk sin marcar.

- [x] **Chunk A — config/database.ts**  
  Archivo: `backend/src/config/database.ts`.  
  Arreglar: el resultado de las queries raw es un array; usar `rows[0].active_connections` y `rows[0].count` (o el nombre real de la columna). Revisar líneas ~61 y ~71.

- [x] **Chunk B — config/passport.ts**  
  Archivo: `backend/src/config/passport.ts`.  
  Arreglar: crear Organization y User con Prisma usando `connect` para relaciones; incluir campos requeridos (`updatedAt`, etc.). Revisar líneas ~55, ~67, ~68.

- [x] **Chunk C — config/testDatabase.ts**  
  Archivo: `backend/src/config/testDatabase.ts`.  
  Arreglar: que `TestDatabaseManager` tenga una propiedad `prisma` accesible (o usar la instancia correcta donde se usa `.prisma`). Revisar líneas ~8 y ~79.

- [x] **Chunk D — AuthService: logout, getCurrentUser**  
  Archivo: `backend/src/services/auth.ts` (minúscula).  
  Añadidos `logout` y `getCurrentUser` para que `controllers/auth.ts` no falle.

- [x] **Chunk E — types/auth.ts vs controllers/auth.ts**  
  En `controllers/auth.ts`: verify devuelve `{ success, valid, error }`; refresh devuelve `{ success, data: { token }, error }` según types/auth.

- [x] **Chunk F — AuthController.ts**  
  verify: no usar result.data (result es boolean). logout: no usar result.data (void). getCurrentUser: data = userData. getProfile: usar req.user.id y getCurrentUser; respuesta con user, access_token, refresh_token. Handlers que usan req.user tipados como AuthRequest.

- [x] **Chunk G — req.user en controladores (Admin, AI, auth, AutomatedReports)**  
  Handlers que usan `req.user` tipados con `AuthRequest` en AdminController (createUser, resolveSecurityEvent), AIController (generateExplanation, getChatSessions, createChatSession), auth (getCurrentUser), AutomatedReportsController (getConfig, updateConfig, sendTestReport, executeTaskManually, updateTask, generateManualReport, sendTestAutoReport).

- [ ] **Chunk H — Resto según tsc**  
  Ejecutar `npx tsc --noEmit` en `backend` y corregir los archivos que sigan saliendo: BulkDataProcessorController, IngestionController, PerformanceAlertService, CacheService, AlertService, upload, utils, etc. Un archivo (o grupo lógico) por cambio.

---

## Instrucción para el agente

**Haz solo el siguiente chunk de la lista que tenga `[ ]` (sin marcar).**  
1. Lee el chunk (ej. Chunk A).  
2. Edita solo los archivos indicados.  
3. Ejecuta `npx tsc --noEmit` en `backend` para comprobar.  
4. Marca el chunk con `[x]` en este documento y guarda.  
5. Si queda tiempo y la sesión no se cancela, puedes hacer el siguiente chunk; si no, basta con uno.

No hagas todos los chunks en una sola respuesta; prioriza no cancelarse.

---

## Si la sesión se corta

1. Di «sigue el plan» en una conversación nueva; el agente hará **solo el siguiente chunk** con `[ ]`.
2. O aplica tú el chunk: más abajo está **Código exacto por chunk** con el cambio concreto. Abre el archivo, aplica ese cambio, marca `[x]` ese chunk en la lista de arriba y guarda.

---

## Código exacto por chunk (para aplicar a mano o en 1 orden)

### Chunk D — services/auth.ts

El controlador `controllers/auth.ts` usa `AuthService` de `services/auth.ts` (minúscula). Ese servicio no tiene `logout` ni `getCurrentUser`. Añadir al final de la clase en `backend/src/services/auth.ts`, antes del cierre `}` de la clase:

```ts
    async logout(_token: string): Promise<void> {
        // Solo auditoría si se necesita; el token se invalida en cliente
    }

    async getCurrentUser(userId: string): Promise<{ success: boolean; data?: { id: string; email: string; name: string; role: string; organizationId: string | null; status: string; createdAt: Date; updatedAt: Date }; error?: string }> {
        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) return { success: false, error: 'Usuario no encontrado' };
        return {
            success: true,
            data: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
                organizationId: user.organizationId,
                status: user.status,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
            },
        };
    }
```

### Chunk E — controllers/auth.ts (tipos verify/refresh)

En `backend/src/controllers/auth.ts`:

- **verify**: el tipo `VerifyTokenResponse` exige `valid`. Donde haces `res.json(result)` con el resultado de `verifyToken`, enviar objeto con `valid`. Sustituir el `res.json(result)` del caso éxito por algo como:  
  `res.json({ success: true, valid: !!result?.data, error: (result as any).message });`  
  y en el catch mantener `success: false, valid: false, error: '...'`.

- **refreshToken**: el tipo `RefreshTokenResponse` en types/auth tiene `data?: { token: string }`. El servicio devuelve `data: { access_token, refresh_token }`. Donde haces `res.json(result)`, enviar:  
  `res.json({ success: result.success, data: result.data ? { token: result.data.access_token } : undefined, error: (result as any).message });`
  para que cuadre con el tipo.

### Chunk F — AuthController.ts

Archivo `backend/src/controllers/AuthController.ts`. Los errores suelen ser: `result` es `boolean` o `void` y se usa `.data`; o `req.user` no tiene `id`.  
- Donde `verifyToken` devuelve `boolean`: no usar `result.data`; devolver por ejemplo `res.json({ success: result, valid: result })`.  
- Donde se use `req.user`: el request debe estar tipado como `AuthRequest` (o con `user?: RequestUser`) y usar `req.user!.id` (o `req.user?.id`).  
- Si el tipo `AuthResponse` no tiene `message` ni `token` extra, quitar esas propiedades del objeto que se pasa a `res.json(...)`.

### Chunk G — req.user como RequestUser

En cada controlador que use `req.user.id` o `req.user.role` etc., asegurar que el request esté tipado con `AuthRequest` de `types/auth` (que extiende Request con `user?: RequestUser`). En el archivo del controlador:  
`import { AuthRequest } from '../types/auth';`  
y sustituir `Request` por `AuthRequest` en los handlers que usen `req.user` (ej. `getCurrentUser = async (req: AuthRequest, res: Response) => { ... }`).

### Chunk H — Resto

Ejecutar en PowerShell:  
`cd "c:\Users\Cosigein SL\Desktop\DobackSoft\backend"; npx tsc --noEmit 2>&1 | Select-Object -First 80`  
y corregir el **primer archivo** que aparezca en la salida (un solo archivo por sesión). Repetir en la siguiente sesión hasta 0 errores.

---

*Última actualización: 2026-01-28*
