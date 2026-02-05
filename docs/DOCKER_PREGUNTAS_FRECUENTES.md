# Preguntas frecuentes: Docker, BBDD local vs contenedor, volúmenes

---

## 1. ¿Ahora mismo en local (desarrollo) hay una BBDD y el contenedor es otra diferente?

**Sí.** Son **dos bases de datos distintas**:

| Dónde | Qué es | Puerto (en tu PC) |
|-------|--------|-------------------|
| **Local / desarrollo** | PostgreSQL instalado en **Windows** | **5432** (si lo tienes arrancado) |
| **Contenedor Docker** | PostgreSQL dentro del contenedor **dobacksoft-db** | **5433** |

- Lo que guardas en la BBDD **local** (5432) **no** aparece solo en la del contenedor (5433).
- Para tener los mismos datos en las dos, hay que hacer **backup** de una y **restaurar** en la otra (como con 7diciembre_completo.dump).

---

## 2. ¿Qué significa “eliminar contenedores” y luego “levantar”?

- **Contenedor** = el “proceso” que corre (PostgreSQL, Redis, backend, frontend). Tiene su carpeta de datos asociada (**volumen**).
- **Volumen** = donde se guardan los datos de la BBDD (y de Redis). Vive **fuera** del contenedor, en tu disco.

### `docker compose down` (sin `-v`)

- **Para** los contenedores (procesos).
- **Borra** los contenedores (ya no existen como “cajas” corriendo).
- **No borra** los volúmenes: la BBDD y Redis siguen en disco.

### `docker compose up -d`

- **Crea de nuevo** los contenedores (con la misma imagen y los mismos volúmenes).
- **Arranca** esos contenedores.
- Como los volúmenes siguen ahí, la **BBDD y Redis vuelven con los mismos datos**.

Resumen: **down** = apagar y quitar los contenedores; **up** = volver a crear y arrancar contenedores. Los datos de la BBDD se mantienen si no usas `-v`.

### `docker compose down -v`

- Hace lo mismo que `down` y **además borra los volúmenes**.
- La BBDD (y Redis) **pierden todos los datos**; la próxima vez que hagas `up`, empezarás con una BBDD vacía.

---

## 3. ¿Para levantar todo en otro ordenador tengo que copiar los archivos del backend y frontend? ¿Y la BBDD?

- **Backend y frontend (código):**  
  **Sí.** Tienes que copiar el proyecto (carpetas backend, frontend, prisma, docker-compose, etc.) al otro PC. Con eso puedes hacer `docker compose up -d` (o `iniciardocker.ps1`) y tendrás backend y frontend en ese ordenador.

- **Base de datos:**  
  **No se copia sola.** En el otro PC, al hacer `docker compose up -d` la primera vez, se crean **volúmenes nuevos** y la BBDD del contenedor sale **vacía** (o solo con lo que creen las migraciones).

  Para tener **los mismos datos** que en tu PC actual:
  1. En este PC: hacer un **backup** (por ejemplo `7diciembre_completo.dump` o el script de backup).
  2. Copiar ese **archivo de backup** al otro PC (junto con el proyecto, o por USB, etc.).
  3. En el otro PC: levantar solo `db` (y redis), luego **restaurar** ese backup con el script de restore.

Resumen: **archivos del proyecto** = sí, copiarlos al otro PC; **BBDD** = no va “dentro” del proyecto, hay que llevar el backup y restaurarlo en el otro PC.
