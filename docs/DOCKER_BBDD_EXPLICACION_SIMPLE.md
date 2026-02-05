# Docker y la base de datos – explicación simple

Es la primera vez que usas Docker, así que esto te aclara la duda principal.

---

## La idea clave: **un puerto = una base de datos**

En **un mismo puerto** solo puede estar escuchando **una** cosa. En este proyecto está configurado así para que puedas tener **las dos** a la vez y verlas en pgAdmin:

| Puerto en tu PC | Quién escucha | Uso en pgAdmin |
|-----------------|---------------|----------------|
| **5432** | PostgreSQL instalado en Windows (“local”) | Servidor **Local** → Host: localhost, Puerto: 5432 |
| **5433** | Contenedor Docker (PostgreSQL del contenedor) | Servidor **Docker** → Host: localhost, Puerto: 5433 |

Así puedes tener **las dos BBDD abiertas a la vez** en pgAdmin: una conexión al 5432 (local) y otra al 5433 (Docker).

**Versión de PostgreSQL:** Tanto la BBDD local como la de Docker usan **PostgreSQL 17** (imagen `postgres:17-alpine` en Docker) para evitar diferencias de versión entre entornos.

---

## Entonces, ¿los cambios en “local” se ven en Docker?

Depende de **a cuál de las dos estás conectado**:

| Situación | ¿Qué pasa? |
|-----------|------------|
| **Solo Docker** en 5432 (lo normal con `iniciardocker.ps1`) | Tu app se conecta a **la BBDD del contenedor**. Todo lo que hagas (insertar, borrar, migraciones) va **solo a Docker**. No hay otra BBDD “local” en juego. |
| **Solo PostgreSQL en Windows** en 5432 (Docker parado) | Tu app se conecta a **la BBDD de Windows**. Los cambios van **solo a esa**. Docker no está corriendo, así que no hay “copia” en Docker. |
| **Dos BBDD distintas** (por ejemplo: Windows en 5432 y Docker en 5433) | Son **dos bases diferentes**. Un cambio en la de 5432 **no** se refleja en la de 5433. No se sincronizan solas. |

Resumen: **si haces un cambio en la BBDD “local” (la que usa tu app en ese momento), en Docker no se hace solo**… **a menos que “local” y Docker sean la misma**: es decir, que tu `.env` apunte a `localhost:5432` y lo que esté en el 5432 sea el contenedor. En ese caso, todo va a Docker y no hay otra BBDD “local” separada.

---

## Cómo saber a cuál te conectas

- **Puerto 5432** (localhost:5432) → **PostgreSQL en Windows** (tu “local”). Tu pgAdmin “Local” usa este.
- **Puerto 5433** (localhost:5433) → **PostgreSQL en Docker** (contenedor). Añade en pgAdmin un servidor “Docker” con puerto 5433 para ver esta.

Si el backend corre **en tu PC** (con `iniciar.ps1`), el `.env` decide: `DATABASE_URL=...@localhost:5432/...` = BBDD local; `...@localhost:5433/...` = BBDD Docker. Si todo corre en Docker (`iniciardocker.ps1`), el backend usa la red interna (`db:5432`) y no depende del puerto 5432/5433 de tu PC.

---

## Si quieres “pasar” datos de una BBDD a la otra

Por ejemplo: tienes datos en PostgreSQL en Windows y quieres que Docker tenga lo mismo (o al revés). Ahí **sí** son dos bases distintas y hay que **copiarlas**:

1. **De Windows → Docker:**  
   Hacer un **backup** de la BBDD de Windows y **restaurarlo** en el contenedor (por ejemplo con `scripts\backup\backup-bbdd-desde-windows.ps1` y `scripts\backup\restore-backup-en-docker.ps1`).  
   Después puedes comprobar que son iguales con el script de comparación (`verificar_bbdd_comparar.ts` y los reportes).

2. **De Docker → Windows:**  
   Hacer un backup **desde el contenedor** (por ejemplo con `docker compose exec db pg_dump ...`) y restaurar ese dump en tu PostgreSQL de Windows.

Mientras no hagas ese backup/restore, los cambios en una BBDD **no** aparecen en la otra.

---

## Cómo ver los datos de la BBDD de Docker

Mientras el contenedor `db` esté en marcha y tu `.env` tenga `DATABASE_URL=...@localhost:5432/dobacksoft`, cualquiera de estas opciones te muestra **la misma base** (la de Docker).

### 1. Prisma Studio (visual, desde el proyecto)

Abre una interfaz web para ver y editar tablas.

Desde la **raíz del proyecto** (donde está el `.env`):

```powershell
cd c:\Users\Cosigein SL\Desktop\DobackSoft
npx prisma studio --schema=prisma/schema.prisma
```

Se abrirá el navegador en **http://localhost:5555**. Ahí verás las tablas (Session, Vehicle, Organization, etc.) y podrás hacer clic en cada una para ver y filtrar los datos.  
Para ver **la BBDD de Docker**, en el `.env` pon `DATABASE_URL=...@localhost:5433/dobacksoft` (puerto 5433) y ejecuta Prisma Studio; para ver la **local** de Windows, pon `...@localhost:5432/...`.

---

### 2. Línea de comandos (psql dentro del contenedor)

Para usar SQL directamente dentro del contenedor:

```powershell
cd c:\Users\Cosigein SL\Desktop\DobackSoft
docker compose exec db psql -U postgres -d dobacksoft
```

(Usa el usuario y la BD que tengas en tu `.env`: `POSTGRES_USER` y `POSTGRES_DB`. Por defecto suelen ser `postgres` y `dobacksoft`.)

Dentro de `psql` puedes usar, por ejemplo:

- `\dt` → listar tablas
- `SELECT * FROM "Session" LIMIT 10;` → ver unas filas de Session
- `\q` → salir

---

### 3. pgAdmin: ver las dos BBDD (local y Docker)

Con la configuración del proyecto, cada BBDD usa un puerto distinto. En pgAdmin puedes tener **dos servidores**:

| Servidor (nombre que quieras) | Host   | Puerto | Base de datos | Usuario / contraseña |
|-------------------------------|--------|--------|---------------|----------------------|
| **Local** (ya lo tienes)      | localhost | **5432** | dobacksoft    | Los de tu PostgreSQL en Windows |
| **Docker** (añadir este)      | localhost | **5433** | dobacksoft    | Los de tu `.env`: `POSTGRES_USER` y `POSTGRES_PASSWORD` |

**Cómo añadir la BBDD de Docker en pgAdmin:**

1. Clic derecho en **Servidores** → **Registrar** → **Servidor**.
2. Pestaña **General:** nombre, por ejemplo **Docker**.
3. Pestaña **Conexión:**
   - **Host:** `localhost`
   - **Puerto:** `5433`
   - **Base de datos:** `dobacksoft` (o el valor de `POSTGRES_DB` en tu `.env`)
   - **Usuario:** el de tu `.env` (`POSTGRES_USER`, p. ej. `postgres`)
   - **Contraseña:** la de tu `.env` (`POSTGRES_PASSWORD`)
4. Guardar.

Solo podrás conectar a **Docker** cuando el contenedor esté en marcha (`iniciardocker.ps1` o `docker compose up -d db`). Así verás la BBDD local en el servidor 5432 y la de Docker en el 5433.

**Importante:** Si ejecutas el backend **en tu PC** (con `iniciar.ps1`) y quieres que use la BBDD de Docker, en el `.env` pon `DATABASE_URL=...@localhost:5433/dobacksoft` (puerto **5433**). Si quieres que use la BBDD local de Windows, pon `...@localhost:5432/...` (puerto **5432**). Cuando todo corre dentro de Docker (`iniciardocker.ps1`), el backend usa la conexión interna `db:5432` y no necesitas cambiar nada.

---

## Resumen en una frase

**Solo hay una BBDD por puerto.** Si tu app usa `localhost:5432` y en el 5432 está Docker, todos los cambios van a Docker; no hay “otra BBDD local” a la que se sincronicen. Si en el 5432 está PostgreSQL en Windows, todos los cambios van a Windows. Para tener los mismos datos en las dos, hay que hacer backup de una y restaurar en la otra.
