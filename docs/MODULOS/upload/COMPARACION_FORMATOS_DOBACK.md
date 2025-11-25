# 📊 COMPARACIÓN DE FORMATOS DOBACK

**Versión:** 1.0  
**Fecha:** 2025-11-20

---

## 🎯 RESUMEN EJECUTIVO

El sistema DobackSoft admite **DOS formatos** de archivos:

1. **Formato Antiguo (doback028 y anteriores)**: Formato original con estructura más simple
2. **Formato Nuevo (doback024 y posteriores)**: Formato unificado y mejorado

**✅ El sistema detecta automáticamente el formato y procesa ambos correctamente.**

---

## 📋 DIFERENCIAS GENERALES

| Característica | Formato Antiguo | Formato Nuevo |
|----------------|-----------------|---------------|
| **Línea inicial** | Cabecera directa | Línea vacía + cabecera |
| **Delimitador GPS** | Coma (`,`) | Punto y coma (`;`) |
| **Delimitador otros** | Punto y coma (`;`) | Punto y coma (`;`) |
| **Espacios en headers** | Con espacios (`ax; ay; az`) | Sin espacios (`ax;ay;az`) |
| **Estructura GPS** | Múltiples sesiones en un archivo | Una sesión por archivo |
| **Estructura ROTATIVO** | Múltiples sesiones en un archivo | Una sesión por archivo |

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
- ✅ Línea 1: Cabecera directa (`ESTABILIDAD;fecha;vehiculo;sesion`)
- ✅ Línea 2: Headers con **espacios** (`ax; ay; az; ...`)
- ✅ Línea 3+: Datos con **espacios** (`-41.85; -43.92; ...`)
- ✅ Timestamps: Formato `HH:MM:SS` (sin AM/PM en este ejemplo, pero puede tenerlo)

### **Formato Nuevo (doback024)**

```
[Línea vacía]
ESTABILIDAD;20/11/2025 09:18:46;DOBACK024;Sesión:1;
ax;ay;az;gx;gy;gz;roll;pitch;yaw;timeantwifi;usciclo1;usciclo2;usciclo3;usciclo4;usciclo5;si;accmag;microsds;k3
-67.59;18.42;1015.04;213.59;-156.89;774.64;-2.9;27.3;0.8;117604.0;19996.0;20069.0;19929.0;20007.0;19992.0;0.88;1017.45;192650.0;0.85;
09:19:48
52.58;566.08;825.82;-503.91;39.99;761.51;-2.52;26.31;0.54;675822.0;20003.0;19995.0;19999.0;20004.0;19995.0;0.89;1002.59;194063.0;0.85;
```

**Características:**
- ✅ Línea 1: **Línea vacía**
- ✅ Línea 2: Cabecera (`ESTABILIDAD;fecha;vehiculo;sesion`)
- ✅ Línea 3: Headers **sin espacios** (`ax;ay;az;...`)
- ✅ Línea 4+: Datos **sin espacios** (`-67.59;18.42;...`)
- ✅ Timestamps: Formato `HH:MM:SS` (sin AM/PM)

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
- ✅ Línea 1: Cabecera directa (`GPS;fecha-vehiculo;sesion`)
- ✅ Línea 2: Headers con **coma** como delimitador
- ✅ Línea 3+: Datos con **coma** como delimitador
- ✅ **Múltiples sesiones** en un mismo archivo (cada sesión tiene su cabecera)
- ✅ Formato timestamp: `Hora Raspberry-HH:MM:SS,Fecha,Hora GPS-HH:MM:SS,...`
- ✅ Puede tener `sin datos GPS` cuando no hay señal

### **Formato Nuevo (doback024)**

```
[Línea vacía]
GPS;20/11/2025 09:18:46;DOBACK024;Sesión:1;
Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)
20/11/2025 09:19:48;;;;;;;;;;
20/11/2025 09:19:49;;;;;;;;;;
20/11/2025 09:20:39;20/11/2025;08:20:39;40.5343755;-3.6175323;666.7;1.11;1;05;0.03;
```

**Características:**
- ✅ Línea 1: **Línea vacía**
- ✅ Línea 2: Cabecera (`GPS;fecha;vehiculo;sesion`)
- ✅ Línea 3: Headers con **punto y coma** como delimitador
- ✅ Línea 4+: Datos con **punto y coma** como delimitador
- ✅ **Una sola sesión** por archivo
- ✅ Formato timestamp: `DD/MM/YYYY HH:MM:SS;FechaGPS;HoraGPS;...`
- ✅ Líneas sin datos GPS tienen solo timestamp y campos vacíos (`;;;;;;;;;;`)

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
01/10/2025-01:49:10;1
```

**Características:**
- ✅ Línea 1: Cabecera directa (`ROTATIVO;fecha-vehiculo;sesion`)
- ✅ Línea 2: Headers (`Fecha-Hora;Estado`)
- ✅ Línea 3+: Datos (`DD/MM/YYYY-HH:MM:SS;estado`)
- ✅ **Múltiples sesiones** en un mismo archivo (cada sesión tiene su cabecera)
- ✅ Timestamp con guion: `01/10/2025-01:46:08`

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
- ✅ Línea 1: **Línea vacía**
- ✅ Línea 2: Cabecera (`ROTATIVO;fecha;vehiculo;sesion`)
- ✅ Línea 3: Headers (`Timestamp;Estado`)
- ✅ Línea 4+: Datos (`DD/MM/YYYY HH:MM:SS;estado;`)
- ✅ **Una sola sesión** por archivo
- ✅ Timestamp con espacio: `20/11/2025 09:19:47`

---

## 🔍 DETECCIÓN AUTOMÁTICA

El sistema detecta automáticamente el formato mediante:

1. **Línea inicial vacía**: Si la primera línea está vacía → Formato Nuevo
2. **Delimitador GPS**: Si usa coma (`,`) → Formato Antiguo, si usa punto y coma (`;`) → Formato Nuevo
3. **Headers con espacios**: Si los headers tienen espacios → Formato Antiguo

---

## ✅ COMPATIBILIDAD

| Funcionalidad | Formato Antiguo | Formato Nuevo |
|---------------|-----------------|---------------|
| **Subida individual** | ✅ Soportado | ✅ Soportado |
| **Subida masiva** | ✅ Soportado | ✅ Soportado |
| **Procesamiento** | ✅ Automático | ✅ Automático |
| **Validación** | ✅ Automática | ✅ Automática |
| **Parsing** | ✅ Automático | ✅ Automático |

---

## 📝 NOTAS IMPORTANTES

1. **El formato nuevo es el estándar a partir de doback024**
2. **El formato antiguo se mantiene para compatibilidad con archivos históricos**
3. **No es necesario convertir archivos antiguos al nuevo formato**
4. **El sistema procesa ambos formatos transparentemente**

---

## 🔧 IMPLEMENTACIÓN TÉCNICA

Los parsers en `backend/src/utils/sessionParsers.ts` detectan automáticamente:

- `parseStabilityFile()`: Detecta línea vacía inicial y headers con/sin espacios
- `parseGPSFile()`: Detecta delimitador (coma vs punto y coma) y estructura
- `parseRotativoFile()`: Detecta línea vacía inicial y formato de timestamp

---

**Última actualización:** 2025-11-20

