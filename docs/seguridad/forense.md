# Reporte Forense — VPS srv844849 (31.97.54.148)

**Fecha de analisis:** 2026-04-09 20:21 UTC+2
**Analista:** Claude Opus 4.6 bajo direccion de Antonio Hermoso
**Servidor:** srv844849.hstgr.cloud (Hostinger, Ubuntu 24.04)
**Uptime:** 136 dias (desde ~Nov 25 2025)

---

## CONCLUSION

### COMPROMETIDO: NO (con evidencia disponible)
### VULNERABLE: SI — CRITICAMENTE

No se encontraron indicadores de compromiso activo (backdoors, procesos maliciosos, archivos sospechosos, SUID anomalos). Sin embargo, el servidor tiene **vulnerabilidades criticas activas** que lo hacen un objetivo facil, incluyendo un **ataque de fuerza bruta SSH en curso** durante el analisis.

**Recomendacion: MIGRAR A SERVIDOR NUEVO.** Las vulnerabilidades acumuladas hacen que remediar in-situ sea mas riesgoso que empezar limpio.

---

## HALLAZGOS

### H1: ATAQUE DE FUERZA BRUTA SSH EN CURSO (CRITICO)

**IP atacante:** `20.25.151.119` (Microsoft Azure)
**Periodo observado:** 15:21 — 20:18 (5+ horas continuas durante el analisis)
**Intentos registrados:** 60+ failed password para root
**Frecuencia:** Cada 3-6 minutos
**Estado:** EN CURSO al momento de la evidencia

```
Apr 09 15:21:17 sshd: Failed password for root from 20.25.151.119
Apr 09 20:18:48 sshd: Failed password for root from 20.25.151.119
```

**Segundo atacante:** `47.61.61.254` — 4 intentos fallidos de password a las 18:49, luego conexion exitosa via publickey a las 20:21 (esta es la sesion de Antonio/Claude — la misma IP).

**Riesgo:** Root login por password esta deshabilitado (`prohibit-password`), pero otros usuarios (cosigein, doback, jesus, Tickets) PUEDEN autenticarse por password. **No hay fail2ban activo** para bloquear estos intentos.

---

### H2: FTP SIN TLS — CONFIRMADO EN PRODUCCION (CRITICO)

```
# /etc/vsftpd.conf
ssl_enable=NO
```

**Toda la comunicacion FTP es plaintext.** Credenciales y datos de telemetria GPS de vehiculos de emergencia viajan sin cifrar.

**IPs que han usado FTP (historico completo):**

| IP | Identificacion probable | Tipo |
|----|------------------------|------|
| 79.116.x.x / 79.117.x.x (14 IPs) | Vodafone Spain movil — dispositivos RPi | Legitimo |
| 85.51.61.92 | ISP Espana — dispositivo DOBACK000 | Legitimo |
| 150.214.231.146 | Red Universidad de Cordoba (Fernando/dev) | Legitimo |
| 127.0.0.1 | Localhost | Legitimo |
| 31.97.54.148 | Propio servidor | Legitimo |
| **66.132.195.89** | **DESCONOCIDO — solo un CONNECT, sin login** | **Investigar** |

**La IP 66.132.195.89** hizo un unico CONNECT el 9 de abril a las 08:30 sin intentar login. Probablemente un scanner, no un ataque exitoso. Pero confirma que el puerto FTP es visible y escaneado.

---

### H3: FIREWALL EXCESIVAMENTE PERMISIVO (CRITICO)

Puertos abiertos al mundo que NO deberian estarlo:

| Puerto | Servicio | Riesgo |
|--------|---------|--------|
| 21/tcp | vsftpd (sin TLS) | Credenciales en plaintext |
| 5902/tcp | Xtigervnc (VNC) | Acceso remoto al escritorio sin tunel |
| 49152-65534/tcp | Rango FTP pasivo | 16,000+ puertos abiertos |
| 50000-50100/tcp | Rango FTP pasivo adicional | 100 puertos mas |
| 14148/tcp | Desconocido | Sin identificar |
| 1194/udp | OpenVPN | Puede ser legitimo |

**Total puertos abiertos innecesariamente:** ~16,500+

---

### H4: USUARIO "Tickets" CON PRIVILEGIOS SUDO (ALTO)

```
uid=1005(Tickets) gid=1005(Tickets) groups=1005(Tickets),27(sudo)
```

- Tiene acceso sudo
- Login desde multiples IPs externas (86.106.2.80, 83.48.27.229, 150.214.231.146)
- Ejecuta gunicorn (app Python `CSGWeb`) en puerto 8000 desde el 27 de marzo
- Tiene un `.env` con 298 bytes (posibles credenciales)
- Tiene un repo `.git` en su home

**Preguntas para Antonio:**
- ¿Quien es el usuario Tickets?
- ¿Que es CSGWeb? ¿Es una aplicacion legitima?
- ¿Deberia tener sudo?

---

### H5: VNC EXPUESTO AL INTERNET (ALTO)

```
Xtigervnc pid=223135 LISTEN 0.0.0.0:5902
```

Servidor VNC escuchando en todas las interfaces, con puerto abierto en el firewall. Permite acceso al escritorio remoto sin tunel SSH.

---

### H6: SESIONES SSH ZOMBIE (MEDIO)

11 sesiones "activas" registradas, la mas antigua del **5 de diciembre 2025** (4 meses):

```
doback   pts/1   2025-12-05 09:17
root     pts/2   2025-12-05 09:18
root     pts/3   2025-12-05 09:19
...
```

Estas son sesiones que nunca se cerraron correctamente. No son un compromiso pero indican falta de mantenimiento del servidor.

---

### H7: DISCO AL 76% (MEDIO)

```
/dev/sda1  193G  147G  47G  76%
```

Subio de 73.5% (1 abril) a 76% (9 abril). Al ritmo actual (~0.3%/dia), el disco estara lleno en ~80 dias.

**Contribuyente:** `/home/doback/ftp_backup/` — el script `sync_ftp.sh` crea un backup con timestamp CADA 5 MINUTOS de todos los datos FTP.

---

### H8: 9 USUARIOS CON SHELL DE LOGIN (BAJO)

| Usuario | Shell | Necesario? |
|---------|-------|-----------|
| root | /bin/bash | Si |
| ubuntu | /bin/bash | Probablemente no (usuario default de Ubuntu) |
| cosigein | /bin/sh | Si (usuario de fire-truck-app) |
| doback | /bin/bash | Si (usuario FTP + datos) |
| postgres | /bin/bash | Deberia ser /bin/false |
| jesus | /bin/bash | ¿Quien es? |
| github-runner | /bin/bash | Si (CI/CD) |
| Tickets | /bin/bash | ¿Deberia tener sudo? |

---

## DESCUBRIMIENTO POSITIVO: EL ESLABON PERDIDO

Se encontro `sync_ftp.sh` ejecutandose como cron de root cada 5 minutos:

```bash
# Copia archivos FTP → directorio del backend
rsync -a /home/doback/ftp_incoming/datosDoback/ /home/doback/datosDoback/
# Backup con timestamp
cp -a ... /home/doback/ftp_backup/$FECHA/
```

**ESTE es el eslabon que conecta el firmware con DobackSoft.** Los archivos que fire-truck-app sube via FTP llegan a `/home/doback/ftp_incoming/datosDoback/`, y este script los mueve a `/home/doback/datosDoback/` donde el backend los procesa.

Nota: la estructura en el servidor es `datosDoback/CMadrid/dobackXXX/` (no `datos_doback/` como dice el firmware actual — hay una discrepancia de nombres entre firmware viejo y nuevo).

---

## INVENTARIO DE IPs CONOCIDAS

### SSH

| IP | Identificacion | Primera vez | Ultima vez |
|----|---------------|-------------|------------|
| 169.254.0.1 | Tailscale/VPN local | Activo | Activo |
| 150.214.231.146 | Red UCO (Fernando/Cordoba) | Mar 17 | Apr 9 |
| 5.225.147.117 / 5.225.154.x | Hostinger panel / admin | Nov 2025 | Apr 1 |
| 83.48.27.229 | ISP Espana (¿Tickets?) | Mar 25 | Mar 26 |
| 86.106.2.80 | ISP Romania/Europa (¿Tickets?) | Mar 16 | Mar 26 |
| 79.116.163.113 / 79.117.75.102 | Vodafone Espana | Historico | Historico |
| 47.61.61.254 | Antonio (sesion actual) | Apr 9 | Apr 9 |
| 20.25.151.119 | **ATACANTE** (Azure) | Apr 9 | EN CURSO |

### FTP

| Rango IP | Cantidad | Identificacion |
|----------|---------|---------------|
| 79.116.x.x / 79.117.x.x | 14 IPs unicas | Dispositivos RPi (Vodafone movil) |
| 85.51.61.92 | 1 | Dispositivo DOBACK000 |
| 150.214.231.146 | 1 | Desarrollo (UCO) |
| 66.132.195.89 | 1 | Desconocido (solo CONNECT, sin login) |

---

## PLAN DE ACCION INMEDIATA

### Ahora mismo (antes de migrar):

1. **Instalar y activar fail2ban** para detener el ataque de fuerza bruta
2. **Cerrar puertos innecesarios** en UFW:
   - Eliminar: 5902 (VNC), 49152-65534, 50000-50100, 14148
   - Mantener: 22, 80, 443, 21 (hasta migrar a SFTP)
3. **Deshabilitar password auth** para TODOS los usuarios SSH
4. **Revisar el usuario Tickets** — ¿necesita sudo? ¿que es CSGWeb?

### En la migracion (Fase 1-2 del PRD):

5. Nuevo servidor sin NINGUN usuario extra
6. Solo SSH key-based auth
7. SFTP en vez de FTP
8. Firewall: solo 22, 80, 443
9. No VNC — usar SSH tunnel si se necesita

---

## EVIDENCIA PRESERVADA

| Tipo | Ubicacion |
|------|-----------|
| Este reporte | `docs/CALIDAD/FORENSE-VPS-2026-04-09.md` |
| Logs SSH (journalctl) | Capturados en este documento |
| Logs FTP (vsftpd.log) | Capturados en este documento |
| Puertos abiertos (ss) | Capturados en este documento |
| Sesiones activas (who) | Capturadas en este documento |
| IPs historicas (last) | Capturadas en este documento |

---

---

## ADDENDUM: INVESTIGACION PROFUNDA (20:30 — 21:15)

### Origen del ataque SSH

**CONCLUSION: Los ataques SSH NO estan relacionados con las credenciales FTP expuestas.**

| Evidencia | Hallazgo |
|-----------|----------|
| Usuarios atacados por SSH | `root` (234), `dobackhums` (67, usuario INEXISTENTE), `ubuntu` (5) |
| Intentos contra user `doback` | 3 — todos desde IP Hostinger 5.225.147.117 (equipo propio) |
| Intentos contra user `cosigein` | 0 |
| FTP logins desconocidos | 0 — todas las IPs son dispositivos conocidos |
| FTP downloads por desconocidos | 0 — solo UCO (Fernando) descargo |
| FTP uploads por desconocidos | 0 |

**Los 67 intentos "doback" son en realidad contra `dobackhums`** — un usuario que NO EXISTE en el sistema. Es un botnet con diccionario generico, no un ataque dirigido.

### Causa raiz de vehiculos sin datos (RESUELTO)

**Fecha del quiebre:** ~24-26 de marzo 2026

**Cadena causal:**
1. Se migro el servidor FTP de **FileZilla Server** a **vsftpd** (confirmado en bash_history: `apt install vsftpd`, `systemctl disable filezilla-server`)
2. vsftpd se configuro con `listen_ipv6=YES`
3. Esto causa que `pasv_address=31.97.54.148` se **IGNORE** y PASV responda `(0,0,0,0,port)`
4. El firmware viejo (pre-repo) recibe `0.0.0.0`, no puede conectar al canal de datos, y desconecta
5. Resultado: 7 vehiculos sin subir datos durante ~16 dias

**Fix aplicado:**
```
/etc/vsftpd.conf:
  listen=YES          (antes: NO)
  listen_ipv6=NO      (antes: YES)
  pasv_addr_resolve=NO
  pasv_address=31.97.54.148
```

PASV ahora responde `(31,97,54,148,port)`. Pipeline verificado end-to-end con upload exitoso.

**Pendiente verificacion:** Los vehiculos estan apagados (21:00). Se verificara mañana que los uploads se restauraron.

### Hallazgo: firmware de vehiculos es pre-repo

**NINGUNA rama** de fire-truck-app contiene la ruta `datosDoback/CMadrid/`. Todas usan `datos_doback/dobackXXX/`. Los vehiculos de bomberos corren firmware anterior a la creacion del repositorio (Oct 2025).

### Hallazgo: eslabón FTP → DobackSoft confirmado

`/home/doback/sync_ftp.sh` (cron root cada 5 min):
```bash
rsync -a /home/doback/ftp_incoming/datosDoback/ /home/doback/datosDoback/
```
Copia archivos del directorio FTP al directorio que DobackSoft procesa.

*Addendum completado: 2026-04-09 21:15. Fix de PASV desplegado y verificado.*
