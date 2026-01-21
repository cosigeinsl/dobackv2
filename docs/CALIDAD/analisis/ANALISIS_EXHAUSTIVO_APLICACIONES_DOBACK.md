# Análisis Exhaustivo de las 3 Aplicaciones DOBACK

**Fecha de análisis:** 2025-01-XX  
**Ubicación:** `backend/data/externo/`

Este documento proporciona un análisis detallado de las tres aplicaciones que forman el ecosistema DOBACK:
1. **cabina.txt** - Firmware Arduino ESP32 para estabilidad
2. **fire-truck** - Plataforma Python para adquisición de datos
3. **GENERADOR INFORMES** - Aplicación Streamlit para generación de reportes

---

## 1. APLICACIÓN 1: cabina.txt (Firmware Arduino ESP32)

### 1.1 Arquitectura y Componentes

**Hardware:**
- **ESP32** como microcontrolador principal
- **IMU ISM330DHCX** (acelerómetro + giroscopio) vía SPI
- **RTC RV8803** para fecha/hora
- **LED Stick Qwiic** para indicadores visuales (11 LEDs)
- **SD_MMC** para almacenamiento local
- **WiFi y ESP-NOW** para comunicación inalámbrica
- **Servidor web embebido** (AsyncWebServer) en puerto 9000

**Tareas FreeRTOS:**
- **Task1 (Core 0)**: Cálculo físico y estabilidad (ciclo de 20ms)
- **Task3 (Core 1)**: Gestión SD, RTC, FTP, servidor web

**Colas de comunicación:**
- **Q3**: Task1 → Task3 (datos a escribir en SD)
- **Q4**: Task3 → Task1 (estado SD, errores)
- **Q5**: Task3 → Task1 (fecha/hora para ESP-NOW)

### 1.2 Cálculo del Índice de Estabilidad (SI)

**Fórmula principal (línea 1855):**
```cpp
SI = 1 - k1 * (phi1 / phi1crit) - k2 * (gyavg / wcrit) * (gyavg / wcrit)
```

**Parámetros físicos del vehículo:**
- `d1`: Distancia entre ejes (mm) - default 4200mm
- `s`: Semivia (mm) - default 1100mm
- `h`: Altura centro de gravedad (mm) - calculado: `sqrt(d1² - (s/2)²)`
- `coeff`: Coeficiente de estabilidad - default 7.14
- `alpha`: Ángulo crítico lateral - default 60°
- `alphav`: Ángulo crítico vertical - default 64°

**Cálculos clave:**
- `phi1crit = atan((s/2) / h)` - Ángulo crítico lateral
- `phi1 = abs(atan(ax / az))` - Ángulo actual lateral
- `phi1critF = atan((k4/2) / h)` - Ángulo crítico frontal (k4 = distancia entre ejes frontal)
- `phi1F = abs(atan(ay / az))` - Ángulo actual frontal
- `wcrit = sqrt(coeff * s/1000 * alphav / 4) * 360 / 6.28 * 1000` - Velocidad angular crítica
- `gyavg`: Media móvil de 10 muestras de gy (velocidad angular Y)

**Índice de Estabilidad Frontal (SIF):**
```cpp
SIF = 1 - k1 * (phi1F / phi1critF)
```
- Se puede anular con `anular = 1` (línea 1858)

**Constantes configurables (guardadas en EEPROM):**
- `k1`: Factor de peso para ángulo lateral (default 1.15)
- `k2`: Factor de peso para velocidad angular (default 2.05)
- `k3`: Tanto por 1 de estabilidad remanente al encenderse la primera luz (default 0.99)
- `k4`: Distancia entre ejes frontal (mm) - default 1100mm

### 1.3 Formato de Datos Generados

**Archivo de estabilidad** (formato: `{numarchivo}_ESTABILIDAD_{deviceId}_{fecha}.txt`):

**Cabecera de sesión:**
```
ESTABILIDAD;{fecha} {hora};{deviceId};{numarchivo};{sessionNumber};
```

**Cabecera de columnas:**
```
ax; ay; az; gx; gy; gz; roll; pitch; yaw; timeantwifi; usciclo1; usciclo2; usciclo3; usciclo4; usciclo5; si; accmag; microsds; k3
```

**19 campos por línea de datos:**
1. `ax, ay, az`: Aceleraciones (g)
2. `gx, gy, gz`: Velocidades angulares (dps - degrees per second)
3. `roll, pitch, yaw`: Orientación (grados)
4. `timeantwifi`: Tiempo desde último dato WiFi recibido (microsegundos)
5. `usciclo1-5`: 5 ciclos de uso del bucle (microsegundos)
6. `si`: Índice de Estabilidad (0-1, donde 1 = estable, 0 = vuelco inminente)
7. `accmag`: Magnitud de aceleración
8. `microsds`: Tiempo de escritura en SD (microsegundos)
9. `k3`: Constante de estabilidad remanente

**Marcas de tiempo:** Cada 10 líneas se inserta `HH:MM:SS`

**Ejemplo de línea de datos:**
```
0.12; -0.05; 1.02; 15.3; -2.1; 0.5; 6.8; -1.2; 0.0; 25000; 20000; 20000; 20000; 20000; 20000; 0.85; 1.03; 500; 0.99;
```

### 1.4 Configuración y Persistencia

**Archivo config.csv en SD:**

Estructura del archivo:
```csv
# CONFIGURACIÓN GENERAL
DEVICE_ID,DEV001

# CONFIGURACIÓN WIFI
WIFI_1,SSID1,password12345678
WIFI_2,SSID2,password12345678
WIFI_RETRY,2

# CONFIGURACIÓN FTP
FTP_SERVER_URL,31.97.54.148
FTP_SERVER_PORT,21
FTP_USERNAME,doback
FTP_PASSWORD,cosigein2025?
```

**Preferencias EEPROM (namespaces):**

- **Namespace `"k"`**: k1, k2, k3, k4, asonora, anular
- **Namespace `"fisica"`**: d1, coeff, alpha, alphav, s
- **Namespace `"can"`**: canspd (velocidad CAN)
- **Namespace `"idioma"`**: idioma (1-5: español, inglés, francés, alemán, japonés)
- **Namespace `"my-app"`**: numarchivo, fileDate, sessionNumber

### 1.5 Comunicación y Transmisión

**ESP-NOW (comunicación inalámbrica):**

- **Broadcast a pantalla**: `0x24:DC:C3:49:66:0C` 
  - Envía: roll, pitch, az
  - Frecuencia: cada ciclo de cálculo (50 Hz)
  
- **Broadcast a dongle**: `0xA0:B7:65:67:80:74`
  - Envía: datos completos (m1-m6, char1, char2)
  - Usado para configuración remota

**FTP (subida de archivos):**

- Clase `SimpleFileUploader` para subida automática
- Crea carpeta por `deviceId` en servidor FTP
- Registro de archivos enviados en `sent_files.txt` (evita duplicados)
- Sube archivos completos (no el archivo activo en escritura)

**Servidor Web (modo configuración):**

- Modo servidor activado con comando serie `55`
- Lista archivos de SD con paginación (20 por página)
- Descarga de archivos vía HTTP GET
- Borrado de archivos vía `/delete?filename=...`
- Subida de archivos vía POST `/upload`
- Interfaz HTML embebida en el código

### 1.6 Sistema de LEDs y Alertas

**Barra LED (11 LEDs):**

Cálculo de LEDs encendidos:
```cpp
leds = -SI * (1/k3) + 1
```

**Colores según severidad:**
- **Verde (0-4 LEDs)**: Normal (SI > 0.75)
- **Amarillo (5-7 LEDs)**: Precaución (SI 0.50-0.75)
- **Rojo (8-10 LEDs)**: Peligro (SI 0.20-0.50)
- **Parpadeo rojo/blanco (10 LEDs)**: Crítico (SI < 0.20)

**Lógica de vuelco:**

- **Lateral (ax > 0)**: Si `SI < SIF && ax > 0` → LEDs 0-10 (izquierda a derecha)
- **Lateral inverso (ax < 0)**: Si `SI < SIF && ax < 0` → LEDs 10-0 (derecha a izquierda)
- **Frontal**: Si `SI > SIF` → LEDs según SIF, alarma frontal activa

**Zumbador (pin 25):**

8 modos configurables (`asonora` 3-10) con diferentes umbrales:
- Modo 3: Bip desde LED 3
- Modo 4: Bip desde LED 4
- ...
- Modo 10: Bip desde LED 10

**Voz de alerta (pines 16, 17, 26):**

Se activa cuando `SI < 0.17` (vuelco inminente):
- Español: pin 26 LOW
- Inglés: pin 17 LOW
- Francés: pins 26 y 17 LOW
- Alemán: pin 16 LOW
- Japonés: pins 16 y 26 LOW

### 1.7 Compensación de Drift

El firmware implementa compensación de drift de giroscopios usando el acelerómetro:

```cpp
// Solo cuando la magnitud de aceleración está en rango normal (980-1030)
if (accmag < 1030 && accmag > 980) {
    diferencia = roll - rolla;  // rolla = -atan(ax/az) * 360/6.28
    roll = roll - 0.0015 * diferencia;  // Corrección suave
    
    diferenciap = pitch - pitcha;
    pitch = pitch - 0.0015 * diferenciap;
}
```

---

## 2. APLICACIÓN 2: fire-truck (Adquisición Python en Raspberry Pi)

### 2.1 Arquitectura Modular

**Estructura del proyecto:**
```
fire-truck/
├── main.py                    # Punto de entrada único
├── requirements.txt           # Dependencias Python
├── config/
│   └── config.yaml.template   # Plantilla de configuración
├── src/
│   ├── core/                   # Orquestación central
│   │   ├── app_controller.py   # Controlador principal
│   │   ├── session_manager.py  # Gestión de sesiones
│   │   ├── power_monitor.py    # Monitor de alimentación
│   │   ├── alarm_monitor.py    # Monitor de alarmas
│   │   └── reboot_monitor.py   # Monitor de reinicio
│   ├── data_acquirers/         # Adquiridores de datos
│   │   ├── base_acquirer.py    # Clase base abstracta
│   │   ├── imu_acquirer.py     # Estabilómetro (puerto serie)
│   │   ├── gps_acquirer.py     # GPS (I2C)
│   │   ├── can_acquirer.py     # Bus CAN (J1939)
│   │   └── gpio_acquirer.py    # Sensor rotativo (GPIO)
│   ├── transmitters/           # Transmisión de datos
│   │   └── ftp_transmitter.py  # Subida FTP
│   ├── gui/                    # Interfaz gráfica (opcional)
│   │   ├── main_window.py
│   │   └── views/
│   └── utils/                  # Utilidades
│       ├── config_loader.py
│       └── unified_logger.py
└── services/
    ├── app.service            # Servicio systemd
    └── updater.service        # Servicio de actualización
```

### 2.2 Flujo de Datos

```
Hardware → Adquiridores → Cola Queue → Procesador → Archivos Locales → FTP → Servidor
```

**Proceso detallado:**

1. **Adquisición paralela**: Cada adquiridor corre en hilo separado
   - IMUAcquirer lee puerto serie cada 10ms
   - GPSAcquirer lee I2C cada segundo
   - CANAcquirer escucha bus CAN continuamente
   - GPIOAcquirer lee pin cada segundo

2. **Cola thread-safe**: `queue.Queue` para IPC entre hilos
   - Cada adquiridor pone paquetes de datos en la cola
   - Formato: `{'type': 'estabilometro', 'timestamp': '...', 'data': {...}}`

3. **Procesamiento centralizado**: Hilo único (`_process_data_queue`)
   - Consume la cola
   - Formatea datos según tipo
   - Escribe en archivos locales

4. **Transmisión FTP**: Subida periódica de archivos completos
   - Archivos diarios: cada 5 minutos
   - Archivos RealTime: cada 30 segundos

### 2.3 Adquisidor de Estabilómetro (IMUAcquirer)

**Puerto serie:** `/dev/serial0` a 115200 baudios

**Datos esperados (19 campos):**

```python
DATA_KEYS = [
    "ax", "ay", "az", "gx", "gy", "gz",
    "roll", "pitch", "yaw", "timeantwifi",
    "usciclo1", "usciclo2", "usciclo3", "usciclo4", "usciclo5",
    "si", "accmag", "microsds", "k3"
]
```

**Validaciones implementadas:**

1. **Filtrado de cabeceras**: Intenta convertir primer valor a float
   - Si falla → es cabecera o línea vacía → se ignora
   
2. **Validación de campos**: Verifica exactamente 19 valores
   - Si no coincide → warning y se ignora la línea
   
3. **Conversión a float**: Todos los valores se convierten a float
   - Si algún valor no es numérico → se guarda como string

**Formato de salida:**

- **Archivo diario**: `ESTABILIDAD_DOBACK{XXX}_{YYYYMMDD}.txt`
- **Archivo RealTime**: `ESTABILIDAD_DOBACK{XXX}_RealTime.txt`
- **Separador**: `;`
- **Marcas de tiempo**: Cada 10 líneas se inserta `HH:MM:SS`

**Ejemplo de línea formateada:**
```
0.12;-0.05;1.02;15.3;-2.1;0.5;6.8;-1.2;0.0;25000;20000;20000;20000;20000;20000;0.85;1.03;500;0.99;
```

### 2.4 Otros Adquiridores

**GPS (GPSAcquirer):**

- **Interfaz**: I2C bus 1, dirección `0x42`
- **Tramas NMEA**: `$GNRMC`, `$GNGGA`
- **Datos capturados**:
  - Timestamp del sistema
  - Fecha GPS (dd/mm/yyyy)
  - Hora GPS (HH:MM:SS)
  - Latitud (decimal, 7 decimales)
  - Longitud (decimal, 7 decimales)
  - Altitud (metros)
  - HDOP (dilución horizontal de precisión)
  - Fix quality (0-2)
  - Número de satélites
  - Velocidad (km/h)

- **Validaciones críticas**:
  - ✅ Latitud: Solo acepta dirección 'N' (Norte)
  - ✅ Rango geográfico: Latitud 35°-45°N, Longitud -19° a 5°E (España)
  - ✅ Velocidad: Filtra valores >120 km/h (considerados erróneos)
  - ✅ Satélites: Valida 0-50 satélites
  - ✅ HDOP: Valida 0.0-50.0
  - ✅ Altitud: Valida -500m a 5000m

- **Archivo**: `GPS_DOBACK{XXX}_{YYYYMMDD}.txt`

**CAN (CANAcquirer):**

- **Interfaz**: `can0` a 250000 bps (J1939)
- **PGNs configurados**:
  - **0xF004 (61444)**: Engine Speed (RPM) - `raw_val * 0.125`
  - **0xFEF1 (65265)**: Wheel-Based Vehicle Speed (km/h) - `raw_val / 256.0`
- **Muestreo**: Cada 10 segundos (configurable `log_interval_sec`)
- **Formato de salida**:
  - Timestamp
  - Interfaz CAN (can0)
  - Arbitration ID (hex)
  - Longitud de datos [X]
  - Datos en hexadecimal (espaciados)
- **Archivo**: `CAN_DOBACK{XXX}_{YYYYMMDD}.txt`

**GPIO Rotativo (GPIOAcquirer):**

- **Pin**: GPIO 22 (BCM) / Pin 15 (BOARD)
- **Datos capturados**:
  - Timestamp
  - Estado: 0 (OFF) o 1 (ON)
- **Frecuencia**: Cada 1 segundo (configurable `log_period_sec`)
- **Archivo**: `ROTATIVO_DOBACK{XXX}_{YYYYMMDD}.txt`

### 2.5 Gestión de Sesiones

**SessionManager:**

- **Incremento de sesión**: Por día (si cambia la fecha, nueva sesión)
- **Formato archivos**: `{TIPO}_DOBACK{device_number}_{YYYYMMDD}.txt`
- **Archivos RealTime**: `{TIPO}_DOBACK{device_number}_RealTime.txt`
- **Base de datos JSON**: `/home/cosigein/fire-truck-app_session_data.json`

**Estructura de sesión:**

```json
{
  "device_number": "001",
  "current_date": "2025-01-15",
  "session_number": 3,
  "file_number": 42
}
```

**Cabeceras de sesión:**

Cada archivo comienza con:
```
ESTABILIDAD;{fecha} {hora};{deviceId};{numarchivo};{sessionNumber};
```

Seguido de cabecera de columnas:
```
ax; ay; az; gx; gy; gz; roll; pitch; yaw; timeantwifi; usciclo1; usciclo2; usciclo3; usciclo4; usciclo5; si; accmag; microsds; k3
```

### 2.6 Transmisión FTP

**FTPTransmitter:**

- **Subida periódica de archivos completos**: Cada 5 minutos (`log_upload_interval_sec`)
- **Subida de archivos RealTime**: Cada 30 segundos (`realtime_upload_interval_sec`)
- **Margen de seguridad**: 120 segundos (no sube archivos recién modificados)
- **Configuración en `config.yaml`**:
  ```yaml
  ftp:
    enabled: true
    host: "31.97.54.148"
    port: 21
    user: "doback"
    pass: "cosigein2025?"
  ```

**Estructura en servidor FTP:**
```
/
└── {deviceId}/
    ├── ESTABILIDAD_DOBACK{XXX}_{YYYYMMDD}.txt
    ├── GPS_DOBACK{XXX}_{YYYYMMDD}.txt
    ├── CAN_DOBACK{XXX}_{YYYYMMDD}.txt
    └── ROTATIVO_DOBACK{XXX}_{YYYYMMDD}.txt
```

### 2.7 Monitores del Sistema

**PowerMonitor:**
- Monitora pin GPIO 16 (BCM)
- Detecta apagado del vehículo
- Inicia secuencia de apagado ordenado

**AlarmMonitor:**
- Monitora pin GPIO 26 (BCM)
- Detecta alarmas de fuente de alimentación

**RebootMonitor:**
- Controla pin GPIO 12 (BCM)
- Señal de "handshake" a fuente de alimentación
- Indica que el sistema está listo

---

## 3. APLICACIÓN 3: GENERADOR INFORMES (Streamlit)

### 3.1 Arquitectura

**Dos versiones encontradas:**

**Versión 1** (`GENERADOR INFORMES/app.py`):
- Streamlit simple con mapeo manual de columnas
- Genera informes Word básicos
- Visualización con Plotly
- Mapeo de columnas manual

**Versión 2** (`GENERADOR INFORMES/GENERADOR INFORMES/app.py`):
- Streamlit avanzado con detección automática de eventos
- Clasificación de eventos (curva rápida, pendiente, rotonda, etc.)
- Generación de informes Word profesionales con gráficas
- Parseo inteligente de archivos DOBACK

### 3.2 Versión Avanzada (GENERADOR INFORMES/GENERADOR INFORMES/app.py)

**Funcionalidades principales:**

#### 1. Lectura de archivos DOBACK

**Función `read_doback_csv()`:**

- **Parseo inteligente**: Detecta formato con/sin marcas de tiempo
- **Detección automática de fecha**: Busca en cabecera (dd-mm-aaaa o dd/mm/aaaa)
- **Soporte para líneas `HH:MM:SS`**: Intercaladas cada N líneas
- **Mapeo de columnas**: 23 columnas estándar
  ```python
  col_names = [
      'ax', 'ay', 'az', 'gx', 'gy', 'gz', 'roll', 'pitch', 'yaw',
      'c10', 'c11', 'c12', 'c13', 'stability', 'c15', 'c16', 'c17', 
      'c18', 'c19', 'c20', 'c21', 'c22', 'c23'
  ]
  ```

**Estimación de frecuencia de muestreo:**
- Calcula mediana de filas por segundo entre anclas `HH:MM:SS`
- Default: 200 Hz si no hay anclas

#### 2. Detección de eventos

**Función `detect_events()`:**

- **Umbral configurable**: Default 70% de estabilidad (0.70)
- **Regiones contiguas**: Detecta períodos donde `stability <= threshold`
- **Duración mínima**: Filtra eventos muy cortos (< 3 muestras)

**Métricas calculadas por evento:**
- `evento_id`: Identificador único
- `muestra_inicio`, `muestra_fin`: Índices de muestras
- `duracion_muestras`: Número de muestras
- `duracion_s`: Duración en segundos
- `min_estabilidad`: Valor mínimo de estabilidad
- `media_estabilidad`: Valor medio de estabilidad
- `ay_max`: Aceleración lateral máxima
- `yaw_rate_medio_abs`: Velocidad angular media absoluta
- `roll_medio`: Inclinación lateral media
- `clasificacion`: Tipo de evento detectado
- `direccion`: Dirección del giro (izquierda/derecha)
- `intervalo_tiempo`: Rango temporal del evento

#### 3. Clasificación de eventos

**Función `classify_event()`:**

Heurística para clasificar eventos según patrones dinámicos:

- **Curva rápida (alto esfuerzo lateral)**: 
  - `mean_ay > 0.8` y `mean_gz > 8`
  
- **Pendiente lateral / apoyo prolongado**: 
  - `mean_roll > 15` y `mean_gz < 5`
  
- **Rotonda / giro sostenido**: 
  - `dur > 120` muestras, `mean_gz > 8`, `mean_roll > 10`
  
- **Contramanillar / zigzag**: 
  - `max(|ay|) > 0.45`, `yaw_range > 20`, `dur < 120`
  
- **Bache / terreno irregular**: 
  - `max(|roll|) > 10`, `mean_gz < 5`
  
- **Combinación leve**: Default para otros casos

#### 4. Visualización

**Gráficas generadas:**

- **Gráfica superior**: Índice de Estabilidad vs tiempo
- **Gráfica inferior**: Roll/Pitch/Yaw rate (configurable)
- **Eje X**: Tiempo real (Timestamp)
- **Eje Y**: Valores de las variables

**Función `plot_event()`:**
- Genera figura con 2 paneles compartiendo eje X
- Formato PNG con resolución 160 DPI
- Guardado en buffer BytesIO para incrustar en Word

#### 5. Generación de informes Word

**Función `build_report()`:**

**Estructura del informe:**
1. **Portada**:
   - Logo (opcional)
   - Título del informe
   - Cliente
   - Fecha de generación

2. **Introducción**:
   - Explicación del sistema DOBACK 2.0
   - Rango de valores de IE (0-100%)
   - Umbral de riesgo (70%)

3. **Secciones por archivo**:
   - Tabla de eventos detectados
   - Análisis detallado de eventos seleccionados
   - Gráficas incrustadas

4. **Conclusiones generales**:
   - Recomendaciones de seguridad

**Selección de eventos:**
- **Automática**: 3 eventos más severos + 1 más prolongado
- **Manual**: Usuario selecciona eventos por ID

### 3.3 Formato de Datos Esperado

**CSV/DOBACK:**

- **Separador**: `;` o `,`
- **Mínimo 23 columnas** (versión avanzada)
- **Columnas clave**:
  - `ax, ay, az`: Aceleraciones
  - `gx, gy, gz`: Velocidades angulares
  - `roll, pitch, yaw`: Orientación
  - `stability` o `si`: Índice de Estabilidad (0-100% o 0-1)

**Mapeo automático:**
- Busca columnas por nombre:
  - Tiempo: `time`, `tiempo`, `fecha`, `datetime`, `timestamp`
  - Estabilidad: `stability`, `índice`, `indice`, `estabilidad`
  - Roll: `roll`, `inclinación lateral`, `inclinacion lateral`
  - Pitch: `pitch`, `inclinación frontal`, `inclinacion frontal`
  - Yaw rate: `yaw`, `yaw_rate`, `r_z`, `giro`, `velocidad angular`

---

## 4. FLUJO INTEGRADO DE DATOS

### 4.1 Flujo Completo

```
[ESP32 cabina.txt]
    │
    │ Puerto serie 115200 baudios
    │ Formato: 19 campos separados por ';'
    │ Frecuencia: ~50 Hz (cada 20ms)
    │
    ↓
[fire-truck IMUAcquirer]
    │
    │ Parsea y valida 19 campos
    │ Filtra cabeceras
    │ Crea paquete: {'type': 'estabilometro', 'data': {...}}
    │
    ↓
[Cola Queue (thread-safe)]
    │
    │ Paquetes de todos los adquiridores
    │
    ↓
[AppController._process_data_queue]
    │
    │ Formatea según tipo de dato
    │ Escribe en archivo local
    │ Inserta marca de tiempo cada 10 líneas
    │
    ↓
[/home/cosigein/datos/estabilidad/ESTABILIDAD_DOBACK{XXX}_{YYYYMMDD}.txt]
    │
    │ Archivo local en Raspberry Pi
    │
    ↓
[FTPTransmitter (cada 5 minutos)]
    │
    │ Sube archivos completos
    │ Verifica margen de seguridad (120s)
    │
    ↓
[Servidor FTP remoto]
    │
    │ Carpeta por deviceId
    │ Archivos organizados por fecha
    │
    ↓
[Descarga manual o automática]
    │
    │ Archivo CSV/TXT
    │
    ↓
[GENERADOR INFORMES]
    │
    │ Lee archivo DOBACK
    │ Detecta eventos (umbral 70%)
    │ Clasifica eventos
    │ Genera gráficas
    │
    ↓
[Informe Word (.docx)]
    │
    │ Portada + Tabla de eventos + Gráficas + Conclusiones
    │
    ↓
[Usuario final]
```

### 4.2 Puntos de Integración

#### 1. Puerto Serie (ESP32 → fire-truck)

**Protocolo:**
- **Baudrate**: 115200
- **Formato**: 19 campos separados por `;`
- **Terminador**: `\n` (nueva línea)
- **Frecuencia**: ~50 Hz (cada 20ms)

**Formato de línea:**
```
ax;ay;az;gx;gy;gz;roll;pitch;yaw;timeantwifi;usciclo1;usciclo2;usciclo3;usciclo4;usciclo5;si;accmag;microsds;k3;
```

**Validación en fire-truck:**
- Filtra cabeceras (primer valor no numérico)
- Valida exactamente 19 campos
- Convierte todos a float

#### 2. Formato de Archivo (fire-truck → GENERADOR INFORMES)

**Compatibilidad:**
- Ambos usan separador `;`
- Ambos incluyen cabeceras
- Ambos insertan marcas de tiempo cada 10 líneas

**Diferencias a manejar:**
- fire-truck: 19 campos
- GENERADOR INFORMES: Espera 23 campos (puede manejar menos)

**Normalización necesaria:**
- Mapear columnas de fire-truck a formato esperado por GENERADOR INFORMES
- Asegurar que columna `stability` o `si` esté presente

#### 3. Índice de Estabilidad

**Rangos:**
- **ESP32**: Calcula `si` en rango 0-1 (donde 1 = estable)
- **fire-truck**: Registra `si` tal cual (0-1)
- **GENERADOR INFORMES**: Espera `stability` (0-100% o 0-1)

**Conversión necesaria:**
- Si GENERADOR INFORMES espera 0-100%: `stability = si * 100`
- Si espera 0-1: `stability = si`

---

## 5. PUNTOS CLAVE Y DEPENDENCIAS

### 5.1 Dependencias Críticas

**cabina.txt (ESP32):**

**Librerías Arduino:**
- `SparkFun_ISM330DHCX`: Driver IMU
- `SparkFun_RV8803`: Driver RTC
- `Qwiic_LED_Stick`: Control LEDs
- `ESPAsyncWebSrv`: Servidor web
- `ESP32_FTPClient`: Cliente FTP
- `WiFi`, `esp_now`: Comunicación inalámbrica
- `SD_MMC`: Sistema de archivos
- `Preferences`: EEPROM

**fire-truck (Python):**

**Dependencias (`requirements.txt`):**
```
PyYAML          # Configuración YAML
python-can      # Bus CAN
pyserial        # Puerto serie
RPi.GPIO        # GPIO (solo Raspberry Pi)
smbus2          # I2C (GPS)
```

**Sistema:**
- Python 3.x
- Linux (Raspberry Pi OS recomendado)
- Acceso root para GPIO y CAN

**GENERADOR INFORMES (Python):**

**Dependencias (`requirements.txt`):**
```
streamlit>=1.37.1
pandas>=2.0
numpy>=1.24
python-docx>=1.1.0
plotly>=5.22.0
kaleido>=0.2.1      # Opcional: para gráficas en Word
matplotlib>=3.8
scipy>=1.11
```

**Sistema:**
- Python 3.x
- Cualquier OS (Windows, Linux, macOS)

### 5.2 Configuraciones Importantes

**ESP32 (cabina.txt):**

**Parámetros de estabilidad (EEPROM):**
- `k1`: Factor de peso lateral (default 1.15)
- `k2`: Factor de peso velocidad angular (default 2.05)
- `k3`: Estabilidad remanente (default 0.99)
- `k4`: Distancia entre ejes frontal (default 1100mm)

**Parámetros físicos (EEPROM):**
- `d1`: Distancia entre ejes (default 4200mm)
- `coeff`: Coeficiente de estabilidad (default 7.14)
- `alpha`: Ángulo crítico lateral (default 60°)
- `alphav`: Ángulo crítico vertical (default 64°)
- `s`: Semivia (default 1100mm)

**Configuración WiFi (config.csv):**
- Hasta 5 redes WiFi
- Formato: `WIFI_N,SSID,password`
- Retry: `WIFI_RETRY,2`

**fire-truck:**

**Configuración (`config.yaml`):**
```yaml
system:
  device_user: "cosigein"
  device_number: "000"  # Identificador del dispositivo
  log_level: "DEBUG"

paths:
  data_root: "/home/cosigein/datos"
  app_logs: "/home/cosigein/logs"
  session_db: "/home/cosigein/fire-truck-app_session_data.json"

ftp:
  enabled: true
  host: "31.97.54.148"
  port: 21
  user: "doback"
  pass: "cosigein2025?"
  log_upload_interval_sec: 300
  realtime_upload_interval_sec: 30
  upload_safety_margin_sec: 120

data_sources:
  estabilometro:
    enabled: true
    serial_port: "/dev/serial0"
    baud_rate: 115200
    session_timeout_sec: 15
```

### 5.3 Validaciones y Filtros

**ESP32:**

- **Filtro WiFi**: Si no hay recepción en 300ms, usa datos locales
- **Compensación de drift**: Solo cuando `accmag` está en rango 980-1030
- **Validación de aceleración**: Para corrección de roll/pitch

**fire-truck:**

- **GPS**: 
  - Filtra coordenadas fuera de España (35°-45°N, -19°-5°E)
  - Filtra velocidades >120 km/h
  - Valida número de satélites (0-50)
  - Valida HDOP (0.0-50.0)
  - Valida altitud (-500m a 5000m)

- **IMU**: 
  - Valida exactamente 19 campos
  - Filtra cabeceras (líneas no numéricas)
  - Convierte todos a float

**GENERADOR INFORMES:**

- **Detección de outliers**: Filtra valores anómalos
- **Duración mínima**: Filtra eventos < 3 muestras
- **Clasificación**: Agrupa eventos por patrones dinámicos

---

## 6. RECOMENDACIONES Y MEJORAS POTENCIALES

### 6.1 Integración con DobackSoft Backend

#### 1. Parser unificado

**Objetivo**: Crear servicio en backend que lea archivos de fire-truck

**Implementación sugerida:**
- Crear `backend/src/services/parsers/DobackFileParser.ts`
- Normalizar formato de datos (SI 0-1 vs 0-100%)
- Validar y limpiar datos antes de almacenar
- Manejar variaciones en formato (19 vs 23 columnas)

**Ejemplo de estructura:**
```typescript
interface DobackStabilityData {
  timestamp: Date;
  ax: number;
  ay: number;
  az: number;
  gx: number;
  gy: number;
  gz: number;
  roll: number;
  pitch: number;
  yaw: number;
  si: number;  // 0-1
  // ... otros campos
}
```

#### 2. Detección de eventos

**Objetivo**: Integrar lógica del GENERADOR INFORMES en backend

**Implementación sugerida:**
- Usar umbral SI < 0.50 (como en `eventDetector.ts` actual)
- Clasificar eventos según patrones dinámicos:
  - Curva rápida
  - Pendiente lateral
  - Rotonda
  - Contramanillar
  - Bache
- Almacenar clasificación en base de datos

**Integración con `eventDetector.ts`:**
- Añadir campo `classification` a `EventoDetectado`
- Implementar función `classifyEvent()` basada en lógica del GENERADOR INFORMES

#### 3. Sincronización temporal

**Objetivo**: Correlacionar datos de estabilidad con GPS/CAN

**Implementación sugerida:**
- Usar timestamps del sistema (fire-truck) como referencia
- Interpolar datos de diferentes fuentes
- Crear servicio `DataCorrelationService` que:
  - Agrupe datos por timestamp
  - Interpole valores faltantes
  - Valide coherencia temporal

### 6.2 Mejoras en fire-truck

#### 1. Validación de datos

**Mejoras sugeridas:**
- Verificar rango de SI (0-1)
- Detectar valores RAW sin convertir (valores muy grandes)
- Alertar sobre datos corruptos
- Logging de estadísticas de validación

**Implementación:**
```python
def validate_stability_data(data: dict) -> tuple[bool, str]:
    si = data.get('si')
    if si is None:
        return False, "SI missing"
    if not (0 <= si <= 1):
        return False, f"SI out of range: {si}"
    if si > 10:  # Posible valor RAW sin convertir
        return False, f"SI appears to be RAW value: {si}"
    return True, "OK"
```

#### 2. Gestión de errores

**Mejoras sugeridas:**
- Reintentos automáticos en fallos de FTP
- Logging más detallado de errores
- Notificaciones de estado del sistema
- Health check endpoint (si se añade servidor HTTP)

**Implementación:**
```python
class FTPTransmitter:
    def upload_file_with_retry(self, filepath: str, max_retries: int = 3):
        for attempt in range(max_retries):
            try:
                return self.upload_file(filepath)
            except Exception as e:
                log.warning(f"FTP upload attempt {attempt+1} failed: {e}")
                if attempt < max_retries - 1:
                    time.sleep(2 ** attempt)  # Exponential backoff
                else:
                    log.error(f"FTP upload failed after {max_retries} attempts")
                    raise
```

### 6.3 Mejoras en GENERADOR INFORMES

#### 1. Integración con API

**Objetivo**: Conectar con backend DobackSoft

**Implementación sugerida:**
- Añadir opción para cargar sesiones desde API
- Endpoint: `GET /api/sessions/{sessionId}/stability-data`
- Generar informes automáticos por sesión
- Guardar informes generados en backend

**Ejemplo de integración:**
```python
import requests

def load_session_from_api(session_id: str, api_url: str):
    response = requests.get(f"{api_url}/api/sessions/{session_id}/stability-data")
    data = response.json()
    # Convertir a DataFrame
    df = pd.DataFrame(data['measurements'])
    return df, data['metadata']
```

#### 2. Análisis avanzado

**Mejoras sugeridas:**
- Correlación con datos GPS (geofences)
- Análisis de tendencias temporales
- Comparación entre sesiones
- Detección de patrones recurrentes

**Implementación:**
```python
def analyze_trends(df: pd.DataFrame):
    # Análisis de tendencias
    df['si_ma'] = df['si'].rolling(window=100).mean()
    df['si_std'] = df['si'].rolling(window=100).std()
    
    # Detectar degradación de estabilidad
    degradation = df['si_ma'].diff() < -0.1
    return degradation
```

---

## 7. ARCHIVOS CLAVE PARA REVISIÓN

### cabina.txt

**Ubicación**: `backend/data/externo/cabina.txt`

**Líneas importantes:**
- **1855-1856**: Cálculo de SI y SIF
- **2549-2619**: Formato de datos escritos en SD
- **831-954**: Lectura de config.csv
- **656-674**: Subida FTP
- **1788-1810**: Compensación de drift
- **1890-2538**: Sistema de LEDs y alertas

### fire-truck

**Ubicación**: `backend/data/externo/fire-truck/`

**Archivos clave:**
- `src/data_acquirers/imu_acquirer.py`: Parser de datos ESP32
- `src/core/app_controller.py`: Formateo y escritura de logs
- `src/core/session_manager.py`: Gestión de sesiones y archivos
- `src/transmitters/ftp_transmitter.py`: Subida FTP
- `config/config.yaml.template`: Plantilla de configuración

### GENERADOR INFORMES

**Ubicación**: `backend/data/externo/GENERADOR INFORMES/`

**Archivos clave:**
- `GENERADOR INFORMES/GENERADOR INFORMES/app.py`: Lógica de detección de eventos
- Funciones clave:
  - `read_doback_csv()`: Parseo de archivos
  - `detect_events()`: Detección de eventos
  - `classify_event()`: Clasificación de eventos
  - `plot_event()`: Generación de gráficas
  - `build_report()`: Generación de informes Word

---

## 8. CONCLUSIÓN

Las tres aplicaciones forman un ecosistema completo para la monitorización de estabilidad vehicular:

1. **cabina.txt (ESP32)**: 
   - Adquisición en tiempo real de datos IMU
   - Cálculo del Índice de Estabilidad (SI)
   - Alertas visuales y sonoras
   - Almacenamiento local y transmisión FTP

2. **fire-truck (Python/Raspberry Pi)**: 
   - Adquisición, almacenamiento y transmisión de múltiples fuentes
   - Integración de datos de estabilidad, GPS, CAN y rotativo
   - Gestión de sesiones y archivos
   - Subida automática vía FTP

3. **GENERADOR INFORMES (Streamlit)**: 
   - Análisis post-procesamiento de datos
   - Detección y clasificación automática de eventos
   - Generación de informes Word profesionales
   - Visualización interactiva

**La integración exitosa requiere:**
- Formato de datos consistente entre componentes
- Sincronización temporal adecuada
- Validación y limpieza de datos en cada etapa
- Parser robusto que maneje variaciones en formato
- Normalización de rangos (SI 0-1 vs 0-100%)

**Próximos pasos recomendados:**
1. Crear parser unificado en backend DobackSoft
2. Integrar lógica de clasificación de eventos
3. Implementar sincronización temporal de datos
4. Añadir validaciones robustas en cada etapa
5. Crear API para acceso a datos desde GENERADOR INFORMES

---

**Fin del análisis**
