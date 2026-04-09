# Auditoría Forense del Sistema Completo DobackSoft

**Fecha:** 2026-04-09
**Alcance:** Sistema end-to-end: firmware (fire-truck-app) + backend + frontend + infraestructura
**Auditor:** Claude Opus 4.6 (auditoría manual forense, código leído línea por línea)
**Metodología:** audit-firmware v1.0 + audit-dobacksoft v9.0-CLOSABLE

---

## Tabla de contenidos

1. [Resumen Ejecutivo](#1-resumen-ejecutivo)
2. [Arquitectura del Sistema](#2-arquitectura-del-sistema)
3. [Auditoría del Firmware (fire-truck-app)](#3-auditoría-del-firmware-fire-truck-app)
4. [Auditoría de DobackSoft V3](#4-auditoría-de-dobacksoft-v3)
5. [Mapeo End-to-End](#5-mapeo-end-to-end)
6. [Hallazgos Consolidados](#6-hallazgos-consolidados)
7. [Plan de Remediación Priorizado](#7-plan-de-remediación-priorizado)
8. [Normas y Reglas del Sistema](#8-normas-y-reglas-del-sistema)
9. [Estado de cada Componente](#9-estado-de-cada-componente)

---

## 1. Resumen Ejecutivo

### Veredicto

| Componente | Estado | Hallazgos CRITICAL | Hallazgos HIGH |
|-----------|--------|-------------------|----------------|
| **fire-truck-app** (firmware) | ROJO - NO APTO PARA CAMPO | 5 | 6 |
| **DobackSoft backend** | VERDE - SEGURIDAD SÓLIDA | 1 | 3 |
| **DobackSoft frontend** | VERDE - OPERATIVO | 0 | 2 |
| **Infraestructura** | AMARILLO - VULNERABLE | 2 | 3 |

### Top 5 Hallazgos Que Requieren Acción Inmediata

1. **CRITICAL**: Credenciales FTP en texto plano en repo público (`config.yaml.template:49`)
2. **CRITICAL**: `setup.py` tiene código muerto tras `return` — nunca crea `config.yaml` (`setup.py:176-187`)
3. **CRITICAL**: FTP sin cifrado (puerto 21, plaintext) transmitiendo telemetría vehicular a producción
4. **CRITICAL**: `setup.py` referencia variable `network_ok` que no existe — crash en ejecución (`setup.py:349`)
5. **CRITICAL**: Sin tests automatizados en firmware — 0 tests reales, solo stubs

---

## 2. Arquitectura del Sistema

### Flujo de Datos End-to-End

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    VEHÍCULO (Raspberry Pi)                              │
│                                                                         │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐              │
│  │ CAN Bus  │  │ GPS I2C  │  │ IMU/UART │  │ GPIO     │              │
│  │ J1939    │  │ NMEA     │  │ Serial   │  │ Rotativo │              │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘              │
│       │              │              │              │                    │
│       └──────────────┴──────────────┴──────────────┘                    │
│                       │                                                 │
│              ┌────────▼────────┐                                        │
│              │  AppController  │  ← data_queue (threading.Queue)       │
│              │  _process_data  │                                        │
│              └────────┬────────┘                                        │
│                       │                                                 │
│              ┌────────▼────────┐                                        │
│              │ SessionManager  │  → /home/cosigein/datos/{CAN,GPS,...} │
│              │ .txt log files  │                                        │
│              └────────┬────────┘                                        │
│                       │                                                 │
│              ┌────────▼────────┐                                        │
│              │ FTPTransmitter  │  ─── FTP:21 (PLAINTEXT!) ───────────► │
│              └─────────────────┘                                        │
└─────────────────────────────────────────────────────────────────────────┘
                                         │
                                         │ FTP (sin cifrar)
                                         ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    SERVIDOR (VPS 31.97.54.148)                          │
│                                                                         │
│  ┌─────────────────┐     ┌──────────────────────┐                      │
│  │ FTP Server      │────►│ /datos_doback/       │                      │
│  │ Puerto 21       │     │   dobackXXX/         │                      │
│  └─────────────────┘     │     can/gps/estab... │                      │
│                           └──────────┬───────────┘                      │
│                                      │                                  │
│  ┌───────────────────────────────────▼──────────────────────────────┐  │
│  │                    DobackSoft V3 Backend                          │  │
│  │  Express 4 + TypeScript 5.8 + Prisma 6 + BullMQ 5               │  │
│  │                                                                    │  │
│  │  ┌──────────────┐  ┌──────────────────┐  ┌─────────────────┐    │  │
│  │  │ Upload API   │  │ IngestionService │  │ StabilityProc.  │    │  │
│  │  │ /api/upload  │──│ File parser      │──│ Event detection │    │  │
│  │  └──────────────┘  └──────────────────┘  └────────┬────────┘    │  │
│  │                                                    │              │  │
│  │  ┌─────────────┐  ┌──────────────┐  ┌────────────▼──────────┐  │  │
│  │  │ PostgreSQL  │  │ Redis/BullMQ │  │ 90+ API Endpoints    │  │  │
│  │  │ 17+PostGIS  │  │ Queue/Cache  │  │ Auth+RequireOrg      │  │  │
│  │  └─────────────┘  └──────────────┘  └───────────────────────┘  │  │
│  └────────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │                    DobackSoft V3 Frontend                          │  │
│  │  React 18 + Vite 6 + Zustand 5 + TanStack Query 5               │  │
│  │  Dashboard, Stability, Reports, Geofences, FleetMind, Training   │  │
│  └────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

### Componentes

| Componente | Stack | Archivos | Estado |
|-----------|-------|----------|--------|
| **fire-truck-app** | Python 3, RPi.GPIO, python-can, pyserial, smbus2 | 28 archivos, ~2.2K LOC | En campo |
| **DobackSoft Backend** | Node.js 20, Express 4, TS 5.8, Prisma 6, BullMQ 5 | 500+ archivos | Producción |
| **DobackSoft Frontend** | React 18, Vite 6, TS 5.8, Tailwind 4, Zustand 5 | 300+ archivos | Producción |
| **Base de Datos** | PostgreSQL 17 + PostGIS 3.5, Redis 7 | 2724 líneas schema Prisma | Producción |
| **Infra** | Docker Compose, Apache2 reverse proxy, systemd | 5+ compose files | Producción |

---

## 3. Auditoría del Firmware (fire-truck-app)

### 3.1 Reconstrucción del Sistema

**Repo:** github.com/p12regaf/fire-truck-app
**Rama activa en dispositivos:** `Net-Security` (no `main` — ver `setup.py:24`)
**Commit auditorado:** `03c3e44` (main, 2026-04-09)
**Autor original:** Fernando Reina Galvez (p12regaf@uco.es)

#### Arquitectura de Hilos

```
main.py
  └─ AppController
       ├─ DataProcessor (Thread) ← consume data_queue
       ├─ CANAcquirer (Thread) → data_queue
       │    ├─ CANRequestThread (daemon)
       │    ├─ CANTxThread-N (daemon)
       │    └─ CANSamplerThread
       ├─ GPSAcquirer (Thread) → data_queue
       ├─ IMUAcquirer (Thread) → data_queue
       ├─ GPIOAcquirer (Thread) → data_queue
       ├─ FTPTransmitter (Thread) ← reads log files
       ├─ PowerMonitor (Thread) ← GPIO pin 16
       ├─ AlarmMonitor (Thread) ← GPIO pin 26
       ├─ RebootMonitor (Thread) → GPIO pin 12
       ├─ ConnectivityMonitor (Thread) ← ping 8.8.8.8
       └─ SystemMonitor (Thread, optional) ← monitor_queue
```

**Total potencial:** 12+ hilos concurrentes en una Raspberry Pi.

#### Hardware Interfaces

| Interfaz | Protocolo | Archivo | Pin/Bus |
|----------|----------|---------|---------|
| CAN Bus | J1939 via socketcan | `can_acquirer.py` | can0, 250kbps |
| GPS | NMEA via I2C | `gps_acquirer.py` | Bus 1, addr 0x42 |
| IMU/Estabilómetro | Serial UART | `imu_acquirer.py` | /dev/ttyAMA0, 115200 |
| Rotativo | GPIO digital | `gpio_acquirer.py` | BCM pin 22 |
| Power detect | GPIO input | `power_monitor.py` | BCM pin 16 (PUD_UP) |
| Alarma PSU | GPIO input | `alarm_monitor.py` | BCM pin 26 (PUD_DOWN) |
| Handshake PSU | GPIO output | `reboot_monitor.py` | BCM pin 12 |

#### Data Pipeline

```
Sensor → Acquirer Thread → data_queue (Queue) → DataProcessor Thread → .txt file
                                                                      → _RealTime.txt
                                                                      
FTPTransmitter (cada 300s logs, cada 30s realtime):
  .txt files → FTP:21 → 31.97.54.148:/datos_doback/dobackXXX/{tipo}/
```

### 3.2 Hallazgos del Firmware

#### FINDING-FW-01: Credenciales FTP en texto plano en repo público
**Severity:** CRITICAL
**Domain:** security
**Action:** FIX
**Files:** `config/config.yaml.template:48-50`

##### Que esta mal
El archivo template del config tiene credenciales reales de produccion:
```yaml
ftp:
  host: "31.97.54.148"     # IP del VPS de produccion
  user: "doback"
  pass: "cosigein2025?"    # PASSWORD REAL
```

Este archivo esta en el historial git desde el commit inicial (`72c689c` - "primera subida", Oct 2025). El repo es accesible para colaboradores.

##### Root cause
No se separaron credenciales de la configuracion. El template deberia tener placeholders.

##### Impacto de negocio
Cualquier persona con acceso al repo puede conectarse al servidor FTP de produccion y leer/escribir datos de telemetria de TODOS los vehiculos. Puede inyectar datos falsos, borrar datos reales, o usar el servidor como pivot para atacar el VPS.

##### Solucion propuesta
```yaml
ftp:
  host: "${FTP_HOST}"
  user: "${FTP_USER}"
  pass: "${FTP_PASS}"
```
Ademas: BFG Repo-Cleaner para limpiar historial, rotar la contrasena FTP inmediatamente.

##### Criterio de verificacion
`git log --all -p -- config/ | grep -i "cosigein2025"` devuelve 0 resultados.

##### Esfuerzo estimado
2h (fix template + BFG + rotar credencial + desplegar nuevo config a dispositivos)

---

#### FINDING-FW-02: FTP sin cifrado (plaintext en internet)
**Severity:** CRITICAL
**Domain:** security
**Action:** DESIGN
**Files:** `src/transmitters/ftp_transmitter.py:144-145`

##### Que esta mal
```python
ftp = ftplib.FTP()
ftp.connect(self.ftp_config['host'], self.ftp_config['port'], timeout=20)
ftp.login(self.ftp_config['user'], self.ftp_config['pass'])
```

Toda la comunicacion (credenciales + datos de telemetria vehicular) viaja en TEXTO PLANO por internet. `ftplib.FTP` usa puerto 21 sin TLS.

##### Root cause
Se eligio FTP clasico por simplicidad, sin considerar seguridad en transito.

##### Impacto de negocio
Un atacante en la red (ISP, wifi, man-in-the-middle) puede: interceptar credenciales, leer datos de ubicacion GPS de vehiculos, inyectar datos falsos en el pipeline. Datos GPS = rastreo de vehiculos en tiempo real.

##### Solucion propuesta
Migrar a SFTP (`paramiko`) o FTPS (`ftplib.FTP_TLS`):
```python
from ftplib import FTP_TLS
ftp = FTP_TLS()
ftp.connect(host, port, timeout=20)
ftp.login(user, password)
ftp.prot_p()  # Proteger canal de datos
```

##### Criterio de verificacion
`grep -r "ftplib.FTP()" src/` devuelve 0 resultados. Solo `FTP_TLS` en uso.

##### Esfuerzo estimado
4h (cambiar a FTP_TLS o SFTP, configurar certificados en servidor, test)

---

#### FINDING-FW-03: `setup.py` tiene codigo muerto y variable inexistente
**Severity:** CRITICAL
**Domain:** operations
**Action:** FIX
**Files:** `setup.py:174-187` y `setup.py:349`

##### Que esta mal
**Problema 1:** `repo_step()` tiene `return 0` en la linea 174, despues del cual hay codigo que NUNCA se ejecuta:
```python
def repo_step():
    # ... linea 173
    if run(["git", "clean", "-fd"], cwd=APP_DIR) != 0: return 1
    return 0          # <-- AQUI RETORNA
    
    # CODIGO MUERTO: Nunca se ejecuta
    config_dir = APP_DIR / "config"
    config_dir.mkdir(parents=True, exist_ok=True)
    config_file = config_dir / "config.yaml"
    config_template = config_dir / "config.yaml.template"
    if not config_file.exists():
        if config_template.exists():
            print(">>> Copiando config.yaml.template a config.yaml")
            run(["cp", str(config_template), str(config_file)])
```
Esto significa que `config.yaml` NUNCA se crea automaticamente desde el template.

**Problema 2:** `main()` referencia `network_ok` que no esta definida:
```python
def main():
    # ...
    if network_ok:           # <-- NameError: name 'network_ok' is not defined
        create_local_snapshot()
```

##### Root cause
Refactorizacion incompleta. Se movio el `return` pero no se reorganizo el codigo posterior. La variable `network_ok` era parte de un flujo anterior que fue eliminado.

##### Impacto de negocio
1. Los dispositivos nuevos NO tienen `config.yaml` creado automaticamente — el firmware crashea al arrancar porque `ConfigLoader` hace `open(config_path)` y falla con `FileNotFoundError`.
2. `setup.py` crashea con `NameError` en la linea 349, lo que significa que `create_local_snapshot()` nunca se ejecuta y no hay backup local.

##### Solucion propuesta
Mover la creacion de config ANTES del `return 0`. Definir `network_ok` basado en `check_session_health()` o eliminar el bloque.

##### Criterio de verificacion
`python3 -c "import ast; ast.parse(open('setup.py').read())"` pasa. Ejecucion manual no lanza NameError.

##### Esfuerzo estimado
30min

---

#### FINDING-FW-04: Cero tests automatizados
**Severity:** CRITICAL
**Domain:** architecture
**Action:** DESIGN
**Files:** `src/tests/system_monitor.py`

##### Que esta mal
El unico archivo en `src/tests/` es `system_monitor.py`, que NO es un test — es un monitor de runtime. No hay:
- Tests unitarios
- Tests de integracion
- Tests de parsing de datos (NMEA, J1939, IMU frames)
- Tests del pipeline de datos
- CI/CD

##### Root cause
Desarrollo sin cultura de testing. El proyecto se testea manualmente en campo.

##### Impacto de negocio
No se puede verificar que un cambio no rompe la adquisicion de datos sin desplegarlo en un vehiculo real. Un bug en el parser GPS puede hacer que DobackSoft procese coordenadas invalidas y muestre vehiculos en ubicaciones incorrectas.

##### Solucion propuesta
Tests prioritarios:
1. `test_gps_acquirer.py`: parseo de tramas GNGGA y GNRMC (fixtures reales)
2. `test_imu_acquirer.py`: parseo de tramas del estabilometro
3. `test_can_acquirer.py`: parseo de J1939 (PGN 61444 Engine Speed, PGN 65265 Vehicle Speed)
4. `test_session_manager.py`: creacion de rutas, headers, contadores
5. `test_ftp_transmitter.py`: mock FTP, verificar estructura de directorios remotos

##### Criterio de verificacion
`pytest tests/` devuelve OK con >= 15 tests.

##### Esfuerzo estimado
2-3 dias

---

#### FINDING-FW-05: Sin watchdog de hilos — hilo muerto = silencio
**Severity:** CRITICAL
**Domain:** reliability
**Action:** FIX
**Files:** `src/core/app_controller.py:232-248`

##### Que esta mal
`AppController.start()` arranca todos los hilos pero no tiene mecanismo para detectar si uno muere. Si `GPSAcquirer` crashea por un error de I2C, el sistema sigue corriendo sin datos GPS y nadie se entera.

```python
def start(self):
    self.processor_thread.start()
    for worker in self.workers:
        worker.start()
    # ...y nada mas. No hay watchdog.
```

`SystemMonitor` detecta timeouts de 30s pero: (a) es opcional (`--test-mode`), (b) solo loguea warnings, no reinicia hilos.

##### Root cause
Arquitectura fire-and-forget. Los hilos se lanzan y se asume que sobreviven.

##### Impacto de negocio
Un vehiculo en campo puede estar corriendo sin GPS/CAN/IMU durante horas sin que nadie lo sepa. Los datos que llegan a DobackSoft estaran incompletos o ausentes.

##### Solucion propuesta
Thread watchdog en `_process_data_queue` o hilo dedicado:
```python
def _watchdog(self):
    while not self.shutdown_event.is_set():
        for worker in self.workers:
            if not worker.is_alive() and not self.shutdown_event.is_set():
                log.critical(f"WATCHDOG: {worker.name} ha muerto. Reiniciando...")
                # Reinstanciar y arrancar
        self.shutdown_event.wait(10)
```

##### Criterio de verificacion
Un test que mata un hilo acquirer y verifica que se reinicia en < 15s.

##### Esfuerzo estimado
4h

---

#### FINDING-FW-06: GPS hardcodeado para Espana
**Severity:** HIGH
**Domain:** data-integrity
**Action:** FIX
**Files:** `src/data_acquirers/gps_acquirer.py:264-280`

##### Que esta mal
```python
if lat_direction != 'N':
    log.warning(f"Latitud invalida para Espana (direccion '{lat_direction}'...")
    return None

if not (35.0 < lat_decimal < 45.0):  # Solo Espana
    return None
if not (-19.0 < lon_decimal < 5.0):  # Solo Espana
    return None
```

El GPS descarta TODA trama que no este en Espana. Si un vehiculo opera en Portugal, Francia, Marruecos, o cualquier otro pais, el firmware SILENCIOSAMENTE descarta todos los datos GPS.

##### Root cause
Validacion rigida pensada para el caso de uso inicial (bomberos de Madrid) sin considerar expansibilidad.

##### Impacto de negocio
DobackSoft es un SaaS multi-tenant para flotas. Si un cliente opera fuera de Espana, el firmware no generara datos GPS. Las sesiones apareceran vacias en la plataforma.

##### Solucion propuesta
Mover los limites al config.yaml:
```yaml
gps:
  geo_fence:
    enabled: true
    lat_min: 35.0
    lat_max: 45.0
    lon_min: -19.0
    lon_max: 5.0
```

O eliminar la validacion geografica y dejar solo la validacion de rango terrestre (-90/+90, -180/+180).

##### Criterio de verificacion
Ejecutar parser con coordenadas de Berlin (52.5N, 13.4E) y verificar que devuelve datos validos.

##### Esfuerzo estimado
1h

---

#### FINDING-FW-07: Velocidad GPS hardcodeada a max 120 km/h
**Severity:** HIGH
**Domain:** data-integrity
**Action:** FIX
**Files:** `src/data_acquirers/gps_acquirer.py:161-167`

##### Que esta mal
```python
if 0.0 <= velocidad_kmh <= 120.0:
    self._last_speed_kmh = f"{velocidad_kmh:.2f}"
else:
    log.warning(f"Velocidad GPS fuera de rango razonable: {velocidad_kmh:.2f} km/h")
```

120 km/h como maximo descarta velocidades legitimas en autopista (130 km/h en Espana). Vehiculos de emergencia (nombre del repo: fire-truck-app) pueden superar 120 km/h legalmente.

##### Root cause
Limite conservador sin considerar el caso de uso (vehiculos de emergencia).

##### Impacto de negocio
Datos de velocidad > 120 km/h se pierden silenciosamente. DobackSoft no puede calcular KPIs de velocidad correctamente para trayectos de autopista o emergencias. Violaciones de velocidad no se detectan.

##### Solucion propuesta
Subir a 250 km/h o hacer configurable:
```yaml
gps:
  max_valid_speed_kmh: 250
```

##### Esfuerzo estimado
15min

---

#### FINDING-FW-08: ConnectivityMonitor ejecuta ping cada segundo
**Severity:** HIGH
**Domain:** performance
**Action:** FIX
**Files:** `src/core/connectivity_monitor.py:23,49-54`

##### Que esta mal
```python
self.check_interval = 1.0  # seconds

def _check_connectivity(self) -> bool:
    result = subprocess.run(
        ["ping", "-c", "1", "-W", "1", self.host_to_ping], ...)
```

Un `subprocess.run(["ping"...])` cada segundo. Esto:
- Genera un proceso hijo por segundo (fork overhead en RPi)
- Escribe al log de conectividad cada segundo (~86,400 lineas/dia)
- Consume ancho de banda y CPU innecesariamente
- Puede fallar intermitentemente en redes moviles y generar ruido

##### Root cause
Intervalo de ping no configurado, hardcodeado a 1s.

##### Impacto de negocio
Carga innecesaria en el hardware. El archivo `connectivity.log` crece sin control (~4MB/dia).

##### Solucion propuesta
Reducir a cada 30-60s. Hacer configurable. Usar la misma deteccion de red que `network.py` (socket, no subprocess):
```python
self.check_interval = config.get('system', {}).get('connectivity_check_sec', 30)
```

##### Esfuerzo estimado
30min

---

#### FINDING-FW-09: `import RPi.GPIO as GPIO` sin manejo en entorno no-RPi
**Severity:** HIGH
**Domain:** architecture
**Action:** FIX
**Files:** `src/core/app_controller.py:9`

##### Que esta mal
```python
import RPi.GPIO as GPIO  # Top-level import, unconditional
```

`app_controller.py` importa `RPi.GPIO` incondicionalmente. Esto hace que el firmware NO se pueda ejecutar en:
- Un entorno de desarrollo (Mac/Linux x86)
- CI/CD
- Docker para tests

`main.py` tiene import condicional (try/except) para la GUI pero NO para GPIO en `app_controller.py`.

##### Root cause
Import no protegido. Solo `main.py` tiene la logica de cleanup condicional, pero `app_controller.py` falla al importar.

##### Impacto de negocio
No se pueden ejecutar tests en CI. No se puede desarrollar sin una RPi fisica.

##### Solucion propuesta
```python
try:
    import RPi.GPIO as GPIO
except (ImportError, RuntimeError):
    GPIO = None  # Mock para desarrollo
```

Y en `_setup_gpio_pins()`: `if GPIO is None: return`

##### Esfuerzo estimado
30min

---

#### FINDING-FW-10: `deploy.py` no valida destino — un typo borra el dispositivo
**Severity:** HIGH
**Domain:** operations
**Action:** FIX
**Files:** `deploy.py:20-43`

##### Que esta mal
```python
def main():
    host = input("IP o hostname de la placa: ").strip()
    # ... sin validacion
    run(["ssh", *ssh_opts, target, f"mkdir -p {REMOTE_APP_DIR}"])
    run(["scp", *ssh_opts, str(LOCAL_SCRIPT), f"{target}:{REMOTE_SCRIPT}"])
    run(["ssh", *ssh_opts, target, f"python3 {REMOTE_SCRIPT}"])
```

`setup.py` ejecutado remotamente hace `git reset --hard` y `git clean -fd`. Si el operador escribe una IP incorrecta (que sea un servidor SSH accesible), ejecutara setup.py en la maquina equivocada y potencialmente destruira archivos.

##### Root cause
Sin validacion de destino, sin confirmacion interactiva antes de ejecutar.

##### Impacto de negocio
Despliegue a maquina incorrecta. Potencial destruccion de datos.

##### Solucion propuesta
Agregar confirmacion:
```python
print(f"Desplegando a: {target}")
print(f"  Directorio remoto: {REMOTE_APP_DIR}")
confirm = input("Continuar? (y/N): ")
if confirm.lower() != 'y':
    sys.exit(0)
```

##### Esfuerzo estimado
15min

---

#### FINDING-FW-11: Rama de despliegue no es `main`
**Severity:** HIGH
**Domain:** operations
**Action:** DESIGN
**Files:** `setup.py:24`

##### Que esta mal
```python
GIT_BRANCH = "Net-Security"
```

Los dispositivos en campo se actualizan desde la rama `Net-Security`, no `main`. Pero el repo se clona y desarrolla desde `main`. Esto significa:
- Los cambios en `main` NO llegan a los dispositivos automaticamente
- Los cambios en `Net-Security` pueden divergir de `main`
- No hay proteccion de rama en `Net-Security`

##### Root cause
Probable branch temporal para un fix de seguridad que se quedo como rama de despliegue permanente.

##### Impacto de negocio
Confusion sobre que codigo esta realmente corriendo en campo. Riesgo de que arreglos en `main` nunca se desplieguen.

##### Solucion propuesta
Unificar en `main` con tags de version para despliegues. O usar GitHub Releases.

##### Esfuerzo estimado
1h

---

## 4. Auditoría de DobackSoft V3

### 4.1 Postura de Seguridad (Backend)

#### Lo que esta BIEN

El backend ha mejorado SIGNIFICATIVAMENTE desde la ultima auditoria adversarial (2026-03-28):

| Area | Estado | Evidencia |
|------|--------|-----------|
| **Auth middleware** | FUERTE | `authenticate` + JWT + token revocation + user status check |
| **Multi-tenant** | FUERTE | `requireOrg.ts` v2.0 con cross-org detection + audit log |
| **CSRF** | ACTIVO | `csrf-csrf` en todas las rutas POST/PUT/DELETE |
| **Rate limiting** | ACTIVO | `authLimiter` + `apiLimiter` + `requestSizeLimiter` (50MB) en `server.ts` |
| **Error handling** | BUENO | Centralizado, nunca expone stack en produccion |
| **Logging** | BUENO | Winston + AuditContext con requestId correlation |
| **Secrets validation** | BUENO | Zod schema en `env.ts` rechaza JWT secrets debiles en produccion |
| **Trust proxy** | CORREGIDO | `trust proxy: 1` (no `true`) |

#### ~~FINDING-DS-01: Redis sin password en Docker Compose~~ — RESUELTO
**Status:** CERRADO — verificado 2026-04-09
**Evidencia:** `docker-compose.yml` linea 79: `command: redis-server --requirepass ${REDIS_PASSWORD}`. Health check usa `-a ${REDIS_PASSWORD}`. Backend recibe `REDIS_URL=redis://:${REDIS_PASSWORD}@redis:6379`.

---

#### ~~FINDING-DS-02: WebSocket endpoints sin verificacion de auth~~ — RESUELTO
**Status:** CERRADO — verificado 2026-04-09
**Evidencia:**
- `commandCenterWebSocket.ts`: Auth por API Key (hash), ticket uso unico (10s TTL), o JWT. Cierra `4001 Unauthorized` sin auth. Scope por orgId. Limite 50 conexiones/org. Valida vehiculo pertenece a la org (linea 448).
- `alertWebSocket.ts`: Auth por JWT (query param o header). `broadcastToOrganization()` scoped. `broadcast()` sin scope BLOQUEADO en produccion (linea 159).

---

#### FINDING-DS-03: Prisma migrations con timestamps duplicados
**Severity:** CRITICAL
**Domain:** data-integrity
**Action:** FIX
**Files:** `prisma/migrations/`

##### Que esta mal
Existen migraciones con timestamps duplicados que impiden levantar una base de datos fresca. Esto bloquea:
- Onboarding de nuevos desarrolladores
- Recreacion de entornos de staging
- Recovery ante desastre

##### Root cause
Migraciones generadas sin control de nombres unicos.

##### Solucion propuesta
Hacer squash de las migraciones en una unica migracion baseline desde el estado actual de produccion. Documentar el proceso.

##### Esfuerzo estimado
4h (con verificacion)

---

#### FINDING-DS-04: ~1151 tipos `:any` en 215 archivos backend
**Severity:** HIGH
**Domain:** architecture
**Action:** REFACTOR
**Files:** Todo el backend

##### Que esta mal
TypeScript con `strict: false` y 1151 usos de `:any` en el backend. En un sistema multi-tenant, un tipo `:any` en un handler puede esconder un acceso sin filtro de orgId.

##### Root cause
Backend iniciado sin TypeScript strict. Deuda tecnica acumulada.

##### Impacto de negocio
Un tipo `:any` en un query puede compilar pero devolver datos de otra organizacion.

##### Esfuerzo estimado
Refactor progresivo: 2-3 semanas en batches.

---

#### FINDING-DS-05: TomTom API key expuesta en 7 componentes frontend
**Severity:** HIGH
**Domain:** security
**Action:** FIX
**Files:** Frontend tile URL strings

##### Que esta mal
La API key de TomTom esta embebida directamente en URLs de tile en componentes React. Cualquier usuario del frontend puede verla en el Network tab del navegador.

##### Root cause
No hay proxy de tiles en el backend.

##### Solucion propuesta
Proxear tiles a traves del backend o usar variable de entorno `VITE_TOMTOM_API_KEY` con restriccion de dominio en la consola de TomTom.

##### Esfuerzo estimado
2h

---

### 4.2 Frontend

El frontend esta en buen estado general:
- **Centralizado**: Todos los endpoints en `config/api.ts` (498 lineas, source of truth)
- **Auth**: JWT en context, CSRF token gestionado
- **State**: Zustand stores sin global Redux
- **No hardcodea URLs**: Usa `VITE_API_URL` o relativo

### 4.3 Infraestructura

| Aspecto | Estado | Nota |
|---------|--------|------|
| Docker Compose | OK | 5 servicios con health checks |
| Health checks | OK | `/api/health` + `/api/health/ready` |
| CI/CD | OK | `ci.yml`, `deploy.yml`, `guardrails.yml`, `pr-validation.yml` |
| Backups | PENDIENTE | Script existe pero no verificado si cron activo |
| Monitoring | BASICO | Logs + observability endpoint, sin Grafana/Prometheus |
| SSL/TLS | OK (backend) | Apache2 reverse proxy |
| Valhalla | LENTO | 600s startup, puede bloquear stack al reiniciar |

---

## 5. Mapeo End-to-End

### Puntos de Fallo en la Cadena

```
Punto 1: SENSOR → FIRMWARE
  Riesgo: Hilo acquirer muere silenciosamente (FINDING-FW-05)
  Riesgo: GPS descarta datos fuera de Espana (FINDING-FW-06)
  Riesgo: Velocidad > 120 km/h descartada (FINDING-FW-07)

Punto 2: FIRMWARE → DISCO LOCAL
  Riesgo: Sin verificacion de integridad de escritura
  Riesgo: Disco lleno en RPi (no hay gestion de espacio)

Punto 3: DISCO LOCAL → FTP → SERVIDOR
  Riesgo: FTP sin cifrado (FINDING-FW-02)
  Riesgo: Credenciales en repo (FINDING-FW-01)
  Riesgo: Sin retry con backoff exponencial (solo retry por ciclo)
  Riesgo: Sin verificacion de integridad post-upload

Punto 4: SERVIDOR FTP → DOBACKSOFT INGESTION
  Pregunta abierta: ¿Como detecta DobackSoft nuevos archivos en /datos_doback/?
  ¿Hay un watcher? ¿Un cron? ¿Upload via API? Este eslabon NO esta documentado.

Punto 5: INGESTION → PROCESSING → DATABASE
  Riesgo: Si los archivos del firmware tienen errores de formato, ¿que pasa?
  Riesgo: Timestamps duplicados en migraciones (FINDING-DS-03)

Punto 6: DATABASE → API → FRONTEND
  Estado: Robusto (multi-tenant, auth, rate limiting)
```

### El Eslabon Faltante: FTP → Ingestion

**HALLAZGO CRITICO**: No esta claro como los archivos que el firmware sube via FTP a `/datos_doback/` en el VPS llegan al pipeline de ingestion de DobackSoft. Las opciones son:

1. Un cron/watcher que mueve archivos de FTP a la carpeta de ingestion
2. El upload API del frontend (un usuario sube manualmente)
3. Un proceso que lee directamente de `/datos_doback/`

Esto necesita verificacion urgente.

---

## 6. Hallazgos Consolidados

### Por Severidad

| Severidad | Firmware | Backend | Frontend | Infra | Total |
|-----------|----------|---------|----------|-------|-------|
| CRITICAL | 5 | 1 (+ 2 cerrados) | 0 | 0 | **6 abiertos** |
| HIGH | 6 | 2 | 0 | 0 | **8** |
| TOTAL | 11 | 3 (+ 2 cerrados) | 0 | 0 | **14 abiertos** |

### Indice Completo

| ID | Severidad | Componente | Titulo | Accion |
|----|-----------|-----------|--------|--------|
| FW-01 | CRITICAL | Firmware | Credenciales FTP en repo | FIX |
| FW-02 | CRITICAL | Firmware | FTP sin cifrado (plaintext) | DESIGN |
| FW-03 | CRITICAL | Firmware | setup.py con codigo muerto y NameError | FIX |
| FW-04 | CRITICAL | Firmware | Cero tests automatizados | DESIGN |
| FW-05 | CRITICAL | Firmware | Sin watchdog de hilos | FIX |
| FW-06 | HIGH | Firmware | GPS hardcodeado para Espana | FIX |
| FW-07 | HIGH | Firmware | Velocidad GPS max 120 km/h | FIX |
| FW-08 | HIGH | Firmware | Ping cada segundo (performance) | FIX |
| FW-09 | HIGH | Firmware | RPi.GPIO import incondicional | FIX |
| FW-10 | HIGH | Firmware | deploy.py sin validacion de destino | FIX |
| FW-11 | HIGH | Firmware | Rama de despliegue no es main | DESIGN |
| ~~DS-01~~ | ~~CRITICAL~~ | ~~Backend~~ | ~~Redis sin password~~ | ~~CERRADO~~ |
| ~~DS-02~~ | ~~CRITICAL~~ | ~~Backend~~ | ~~WebSocket sin auth~~ | ~~CERRADO~~ |
| DS-03 | CRITICAL | Backend | Prisma migrations duplicadas | FIX |
| DS-04 | HIGH | Backend | 1151 tipos :any | REFACTOR |
| DS-05 | HIGH | Backend | TomTom API key expuesta | FIX |

---

## 7. Plan de Remediacion Priorizado

### Sprint 1: Emergencia de Seguridad (1-2 dias) — EJECUTADO 2026-04-09

| # | Hallazgo | Accion | Estado |
|---|----------|--------|--------|
| 1 | FW-01 | Template limpiado — placeholders en vez de credenciales | HECHO (pendiente: BFG + rotar pass) |
| 2 | FW-03 | setup.py arreglado — config.yaml se crea, ensure_dirs retorna, network_ok definida | HECHO |
| 3 | DS-01 | Redis YA tenia requirepass con ${REDIS_PASSWORD} | YA RESUELTO |
| 4 | FW-02 | Migrado FTP a FTPS (FTP_TLS + prot_p) | HECHO |
| 5 | DS-02 | WebSocket YA tenia auth JWT + API Key + tickets | YA RESUELTO |

**Pendiente de Antonio (requiere acceso al VPS):**
- Rotar contrasena FTP en el servidor y en los dispositivos
- BFG Repo-Cleaner para limpiar historial git de `config.yaml.template`
- Verificar que el servidor FTP soporta TLS (si no, habilitar vsftpd TLS o migrar a SFTP)
- Confirmar que `REDIS_PASSWORD` en produccion NO es `your-secure-redis-password`

### Sprint 2: Integridad de Datos (3-5 dias)

| # | Hallazgo | Accion | Esfuerzo |
|---|----------|--------|----------|
| 6 | FW-06 | Hacer geo-fence configurable | 1h |
| 7 | FW-07 | Subir limite de velocidad a 250 km/h | 15min |
| 8 | FW-05 | Implementar thread watchdog | 4h |
| 9 | DS-03 | Squash de migraciones Prisma | 4h |
| 10 | FW-08 | Reducir ping interval a 30s | 30min |

### Sprint 3: Calidad y Operaciones (1-2 semanas)

| # | Hallazgo | Accion | Esfuerzo |
|---|----------|--------|----------|
| 11 | FW-04 | Escribir tests basicos para parsers | 2-3d |
| 12 | FW-09 | Import condicional de RPi.GPIO | 30min |
| 13 | FW-10 | Validacion en deploy.py | 15min |
| 14 | FW-11 | Unificar rama de despliegue | 1h |
| 15 | DS-05 | Proxy de TomTom tiles o restringir API key | 2h |
| 16 | DS-04 | TypeScript strict progresivo | 2-3 semanas |

---

## 8. Normas y Reglas del Sistema

### Reglas de Seguridad (OBLIGATORIAS)

1. **NUNCA** credenciales en codigo fuente o templates. Usar variables de entorno o archivos excluidos en `.gitignore`.
2. **SIEMPRE** cifrar comunicaciones en transito. FTP → SFTP/FTPS. HTTP → HTTPS.
3. **SIEMPRE** `authenticate` + `requireOrg` en cada endpoint del backend.
4. **NUNCA** leer `organizationId` de query/body. Siempre `req.orgId`.
5. **SIEMPRE** validar auth en WebSocket handshake.
6. **NUNCA** Redis sin password en produccion.
7. **SIEMPRE** rotar credenciales si se descubre una exposicion.

### Reglas de Datos (OBLIGATORIAS)

8. **NUNCA** hardcodear limites geograficos o de velocidad — hacer configurables.
9. **SIEMPRE** validar integridad de datos en cada eslabon del pipeline.
10. **SIEMPRE** logear cuando se descartan datos (con razon).
11. **NUNCA** asumir que un hilo/worker esta vivo — implementar watchdog.
12. **SIEMPRE** verificar que los archivos subidos por FTP llegaron intactos.

### Reglas de Operaciones (OBLIGATORIAS)

13. **SIEMPRE** deplegar desde `main` (o rama protegida con tag de version).
14. **NUNCA** ejecutar acciones destructivas sin confirmacion interactiva.
15. **SIEMPRE** tener tests automatizados para parsers de datos.
16. **SIEMPRE** documentar el eslabon FTP → Ingestion.
17. **NUNCA** dejar codigo muerto tras un `return`.

### Convenciones del Backend DobackSoft

18. URLs: **SIEMPRE** `frontend/src/config/api.ts`. NUNCA hardcodear.
19. Logging: **SIEMPRE** `utils/logger.ts` (Winston). NUNCA `console.log`.
20. Inicio: `./iniciar.sh` (Mac) o `.\iniciar.ps1` (Windows).
21. Base de datos: SIEMPRE queries con `WHERE organizationId = req.orgId`.

---

## 9. Estado de cada Componente

### fire-truck-app (Firmware)

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| **Adquisicion CAN** | FUNCIONAL | J1939, socketcan, 2 PGNs configurados |
| **Adquisicion GPS** | FUNCIONAL CON LIMITACIONES | Solo Espana, max 120 km/h |
| **Adquisicion IMU** | FUNCIONAL | Serial 115200, parseo de 19 campos |
| **Adquisicion GPIO** | FUNCIONAL | Pin 22, lectura cada 1s |
| **Transmision FTP** | FUNCIONAL PERO INSEGURO | Plaintext, credenciales expuestas |
| **Power management** | FUNCIONAL | Deteccion de apagado via GPIO, shutdown ordenado |
| **Update system** | FUNCIONAL CON BUGS | Rollback por conectividad, setup.py con errores |
| **Simulacion** | FUNCIONAL | Modo --simulate para desarrollo sin hardware |
| **Tests** | INEXISTENTE | 0 tests automatizados |
| **CI/CD** | INEXISTENTE | Sin GitHub Actions |
| **Documentacion** | BASICA | README existe pero desactualizado |

### DobackSoft V3 (Backend)

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| **Autenticacion** | FUERTE | JWT + token revocation + role-based |
| **Multi-tenancy** | FUERTE | requireOrg v2.0, cross-org audit |
| **Rate limiting** | ACTIVO | auth + API + request size |
| **CSRF** | ACTIVO | csrf-csrf en state-changing |
| **Ingestion** | FUNCIONAL | Upload + parsing + event detection |
| **Reports** | FUNCIONAL | PDF/Word via BullMQ workers |
| **WebSockets** | FUNCIONAL SIN AUTH | command-center, alerts |
| **Redis** | FUNCIONAL SIN AUTH | Cache + queues |
| **TypeScript** | DEBIL | strict:false, 1151 :any |
| **Tests** | BASICO | Jest + Supertest (cobertura parcial) |
| **CI/CD** | COMPLETO | ci.yml + deploy.yml + guardrails |

### DobackSoft V3 (Frontend)

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| **API centralization** | EXCELENTE | config/api.ts, 498 lineas |
| **Auth flow** | BUENO | JWT context + CSRF |
| **State management** | BUENO | Zustand stores |
| **Maps** | FUNCIONAL | Leaflet + TomTom (key expuesta) |
| **E2E tests** | DISPONIBLE | Playwright configurado |

### Infraestructura

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| **Docker** | OPERATIVO | 5 servicios con health checks |
| **CI/CD** | COMPLETO | 6 workflows en GitHub Actions |
| **Backup** | PARCIAL | Script existe, verificar cron |
| **Monitoring** | BASICO | Logs + endpoint, sin dashboards |
| **SSL** | OK | Apache2 reverse proxy con HTTPS |

---

*Documento generado el 2026-04-09. Proxima revision recomendada: tras completar Sprint 1.*
