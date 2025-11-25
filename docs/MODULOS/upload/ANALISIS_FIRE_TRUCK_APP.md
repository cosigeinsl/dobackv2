# 📡 Análisis del Software del Dispositivo Doback (fire-truck-app)

## 📋 Resumen Ejecutivo

**fire-truck-app** es una aplicación Python modular que se ejecuta en el dispositivo hardware Doback (Raspberry Pi) instalado en los camiones de bomberos. Su función principal es **adquirir, registrar y transmitir** datos de estabilidad, GPS, CAN y rotativo en tiempo real.

---

## 🏗️ Arquitectura del Sistema

### **Componentes Principales**

```
fire-truck-app/
├── main.py                    # Punto de entrada único
├── src/
│   ├── core/                  # Orquestación central
│   │   ├── app_controller.py  # Controlador principal
│   │   ├── session_manager.py # Gestión de sesiones y archivos
│   │   ├── power_monitor.py   # Monitor de alimentación
│   │   ├── alarm_monitor.py   # Monitor de alarmas
│   │   └── reboot_monitor.py  # Monitor de reinicio
│   ├── data_acquirers/        # Adquisidores de datos
│   │   ├── base_acquirer.py   # Clase base abstracta
│   │   ├── imu_acquirer.py    # Estabilómetro (IMU)
│   │   ├── gps_acquirer.py    # GPS (I2C/NMEA)
│   │   ├── can_acquirer.py    # Bus CAN (J1939)
│   │   └── gpio_acquirer.py   # Sensor rotativo (GPIO)
│   ├── transmitters/          # Transmisión de datos
│   │   └── ftp_transmitter.py # Subida FTP automática
│   ├── gui/                   # Interfaz gráfica (opcional)
│   └── utils/                 # Utilidades
└── config/
    └── config.yaml.template   # Configuración del sistema
```

### **Flujo de Datos**

```
Hardware → Adquiridores → Cola de Mensajes → Procesador → Archivos Locales → FTP → Servidor
```

1. **Adquisición**: Cada adquisidor (IMU, GPS, CAN, GPIO) lee datos del hardware en hilos separados
2. **Cola**: Los datos se envían a una cola thread-safe (`queue.Queue`)
3. **Procesamiento**: Un hilo central formatea y escribe los datos en archivos
4. **Transmisión**: El transmisor FTP sube archivos al servidor periódicamente

---

## 📊 Tipos de Datos Adquiridos

### **1. Estabilómetro (IMU) - `imu_acquirer.py`**

**Fuente**: Puerto serie `/dev/serial0` a 115200 baudios

**Datos capturados** (19 campos):
```python
ax, ay, az          # Aceleraciones (g)
gx, gy, gz          # Velocidades angulares
roll, pitch, yaw    # Orientación
timeantwifi         # Tiempo antes de WiFi
usciclo1-5          # 5 ciclos de uso
si                  # Índice de Estabilidad (clave)
accmag              # Aceleración magnitud
microsds            # Microsegundos
k3                  # Constante K3
```

**Formato de salida**:
- Archivo: `ESTABILIDAD_DOBACK{XXX}_{YYYYMMDD}.txt`
- Separador: `;` (punto y coma)
- Cada 10 líneas se inserta un timestamp `HH:MM:SS`

**Validaciones**:
- Filtra cabeceras y líneas vacías
- Valida que haya exactamente 19 valores
- Convierte todos los valores a float

---

### **2. GPS - `gps_acquirer.py`**

**Fuente**: I2C bus 1, dirección `0x42` (NMEA)

**Datos capturados**:
```python
Timestamp           # Timestamp del sistema
FechaGPS            # dd/mm/yyyy
HoraGPS             # HH:MM:SS
Latitud             # Decimal (7 decimales)
Longitud            # Decimal (7 decimales)
Altitud             # Metros
HDOP                # Dilución horizontal de precisión
Fix                 # Calidad del fix (0-2)
NumSats             # Número de satélites
Velocidad(km/h)     # Velocidad en km/h
```

**Formato de salida**:
- Archivo: `GPS_DOBACK{XXX}_{YYYYMMDD}.txt`
- Separador: `;`

**Validaciones críticas**:
- ✅ **Latitud**: Solo acepta dirección 'N' (Norte)
- ✅ **Rango geográfico**: Latitud 35°-45°N, Longitud -19° a 5°E (España)
- ✅ **Velocidad**: Filtra valores >120 km/h (considerados erróneos)
- ✅ **Satélites**: Valida 0-50 satélites
- ✅ **HDOP**: Valida 0.0-50.0
- ✅ **Altitud**: Valida -500m a 5000m

**Tramas NMEA procesadas**:
- `$GNRMC`: Velocidad y fecha
- `$GNGGA`: Posición, altitud, calidad del fix

---

### **3. CAN Bus - `can_acquirer.py`**

**Fuente**: Interfaz CAN `can0` a 250000 bps (J1939)

**Datos capturados**:
```python
Timestamp           # Timestamp del sistema
InterfazCAN         # can0
PGN                 # Parameter Group Number (hex)
NumBytes            # Longitud de datos [X]
Datos               # Datos en hexadecimal (espaciados)
```

**PGNs configurados** (J1939):
- **0xF004 (61444)**: Engine Speed (RPM) - `raw_val * 0.125`
- **0xFEF1 (65265)**: Wheel-Based Vehicle Speed (km/h) - `raw_val / 256.0`

**Formato de salida**:
- Archivo: `CAN_DOBACK{XXX}_{YYYYMMDD}.txt`
- Separador: `;`
- Muestreo: Cada 10 segundos (configurable `log_interval_sec`)

**Características**:
- Filtrado por PGN en el kernel
- Muestreo periódico (no tiempo real continuo)
- Soporte para peticiones de diagnóstico (broadcast 0x7DF)
- Soporte para mensajes TX personalizados

---

### **4. Rotativo (GPIO) - `gpio_acquirer.py`**

**Fuente**: Pin GPIO 22 (BCM) / Pin 15 (BOARD)

**Datos capturados**:
```python
Timestamp           # Timestamp del sistema
Estado              # 0 (OFF) o 1 (ON)
```

**Formato de salida**:
- Archivo: `ROTATIVO_DOBACK{XXX}_{YYYYMMDD}.txt`
- Separador: `;`
- Frecuencia: Cada 1 segundo (configurable `log_period_sec`)

**Lógica**:
- `GPIO.HIGH` → Estado `1` (ON)
- `GPIO.LOW` → Estado `0` (OFF)

---

## 📁 Estructura de Archivos Generados

### **Estructura Local** (`/home/cosigein/datos/`)

```
datos/
├── CAN/
│   ├── CAN_DOBACK001_20250115.txt
│   └── CAN_DOBACK001_RealTime.txt
├── GPS/
│   ├── GPS_DOBACK001_20250115.txt
│   └── GPS_DOBACK001_RealTime.txt
├── estabilidad/          # ← Nota: minúsculas
│   ├── ESTABILIDAD_DOBACK001_20250115.txt
│   └── ESTABILIDAD_DOBACK001_RealTime.txt
└── ROTATIVO/
    ├── ROTATIVO_DOBACK001_20250115.txt
    └── ROTATIVO_DOBACK001_RealTime.txt
```

### **Estructura FTP Remota** (`datos_doback/`)

```
datos_doback/
└── doback001/              # ← Nota: minúsculas
    ├── can/
    │   ├── CAN_DOBACK001_20250115.txt
    │   └── CAN_DOBACK001_RealTime.txt
    ├── gps/
    ├── estabilidad/
    ├── rotativo/
    └── system_logs/         # Logs del sistema
```

**Notas importantes**:
- ✅ **Carpetas locales**: `CAN`, `GPS`, `estabilidad` (minúsculas), `ROTATIVO`
- ✅ **Prefijos de archivo**: `CAN_`, `GPS_`, `ESTABILIDAD_`, `ROTATIVO_`
- ✅ **Carpetas FTP**: Todo en minúsculas (`can`, `gps`, `estabilidad`, `rotativo`)

---

## 🔄 Gestión de Sesiones

### **Sistema de Sesiones** (`session_manager.py`)

**Archivo de control**: `/home/cosigein/fire-truck-app_session_data.json`

```json
{
  "session_counters": {
    "20250115": 1,
    "20250116": 3
  }
}
```

**Lógica**:
- Cada día tiene un contador de sesiones independiente
- Al iniciar la app, se incrementa el contador del día actual
- **NO** reanuda sesiones anteriores (siempre crea nueva)

**Formato de cabecera de sesión**:
```
ESTABILIDAD;15/01/2025 10:30:45;DOBACK001;Sesión:1;
```

**Formato de cabecera de columnas**:
```
ax;ay;az;gx;gy;gz;roll;pitch;yaw;timeantwifi;usciclo1;usciclo2;usciclo3;usciclo4;usciclo5;si;accmag;microsds;k3
```

---

## 📤 Transmisión FTP

### **Configuración FTP** (`ftp_transmitter.py`)

**Servidor**: `31.97.54.148:21`
**Usuario**: `doback`
**Directorio remoto**: `datos_doback/`

### **Intervalos de Subida**

1. **Archivos de log históricos** (días anteriores):
   - Intervalo: 300 segundos (5 minutos)
   - Filtro: Archivos `.txt` con fecha < hoy
   - Ejemplo: `CAN_DOBACK001_20250114.txt`

2. **Archivos en tiempo real** (`_RealTime.txt`):
   - Intervalo: 30 segundos
   - Filtro: Archivos que terminan en `_RealTime.txt`
   - Se reescribe completamente en cada actualización

### **Validaciones FTP**

- ✅ Verifica conexión a internet antes de subir
- ✅ Verifica que el archivo no se haya modificado en los últimos 120 segundos (`upload_safety_margin_sec`)
- ✅ Crea estructura de directorios remota automáticamente
- ✅ Maneja errores de conexión gracefully

---

## 🔧 Monitores del Sistema

### **1. Power Monitor** (`power_monitor.py`)

**Pin**: GPIO 16 (BCM) / Pin 36 (BOARD)
**Función**: Detecta cuando el motor se enciende/apaga
**Lógica**: 
- `HIGH` = Motor encendido
- `LOW` = Motor apagado → Inicia secuencia de apagado

### **2. Alarm Monitor** (`alarm_monitor.py`)

**Pin**: GPIO 26 (BCM) / Pin 37 (BOARD)
**Función**: Detecta alarmas de la fuente de alimentación
**Estado**: Deshabilitado por defecto

### **3. Reboot Monitor** (`reboot_monitor.py`)

**Pin**: GPIO 12 (BCM) / Pin 32 (BOARD)
**Función**: Señal de "handshake" a la fuente de alimentación
**Lógica**: Al arrancar, pone el pin en `HIGH` para indicar que el sistema está OK

---

## 🔍 Validaciones y Filtros Implementados

### **Estabilómetro**
- ✅ Filtra cabeceras y líneas vacías
- ✅ Valida exactamente 19 campos
- ✅ Convierte todos los valores a float

### **GPS**
- ✅ Filtra velocidades >120 km/h
- ✅ Filtra coordenadas fuera de España (35-45°N, -19 a 5°E)
- ✅ Solo acepta dirección 'N' para latitud
- ✅ Valida número de satélites (0-50)
- ✅ Valida HDOP (0.0-50.0)
- ✅ Valida altitud (-500m a 5000m)

### **CAN**
- ✅ Filtrado por PGN en el kernel
- ✅ Muestreo periódico para evitar saturación

### **Rotativo**
- ✅ Lectura cada 1 segundo
- ✅ Valores binarios (0/1)

---

## 🚀 Modos de Ejecución

### **1. Modo Servicio (Headless)**
```bash
sudo systemctl start app.service
sudo systemctl enable app.service
```

**Características**:
- Sin interfaz gráfica
- Ejecuta en segundo plano
- Logs en `journalctl -u app.service -f`

### **2. Modo GUI (Desarrollo)**
```bash
python3 main.py --gui
```

**Características**:
- Interfaz gráfica con estado en tiempo real
- Útil para depuración
- Requiere `tkinter`

---

## 📝 Formato de Archivos de Salida

### **Ejemplo: Estabilidad**

```
ESTABILIDAD;15/01/2025 10:30:45;DOBACK001;Sesión:1;
ax;ay;az;gx;gy;gz;roll;pitch;yaw;timeantwifi;usciclo1;usciclo2;usciclo3;usciclo4;usciclo5;si;accmag;microsds;k3
-0.123;0.456;-0.789;0.012;0.034;0.056;1.2;2.3;3.4;123456;1;0;1;0;1;0.5;1.234;567890;0.001;
-0.124;0.457;-0.790;0.013;0.035;0.057;1.3;2.4;3.5;123457;1;0;1;0;1;0.6;1.235;567891;0.002;
...
10:31:15
...
```

### **Ejemplo: GPS**

```
GPS;15/01/2025 10:30:45;DOBACK001;Sesión:1;
Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)
15/01/2025 10:30:46;15/01/2025;10:30:46;40.4167754;-3.7037902;650.5;1.2;2;8;45.50;
15/01/2025 10:30:47;15/01/2025;10:30:47;40.4167760;-3.7037908;650.6;1.2;2;8;45.60;
...
```

### **Ejemplo: CAN**

```
CAN;15/01/2025 10:30:45;DOBACK001;Sesión:1;
Timestamp;InterfazCAN;PGN;NumBytes;Datos
15/01/2025 10:30:50;can0;F004;[8];00 00 00 64 00 00 00 00
15/01/2025 10:31:00;can0;FEF1;[8];00 00 00 00 00 00 00 00
...
```

### **Ejemplo: Rotativo**

```
ROTATIVO;15/01/2025 10:30:45;DOBACK001;Sesión:1;
Timestamp;Estado
15/01/2025 10:30:46;1
15/01/2025 10:30:47;0
15/01/2025 10:30:48;1
...
```

---

## 🔗 Integración con DobackSoft

### **Puntos de Conexión**

1. **Subida FTP**: Los archivos se suben automáticamente al servidor FTP
2. **Formato de archivos**: Compatible con los parsers actuales de DobackSoft
3. **Estructura de directorios**: Coincide con la estructura esperada por el sistema de upload

### **Compatibilidad con Parsers Actuales**

#### ✅ **Parser de Estabilidad** (`sessionParsers.ts`)
- **Formato**: Separador `;` ✅
- **Campos**: 19 campos en orden correcto ✅
- **Cabeceras**: Detecta y filtra correctamente ✅
- **Timestamps**: Cada 10 líneas (compatible) ✅

#### ✅ **Parser de GPS** (`sessionParsers.ts`)
- **Formato**: Separador `;` ✅
- **Campos**: 10 campos en orden correcto ✅
- **Validaciones**: Filtros de velocidad y coordenadas ya aplicados en origen ✅

#### ✅ **Parser de Rotativo** (`sessionParsers.ts`)
- **Formato**: Separador `;` ✅
- **Valores**: 0/1 (binario) ✅
- **Frecuencia**: 1 segundo (compatible) ✅

#### ⚠️ **Parser de CAN** (`sessionParsers.ts`)
- **Formato**: Separador `;` ✅
- **Estructura**: Compatible con formato actual ✅
- **Nota**: El dispositivo muestrea cada 10 segundos (no tiempo real continuo)

---

## 🐛 Problemas Conocidos y Limitaciones

### **1. Muestreo CAN**
- **Problema**: CAN se muestrea cada 10 segundos, no en tiempo real
- **Impacto**: Puede perderse información entre muestras
- **Solución propuesta**: Reducir `log_interval_sec` si se necesita mayor frecuencia

### **2. Validaciones GPS Estrictas**
- **Problema**: Filtra coordenadas fuera de España (35-45°N, -19 a 5°E)
- **Impacto**: Si el vehículo sale de España, no se registrarán coordenadas
- **Solución**: Ajustar rangos en `gps_acquirer.py` si es necesario

### **3. Velocidad GPS Filtrada**
- **Problema**: Filtra velocidades >120 km/h
- **Impacto**: Vehículos de emergencia pueden superar este límite
- **Solución**: Aumentar límite a 200 km/h o más

### **4. Sesiones Siempre Nuevas**
- **Problema**: No reanuda sesiones anteriores tras reinicio
- **Impacto**: Cada reinicio crea una nueva sesión, incluso si es el mismo día
- **Solución**: Implementar lógica de reanudación basada en `shutdown_state_file`

---

## 📊 Métricas y Rendimiento

### **Frecuencias de Muestreo**

| Tipo de Dato | Frecuencia | Método |
|--------------|------------|--------|
| Estabilidad | ~10-100 Hz | Lectura continua del puerto serie |
| GPS | ~1-10 Hz | Lectura I2C con buffer |
| CAN | 0.1 Hz (cada 10s) | Muestreo periódico |
| Rotativo | 1 Hz | Polling GPIO cada 1s |

### **Tamaños de Archivo Estimados**

- **Estabilidad**: ~50-500 KB/día (depende de frecuencia)
- **GPS**: ~10-50 KB/día
- **CAN**: ~5-20 KB/día
- **Rotativo**: ~1-5 KB/día

---

## 🔐 Seguridad y Configuración

### **Configuración Sensible**

- ✅ **FTP**: Credenciales en `config.yaml` (debería estar encriptado)
- ✅ **GPIO**: Pines configurados en `config.yaml`
- ✅ **Puertos**: Serial, I2C, CAN configurados

### **Recomendaciones de Seguridad**

1. **Encriptar `config.yaml`** o usar variables de entorno
2. **HTTPS para FTP** (actualmente usa FTP sin cifrado)
3. **Autenticación de dispositivos** en el servidor FTP
4. **Logs rotativos** para evitar llenar el disco

---

## 📚 Referencias Técnicas

### **Protocolos Utilizados**

- **J1939**: Protocolo CAN para vehículos pesados
- **NMEA**: Protocolo GPS estándar
- **I2C**: Comunicación con módulo GPS
- **GPIO**: Lectura de sensores digitales
- **Serial**: Comunicación con estabilómetro

### **Dependencias Python**

```
PyYAML          # Configuración
python-can      # Bus CAN
pyserial        # Puerto serie
RPi.GPIO        # GPIO (Raspberry Pi)
smbus2          # I2C
```

---

## ✅ Checklist de Compatibilidad con DobackSoft

- [x] Formato de archivos compatible (separador `;`)
- [x] Estructura de directorios compatible
- [x] Nombres de archivos compatibles
- [x] Cabeceras de sesión compatibles
- [x] Campos de datos en orden correcto
- [x] Validaciones aplicadas en origen
- [x] Subida FTP automática
- [x] Archivos RealTime para monitoreo
- [x] Gestión de sesiones por día
- [x] Logs del sistema disponibles

---

## 🎯 Conclusiones

**fire-truck-app** es un sistema **robusto y modular** que:

1. ✅ **Adquiere datos** de 4 fuentes diferentes (IMU, GPS, CAN, GPIO)
2. ✅ **Valida y filtra** datos en origen (GPS, estabilidad)
3. ✅ **Registra datos** en archivos locales con formato estándar
4. ✅ **Transmite datos** automáticamente vía FTP
5. ✅ **Gestiona sesiones** por día con contadores
6. ✅ **Monitorea el sistema** (alimentación, alarmas, reinicio)

**Compatibilidad con DobackSoft**: ✅ **Totalmente compatible** con los parsers actuales.

**Mejoras sugeridas**:
- Aumentar frecuencia de muestreo CAN si es necesario
- Ajustar límites de velocidad GPS para vehículos de emergencia
- Implementar reanudación de sesiones tras reinicio
- Encriptar configuración sensible

---

**Fecha de análisis**: 15/01/2025  
**Versión analizada**: fire-truck-app-main (última versión disponible)

