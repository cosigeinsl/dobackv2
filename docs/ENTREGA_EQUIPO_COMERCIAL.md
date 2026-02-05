# Qué darle a un comercial para que tenga todo en su equipo

Objetivo: que el comercial pueda abrir la carpeta del proyecto, dar **un solo clic** y tener la aplicación (backend + frontend + BBDD) funcionando en su PC.

---

## 1. Lo que tiene que tener instalado en su PC

- **Docker Desktop** (Windows).  
  Sin Docker no se levanta nada.  
  Descarga: https://www.docker.com/products/docker-desktop/

---

## 2. Lo que le pasas tú (en una carpeta o ZIP)

### Obligatorio

| Qué | Dónde / Cómo |
|-----|----------------|
| **Carpeta del proyecto** | Toda la raíz de DobackSoft (backend, frontend, prisma, docker-compose.yml, **INICIAR_DOBACKSOFT_COMERCIAL.bat**, etc.). Puedes comprimirla en un ZIP. |
| **Archivo `.env`** | En la raíz del proyecto, con al menos: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `JWT_SECRET`, `JWT_REFRESH_SECRET`. Puede ser una copia de tu `.env` (cambiando la contraseña si quieres) o rellenar a partir de `.env.docker.example`. |

### Si quieres que tenga datos de demo (BBDD con datos)

| Qué | Dónde (ruta relativa, válida en cualquier PC) |
|-----|-----------------------------------------------|
| **Backup de la BBDD** | Dentro del proyecto, carpeta **`backups`**, archivo **`enero2026_completo.dump`**. Ruta relativa: `backups\enero2026_completo.dump`. |
| **Un solo clic** | El comercial da **doble clic** en **`INICIAR_DOBACKSOFT_COMERCIAL.bat`**: se restaura el backup (si existe), se levanta el stack y se abre el navegador. |

### Dos scripts de inicio

| Script | Cuándo usarlo |
|--------|----------------|
| **`INICIAR_DOBACKSOFT_COMERCIAL.bat`** | **Primer uso** o cuando quieres **restaurar** el backup: baja todo, restaura la BBDD (si existe `backups\enero2026_completo.dump`), construye imágenes con el código actual y levanta el stack. Tarda más (restore + build). |
| **`LEVANTAR_DOBACKSOFT.bat`** | Cuando **ya tienes todo** y solo quieres **volver a levantar** los contenedores tras haberlos detenido: no restaura nada, no borra volúmenes, solo hace `docker compose up -d`. Rápido. |

---

## 3. Resumen: "solo la carpeta" o "carpeta + algo más"

- **Solo la carpeta** no basta: falta el **`.env`** (el proyecto lo espera en la raíz para Docker).
- Con **carpeta + `.env` + backup** en `backups\enero2026_completo.dump`: el comercial solo hace **doble clic en `INICIAR_DOBACKSOFT_COMERCIAL.bat`** y se crea todo (BBDD restaurada + stack + navegador).

En la práctica le pasas:

1. **Carpeta del proyecto** (o ZIP) con un **`.env`** válido en la raíz.
2. **(Opcional)** Carpeta **`backups`** en la raíz con el archivo **`enero2026_completo.dump`** dentro. Ruta relativa, funciona en cualquier PC.

---

## 4. Qué hace el comercial en su equipo (un solo clic)

1. **Descomprimir** la carpeta (si la recibe en ZIP), por ejemplo en `Escritorio\DobackSoft`.
2. **Doble clic** en **`INICIAR_DOBACKSOFT_COMERCIAL.bat`**.
3. Esperar (la primera vez con backup puede tardar varios minutos en restaurar la BBDD).
4. Se abre el navegador en **http://localhost:5174**.

No tiene que abrir PowerShell ni ejecutar comandos: el `.bat` hace todo (comprueba Docker y `.env`, restaura el backup si existe en `backups\enero2026_completo.dump`, levanta el stack y abre el navegador).

---

## 5. Checklist final antes de enviar (sin contacto)

Antes de comprimir y enviar, verifica que **no falte nada** (no tendrás contacto para corregir):

- [ ] **Carpeta completa**: backend, frontend, prisma, docker-compose.yml, scripts, **LEEME.txt**, **INICIAR_DOBACKSOFT_COMERCIAL.bat**, **INICIAR_DOBACKSOFT_COMERCIAL.ps1**, **LEVANTAR_DOBACKSOFT.bat**, **LEVANTAR_DOBACKSOFT.ps1**.
- [ ] **`.env` en la raíz**: Obligatorio. Debe estar **dentro del ZIP** (en la raíz del proyecto). Algunos compresores excluyen archivos que empiezan por punto: comprueba abriendo el ZIP y que en la raíz aparece `.env`. Si no, añádelo manualmente al ZIP.
- [ ] **Datos de demo** (opcional): Carpeta **`backups`** en la raíz con **`enero2026_completo.dump`** dentro. Sin esto, la primera ejecución levantará todo pero con base de datos vacía.
- [ ] **LEEME.txt**: El destinatario tiene instrucciones en la raíz sin abrir documentación. Si quieres, adjunta también este doc (`docs/ENTREGA_EQUIPO_COMERCIAL.md`) por si necesita más detalle.

**Crear el ZIP**: Comprime la **carpeta raíz del proyecto** (la que contiene docker-compose.yml, LEEME.txt, backend, frontend, etc.). El .env debe estar en esa raíz dentro del ZIP.

---

## 6. Si algo falla (para el destinatario)

| Problema | Qué hacer |
|----------|-----------|
| "Docker no está en ejecución" | Instalar/abrir Docker Desktop y volver a ejecutar el .bat. |
| "No se encontró .env" | El .env debe estar en la raíz de la carpeta. Pedir al remitente que lo incluya en el ZIP. |
| La ventana se cierra sin mensaje | Abrir PowerShell, ir a la carpeta del proyecto (`cd ruta\DobackSoft`) y ejecutar `.\INICIAR_DOBACKSOFT_COMERCIAL.ps1` para ver el error. |
| Puertos en uso | Cerrar programas que usen 5174, 9998, 5433 o 6379. |
| Ruta muy larga | Descomprimir en una ruta corta (ej. `C:\DobackSoft` o `Escritorio\DobackSoft`). |

Con eso el comercial tiene todo: solo necesita **Docker Desktop** instalado y **LEEME.txt** (o este doc) para saber qué .bat usar.
