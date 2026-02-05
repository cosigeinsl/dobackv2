# Instalación en portátil Windows (Comerciales)

Pasos para tener DobackSoft funcionando en el portátil de un comercial, sin instalar Node ni PostgreSQL a mano.

---

## Requisito previo: Docker Desktop

1. Descargar **Docker Desktop para Windows**: https://www.docker.com/products/docker-desktop/
2. Instalarlo y **reiniciar** si lo pide.
3. Abrirlo y esperar a que diga "Docker Desktop is running" (icono de ballena en la bandeja).
4. Opcional pero recomendado: activar **WSL 2** como motor (Settings → General → "Use the WSL 2 based engine").

---

## Opción A: Paso a paso manual

### 1. Tener el proyecto en el portátil

- **Si te pasan una carpeta** (USB, red, ZIP): descomprimir o copiar la carpeta del proyecto (por ejemplo `DobackSoft`) al escritorio o a `C:\DobackSoft`.
- **Si usan Git:** abrir PowerShell y ejecutar:
  ```powershell
  cd C:\
  git clone <URL_DEL_REPOSITORIO> DobackSoft
  cd DobackSoft
  ```

### 2. Crear el archivo de configuración (.env)

- En la carpeta del proyecto (donde está `docker-compose.yml`), copiar el archivo de ejemplo:
  ```powershell
  copy .env.docker.example .env
  ```
- Abrir `.env` con el Bloc de notas y cambiar **solo** la contraseña si quieres (o dejarla para demo):
  - `POSTGRES_PASSWORD=postgres` (o la que te hayan dado)
  - `JWT_SECRET=clave-secreta-comercial-2024` (o la que te hayan dado)

### 3. (Opcional) Restaurar un backup con datos

Si te han dado un archivo de backup (por ejemplo `dobacksoft_backup_20260130.sql.gz` en una carpeta `backups`):

1. Poner ese archivo dentro de la carpeta `backups` del proyecto (crear la carpeta si no existe).
2. En PowerShell, desde la carpeta del proyecto:
   ```powershell
   docker compose up -d db redis
   ```
   Esperar unos segundos.
3. Restaurar el backup:
   ```powershell
   .\scripts\backup\restore-backup-en-docker.ps1 .\backups\dobacksoft_backup_20260130.sql.gz
   ```
   (Cambiar el nombre del archivo por el que tengas.)
4. Levantar el resto:
   ```powershell
   docker compose up -d
   ```

Si **no** tienes backup, sigue al paso 4 directamente.

### 4. Arrancar la aplicación (sin backup previo)

En PowerShell, **desde la carpeta del proyecto** (donde está `docker-compose.yml`):

```powershell
docker compose up -d
```

La primera vez puede tardar varios minutos (descarga imágenes y construye backend y frontend). Las siguientes veces será rápido.

### 5. Abrir la aplicación

- Abrir el navegador y ir a: **http://localhost**
- Si pide usuario y contraseña, usar los que te haya dado el administrador (por ejemplo `antoniohermoso92@manager.com` / `password123` para demo).

### 6. Parar la aplicación (al cerrar el portátil o cuando no la uses)

En PowerShell, desde la carpeta del proyecto:

```powershell
docker compose down
```

Para volver a usarla: `docker compose up -d` y abrir http://localhost.

---

## Opción B: Script automático (recomendado)

En la carpeta del proyecto hay un script que hace casi todo por ti:

1. **Requisito:** Docker Desktop instalado y en ejecución (ballena verde en la bandeja).
2. Abrir **PowerShell** (clic derecho en la carpeta del proyecto → "Abrir en Terminal" o "Open in Terminal").
3. Ejecutar:
   ```powershell
   .\scripts\setup\setup-portatil-comercial.ps1
   ```
4. El script:
   - Comprueba que Docker está disponible.
   - Crea `.env` desde el ejemplo si no existe (y te pide que lo edites con contraseña y JWT_SECRET).
   - Pregunta si quieres restaurar un backup (si hay archivos en `.\backups\`).
   - Levanta todo con `docker compose up -d`.
   - Abre el navegador en http://localhost cuando esté listo.

   **Parámetros opcionales:**
   - Restaurar un backup concreto sin preguntar:  
     `.\scripts\setup\setup-portatil-comercial.ps1 -BackupPath ".\backups\dobacksoft_backup_20260130.sql.gz"`
   - No abrir el navegador al terminar:  
     `.\scripts\setup\setup-portatil-comercial.ps1 -SkipBrowser`

Si algo falla, el script indica qué revisar (por ejemplo "Docker no está corriendo").

Para más detalles del stack Docker (Dev vs Prod), ver [INSTALACION-LOCAL-DOCKER.md](INSTALACION-LOCAL-DOCKER.md).

---

## Resumen rápido

| Qué hacer | Comando o acción |
|-----------|-------------------|
| Instalar Docker | Descargar Docker Desktop, instalar, reiniciar |
| Configurar | `copy .env.docker.example .env` y opcionalmente editar `.env` |
| Arrancar (primera vez o con backup) | Ver pasos 3 y 4 arriba, o usar el script |
| Arrancar (sin backup) | `docker compose up -d` |
| Abrir la app | http://localhost |
| Parar | `docker compose down` |

---

## Problemas frecuentes

- **"Docker no está corriendo"**: Abrir Docker Desktop y esperar a que arranque.
- **"Cannot connect to the Docker daemon"**: Reiniciar Docker Desktop o el portátil.
- **La primera vez tarda mucho (5-15 min)**: Es normal: construye las imágenes del backend y del frontend. El script muestra el progreso en pantalla. Las siguientes veces serán rápidas.
- **No tengo backup**: No pasa nada; `docker compose up -d` crea la base de datos vacía y podrás hacer login si ya existe un usuario creado (o el administrador te dará uno).

- **Error P3009 "migrate found failed migrations"** o **P3015 "Could not find migration file"**: Hay migraciones marcadas como fallidas en la BD. Desde la carpeta del proyecto:
  ```powershell
  .\scripts\setup\resolve-all-prisma-migrations.ps1
  ```
  El script **solo toca las migraciones que están fallidas** en la BD: las marca como "rolled back" para que Prisma intente **reaplicarlas** al arrancar el backend (no las marca como aplicadas sin comprobarlo).  
  Si estás seguro de que el esquema ya está (p. ej. BD restaurada de backup): `.\scripts\setup\resolve-all-prisma-migrations.ps1 -MarkAsApplied`.  
  Para una sola migración: `.\scripts\setup\fix-prisma-failed-migration.ps1 -MigrationName "nombre_migracion"`.
