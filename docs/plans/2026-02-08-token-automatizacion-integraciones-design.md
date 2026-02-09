# Diseño: Uso del token de login para automatización e integraciones

**Fecha:** 2026-02-08  
**Objetivo:** Aprovechar la respuesta de login (user + access_token + refresh_token) para (1) automatizar pruebas y llamadas a la API y (2) integraciones headless (reportes, otros sistemas).  
**Contexto:** Respuesta de `POST /api/auth/login`: `data.access_token`, `data.refresh_token`, `data.user` (id, email, role, organizationId, organizationName).

---

## 1. Alcance y criterios de éxito

**Opción 1 — Automatización y pruebas**  
- Scripts (PowerShell, Node, curl) o Postman/Swagger que obtienen token una vez y llaman a varios endpoints.  
- Éxito: poder ejecutar un script que haga login, guarde el token y ejecute N llamadas (p. ej. GET /api/dashboard/metrics, GET /api/parks) sin intervención manual.

**Opción 2 — Integraciones headless**  
- Un proceso (cron, servicio, otro sistema) que hace login, usa `access_token` (y `refresh_token` cuando caduque) para llamar a la API (p. ej. generar reporte PDF, exportar datos) y enviar resultado por email o guardarlo.  
- Éxito: reporte automático diario o integración con otra app sin abrir el navegador.

**Restricciones:** No commitear tokens ni credenciales; usar variables de entorno o archivos ignorados por git. Backend en 9998; auth por Bearer (header `Authorization: Bearer <access_token>`).

---

## 2. Flujo de datos y arquitectura

**Flujo estándar**  
1. **Login:** `POST /api/auth/login` con `{ "email": "...", "password": "..." }` → respuesta con `data.access_token` y `data.refresh_token`.  
2. **Llamadas:** Todas las peticiones a `/api/*` (excepto auth público) llevan header `Authorization: Bearer <access_token>`.  
3. **Organización:** Para usuario MANAGER el backend usa la org del usuario; para ADMIN se puede pasar `organizationId` en query/body (middleware `requireOrg`). En scripts suele bastar con el token (org ya va en el JWT).

**Renovación (integraciones de larga duración)**  
- Cuando `access_token` expire (401), llamar a `POST /api/auth/refresh-token` con body `{ "refresh_token": "<data.refresh_token>" }` → nueva respuesta con `data.access_token` (y opcionalmente nuevo `refresh_token`).  
- Guardar el nuevo token y reintentar la petición que falló.

**Dónde guardar tokens en automatización**  
- **Scripts puntuales:** variable en memoria; opcionalmente escribir a un archivo temporal (ej. `.env.local` o `token.txt`) que esté en `.gitignore`.  
- **Cron/servicio:** variables de entorno (ej. `DOBACK_ACCESS_TOKEN`, `DOBACK_REFRESH_TOKEN`) o un archivo de credenciales fuera del repo. Nunca en el código.

---

## 3. Componentes y opciones de implementación

**3.1 Scripts de prueba / automatización (Opción 1)**  
- **PowerShell:** `Invoke-RestMethod` para POST login y GET con header `Authorization`. Guardar token en `$env:DOBACK_TOKEN` o en archivo.  
- **Node (script en repo o en `scripts/`):** `fetch` o `axios`: POST login → extraer `data.access_token` → llamar a los endpoints necesarios con el header. Útil para CI o para probar varios endpoints en secuencia.  
- **Postman:** Colección con request de login que guarda `data.access_token` en variable de colección; el resto de requests usan `Authorization: Bearer {{access_token}}`.  
- **Swagger:** Ya documentado: Authorize con el valor de `data.access_token`; "Probar todos" o ejecutar manualmente cada endpoint.

**3.2 Integraciones headless (Opción 2)**  
- **Cron/scheduled task (Windows/Linux):**  
  - Script que hace login (o usa refresh si ya tiene refresh_token), obtiene `access_token`, llama p. ej. a `POST /api/pdf-export/dashboard-pdf` o a los endpoints de reportes, y guarda el PDF o envía por email.  
- **Servicio externo (Zapier, n8n, otro backend):**  
  - Mismo flujo: login (o refresh) → Bearer en cabecera → llamadas a la API.  
- **Recomendación:** Un pequeño módulo o script reutilizable “api-client” que: (a) login con email/password y devuelva `{ access_token, refresh_token }`; (b) opcionalmente “getValidToken()” que devuelve access_token y, si recibe 401, hace refresh y reintenta. Así tanto un script de pruebas como un cron pueden usar la misma lógica.

---

## 4. Manejo de errores y seguridad

- **401 en una llamada:** Considerar token expirado; usar `refresh_token` para obtener nuevo `access_token` y reintentar (una vez). Si refresh falla, hacer login de nuevo con credenciales.  
- **429 (rate limit):** En login/register hay límite; en scripts no abusar de login (mejor un login y muchas llamadas, o refresh).  
- **Credenciales:** Usar variables de entorno (ej. `DOBACK_API_EMAIL`, `DOBACK_API_PASSWORD`) o archivo fuera del repo. En el repo solo ejemplos con placeholders (`email: "your@email.com"`).  
- **Entorno:** Preferir usuario/org de demo o dedicado para automatización (ej. `admin@demo.com` en dev); en producción usar cuenta de servicio con rol adecuado y permisos mínimos.

---

## 5. Siguiente paso (implementación)

- **Mínimo viable Opción 1:** Un script (PowerShell o Node) en `scripts/` que: lee email/password de env, hace POST login, imprime o guarda `access_token` y hace 1–2 GET de ejemplo (ej. `/api/health`, `/api/dashboard/metrics`). Documentar en README o en este doc el uso.  
- **Mínimo viable Opción 2:** Mismo script ampliado para aceptar un “comando” (ej. `--report-pdf`); si es reporte, después del login llama al endpoint de export PDF y guarda el archivo. Opcional: refresco de token si la respuesta es 401.  
- **DoD:** Script(s) en `scripts/`, no commitear secrets; documentación de variables de entorno y ejemplo de uso en este plan o en `docs/00-GENERAL/` si se convierte en referencia oficial.

Si quieres, el siguiente paso puede ser escribir ese script mínimo (PowerShell o Node) y la lista exacta de variables de entorno a usar.
