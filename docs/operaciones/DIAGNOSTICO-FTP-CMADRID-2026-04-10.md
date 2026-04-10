# Diagnóstico FTP — Bomberos Comunidad de Madrid

**Fecha:** 2026-04-10
**Servidor:** srv844849.hstgr.cloud (31.97.54.148)
**Servicio:** vsftpd 3.0.5, puerto 21, pasivo 50000-50100

---

## 1. Estado del Servidor

El servidor FTP está **operativo y sano**. Verificaciones realizadas:

| Componente | Estado | Detalle |
|-----------|--------|---------|
| vsftpd | Corriendo | PID 3206167, activo desde 2026-04-09 23:02 |
| Puerto 21 | Abierto | Escuchando en 0.0.0.0:21 |
| Puertos pasivos | Abiertos | 50000-50100/tcp permitidos en UFW |
| IP pasiva | Correcta | `pasv_address=31.97.54.148` coincide con IP pública IPv4 |
| SSL/TLS | Disponible, no forzado | Certificado Let's Encrypt (dobackhums.com) |
| Escritura | Habilitada | `write_enable=YES` |
| Disco | 80GB libres | 59% usado de 193GB |

**Conclusión:** El servidor NO es el problema. Los vehículos que funcionan (doback024, doback027) suben datos correctamente hoy mismo.

---

## 2. Estado de la Flota

| Vehículo | Último Dato Recibido | Días Sin Datos | Estado |
|----------|---------------------|----------------|--------|
| doback022 | 2025-11-24 | 138 | MUERTO |
| doback023 | 2026-03-26 | 15 | MUERTO |
| doback024 | 2026-04-10 10:52 | 0 | ACTIVO |
| doback025 | 2026-04-09 (solo test) | — | TEST |
| doback026 | 2026-03-11 | 30 | MUERTO |
| doback027 | 2026-04-10 09:55 | 0 | ACTIVO |
| doback028 | 2026-03-18 | 23 | MUERTO |

### Vehículos que no conectan

Los vehículos 022, 023, 026 y 028 **no se conectan al servidor FTP**. Se revisó el log completo desde el 8 de abril: cero intentos de conexión, cero comandos STOR. No es un problema de permisos ni de rutas.

**Causas probables (todas del lado del vehículo):**
- SIM sin datos o sin cobertura
- Dispositivo DoBack apagado o desconectado
- Firmware crasheado o parado
- Firewall de la red del parque de bomberos bloqueando puerto 21 saliente

**Acción requerida:** Revisión física de los dispositivos en los vehículos afectados.

---

## 3. Dos Carpetas de Datos

El firmware viejo (bomberos) abre múltiples conexiones FTP simultáneas y sube datos a **dos rutas distintas**:

### `datosDoback/CMadrid/` — Carpeta principal (6.6GB)

```
/home/doback/datosDoback/CMadrid/
├── doback022/
│   ├── CAN/
│   ├── GPS/
│   ├── ROTATIVO/
│   └── estabilidad/
├── doback023/ ... doback028/
│   └── (misma estructura)
```

- Nombres de subcarpetas en MAYÚSCULAS (`CAN`, `GPS`, `ROTATIVO`) excepto `estabilidad`
- Organizada por organización (`CMadrid/`)
- Contiene los 7 vehículos (022-028)
- **Funciona correctamente**

### `datos_doback/` — Carpeta legacy (7.9GB, mayormente basura)

```
/home/doback/datos_doback/
├── doback000/  (dispositivo test, firmware nuevo)
├── doback023/
├── doback024/
│   └── can/doback024/can/doback024/can/... (456 niveles de recursión)
├── doback027/
│   └── can/doback027/can/... (misma recursión)
└── doback028/
```

- Nombres de subcarpetas en minúsculas (`can`, `gps`, `rotativo`, `estabilidad`)
- Sin nivel de organización (flat)
- Solo 5 vehículos (no tiene 022, 025, 026)
- **Contiene un bug de recursión crítico** (ver sección 4)

---

## 4. Bug de Recursión en `datos_doback/`

### Causa raíz

Después de subir un archivo a `datos_doback/dobackXXX/can/`, el firmware intenta volver al directorio raíz con:

```
CWD /datos_doback    → 550 Failed (ruta absoluta, no existe desde /)
```

El path correcto sería relativo (`CWD ../../..`) o absoluto real (`CWD /home/doback/datos_doback`). Al fallar el CWD, el firmware se queda en el subdirectorio actual y vuelve a hacer `CWD doback024` → `CWD can`, creando una estructura recursiva infinita.

### Impacto medido (sesión del 2026-04-10)

- 294 fallos de `CWD /datos_doback`
- 148 directorios recursivos creados en una sola sesión
- Profundidad máxima alcanzada: **456 niveles**
- Espacio desperdiciado: **~7.9GB** (archivos duplicados dentro de la recursión)

### Ejemplo de la recursión

```
/home/doback/datos_doback/doback024/can/
  doback024/can/
    doback024/can/
      doback024/can/
        ... (456 niveles)
```

---

## 5. Análisis de Pérdida de Datos

Se compararon los archivos (por nombre) entre ambas carpetas para cada vehículo:

| Vehículo | Solo en `datos_doback` | Solo en `datosDoback/CMadrid` | En ambos |
|----------|----------------------|-------------------------------|----------|
| doback023 | 0 | 6 | 183 |
| doback024 | 0 | 63 | 620 |
| doback027 | **196** | 77 | 667 |
| doback028 | **556** | 14 | 566 |

### Archivos en riesgo: doback027 (196 archivos)

- **Tipo:** Todos ROTATIVO
- **Rango de fechas:** 2025-07-20 al 2025-08-26
- **Formato:** Naming viejo con sufijo numérico (`ROTATIVO_DOBACK027_20250722_0.txt`, `_1.txt`, etc.)
- **Estos archivos NO existen en la carpeta principal**

### Archivos en riesgo: doback028 (556 archivos)

- **Tipo:** CAN y ROTATIVO
- **Rango de fechas:** 2025-07-06 al 2025-09-26
- **Formato:** Naming viejo con sufijo numérico
- **Bug adicional:** Los archivos están etiquetados como **DOBACK025** en vez de DOBACK028 (error de configuración del firmware en ese vehículo)
- **Estos archivos NO existen en la carpeta principal**

### Total de archivos en riesgo: 752

Todos son datos históricos del verano 2025 (primeros meses de despliegue). No se están generando nuevos archivos exclusivos en `datos_doback/` — el firmware actual sube a ambas carpetas simultáneamente y la carpeta principal tiene todos los datos recientes.

---

## 6. Script de Sincronización (`sync_ftp.sh`)

Existe un cron que ejecuta `/home/doback/sync_ftp.sh` cada 5 minutos:

```bash
SRC="/home/doback/ftp_incoming/datosDoback"
DST="/home/doback/datosDoback"
```

Este script solo cubre `ftp_incoming/datosDoback` → `datosDoback`. **No toca `datos_doback/`** en absoluto. Los datos que llegan a `datos_doback/` se escriben directamente por la segunda conexión FTP del firmware.

---

## 7. Conexiones Identificadas (2026-04-10)

| IP | Identidad | Actividad |
|----|-----------|-----------|
| 79.116.145.14 | doback024 (bombero) | Subiendo datos activamente, cada minuto |
| 79.116.240.23 | doback027 (bombero) | Subiendo datos activamente |
| 150.214.231.146 | Acceso manual (CICA/Universidad) | Navegación por FileZilla, sin uploads |
| 85.51.61.92 | Desconocido | Intenta `CWD Tickets`, falla (no es un DoBack) |

---

## 8. Acciones Pendientes

### Urgente

- [ ] **Copiar 752 archivos** de `datos_doback/` a `datosDoback/CMadrid/` (doback027: 196, doback028: 556) para consolidar los datos en la carpeta principal
- [ ] **Renombrar archivos de doback028** que tienen nombre DOBACK025 → DOBACK028 durante la copia
- [ ] **Revisión física** de los dispositivos en vehículos 022, 023, 026 y 028

### Mantenimiento

- [ ] **Eliminar recursión** en `datos_doback/doback024/can/doback024/...` y `datos_doback/doback027/can/doback027/...` (7.9GB de basura)
- [ ] **Evaluar eliminar `datos_doback/`** completamente una vez consolidados los datos, para evitar que el firmware siga creando recursión

### Mejora (firmware nuevo, doback000)

- [ ] **Verificar que el firmware nuevo** (doback000) no tiene el bug de `CWD /datos_doback` con ruta absoluta
- [ ] **Unificar la ruta de subida** para que solo use `datosDoback/CMadrid/`
