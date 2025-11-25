# 🔬 Análisis Técnico Completo: fire-truck-app (Dispositivo Doback)

## 📚 Índice

1. [Arquitectura General](#arquitectura-general)
2. [Flujo de Ejecución](#flujo-de-ejecución)
3. [Análisis Componente por Componente](#análisis-componente-por-componente)
4. [Sistema de Hilos y Concurrencia](#sistema-de-hilos-y-concurrencia)
5. [Manejo de Datos](#manejo-de-datos)
6. [Validaciones y Filtros](#validaciones-y-filtros)
7. [Gestión de Sesiones](#gestión-de-sesiones)
8. [Sistema de Archivos](#sistema-de-archivos)
9. [Transmisión FTP](#transmisión-ftp)
10. [Monitores del Sistema](#monitores-del-sistema)
11. [Problemas y Limitaciones](#problemas-y-limitaciones)
12. [Recomendaciones de Mejora](#recomendaciones-de-mejora)

---

## 🏗️ Arquitectura General

### **Patrón de Diseño: Producer-Consumer con Threading**

```
┌─────────────────────────────────────────────────────────────┐
│                    main.py (Punto de Entrada)                │
│  - Carga configuración YAML                                  │
│  - Configura logging                                         │
│  - Espera 60 segundos (TODO: ¿Por qué?)                     │
│  - Crea AppController                                        │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│              AppController (Orquestador Central)             │
│  ┌────────────────────────────────────────────────────┐     │
│  │  Queue<DataPacket> (Thread-Safe)                  │     │
│  │  - data_queue: Cola de mensajes IPC               │     │
│  │  - shutdown_event: Event de parada                │     │
│  └────────────────────────────────────────────────────┘     │
│                                                              │
│  ┌──────────────────┐  ┌──────────────────┐                │
│  │ PRODUCERS        │  │ CONSUMER         │                │
│  │ (Adquiridores)   │─▶│ (DataProcessor)  │                │
│  │                  │  │                  │                │
│  │ • IMUAcquirer    │  │ Formatea datos   │                │
│  │ • GPSAcquirer    │  │ Escribe archivos │                │
│  │ • CANAcquirer    │  │ Actualiza RealTime│               │
│  │ • GPIOAcquirer   │  └──────────────────┘                │
│  └──────────────────┘                                       │
│                                                              │
│  ┌──────────────────┐  ┌──────────────────┐                │
│  │ MONITORS         │  │ TRANSMITTER      │                │
│  │                  │  │                  │                │
│  │ • PowerMonitor   │  │ • FTPTransmitter │                │
│  │ • AlarmMonitor   │  │   - Logs históricos│              │
│  │ • RebootMonitor  │  │   - RealTime     │                │
│  └──────────────────┘  └──────────────────┘                │
└─────────────────────────────────────────────────────────────┘
```

### **Componentes Principales**

| Componente | Responsabilidad | Tipo |
|------------|----------------|------|
| `main.py` | Punto de entrada, inicialización | Script |
| `AppController` | Orquestación, gestión de hilos | Clase |
| `SessionManager` | Gestión de sesiones y archivos | Clase |
| `BaseAcquirer` | Clase base para adquisidores | Abstracta |
| `IMUAcquirer` | Lectura de estabilómetro | Thread |
| `GPSAcquirer` | Lectura de GPS (I2C/NMEA) | Thread |
| `CANAcquirer` | Lectura de bus CAN (J1939) | Thread |
| `GPIOAcquirer` | Lectura de sensor rotativo | Thread |
| `FTPTransmitter` | Subida de archivos vía FTP | Thread |
| `PowerMonitor` | Detección de apagado del vehículo | Thread |
| `AlarmMonitor` | Detección de alarmas | Thread |
| `RebootMonitor` | Handshake con fuente alimentación | Thread |

---

## 🔄 Flujo de Ejecución

### **1. Inicialización (`main.py`)**

```python
# PASO 1: Parsear argumentos
parser.add_argument("--config", default="config/config.yaml")
parser.add_argument("--gui", action="store_true")

# PASO 2: Cargar configuración YAML
config_loader = ConfigLoader(args.config)
config = config_loader.get_config()

# PASO 3: Configurar logging
setup_logging(config)
# - Crea archivo rotativo: fire-truck-app_app.log (5 MB, 5 backups)
# - Handler consola + archivo
# - Nivel de log configurable (DEBUG, INFO, WARNING, ERROR, CRITICAL)

# PASO 4: Crear AppController
app_controller = AppController(config)

# PASO 5: Configurar manejo de señales
signal.signal(signal.SIGINT, signal_handler)   # Ctrl+C
signal.signal(signal.SIGTERM, signal_handler)  # systemctl stop

# PASO 6: ⚠️ ESPERA 60 SEGUNDOS (TODO: ¿Por qué?)
time.sleep(60)

# PASO 7: Iniciar servicios
app_controller.start()
```

**⚠️ PROBLEMA DETECTADO**: La espera de 60 segundos en `main.py:60` está hardcodeada y comentada como "TODO". Esto retrasa innecesariamente el inicio.

**Recomendación**: Eliminar o hacer configurable.

---

### **2. Construcción de AppController**

```python
def __init__(self, config: dict):
    self.config = config
    self.data_queue = Queue()              # Cola thread-safe
    self.shutdown_event = threading.Event() # Event para parada
    self.workers = []                       # Lista de threads
    self.active_data_types = []            # Tipos de datos activos
    self.latest_data = {}                  # Últimos datos (con lock)
    self.data_lock = threading.Lock()      # Lock para latest_data
    self.log_line_counters = {}            # Contadores de líneas
    
    # Crea SessionManager
    self.session_manager = SessionManager(config)
    
    # Inicializa workers
    self._initialize_workers()
    
    # Crea hilo procesador
    self.processor_thread = threading.Thread(
        target=self._process_data_queue,
        name="DataProcessor"
    )
```

**Flujo de `_initialize_workers()`**:

1. **Lee configuración**: `config.get('data_sources', {})`
2. **Para cada fuente habilitada**:
   - Crea instancia del acquirer correspondiente
   - Añade a `workers[]` y `active_data_types[]`
3. **Crea FTPTransmitter** (si está habilitado)
4. **Crea Monitores** (Power, Alarm, Reboot)
5. **Configura GPIO centralmente** (evita condiciones de carrera)
6. **Crea directorios de datos** con `session_manager.ensure_data_directories()`

---

### **3. Inicio de Servicios (`app_controller.start()`)**

```python
def start(self):
    # 1. Escribir cabeceras de sesión en todos los archivos
    self._write_session_headers()
    
    # 2. Iniciar hilo procesador
    self.processor_thread.start()
    
    # 3. Iniciar todos los workers (threads)
    for worker in self.workers:
        worker.start()
```

**Orden de inicio**:
1. **Cabeceras**: Se escriben ANTES de iniciar threads
2. **Procesador**: Se inicia PRIMERO (puede recibir datos inmediatamente)
3. **Workers**: Se inician en paralelo

---

## 🔍 Análisis Componente por Componente

### **1. SessionManager (`session_manager.py`)**

#### **Responsabilidades**

1. **Gestión de sesiones diarias**
   - Archivo: `fire-truck-app_session_data.json`
   - Formato: `{"session_counters": {"20250115": 1, "20250116": 3}}`
   - **Siempre crea nueva sesión** (no reanuda)

2. **Nombres de carpetas y archivos**
   - Mapeo carpeta: `estabilometro` → `estabilidad` (minúsculas)
   - Mapeo prefijo: `estabilometro` → `ESTABILIDAD` (mayúsculas)

3. **Rutas de archivos**
   - Diario: `{data_root}/{folder}/{PREFIX}_{DEVICE}_{YYYYMMDD}.txt`
   - RealTime: `{data_root}/{folder}/{PREFIX}_{DEVICE}_RealTime.txt`

#### **Análisis del Código**

```python
def _initialize_session(self) -> int:
    with self.lock:  # ✅ Thread-safe con Lock
        shutdown_reason = self._read_and_clear_shutdown_state()
        session_data = self._load_session_db()
        counters = session_data.get("session_counters", {})
        last_session_today = counters.get(self.today_str_ymd, 0)
        new_session_id = last_session_today + 1  # ✅ Incrementa contador
        counters[self.today_str_ymd] = new_session_id
        session_data["session_counters"] = counters
        self._save_session_db(session_data)
        return new_session_id
```

**✅ Aciertos**:
- Thread-safe con `Lock`
- Manejo de errores robusto
- Inicializa contador si no existe

**⚠️ Problemas**:
- **NO reanuda sesiones**: Cada reinicio crea nueva sesión, incluso si es el mismo día
- **Código comentado**: Líneas 107-128 tienen lógica de reanudación comentada

#### **Formato de Cabeceras**

```python
# Cabecera de sesión
"ESTABILIDAD;15/01/2025 10:30:45;DOBACK001;Sesión:1;\n"

# Cabecera de columnas (estabilidad)
"ax;ay;az;gx;gy;gz;roll;pitch;yaw;timeantwifi;usciclo1;usciclo2;usciclo3;usciclo4;usciclo5;si;accmag;microsds;k3\n"
```

**Formato unificado**: Todos los tipos usan separador `;` y terminador `;\n`

---

### **2. BaseAcquirer (`base_acquirer.py`)**

#### **Patrón Template Method**

```python
class BaseAcquirer(threading.Thread, abc.ABC):
    def run(self):  # Método template
        if not self._setup():      # Paso 1: Setup (abstracto)
            return
        while not self.shutdown_event.is_set():
            try:
                self._acquire_data()  # Paso 2: Adquirir (abstracto)
            except Exception as e:
                log.error(...)
        self._cleanup()  # Paso 3: Limpieza (abstracto)
```

**✅ Ventajas**:
- Código común centralizado
- Ciclo de vida consistente
- Manejo de errores unificado

#### **Creación de Paquetes de Datos**

```python
def _create_data_packet(self, data_type: str, data: any) -> dict:
    return {
        "type": data_type,              # "estabilometro", "gps", "can", "rotativo"
        "timestamp": datetime.now().isoformat(),  # ISO 8601
        "data": data                    # Dict con los datos específicos
    }
```

**Formato estándar**: Todos los acquirers crean paquetes con el mismo formato.

---

### **3. IMUAcquirer (`imu_acquirer.py`)**

#### **Configuración**

- **Puerto**: `/dev/serial0` (configurable)
- **Baudrate**: 115200
- **Timeout**: 1 segundo

#### **Flujo de Lectura**

```python
def _acquire_data(self):
    if self.ser and self.ser.in_waiting > 0:  # ✅ Solo lee si hay datos
        line = self.ser.readline().decode('utf-8', errors='ignore').strip()
        if line:
            parsed_data = self._parse_stabilometer_data(line)
            if parsed_data:
                packet = self._create_data_packet("estabilometro", parsed_data)
                self.data_queue.put(packet)  # ✅ Añade a cola
    self.shutdown_event.wait(0.01)  # ✅ Pausa 10ms si no hay datos
```

**✅ Eficiente**: Solo lee cuando hay datos, evita CPU 100%

#### **Parser de Datos**

```python
def _parse_stabilometer_data(self, line: str) -> Optional[dict]:
    # 1. Dividir por ';'
    values = [v.strip() for v in line.split(';')]
    
    # 2. Eliminar campo vacío final (si existe)
    if values and not values[-1]:
        values.pop()
    
    # 3. Validar si es línea de datos (no cabecera)
    try:
        float(values[0])  # Si falla → cabecera/texto
    except (ValueError, IndexError):
        return None  # ✅ Ignora cabeceras silenciosamente
    
    # 4. Validar número de campos
    if len(values) != self.EXPECTED_VALUES:  # 19 campos
        log.warning(...)
        return None
    
    # 5. Construir diccionario
    data_dict = {}
    for key, value_str in zip(self.DATA_KEYS, values):
        try:
            data_dict[key] = float(value_str)
        except ValueError:
            data_dict[key] = value_str  # ✅ Guarda como texto si no es numérico
    
    return data_dict
```

**✅ Validaciones robustas**:
- Filtra cabeceras automáticamente
- Valida número de campos
- Maneja valores no numéricos gracefully

#### **Campos de Datos**

```python
DATA_KEYS = [
    "ax", "ay", "az",           # Aceleraciones (g)
    "gx", "gy", "gz",           # Velocidades angulares
    "roll", "pitch", "yaw",     # Orientación
    "timeantwifi",              # Tiempo antes WiFi
    "usciclo1", "usciclo2", "usciclo3", "usciclo4", "usciclo5",  # 5 ciclos
    "si",                       # Índice de Estabilidad (clave)
    "accmag",                   # Aceleración magnitud
    "microsds",                 # Microsegundos
    "k3"                        # Constante K3
]
```

**Total**: 19 campos

---

### **4. GPSAcquirer (`gps_acquirer.py`)**

#### **Configuración**

- **Protocolo**: I2C
- **Bus**: 1
- **Dirección**: `0x42`
- **Protocolo de datos**: NMEA

#### **Flujo de Lectura**

```python
def _acquire_data(self):
    # 1. Leer 32 bytes del bus I2C
    for _ in range(32):
        byte = self.bus.read_byte(self.i2c_addr)
        if byte == 13:  # ✅ Ignora CR (carriage return)
            continue
        self._buffer.append(byte)
    
    # 2. Control de buffer overflow
    if len(self._buffer) > self.MAX_BUFFER_SIZE:  # 4096 bytes
        log.error("Buffer superó límite. Vaciando...")
        self._buffer = bytearray()
    
    # 3. Procesar líneas completas (separadas por '\n')
    while b'\n' in self._buffer:
        line_bytes, self._buffer = self._buffer.split(b'\n', 1)
        line_str = line_bytes.decode('ascii', errors='ignore').strip()
        
        if '$' in line_str:  # ✅ Solo procesa tramas NMEA
            if 'RMC' in line_str:
                self._parse_gnrmc(line_str)  # Velocidad y fecha
            elif 'GGA' in line_str:
                parsed_data = self._parse_gngga(line_str)  # Posición
                if parsed_data:
                    packet = self._create_data_packet("gps", parsed_data)
                    self.data_queue.put(packet)
    
    self.shutdown_event.wait(0.05)  # ✅ Pausa 50ms
```

**✅ Buffer management**: Controla overflow y procesa línea por línea.

#### **Parser de Trama RMC (`$GNRMC`)**

**Responsabilidad**: Extraer velocidad y fecha

```python
def _parse_gnrmc(self, line: str):
    campos = line.strip().split(",")
    
    # Extraer velocidad
    if len(campos) >= 8 and campos[7]:
        velocidad_nudos = float(campos[7])
        velocidad_kmh = velocidad_nudos * 1.852  # Conversión nudos → km/h
        
        # ✅ VALIDACIÓN: Solo acepta 0-120 km/h
        if 0.0 <= velocidad_kmh <= 120.0:
            self._last_speed_kmh = f"{velocidad_kmh:.2f}"
        else:
            log.warning(f"Velocidad fuera de rango: {velocidad_kmh:.2f} km/h")
    
    # Extraer fecha
    if len(campos) >= 10 and campos[9]:
        formateada = self._format_gps_date(campos[9])  # ddmmyy → dd/mm/yyyy
        if formateada is not None:
            self._last_date_str = formateada
```

**⚠️ PROBLEMA**: Filtra velocidades >120 km/h. Vehículos de emergencia pueden superar esto.

#### **Parser de Trama GGA (`$GNGGA`)**

**Responsabilidad**: Extraer posición, altitud, calidad del fix

```python
def _parse_gngga(self, line: str) -> Optional[Dict[str, Any]]:
    campos = line.strip().split(",")
    
    # 1. Validar integridad básica
    if len(campos) < 15:
        log.warning("Trama GNGGA incompleta")
        return None
    
    # 2. Validar fix
    fix = campos[6]
    if fix == '0' or not campos[2] or not campos[4]:
        return {"status": "No Fix"}  # ✅ Acepta sin fix
    
    # 3. ✅ VALIDACIÓN: Solo acepta latitud Norte
    lat_direction = campos[3]
    if lat_direction != 'N':
        log.warning(f"Latitud inválida (dirección '{lat_direction}')")
        return None
    
    # 4. Convertir coordenadas
    lat_decimal = self._convert_lat_lon(campos[2], lat_direction)
    lon_decimal = self._convert_lat_lon(campos[4], lon_direction)
    
    if lat_decimal is None or lon_decimal is None:
        return None
    
    # 5. ✅ VALIDACIÓN: Rango geográfico España
    if not (35.0 < lat_decimal < 45.0):
        log.warning(f"Latitud fuera de rango: {lat_decimal}")
        return None
    
    if not (-19.0 < lon_decimal < 5.0):
        log.warning(f"Longitud fuera de rango: {lon_decimal}")
        return None
    
    # 6. Limpiar campos numéricos
    altitude_m = self._clean_float(campos[9], min_value=-500.0, max_value=5000.0, decimals=1)
    hdop = self._clean_float(campos[8], min_value=0.0, max_value=50.0, decimals=1)
    num_sats = self._clean_int(campos[7], min_value=0, max_value=50)
    
    # 7. ✅ VALIDACIÓN: Número de satélites
    if not num_sats:
        log.warning("Número de satélites inválido")
        return None
    
    # 8. Construir datos
    data = {
        "status": "Valid",
        "latitude": f"{lat_decimal:.7f}",
        "longitude": f"{lon_decimal:.7f}",
        "altitude_m": altitude_m,
        "hdop": hdop,
        "fix_quality": fix,
        "num_sats": num_sats,
        "speed_kmph": self._last_speed_kmh if self._last_speed_kmh is not None else "",
        "gps_time": gps_time_str,
        "gps_date": self._last_date_str if self._last_date_str is not None else ""
    }
    
    # 9. ✅ VALIDACIÓN: Campos críticos vacíos
    campos_criticos_vacios = sum(1 for k in ("gps_time", "gps_date", "altitude_m", "hdop") if not data[k])
    if campos_criticos_vacios >= 3:
        log.warning("Demasiados campos críticos vacíos")
        return None
    
    return data
```

**✅ Validaciones exhaustivas**:
- Integridad de trama
- Dirección de latitud (solo Norte)
- Rango geográfico España
- Campos numéricos validados
- Campos críticos no vacíos

**⚠️ PROBLEMA**: Si el vehículo sale de España, no se registrarán coordenadas.

#### **Conversión de Coordenadas**

```python
def _convert_lat_lon(self, coord: str, direction: str) -> Optional[float]:
    # Formato NMEA: DDMM.MMMMM (grados + minutos decimales)
    # Ejemplo: 4041.67754 → 40° 41.67754' → 40.694625°
    
    if '.' not in coord:
        return None  # ✅ Valida formato
    
    grados = int(float(coord) / 100)  # 4041 → 40
    minutos = float(coord) - grados * 100  # 4041.67754 - 4000 → 41.67754
    dec = grados + minutos / 60.0  # 40 + 41.67754/60 → 40.694625
    
    if abs(grados) > 180:  # ✅ Valida rango
        return None
    
    if direction in ['S', 'W']:
        dec = -dec  # ✅ Aplica signo
    
    return round(dec, 7)  # ✅ 7 decimales de precisión
```

---

### **5. CANAcquirer (`can_acquirer.py`)**

#### **Configuración**

- **Interfaz**: `can0` (socketcan)
- **Bitrate**: 250000 bps
- **Protocolo**: J1939 (extended IDs)

#### **Arquitectura Multi-Hilo**

```
CANAcquirer (Thread principal)
    │
    ├── _acquire_data()      # Lee mensajes CAN
    ├── _request_loop()      # Pide PGNs (daemon)
    ├── _tx_loop()           # Envía mensajes (daemon)
    └── _sampler_loop()      # Muestrea cada 10s
```

#### **Inicialización de Interfaz CAN**

```python
def _initialize_can_interface(self) -> bool:
    # 1. Bajar interfaz
    subprocess.run(["sudo", "ip", "link", "set", self.interface, "down"], ...)
    
    # 2. Configurar bitrate
    subprocess.run(["sudo", "ip", "link", "set", self.interface, "type", "can", 
                   "bitrate", str(self.bitrate)], ...)
    
    # 3. Activar interfaz
    subprocess.run(["sudo", "ip", "link", "set", self.interface, "up"], ...)
```

**⚠️ PROBLEMA**: Requiere `sudo`. Puede fallar si no hay permisos.

#### **Filtrado de PGNs**

```python
can_filters = []
for pgn_item in self.pgn_config:
    pgn = pgn_item['pgn']  # Ej: 61444 (0xF004)
    can_id = pgn << 8      # PGN en bits 8-24
    can_mask = 0x1FFFF00   # Máscara para PGN
    can_filters.append({"can_id": can_id, "can_mask": can_mask, "extended": True})
```

**✅ Eficiente**: Filtrado en kernel, reduce CPU.

#### **Flujo de Adquisición**

```python
def _acquire_data(self):
    msg = self.can_bus.recv(timeout=1.0)  # ✅ Timeout 1s
    
    if msg is None:
        return  # No hay mensajes
    
    pgn = (msg.arbitration_id >> 8) & 0x1FFFF  # Extraer PGN
    if pgn in self.pgn_map:  # ✅ Solo procesa PGNs configurados
        parsed_data = self._parse_j1939_message(pgn, msg.data)
        
        if parsed_data:
            pgn_info = self.pgn_map[pgn]
            
            with self.data_lock:  # ✅ Thread-safe
                self.latest_values[pgn_info['name']] = parsed_data['value']
                self.latest_values['raw_data'] = msg.data.hex().upper()
                self.latest_values['interface'] = self.interface
                self.latest_values['arbitration_id_hex'] = f"{msg.arbitration_id:08X}"
```

**✅ Actualiza `latest_values`**: Se usa en `_sampler_loop()` para muestreo.

#### **Muestreo Periódico**

```python
def _sampler_loop(self):
    while not self.shutdown_event.is_set():
        self.shutdown_event.wait(self.log_interval_sec)  # 10 segundos
        
        with self.data_lock:
            if not self.latest_values:
                continue
            data_to_log = self.latest_values.copy()  # ✅ Copia thread-safe
        
        packet = self._create_data_packet("can", data_to_log)
        self.data_queue.put(packet)  # ✅ Envía a cola
```

**⚠️ PROBLEMA**: Solo registra cada 10 segundos. Puede perder información entre muestras.

#### **Parser J1939**

```python
def _parse_j1939_message(self, pgn: int, data: bytes) -> Optional[Dict[str, Any]]:
    if pgn == 61444:  # 0xF004 - EEC1 - Engine Speed
        raw_val = int.from_bytes(data[3:5], 'little')  # Bytes 3-4 (little-endian)
        value = raw_val * 0.125  # Resolución: 0.125 rpm por bit
    elif pgn == 65265:  # 0xFEF1 - LFE1 - Wheel-Based Vehicle Speed
        raw_val = int.from_bytes(data[1:3], 'little')  # Bytes 1-2
        value = raw_val / 256.0  # Resolución: 1/256 km/h por bit
    
    if value is not None:
        return {"value": round(value, 2)}
    return None
```

**✅ Parsing correcto** según estándar J1939.

---

### **6. GPIOAcquirer (`gpio_acquirer.py`)**

#### **Simplicidad**

```python
def _acquire_data(self):
    self.shutdown_event.wait(self.period)  # Espera 1 segundo
    
    if self.shutdown_event.is_set():
        return
    
    status_int = GPIO.input(self.pin)
    status_val = 1 if status_int == GPIO.HIGH else 0  # ✅ Binario
    
    data = {"pin": self.pin, "status": status_val}
    packet = self._create_data_packet("rotativo", data)
    self.data_queue.put(packet)
```

**✅ Simple y eficiente**: Polling cada 1 segundo.

**Nota**: El pin se configura centralmente en `AppController._setup_gpio_pins()`.

---

### **7. AppController - Procesador de Datos**

#### **Flujo de Procesamiento**

```python
def _process_data_queue(self):
    while not self.shutdown_event.is_set():
        try:
            data_packet = self.data_queue.get(timeout=1)  # ✅ Timeout 1s
            data_type = data_packet['type']
            
            # 1. Actualizar latest_data
            with self.data_lock:
                self.latest_data[data_type] = data_packet
            
            # 2. Formatear línea de log
            log_line = self._format_log_line(data_packet)
            
            # 3. Escribir en archivo diario
            log_file_path = self.session_manager.get_log_path(data_type)
            with open(log_file_path, 'a') as f:
                f.write(log_line)
                
                # ✅ Especial: Timestamp cada 10 líneas (solo estabilidad)
                if data_type == "estabilometro":
                    self.log_line_counters.setdefault("estabilometro", 0)
                    self.log_line_counters["estabilometro"] += 1
                    if self.log_line_counters["estabilometro"] >= 10:
                        timestamp_line = f"{datetime.now().strftime('%H:%M:%S')}\n"
                        f.write(timestamp_line)
                        self.log_line_counters["estabilometro"] = 0
            
            # 4. Actualizar archivo RealTime
            self._update_realtime_file(data_type, log_line)
            
        except Empty:
            continue  # ✅ Timeout normal, continúa
        except Exception as e:
            log.error(f"Error inesperado: {e}", exc_info=True)
```

**✅ Manejo robusto de errores**:
- Timeout normal (Empty)
- Errores inesperados logueados
- Continúa funcionando ante errores

#### **Formateo de Líneas**

```python
def _format_log_line(self, data_packet: dict) -> str:
    data_type = data_packet['type']
    data = data_packet['data']
    ts_obj = datetime.fromisoformat(data_packet['timestamp'])
    ts_str = ts_obj.strftime('%d/%m/%Y %H:%M:%S')
    
    if data_type == "estabilometro":
        # ✅ Orden correcto usando DATA_KEYS
        ordered_values = [str(data.get(key, '')) for key in IMUAcquirer.DATA_KEYS]
        return ";".join(ordered_values) + ";\n"
    
    elif data_type == "gps":
        if data.get("status") == "Valid":
            return f"{ts_str};{data.get('gps_date', '')};...;\n"
        else:
            return f"{ts_str};;;;;;;;;;\n"  # ✅ Línea vacía si no hay fix
    
    elif data_type == "rotativo":
        return f"{ts_str};{data.get('status', 0)};\n"
    
    elif data_type == "can":
        raw_data_hex = data.get('raw_data', '')
        data_bytes = bytes.fromhex(raw_data_hex)
        data_len_str = f"[{len(data_bytes)}]"
        data_str_spaced = ' '.join(f'{b:02X}' for b in data_bytes)
        return f"{ts_str};{data.get('interface', '')};...;\n"
```

**✅ Formato consistente**: Todos usan separador `;` y terminador `;\n`

---

### **8. FTPTransmitter (`ftp_transmitter.py`)**

#### **Arquitectura**

```python
def run(self):
    # 1. Espera inicial (15s)
    self.shutdown_event.wait(15)
    
    # 2. Ciclo inicial completo
    self._perform_log_upload_cycle()
    self._perform_realtime_upload_cycle()
    
    # 3. Bucle principal
    last_log_scan_time = time.time()
    last_realtime_scan_time = time.time()
    
    while not self.shutdown_event.is_set():
        current_time = time.time()
        
        # Logs históricos cada 300s (5 min)
        if current_time - last_log_scan_time >= self.log_scan_interval:
            self._perform_log_upload_cycle()
            last_log_scan_time = current_time
        
        # RealTime cada 30s
        if current_time - last_realtime_scan_time >= self.realtime_scan_interval:
            self._perform_realtime_upload_cycle()
            last_realtime_scan_time = current_time
        
        self.shutdown_event.wait(5)  # Pausa 5s
```

**✅ Intervalos independientes**: Logs históricos y RealTime tienen ciclos separados.

#### **Filtrado de Archivos**

```python
def _perform_log_upload_cycle(self):
    today_str = datetime.now().strftime('%Y%m%d')
    
    def log_filter(filename):
        if not filename.endswith(".txt"):
            return False
        file_date_str = filename.split('_')[-1].split('.')[0]  # Extrae fecha
        return file_date_str < today_str  # ✅ Solo días anteriores
    
    self._scan_and_upload(log_filter)

def _perform_realtime_upload_cycle(self):
    self._scan_and_upload(lambda filename: filename.endswith("_RealTime.txt"))
```

**✅ Filtrado correcto**: Logs históricos (días anteriores) y RealTime separados.

#### **Subida de Archivos**

```python
def _upload_file(self, ftp, local_path: str) -> bool:
    filename = os.path.basename(local_path)
    data_type_name = os.path.basename(os.path.dirname(local_path)).lower()
    device_name = self.session_manager.device_name.lower()
    
    # Navegar o crear directorios remotos
    if device_name not in ftp.nlst():
        ftp.mkd(device_name)  # ✅ Crea si no existe
    ftp.cwd(device_name)
    
    if data_type_name not in ftp.nlst():
        ftp.mkd(data_type_name)
    ftp.cwd(data_type_name)
    
    # Subir archivo
    with open(local_path, 'rb') as f:
        ftp.storbinary(f'STOR {filename}', f)
    
    # Volver al directorio base
    ftp.cwd('/datos_doback')
```

**✅ Estructura remota**: `datos_doback/doback001/tipo_dato/archivo.txt`

**⚠️ PROBLEMA**: No verifica `upload_safety_margin_sec` (120s). El código no lo implementa.

#### **Verificación de Internet**

```python
def check_internet_connection(host="8.8.8.8", port=53, timeout=3):
    try:
        socket.socket(socket.AF_INET, socket.SOCK_STREAM).connect((host, port))
        return True
    except socket.error:
        return False
```

**✅ Verifica conexión** antes de intentar subir.

---

### **9. PowerMonitor (`power_monitor.py`)**

#### **Lógica de Apagado**

```python
def run(self):
    while not self.shutdown_event.is_set():
        if GPIO.input(self.pin) == self.trigger_state:
            log.critical("¡Señal de apagado detectada!")
            
            # 1. Apagar aplicación
            self.app_controller.shutdown()
            
            # 2. Esperar finalización (60s timeout)
            self.app_controller.processor_thread.join(timeout=60.0)
            
            # 3. Guardar motivo de apagado
            self._write_shutdown_reason("POWER_OFF")
            
            # 4. Apagar sistema operativo
            self._shutdown_system()  # sudo shutdown now
            break
        
        self.shutdown_event.wait(1.0)  # Polling cada 1s
```

**✅ Secuencia ordenada**: Apaga app → espera → apaga sistema.

**Configuración**:
- Pin: GPIO 16 (BCM) / Pin 36 (BOARD)
- Pull-up: `PUD_UP`
- Trigger: `GPIO.LOW` (motor apagado)

---

### **10. AlarmMonitor (`alarm_monitor.py`)**

**Similar a PowerMonitor**, pero:
- Motivo: `"EMERGENCY_SHUTDOWN"`
- Pin: GPIO 26 (BCM) / Pin 37 (BOARD)
- Pull-down: `PUD_DOWN`
- Trigger: `GPIO.HIGH` (alarma activa)

**Estado**: Deshabilitado por defecto (`enabled: false`)

---

### **11. RebootMonitor (`reboot_monitor.py`)**

#### **Handshake con Fuente de Alimentación**

```python
def run(self):
    GPIO.output(self.pin, GPIO.HIGH)  # ✅ Pone pin en ALTO
    log.info("Pin establecido en HIGH como señal de arranque OK")
    # El hilo termina aquí. El pin se mantiene en HIGH.
```

**✅ Simple**: Solo pone el pin en HIGH al arrancar. La fuente verifica que el sistema está OK.

**Configuración**:
- Pin: GPIO 12 (BCM) / Pin 32 (BOARD)
- Modo: SALIDA

---

## 🔄 Sistema de Hilos y Concurrencia

### **Hilos Activos**

| Hilo | Tipo | Propósito | Prioridad |
|------|------|-----------|-----------|
| `DataProcessor` | Consumer | Procesa cola, escribe archivos | Alta |
| `IMUAcquirer` | Producer | Lee estabilómetro | Media |
| `GPSAcquirer` | Producer | Lee GPS | Media |
| `CANAcquirer` | Producer | Lee CAN | Media |
| `CANAcquirer._sampler_loop` | Producer | Muestrea CAN cada 10s | Baja |
| `CANAcquirer._request_loop` | Daemon | Pide PGNs | Baja |
| `CANAcquirer._tx_loop` | Daemon | Envía mensajes | Baja |
| `GPIOAcquirer` | Producer | Lee rotativo | Baja |
| `FTPTransmitter` | Transmitter | Sube archivos | Baja |
| `PowerMonitor` | Monitor | Detecta apagado | Alta |
| `AlarmMonitor` | Monitor | Detecta alarmas | Alta |
| `RebootMonitor` | Monitor | Handshake | Baja |

**Total**: ~12-15 hilos activos

### **Sincronización**

1. **Cola de mensajes** (`Queue`): Thread-safe por defecto
2. **Shutdown event** (`threading.Event`): Coordinación de parada
3. **Locks**:
   - `data_lock` en `AppController` para `latest_data`
   - `data_lock` en `CANAcquirer` para `latest_values`
   - `lock` en `SessionManager` para operaciones de sesión

### **Coordinación de Parada**

```python
# 1. Se activa shutdown_event
shutdown_event.set()

# 2. Todos los hilos detectan el evento
while not self.shutdown_event.is_set():
    # Trabajo...

# 3. AppController espera finalización
for worker in self.workers:
    worker.join(timeout=5.0)

# 4. PowerMonitor apaga sistema
subprocess.call(['sudo', 'shutdown', 'now'])
```

**✅ Apagado ordenado**: Todos los hilos tienen oportunidad de limpiar.

---

## 📊 Manejo de Datos

### **Formato de Paquetes**

```python
{
    "type": "estabilometro" | "gps" | "can" | "rotativo",
    "timestamp": "2025-01-15T10:30:45.123456",  # ISO 8601
    "data": {
        # Campos específicos según tipo
    }
}
```

### **Formato de Archivos**

#### **Estabilidad**
```
ESTABILIDAD;15/01/2025 10:30:45;DOBACK001;Sesión:1;
ax;ay;az;gx;gy;gz;roll;pitch;yaw;timeantwifi;usciclo1;usciclo2;usciclo3;usciclo4;usciclo5;si;accmag;microsds;k3
-0.123;0.456;-0.789;0.012;0.034;0.056;1.2;2.3;3.4;123456;1;0;1;0;1;0.5;1.234;567890;0.001;
...
10:31:15  # Timestamp cada 10 líneas
...
```

#### **GPS**
```
GPS;15/01/2025 10:30:45;DOBACK001;Sesión:1;
Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)
15/01/2025 10:30:46;15/01/2025;10:30:46;40.4167754;-3.7037902;650.5;1.2;2;8;45.50;
```

#### **CAN**
```
CAN;15/01/2025 10:30:45;DOBACK001;Sesión:1;
Timestamp;InterfazCAN;PGN;NumBytes;Datos
15/01/2025 10:30:50;can0;F004;[8];00 00 00 64 00 00 00 00
```

#### **Rotativo**
```
ROTATIVO;15/01/2025 10:30:45;DOBACK001;Sesión:1;
Timestamp;Estado
15/01/2025 10:30:46;1
```

---

## ✅ Validaciones y Filtros

### **Resumen de Validaciones**

| Tipo | Validación | Límite | Acción |
|------|-----------|--------|--------|
| **Estabilidad** | Número de campos | 19 campos | Descarta |
| **Estabilidad** | Cabeceras | Detecta texto | Ignora |
| **GPS** | Velocidad | 0-120 km/h | Descarta si >120 |
| **GPS** | Latitud dirección | Solo 'N' | Descarta |
| **GPS** | Rango geográfico | 35-45°N, -19 a 5°E | Descarta fuera |
| **GPS** | Altitud | -500m a 5000m | Limpia |
| **GPS** | HDOP | 0.0-50.0 | Limpia |
| **GPS** | Satélites | 0-50 | Descarta si inválido |
| **GPS** | Campos críticos | <3 vacíos | Descarta si ≥3 |
| **CAN** | PGN | Solo configurados | Filtra en kernel |

---

## 📁 Gestión de Sesiones

### **Sistema Actual**

- **Archivo**: `fire-truck-app_session_data.json`
- **Formato**: `{"session_counters": {"20250115": 1, "20250116": 3}}`
- **Comportamiento**: **Siempre crea nueva sesión** al iniciar

### **Problema**

**No reanuda sesiones**: Cada reinicio crea nueva sesión, incluso si es el mismo día y el vehículo sigue funcionando.

**Código comentado** (líneas 107-128) tenía lógica de reanudación que fue deshabilitada.

**Impacto**: Si el sistema se reinicia durante el día, los datos se fragmentan en múltiples sesiones.

---

## 🗂️ Sistema de Archivos

### **Estructura Local**

```
/home/cosigein/datos/
├── CAN/
│   ├── CAN_DOBACK001_20250115.txt
│   └── CAN_DOBACK001_RealTime.txt
├── GPS/
│   ├── GPS_DOBACK001_20250115.txt
│   └── GPS_DOBACK001_RealTime.txt
├── estabilidad/  # ← minúsculas
│   ├── ESTABILIDAD_DOBACK001_20250115.txt
│   └── ESTABILIDAD_DOBACK001_RealTime.txt
└── ROTATIVO/
    ├── ROTATIVO_DOBACK001_20250115.txt
    └── ROTATIVO_DOBACK001_RealTime.txt
```

### **Estructura FTP Remota**

```
datos_doback/
└── doback001/  # ← minúsculas
    ├── can/
    │   ├── CAN_DOBACK001_20250115.txt
    │   └── CAN_DOBACK001_RealTime.txt
    ├── gps/
    ├── estabilidad/
    ├── rotativo/
    └── system_logs/
        └── fire-truck-app_app.log
```

**✅ Estructura consistente**: Minúsculas en FTP, mayúsculas en prefijos locales.

---

## 📤 Transmisión FTP

### **Intervalos**

- **Logs históricos**: 300 segundos (5 minutos)
- **RealTime**: 30 segundos
- **Verificación de internet**: Antes de cada ciclo
- **Timeout de conexión**: 20 segundos

### **Filtros**

1. **Logs históricos**: Solo archivos de días anteriores
2. **RealTime**: Solo archivos `_RealTime.txt`
3. **Safety margin**: Configurado (120s) pero **NO implementado** ⚠️

---

## 🔧 Monitores del Sistema

### **PowerMonitor**

- **Función**: Detecta apagado del vehículo
- **Pin**: GPIO 16 (BCM)
- **Trigger**: `GPIO.LOW` (motor apagado)
- **Acción**: Apaga aplicación → espera → apaga sistema

### **AlarmMonitor**

- **Función**: Detecta alarmas de fuente
- **Pin**: GPIO 26 (BCM)
- **Trigger**: `GPIO.HIGH` (alarma activa)
- **Estado**: Deshabilitado por defecto

### **RebootMonitor**

- **Función**: Handshake con fuente
- **Pin**: GPIO 12 (BCM) - SALIDA
- **Acción**: Pone pin en HIGH al arrancar

---

## ⚠️ Problemas y Limitaciones

### **1. Espera de 60 Segundos**

**Ubicación**: `main.py:60`

```python
time.sleep(60)  # TODO: ¿Por qué?
```

**Impacto**: Retrasa inicio innecesariamente.

**Solución**: Eliminar o hacer configurable.

---

### **2. Velocidad GPS Filtrada a 120 km/h**

**Ubicación**: `gps_acquirer.py:161`

```python
if 0.0 <= velocidad_kmh <= 120.0:
    self._last_speed_kmh = f"{velocidad_kmh:.2f}"
```

**Impacto**: Vehículos de emergencia pueden superar 120 km/h.

**Solución**: Aumentar límite a 200 km/h o más.

---

### **3. Coordenadas GPS Filtradas a España**

**Ubicación**: `gps_acquirer.py:276-282`

```python
if not (35.0 < lat_decimal < 45.0):
    return None
if not (-19.0 < lon_decimal < 5.0):
    return None
```

**Impacto**: Si el vehículo sale de España, no se registrarán coordenadas.

**Solución**: Eliminar filtro o hacerlo configurable.

---

### **4. CAN Muestreado Cada 10 Segundos**

**Ubicación**: `can_acquirer.py:116-131`

```python
def _sampler_loop(self):
    self.shutdown_event.wait(self.log_interval_sec)  # 10s
```

**Impacto**: Puede perderse información entre muestras.

**Solución**: Reducir intervalo o registrar todos los mensajes.

---

### **5. Sesiones No Reanudables**

**Ubicación**: `session_manager.py:96-106`

**Impacto**: Cada reinicio crea nueva sesión, fragmenta datos.

**Solución**: Implementar lógica de reanudación (código ya existe comentado).

---

### **6. Safety Margin FTP No Implementado**

**Ubicación**: `ftp_transmitter.py:56` (config) pero no se usa

**Impacto**: Puede subir archivos mientras se están escribiendo.

**Solución**: Verificar `mtime` antes de subir.

---

### **7. Requiere Sudo para CAN**

**Ubicación**: `can_acquirer.py:40-42`

```python
subprocess.run(["sudo", "ip", "link", "set", ...])
```

**Impacto**: Puede fallar si no hay permisos.

**Solución**: Usar capabilities o configurar sudoers.

---

### **8. No Hay Rotación de Logs de Datos**

**Impacto**: Archivos pueden crecer indefinidamente.

**Solución**: Implementar rotación diaria automática.

---

### **9. Falta Validación de Integridad**

**Impacto**: No hay checksums ni validación de archivos.

**Solución**: Implementar checksums (CRC32, MD5) opcionales.

---

### **10. Buffer GPS Puede Overflow**

**Ubicación**: `gps_acquirer.py:346-348`

```python
if len(self._buffer) > self.MAX_BUFFER_SIZE:  # 4096 bytes
    self._buffer = bytearray()  # Se pierde todo
```

**Impacto**: Si hay overflow, se pierden datos sin recuperación.

**Solución**: Implementar recuperación más robusta.

---

## 💡 Recomendaciones de Mejora

### **Prioridad Alta**

1. **Eliminar espera de 60 segundos** en `main.py`
2. **Aumentar límite de velocidad GPS** a 200 km/h
3. **Implementar safety margin FTP** para evitar subir archivos en escritura
4. **Hacer configurable filtro geográfico GPS** (o eliminarlo)

### **Prioridad Media**

5. **Implementar reanudación de sesiones** tras reinicio
6. **Reducir intervalo de muestreo CAN** o registrar todos los mensajes
7. **Implementar rotación de archivos** diaria automática
8. **Añadir validación de integridad** (checksums)

### **Prioridad Baja**

9. **Mejorar manejo de overflow de buffer GPS**
10. **Eliminar dependencia de sudo** para CAN (usar capabilities)
11. **Añadir métricas de rendimiento** (tasa de adquisición, latencia)
12. **Implementar health checks** automáticos

---

## 📝 Conclusiones

**fire-truck-app** es un sistema **robusto y bien diseñado** con:

✅ **Fortalezas**:
- Arquitectura modular y extensible
- Thread-safe con sincronización adecuada
- Validaciones exhaustivas de datos
- Manejo robusto de errores
- Apagado ordenado del sistema

⚠️ **Áreas de Mejora**:
- Algunas validaciones son demasiado restrictivas (velocidad, geografía)
- Muestreo CAN puede ser insuficiente
- Sesiones no reanudables
- Algunas características configuradas pero no implementadas

**Compatibilidad con DobackSoft**: ✅ **Total**

El formato de archivos es 100% compatible con los parsers actuales de DobackSoft.

---

**Fecha de análisis**: 15/01/2025  
**Versión analizada**: fire-truck-app-main  
**Total de líneas analizadas**: ~2000+ líneas de código Python

