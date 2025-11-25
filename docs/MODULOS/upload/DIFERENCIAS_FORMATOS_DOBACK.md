# 📊 DIFERENCIAS: FORMATO ANTIGUO vs NUEVO

**Versión:** 2.0  
**Fecha:** 2025-11-20

---

## 🎯 RESUMEN EJECUTIVO

| Característica | Formato Antiguo (doback028) | Formato Nuevo (doback024) |
|---------------|----------------------------|---------------------------|
| **Estructura** | Un archivo = Una sesión | **Un archivo = Múltiples sesiones (un día completo)** |
| **Línea inicial** | Cabecera directa | **Línea vacía + Cabecera** |
| **Delimitador GPS** | Coma (`,`) | **Punto y coma (`;`)** |
| **Delimitador otros** | Punto y coma (`;`) | Punto y coma (`;`) |
| **Headers** | Con espacios (`ax; ay; az`) | **Sin espacios (`ax;ay;az`)** |
| **Datos** | Con espacios (`-41.85; -43.92`) | **Sin espacios (`-67.59;18.42`)** |
| **Fecha en cabecera** | Con guion (`01/10/2025-01:48:52`) | **Con espacio (`20/11/2025 09:18:46`)** |
| **Múltiples sesiones** | Múltiples archivos | **Múltiples sesiones en un archivo** |

---

## 📄 FORMATO ESTABILIDAD

### **Formato Antiguo (doback028)**

```
ESTABILIDAD;01/10/2025 01:48:52;DOBACK028;Sesión:1;
ax; ay; az; gx; gy; gz; roll; pitch; yaw; timeantwifi; usciclo1; usciclo2; usciclo3; usciclo4; usciclo5; si; accmag; microsds; k3
-41.85; -43.92; 993.32; -482.30; 2027.81;  20.56;   2.65;  -0.61; 130.68; 463.00; 20001.00; 19997.00; 20051.00; 19946.00; 20270.00;   0.95; 995.17; 202896.00;   0.86;
01:48:52
-33.67; -46.85; 949.89; -342.30; -317.19; 418.69;   2.67;  -0.70; 131.09; 102512.00; 19995.00; 19999.00; 20045.00; 19969.00; 19982.00;   0.96; 951.64; 204754.00;   0.86;
```

**Características:**
- ✅ **Una sesión por archivo**
- ✅ Línea 1: Cabecera directa (`ESTABILIDAD;fecha;vehiculo;sesion`)
- ✅ Línea 2: Headers con **espacios** (`ax; ay; az; ...`)
- ✅ Línea 3+: Datos con **espacios** (`-41.85; -43.92; ...`)
- ✅ Fecha en cabecera: puede tener guion o espacio
- ✅ Timestamps: Formato `HH:MM:SS` (puede tener AM/PM)

### **Formato Nuevo (doback024)**

```
[Línea vacía]
ESTABILIDAD;20/11/2025 09:18:46;DOBACK024;Sesión:1;
ax;ay;az;gx;gy;gz;roll;pitch;yaw;timeantwifi;usciclo1;usciclo2;usciclo3;usciclo4;usciclo5;si;accmag;microsds;k3
-67.59;18.42;1015.04;213.59;-156.89;774.64;-2.9;27.3;0.8;117604.0;19996.0;20069.0;19929.0;20007.0;19992.0;0.88;1017.45;192650.0;0.85;
09:19:48
52.58;566.08;825.82;-503.91;39.99;761.51;-2.52;26.31;0.54;675822.0;20003.0;19995.0;19999.0;20004.0;19995.0;0.89;1002.59;194063.0;0.85;
...
[Línea vacía]
ESTABILIDAD;20/11/2025 10:32:56;DOBACK024;Sesión:2;
ax;ay;az;gx;gy;gz;roll;pitch;yaw;timeantwifi;usciclo1;usciclo2;usciclo3;usciclo4;usciclo5;si;accmag;microsds;k3
...
ESTABILIDAD;20/11/2025 10:41:20;DOBACK024;Sesión:3;
...
```

**Características:**
- ✅ **Múltiples sesiones en un mismo archivo** (un día completo)
- ✅ Línea 1: **Línea vacía**
- ✅ Línea 2: Cabecera (`ESTABILIDAD;fecha;vehiculo;Sesión:N;`)
- ✅ Línea 3: Headers **sin espacios** (`ax;ay;az;...`)
- ✅ Línea 4+: Datos **sin espacios** (`-67.59;18.42;...`)
- ✅ Fecha en cabecera: **siempre con espacio** (`20/11/2025 09:18:46`)
- ✅ Timestamps: Formato `HH:MM:SS` (sin AM/PM)
- ✅ **Cada sesión tiene su propia cabecera y headers**

---

## 📡 FORMATO GPS

### **Formato Antiguo (doback028)**

```
GPS;01/10/2025-01:46:08;DOBACK028;Sesión:1
HoraRaspberry,Fecha,Hora(GPS),Latitud,Longitud,Altitud,HDOP,Fix,NumSats,Velocidad(km/h)
Hora Raspberry-01:46:09,01/10/2025,Hora GPS-01:46:09,sin datos GPS
GPS;01/10/2025-01:48:41;DOBACK028;Sesión:2
HoraRaspberry,Fecha,Hora(GPS),Latitud,Longitud,Altitud,HDOP,Fix,NumSats,Velocidad(km/h)
Hora Raspberry-01:48:41,01/10/2025,Hora GPS-23:48:42,sin datos GPS
```

**Características:**
- ✅ **Múltiples sesiones en un archivo** (cada sesión tiene su cabecera)
- ✅ Línea 1: Cabecera directa (`GPS;fecha-vehiculo;sesion`)
- ✅ Línea 2: Headers con **coma** como delimitador
- ✅ Línea 3+: Datos con **coma** como delimitador
- ✅ Formato timestamp: `Hora Raspberry-HH:MM:SS,Fecha,Hora GPS-HH:MM:SS,...`
- ✅ Puede tener `sin datos GPS` cuando no hay señal
- ✅ Fecha en cabecera: **con guion** (`01/10/2025-01:46:08`)

### **Formato Nuevo (doback024)**

```
[Línea vacía]
GPS;20/11/2025 09:18:46;DOBACK024;Sesión:1;
Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)
20/11/2025 09:19:48;;;;;;;;;;
20/11/2025 09:19:49;;;;;;;;;;
20/11/2025 09:20:39;20/11/2025;08:20:39;40.5343755;-3.6175323;666.7;1.11;1;05;0.03;
...
[Línea vacía]
GPS;20/11/2025 10:32:56;DOBACK024;Sesión:2;
Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)
...
GPS;20/11/2025 10:41:20;DOBACK024;Sesión:3;
...
```

**Características:**
- ✅ **Múltiples sesiones en un archivo** (un día completo)
- ✅ Línea 1: **Línea vacía**
- ✅ Línea 2: Cabecera (`GPS;fecha;vehiculo;Sesión:N;`)
- ✅ Línea 3: Headers con **punto y coma** como delimitador
- ✅ Línea 4+: Datos con **punto y coma** como delimitador
- ✅ Formato timestamp: `DD/MM/YYYY HH:MM:SS;FechaGPS;HoraGPS;...`
- ✅ Líneas sin datos GPS: solo timestamp y campos vacíos (`20/11/2025 09:19:48;;;;;;;;;;`)
- ✅ Fecha en cabecera: **con espacio** (`20/11/2025 09:18:46`)
- ✅ **Cada sesión tiene su propia cabecera y headers**

---

## 🔄 FORMATO ROTATIVO

### **Formato Antiguo (doback028)**

```
ROTATIVO;01/10/2025-01:46:08;DOBACK028;Sesión:1
Fecha-Hora;Estado
01/10/2025-01:46:08;0
ROTATIVO;01/10/2025-01:48:41;DOBACK028;Sesión:2
Fecha-Hora;Estado
01/10/2025-01:48:41;1
01/10/2025-01:48:56;1
```

**Características:**
- ✅ **Múltiples sesiones en un archivo** (cada sesión tiene su cabecera)
- ✅ Línea 1: Cabecera directa (`ROTATIVO;fecha-vehiculo;sesion`)
- ✅ Línea 2: Headers (`Fecha-Hora;Estado`)
- ✅ Línea 3+: Datos (`DD/MM/YYYY-HH:MM:SS;estado`)
- ✅ Timestamp con **guion**: `01/10/2025-01:46:08`
- ✅ Fecha en cabecera: **con guion** (`01/10/2025-01:46:08`)

### **Formato Nuevo (doback024)**

```
[Línea vacía]
ROTATIVO;20/11/2025 09:18:46;DOBACK024;Sesión:1;
Timestamp;Estado
20/11/2025 09:19:47;0;
20/11/2025 09:19:48;0;
20/11/2025 09:19:49;0;
```

**Características:**
- ✅ **Una sesión por archivo** (aunque el formato permite múltiples)
- ✅ Línea 1: **Línea vacía**
- ✅ Línea 2: Cabecera (`ROTATIVO;fecha;vehiculo;Sesión:N;`)
- ✅ Línea 3: Headers (`Timestamp;Estado`)
- ✅ Línea 4+: Datos (`DD/MM/YYYY HH:MM:SS;estado;`)
- ✅ Timestamp con **espacio**: `20/11/2025 09:19:47`
- ✅ Fecha en cabecera: **con espacio** (`20/11/2025 09:18:46`)

---

## 🔍 DIFERENCIAS CLAVE

### **1. Estructura de Sesiones**

| Aspecto | Antiguo | Nuevo |
|---------|---------|-------|
| **Archivos por día** | Múltiples archivos (uno por sesión) | **Un archivo por día** |
| **Sesiones por archivo** | 1 sesión (GPS/ROTATIVO pueden tener múltiples) | **Múltiples sesiones** |
| **Organización** | Archivos separados | **Todo un día en un archivo** |

### **2. Formato de Cabecera**

| Aspecto | Antiguo | Nuevo |
|---------|---------|-------|
| **Línea inicial** | Cabecera directa | **Línea vacía** |
| **Fecha** | Con guion (`01/10/2025-01:48:52`) | **Con espacio (`20/11/2025 09:18:46`)** |
| **Sesión** | `Sesión:1` (sin punto y coma final) | **`Sesión:1;` (con punto y coma final)** |

### **3. Delimitadores**

| Tipo | Antiguo | Nuevo |
|------|---------|-------|
| **GPS** | Coma (`,`) | **Punto y coma (`;`)** |
| **ESTABILIDAD** | Punto y coma (`;`) | Punto y coma (`;`) |
| **ROTATIVO** | Punto y coma (`;`) | Punto y coma (`;`) |

### **4. Formato de Datos**

| Aspecto | Antiguo | Nuevo |
|---------|---------|-------|
| **Headers** | Con espacios (`ax; ay; az`) | **Sin espacios (`ax;ay;az`)** |
| **Datos** | Con espacios (`-41.85; -43.92`) | **Sin espacios (`-67.59;18.42`)** |
| **Timestamps GPS** | `Hora Raspberry-HH:MM:SS` | **`DD/MM/YYYY HH:MM:SS`** |
| **Timestamps ROTATIVO** | `DD/MM/YYYY-HH:MM:SS` | **`DD/MM/YYYY HH:MM:SS`** |

### **5. Headers GPS**

| Antiguo | Nuevo |
|---------|-------|
| `HoraRaspberry,Fecha,Hora(GPS),Latitud,Longitud,Altitud,HDOP,Fix,NumSats,Velocidad(km/h)` | **`Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)`** |

### **6. Headers ROTATIVO**

| Antiguo | Nuevo |
|---------|-------|
| `Fecha-Hora;Estado` | **`Timestamp;Estado`** |

---

## ✅ VENTAJAS DEL FORMATO NUEVO

1. **Unificación**: Un archivo por día con todas las sesiones
2. **Consistencia**: Mismo delimitador (punto y coma) en todos los tipos
3. **Limpieza**: Sin espacios innecesarios en headers y datos
4. **Estructura**: Línea vacía inicial facilita el parsing
5. **Organización**: Más fácil gestionar un día completo en un solo archivo

---

## 🔧 DETECCIÓN AUTOMÁTICA

El sistema detecta automáticamente el formato mediante:

1. **Línea inicial vacía** → Formato Nuevo
2. **Delimitador GPS** → Coma = Antiguo, Punto y coma = Nuevo
3. **Headers con espacios** → Antiguo
4. **Múltiples cabeceras en archivo** → Formato Nuevo (múltiples sesiones)

---

**Última actualización:** 2025-11-20

