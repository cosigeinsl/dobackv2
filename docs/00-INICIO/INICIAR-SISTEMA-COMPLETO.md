# Inicio del sistema DobackSoft V3 — referencia completa

Documento único: **todo** lo que hacen `iniciar.ps1` (Windows) e `iniciar.sh` (macOS/Linux), en el mismo orden de ejecución.

| Plataforma | Comando |
|------------|---------|
| Windows | `.\iniciar.ps1` (PowerShell, raíz del repo) |
| macOS / Linux | `./iniciar.sh` |

**Puertos fijos (no cambiar):** backend **9998**, frontend **5174**.

---

## 1. Paso [0] — Liberar puertos

Solo se tocan **9998** y **5174** (no se matan “todos los Node”).

| Windows | macOS/Linux |
|---------|-------------|
| `netstat -ano` (job con timeout ~5 s; si falla, se omite la liberación y se continúa) | `lsof -ti :9998` y `:5174` |
| `Stop-Process` + `taskkill /F /T /PID` | `kill` → espera → `kill -9` si sigue ocupado |

Varios procesos en el mismo puerto: en bash se hace `kill $PIDS` (varios PID).

---

## 2. Paso [0.5] — Limpieza de cachés y artefactos

| Qué | Ruta |
|-----|------|
| Caché ts-node-dev | `backend/.ts-node-dev` |
| Caché TypeScript/ts-node | `backend/node_modules/.cache/ts-node` |
| Caché Node (backend) | `backend/node_modules/.cache` (entero; incluye lo anterior si existía) |
| Caché Vite | `frontend/node_modules/.vite` |
| Build frontend | `frontend/dist` |
| Logs antiguos | `logs/*.log` con antigüedad **> 7 días** |

Si no existe una ruta, se omite sin error.

---

## 3. Paso [1] — Estructura

Comprueba que existan los directorios `backend/` y `frontend/`. Si no, **exit 1**.

---

## 4. Pasos [2] y [3] — Node y npm

- `node --version` y `npm --version` deben existir.
- Si falta Node: mensaje con enlace nodejs.org (en Mac también se menciona `brew install node`).

---

## 5. Paso [4] — Segunda pasada de puertos

Vuelve a comprobar 9998 y 5174; si algo sigue ocupado, fuerza liberación (misma lógica que [0]). En Windows, si `netstat` hace timeout otra vez, se informa y se sigue.

---

## 6. Paso [5] — `.env` y variables críticas

Archivos considerados (cualquiera de los dos puede bastar):

- Raíz: `.env`
- Backend: `backend/.env`

Se busca que existan líneas no comentadas del estilo `VAR=...` para:

- `JWT_SECRET`
- `JWT_REFRESH_SECRET`
- `DATABASE_URL`

Si no hay ningún `.env`, **warning**. Si falta alguna variable, **warning** (no detiene el script).

---

## 7. Paso [5.5] — Prisma Client

- Schema obligatorio: `prisma/schema.prisma` en la **raíz del repo** (no en `backend/prisma/`).
- **Windows:** si ya existe `backend/node_modules/.prisma/client/query_engine-windows.dll.node`, **no** ejecuta `prisma generate` (evita EPERM con el engine en uso).
- **macOS/Linux:** si existe cualquier `query_engine*` bajo `backend/node_modules/.prisma/client/`, **omite** `generate`.
- Si hay que generar: **solo desde `backend/`** (`npx prisma validate|generate --schema=../prisma/schema.prisma`) para usar Prisma 6 del proyecto; no usar `npx prisma` en la raíz (puede instalar Prisma 7 y fallar).

---

## 8. Paso [6] — Dependencias npm

| Carpeta | Si falta `node_modules` |
|---------|-------------------------|
| `backend/` | `npm install` |
| `frontend/` | `npm install --legacy-peer-deps` |

---

## 9. Paso [6.5] — OpenAPI / Swagger

Si existe `backend/src/openapi.json`:

- Crea `backend/dist/src/` si hace falta.
- Copia a `backend/dist/src/openapi.json`.

Si no existe el origen, mensaje de “Swagger opcional”.

---

## 10. Paso [7] — Logs

- Crea `logs/` si no existe.
- Nombres: `logs/backend_YYYYMMDD_HHMMSS.log` y `logs/frontend_YYYYMMDD_HHMMSS.log`.

---

## 11. Pasos [8] y [9] — Backend y Frontend

| | Backend | Frontend |
|---|---------|----------|
| Directorio | `backend/` | `frontend/` |
| Comando | `npm run dev` | `npm run dev` |
| Puerto | 9998 | 5174 |

**Modo backend:** sin watch (equivalente a “no reinicia al guardar”; ingesta larga más estable). Para reinicios al guardar: manualmente `cd backend && npm run dev:watch`.

**Dónde corre:**

- **Windows:** dos ventanas **PowerShell** (scripts temporales en `%TEMP%`, UTF-8/chcp 65001).
- **macOS:** **Terminal.app** vía `osascript` → `do script bash '...'`; si falla, fallback en segundo plano.
- **Linux:** `gnome-terminal` → `xterm` → fallback background.

Salida de cada servicio: **tee** al log correspondiente.

---

## 12. Paso [10] — Espera inicial

~**10 s** antes de los health checks.

---

## 13. Paso [11] — Comprobación HTTP

Hasta **3 intentos** por servicio, **5 s** de timeout, **5 s** entre intentos si falla.

| Servicio | URL |
|----------|-----|
| Backend | `http://localhost:9998/health` |
| Frontend | `http://localhost:5174` (raíz) |

Windows usa `Invoke-WebRequest`; Unix usa `curl -sf`.

---

## 14. Paso [12] — Navegador

Si el frontend respondió: abre `http://localhost:5174` (Windows `Start-Process`; Mac `open`; Linux `xdg-open` / `sensible-browser`).

---

## 15. Resumen final (consola que lanzó el script)

Impreso al terminar:

- URLs: Frontend, Backend API, Swagger (`/api-docs/`), Health.
- **Credenciales típicas tras seed** (ejemplos; pueden variar según tu BD):
  - CMadrid: `admin@cmadrid.com` / `admin123`, `manager@cmadrid.com` / `admin123`
  - Demo: `admin@demo.com` / `admin123`, `manager@demo.com` / `admin123`
  - Formación: `admin@formacion.com` / `admin123`, `manager@formacion.com` / `admin123`
  - Pruebas (si usaste createTestOrganization): `usuario@pruebas.com` / `user123`
- Rutas de los dos logs.
- Lista de “optimizaciones aplicadas” (cachés, puertos, dist, Prisma, logs >7 días, backend sin watch).
- **Windows:** cerrar ventanas PowerShell para detener; **Unix:** cerrar pestañas de terminal o `pkill -f 'npm run dev'` (cuidado: puede afectar otros proyectos).
- **Explorador de archivos (IDE):** tras borrar cachés/dist, si no ves cambios, refrescar el árbol (p. ej. F5).
- Archivo marcadora: **`.iniciar.lastrun`** (timestamp ISO) en la raíz del repo.

---

## 16. Diferencias menores Windows vs Unix

| Tema | Windows | macOS/Linux |
|------|---------|-------------|
| Liberación puertos | netstat + taskkill | lsof + kill |
| Prisma “ya generado” | `.dll.node` específico | cualquier `query_engine*` |
| Terminal | PowerShell nueva ventana | Terminal.app / gnome-terminal / xterm |
| UTF-8 consola | chcp 65001 | Terminal suele UTF-8 por defecto |

La **lógica de negocio** (pasos, puertos, limpieza, env, Prisma condicional, openapi, health, browser) es la misma.

---

## 17. Requisitos previos (fuera del script)

- PostgreSQL (u otra BD según `DATABASE_URL`) accesible.
- Variables en `.env` correctas para tu entorno.
- Opcional: seed de usuarios para las credenciales de ejemplo.

---

## 18. Comandos útiles manuales

```bash
# Tras arrancar con iniciar.ps1 o ./iniciar.sh — smoke test (GET /health → 200)
npm run test:smoke
# Incluye comprobación del frontend :5174
npm run test:smoke:full

# Backend con watch (reinicio al guardar)
cd backend && npm run dev:watch

# Ver últimos logs
ls -lt logs/*.log | head

# Health manual
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:9998/health
```

---

## 19. Checklist “todo listo” (primera vez o máquina nueva)

1. **`.env`** en la raíz (desde `env.example`); `DATABASE_URL` coherente con tu PostgreSQL.
2. **PostgreSQL + PostGIS** en `localhost:5432` (o ajustá el puerto en `DATABASE_URL`). Opción rápida con Docker:
   - `npm run dev:db` (usa `docker-compose.postgres-local.yml`: usuario `dobacksoft`, contraseña `password`, BD `dobacksoft`).
   - `npm run dev:migrate` (aplica migraciones Prisma).
3. **Redis** (opcional): `docker compose -f docker-compose.dev.yml up -d`.
4. **Raíz del repo:** `npm install` (evita fallos de `prisma generate` por dependencias rotas en `package.json` de la raíz).
5. **Backend:** `cd backend && npm install && npm run prisma:generate`.
6. **Arranque:** `.\iniciar.ps1` o `./iniciar.sh`.
7. **Verificación:** `npm run test:smoke` o `npm run test:smoke:full`.

**Un solo comando (con Docker):** `npm run run:all` — levanta PostgreSQL, migra, genera cliente; si el backend ya corre en 9998 y el frontend en 5174, ejecuta también el smoke completo.

**Nota:** Si `GET /health` devuelve **503**, el backend no llega a la base de datos: revisá `DATABASE_URL` y que PostgreSQL esté arriba.

---

*Última alineación con `iniciar.ps1` e `iniciar.sh` — referencia para “absolutamente todo” el flujo de inicio local.*
