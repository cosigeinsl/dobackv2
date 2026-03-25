# DOBACK024 — Informe detallado anomalías de sensor
**Vehículo 11.11** | dispositivo DOBACK024 | CMadrid  
**Periodo analizado:** 2025-10-01 → 2026-03-25  
**Generado:** 2026-03-25T09:19:44.423Z  

> Los datos crudos (`StabilityMeasurement`) no se modifican; este informe muestra los valores tal como los emitió el sensor.  
> Umbrales de anomalía: `stddev_SI > 0.12` ó `|roll| > 10.000°` en >100 mediciones ó `max|roll| > 50.000°`.  

## Resumen por mes

| Mes | Sesiones anómalas | Total mediciones | Máx |roll| | Máx stddev_SI |
|---|---|---|---|---|
| [2025-10](#202510) | 4 | 49.153 | 2.21e+4 | 0.1234 |
| [2025-11](#202511) | 17 | 227.685 | 1.29e+5 | 13.3464 |
| [2025-12](#202512) | 4 | 71.696 | 1.87e+4 | 0.1434 |
| [2026-01](#202601) | 3 | 27.286 | 1.83e+4 | 0.1283 |
| [2026-02](#202602) | 8 | 97.776 | 1.19e+5 | 0.1645 |
| [2026-03](#202603) | 1 | 3790 | 3.24e+1 | 0.1261 |

---

## 2025-10

**4 sesiones anómalas**

### Sesión 2025-10-28 — inicio 2025-10-28 11:52:04
- **Mediciones:** 9156  
- **Flags:** `roll_extremo`  
- **Eventos G/M/L:** 0/0/0  
- **Archivo detalle:** [`sesion-2025-10-28-9aa4cdb4.json`](./sesion-2025-10-28-9aa4cdb4.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-10-28 10:00 | 4617 | -2.4/5.9/9.8 | 0 | 0 | 0.610/0.867/1.000 | 0.0090 | 0 | 1014.7956 | 0 | 0 | 0 |
| 2025-10-28 11:00 | 4539 | -54.9/1565.1/22149.9 | 616 | 360 | 0.680/0.897/0.940 | 0.0068 | 0 | 1012.0897 | 0 | 0 | 0 |

### Sesión 2025-10-15 — inicio 2025-10-15 02:17:41
- **Mediciones:** 13.089  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/1/5  
- **Archivo detalle:** [`sesion-2025-10-15-f7199f95.json`](./sesion-2025-10-15-f7199f95.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-10-15 00:00 | 13089 | -21.7/2.6/19.8 | 0 | 0 | 0.180/0.808/1.000 | 0.0615 | 1 | 1014.6323 | 0 | 0 | 0 |

### Sesión 2025-10-07 — inicio 2025-10-07 12:48:21
- **Mediciones:** 11.689  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/2/8  
- **Archivo detalle:** [`sesion-2025-10-07-c4fef54f.json`](./sesion-2025-10-07-c4fef54f.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-10-07 10:00 | 3590 | -9.0/10.0/22.7 | 0 | 0 | 0.270/0.866/1.000 | 0.0969 | 0 | 1018.4269 | 0 | 0 | 0 |
| 2025-10-07 11:00 | 8099 | -19.5/6.7/25.9 | 0 | 0 | 0.250/0.857/1.000 | 0.0860 | 0 | 1017.1711 | 0 | 0 | 0 |

### Sesión 2025-10-05 — inicio 2025-10-05 10:48:14
- **Mediciones:** 15.219  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 2/8/10  
- **Archivo detalle:** [`sesion-2025-10-05-28a9d363.json`](./sesion-2025-10-05-28a9d363.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-10-05 08:00 | 6960 | -22.3/2.3/20.5 | 0 | 0 | 0.080/0.844/1.000 | 0.1027 | 22 | 1020.3810 | 0 | 0 | 0 |
| 2025-10-05 09:00 | 8259 | -13.4/3.3/16.7 | 0 | 0 | 0.110/0.872/1.000 | 0.0719 | 3 | 1016.4882 | 0 | 0 | 0 |

---

## 2025-11

**17 sesiones anómalas**

### Sesión 2025-11-29 — inicio 2025-11-29 02:58:24
- **Mediciones:** 19.159  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 1/6/17  
- **Archivo detalle:** [`sesion-2025-11-29-a706d08f.json`](./sesion-2025-11-29-a706d08f.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-29 01:00 | 340 | -3.7/5.2/12.3 | 0 | 0 | 0.360/0.717/1.000 | 0.1684 | 0 | 1028.7012 | 0 | 0 | 0 |
| 2025-11-29 02:00 | 18819 | -27.8/-1.9/21.1 | 0 | 0 | 0.000/0.850/1.000 | 0.0972 | 24 | 1018.6719 | 0 | 0 | 0 |

### Sesión 2025-11-28 — inicio 2025-11-28 11:59:13
- **Mediciones:** 10.929  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/2/13  
- **Archivo detalle:** [`sesion-2025-11-28-efe34ad7.json`](./sesion-2025-11-28-efe34ad7.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-28 10:00 | 10 | 3.3/3.8/4.8 | 0 | 0 | 0.810/0.840/0.870 | 0.0205 | 0 | 1010.5120 | 0 | 0 | 0 |
| 2025-11-28 11:00 | 10919 | -33.1/-0.3/26.1 | 0 | 0 | 0.230/0.858/1.000 | 0.0791 | 0 | 1019.4713 | 0 | 0 | 0 |

### Sesión 2025-11-24 — inicio 2025-11-24 16:48:34
- **Mediciones:** 11.199  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 2/3/7  
- **Archivo detalle:** [`sesion-2025-11-24-c01a39a1.json`](./sesion-2025-11-24-c01a39a1.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-24 15:00 | 6200 | -45.6/0.5/54.8 | 0 | 0 | 0.080/0.835/1.000 | 0.1254 | 10 | 1017.7977 | 0 | 0 | 0 |
| 2025-11-24 16:00 | 4999 | -29.3/45.9/3115.2 | 76 | 0 | 0.250/0.861/1.000 | 0.0523 | 0 | 1010.0485 | 0 | 0 | 0 |

### Sesión 2025-11-23 — inicio 2025-11-23 20:05:17
- **Mediciones:** 32.168  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/13/31  
- **Archivo detalle:** [`sesion-2025-11-23-8c0c40b6.json`](./sesion-2025-11-23-8c0c40b6.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-23 19:00 | 29189 | -45.3/-1.8/69.2 | 0 | 0 | 0.190/0.850/1.000 | 0.0992 | 2 | 10.1661 | 0 | 0 | 0 |
| 2025-11-23 20:00 | 2979 | 33.9/425.9/776.0 | 0 | 0 | 0.410/0.837/1.000 | 0.0910 | 0 | 10.1734 | 0 | 0 | 0 |

### Sesión 2025-11-23 — inicio 2025-11-23 12:21:18
- **Mediciones:** 4359  
- **Flags:** `roll_extremo, roll_max_critico`  
- **Eventos G/M/L:** 0/0/0  
- **Archivo detalle:** [`sesion-2025-11-23-ec86e406.json`](./sesion-2025-11-23-ec86e406.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-23 11:00 | 2020 | -3545.0/1336.0/40251.4 | 413 | 138 | 0.860/0.909/0.920 | 0.0028 | 0 | 10.1411 | 0 | 0 | 0 |
| 2025-11-23 12:00 | 1190 | 40273.8/72383.6/105904.7 | 1190 | 1190 | 0.700/0.901/0.980 | 0.0022 | 0 | 10.1303 | 0 | 0 | 0 |
| 2025-11-23 13:00 | 1100 | 105910.2/115875.1/128774.8 | 1100 | 1100 | 0.330/0.888/1.000 | 0.0255 | 0 | 10.1350 | 0 | 0 | 0 |
| 2025-11-23 14:00 | 49 | 113048.0/113958.1/114783.3 | 49 | 49 | 0.530/0.874/0.990 | 0.0780 | 0 | 10.0790 | 0 | 0 | 0 |

### Sesión 2025-11-23 — inicio 2025-11-23 09:40:27
- **Mediciones:** 16.198  
- **Flags:** `roll_extremo`  
- **Eventos G/M/L:** 0/0/0  
- **Archivo detalle:** [`sesion-2025-11-23-4dbdf8e3.json`](./sesion-2025-11-23-4dbdf8e3.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-23 08:00 | 11050 | -8.9/-2.0/0.9 | 0 | 0 | 0.860/0.879/0.900 | 0.0026 | 0 | 10.1232 | 0 | 0 | 0 |
| 2025-11-23 09:00 | 2140 | -12399.1/-5580.5/243.1 | 970 | 970 | 0.520/0.918/1.000 | 0.0064 | 0 | 10.1386 | 0 | 0 | 0 |
| 2025-11-23 10:00 | 3008 | -24234.9/-1114.6/1.6 | 219 | 219 | 0.590/0.885/1.000 | 0.0211 | 0 | 10.0949 | 0 | 0 | 0 |

### Sesión 2025-11-22 — inicio 2025-11-22 19:57:23
- **Mediciones:** 12.849  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/3/9  
- **Archivo detalle:** [`sesion-2025-11-22-b12ca4cf.json`](./sesion-2025-11-22-b12ca4cf.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-22 18:00 | 880 | -32.4/3.4/27.2 | 0 | 0 | 0.220/0.811/1.000 | 0.1399 | 0 | 1022.3603 | 0 | 0 | 0 |
| 2025-11-22 19:00 | 11969 | -46.5/0.1/31.2 | 0 | 0 | 0.220/0.860/1.000 | 0.0889 | 0 | 1017.5245 | 0 | 0 | 0 |

### Sesión 2025-11-21 — inicio 2025-11-21 13:12:20
- **Mediciones:** 8719  
- **Flags:** `stddev_SI_alto, roll_extremo`  
- **Eventos G/M/L:** 0/7/14  
- **Archivo detalle:** [`sesion-2025-11-21-eb0b2089.json`](./sesion-2025-11-21-eb0b2089.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-21 12:00 | 8719 | -26611.0/-577.3/98.9 | 213 | 207 | 0.130/0.850/1.000 | 0.1034 | 5 | 1018.1404 | 0 | 0 | 0 |

### Sesión 2025-11-21 — inicio 2025-11-21 11:13:08
- **Mediciones:** 12.269  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 2/4/12  
- **Archivo detalle:** [`sesion-2025-11-21-8fd96b2f.json`](./sesion-2025-11-21-8fd96b2f.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-21 10:00 | 12269 | -47.8/-2.5/31.2 | 0 | 0 | 0.090/0.838/1.000 | 0.1045 | 22 | 1016.2774 | 0 | 0 | 0 |

### Sesión 2025-11-20 — inicio 2025-11-20 16:00:19
- **Mediciones:** 18.228  
- **Flags:** `roll_extremo`  
- **Eventos G/M/L:** 0/0/5  
- **Archivo detalle:** [`sesion-2025-11-20-1d224c4e.json`](./sesion-2025-11-20-1d224c4e.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-20 15:00 | 4330 | -11279.3/-1258.4/3549.2 | 882 | 223 | 0.250/0.862/1.000 | 0.0829 | 0 | 10.1756 | 0 | 0 | 0 |
| 2025-11-20 16:00 | 1120 | -11651.9/-4387.2/1304.2 | 643 | 286 | 0.330/0.893/1.000 | 0.0278 | 0 | 10.1223 | 0 | 0 | 0 |
| 2025-11-20 17:00 | 9919 | -1687.8/439.1/22460.5 | 256 | 212 | 0.320/0.873/1.000 | 0.0520 | 0 | 10.1179 | 0 | 0 | 0 |
| 2025-11-20 18:00 | 2859 | -24.6/-18.4/-7.0 | 0 | 0 | 0.770/0.861/1.000 | 0.0252 | 0 | 10.1093 | 0 | 0 | 0 |

### Sesión 2025-11-19 — inicio 2025-11-19 19:37:15
- **Mediciones:** 8239  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/2/4  
- **Archivo detalle:** [`sesion-2025-11-19-8e63a532.json`](./sesion-2025-11-19-8e63a532.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-19 18:00 | 8239 | -76.7/39.2/298.3 | 0 | 0 | 0.180/0.859/1.000 | 0.0832 | 2 | 10.1698 | 0 | 0 | 0 |

### Sesión 2025-11-15 — inicio 2025-11-15 21:51:42
- **Mediciones:** 19.015  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/0/2  
- **Archivo detalle:** [`sesion-2025-11-15-434f9084.json`](./sesion-2025-11-15-434f9084.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-15 20:00 | 4846 | -3120.3/-2.3/18.3 | 1 | 0 | 0.000/0.904/199.980 | 0.4062 | 2 | 1013.7033 | 0 | 0 | 0 |
| 2025-11-15 21:00 | 14169 | -33.3/-2.3/24.8 | 0 | 0 | 0.430/0.884/1.000 | 0.0429 | 0 | 1007.4660 | 0 | 0 | 0 |

### Sesión 2025-11-15 — inicio 2025-11-15 12:55:00
- **Mediciones:** 7952  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 1/0/3  
- **Archivo detalle:** [`sesion-2025-11-15-e2470676.json`](./sesion-2025-11-15-e2470676.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-15 11:00 | 2906 | -149.1/-7.7/18.4 | 0 | 0 | 0.000/1.361/1174.350 | 9.4143 | 3 | 1028.3899 | 0 | 0 | 0 |
| 2025-11-15 12:00 | 5046 | -20.9/-8.8/18.3 | 0 | 0 | 0.360/0.880/1.000 | 0.0653 | 0 | 1016.1064 | 0 | 0 | 0 |

### Sesión 2025-11-14 — inicio 2025-11-14 10:06:18
- **Mediciones:** 490  
- **Flags:** `roll_extremo, roll_max_critico`  
- **Eventos G/M/L:** 0/0/0  
- **Archivo detalle:** [`sesion-2025-11-14-25eac605.json`](./sesion-2025-11-14-25eac605.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-14 09:00 | 490 | 32596.0/45719.3/58656.3 | 490 | 490 | 0.000/0.877/0.900 | 0.0084 | 2 | 1010.5112 | 0 | 0 | 0 |

### Sesión 2025-11-13 — inicio 2025-11-13 20:20:36
- **Mediciones:** 8917  
- **Flags:** `roll_extremo`  
- **Eventos G/M/L:** 0/3/5  
- **Archivo detalle:** [`sesion-2025-11-13-f0172e69.json`](./sesion-2025-11-13-f0172e69.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-13 19:00 | 8227 | -18.7/1633.8/30286.8 | 445 | 445 | 0.160/0.850/1.000 | 0.0915 | 5 | 10.1778 | 0 | 0 | 0 |
| 2025-11-13 20:00 | 690 | 23825.8/28146.6/30235.8 | 690 | 690 | 0.440/0.842/1.000 | 0.0479 | 0 | 10.1256 | 0 | 0 | 0 |

### Sesión 2025-11-10 — inicio 2025-11-10 13:43:27
- **Mediciones:** 16.310  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/4/9  
- **Archivo detalle:** [`sesion-2025-11-10-7f2b788e.json`](./sesion-2025-11-10-7f2b788e.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-10 12:00 | 9830 | -13.3/4.2/33.7 | 0 | 0 | 0.050/0.820/1.000 | 0.1137 | 3 | 10.1878 | 0 | 0 | 0 |
| 2025-11-10 13:00 | 6480 | -9.0/3.0/19.9 | 0 | 0 | 0.140/0.818/1.000 | 0.1075 | 2 | 10.1623 | 0 | 0 | 0 |

### Sesión 2025-11-09 — inicio 2025-11-09 11:29:20
- **Mediciones:** 20.685  
- **Flags:** `roll_extremo, roll_max_critico`  
- **Eventos G/M/L:** 0/3/11  
- **Archivo detalle:** [`sesion-2025-11-09-d7928d8d.json`](./sesion-2025-11-09-d7928d8d.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-11-09 10:00 | 11740 | -57.7/812.6/50891.4 | 203 | 188 | 0.290/0.875/1.000 | 0.0826 | 0 | 1016.2177 | 0 | 0 | 0 |
| 2025-11-09 11:00 | 8945 | -32.3/2848.9/51686.4 | 509 | 509 | 0.520/0.894/1.000 | 0.0453 | 0 | 1013.6674 | 0 | 0 | 0 |

---

## 2025-12

**4 sesiones anómalas**

### Sesión 2025-12-23 — inicio 2025-12-23 21:26:18
- **Mediciones:** 12.778  
- **Flags:** `roll_extremo`  
- **Eventos G/M/L:** 0/0/6  
- **Archivo detalle:** [`sesion-2025-12-23-b84fca87.json`](./sesion-2025-12-23-b84fca87.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-12-23 20:00 | 3210 | -14790.6/-2070.0/18.6 | 498 | 498 | 0.350/0.851/1.000 | 0.0803 | 0 | 1018.0422 | 0 | 0 | 0 |
| 2025-12-23 21:00 | 1060 | -18661.7/-13343.1/-10051.3 | 1060 | 1060 | 0.350/0.851/1.000 | 0.0531 | 0 | 1012.2443 | 0 | 0 | 0 |
| 2025-12-23 22:00 | 8508 | -16.5/-1.8/13.5 | 0 | 0 | 0.350/0.873/1.000 | 0.0499 | 0 | 1013.2912 | 0 | 0 | 0 |

### Sesión 2025-12-11 — inicio 2025-12-11 08:00:53
- **Mediciones:** 17.359  
- **Flags:** `stddev_SI_alto, SI_critico_frecuente`  
- **Eventos G/M/L:** 5/7/19  
- **Archivo detalle:** [`sesion-2025-12-11-92e52ad4.json`](./sesion-2025-12-11-92e52ad4.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-12-11 07:00 | 17359 | -40.8/4.9/44.5 | 0 | 0 | 0.000/0.849/1.000 | 0.1067 | 79 | 10.1948 | 0 | 0 | 0 |

### Sesión 2025-12-10 — inicio 2025-12-10 20:18:32
- **Mediciones:** 31.730  
- **Flags:** `stddev_SI_alto, SI_critico_frecuente`  
- **Eventos G/M/L:** 6/37/27  
- **Archivo detalle:** [`sesion-2025-12-10-3e35c633.json`](./sesion-2025-12-10-3e35c633.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-12-10 19:00 | 24180 | -21.2/5.7/40.4 | 0 | 0 | 0.000/0.815/1.000 | 0.1013 | 49 | 10.1737 | 0 | 0 | 0 |
| 2025-12-10 20:00 | 7550 | -58.9/5.4/35.9 | 0 | 0 | 0.000/0.861/1.000 | 0.0965 | 16 | 10.1546 | 0 | 0 | 0 |

### Sesión 2025-12-06 — inicio 2025-12-06 14:17:44
- **Mediciones:** 9829  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/3/8  
- **Archivo detalle:** [`sesion-2025-12-06-5dca2f22.json`](./sesion-2025-12-06-5dca2f22.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-12-06 13:00 | 9829 | -22.9/5.7/28.4 | 0 | 0 | 0.120/0.853/1.000 | 0.1023 | 4 | 1019.2403 | 0 | 0 | 0 |

---

## 2026-01

**3 sesiones anómalas**

### Sesión 2026-01-08 — inicio 2026-01-08 12:30:50
- **Mediciones:** 19.088  
- **Flags:** `roll_extremo`  
- **Eventos G/M/L:** 0/0/19  
- **Archivo detalle:** [`sesion-2026-01-08-daceed3a.json`](./sesion-2026-01-08-daceed3a.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-01-08 11:00 | 11710 | -49.1/-2.4/16.5 | 0 | 0 | 0.300/0.863/1.000 | 0.0967 | 0 | 1020.3849 | 0 | 0 | 0 |
| 2026-01-08 12:00 | 7378 | -1265.6/536.2/18342.0 | 482 | 307 | 0.370/0.868/1.000 | 0.0679 | 0 | 1016.3477 | 0 | 0 | 0 |

### Sesión 2026-01-06 — inicio 2026-01-06 17:58:51
- **Mediciones:** 2149  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/1/2  
- **Archivo detalle:** [`sesion-2026-01-06-d33798c9.json`](./sesion-2026-01-06-d33798c9.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-01-06 16:00 | 80 | -2.6/-0.3/1.4 | 0 | 0 | 0.550/0.747/1.000 | 0.0959 | 0 | 10.3961 | 0 | 0 | 0 |
| 2026-01-06 17:00 | 2069 | -113.9/353.9/7139.5 | 146 | 0 | 0.310/0.866/1.000 | 0.1167 | 0 | 10.2035 | 0 | 0 | 0 |

### Sesión 2026-01-06 — inicio 2026-01-06 10:16:50
- **Mediciones:** 6049  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/1/8  
- **Archivo detalle:** [`sesion-2026-01-06-cd870df4.json`](./sesion-2026-01-06-cd870df4.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-01-06 09:00 | 510 | -176.4/828.8/4231.2 | 111 | 0 | 0.280/0.812/1.000 | 0.1109 | 0 | 10.2536 | 0 | 0 | 0 |
| 2026-01-06 10:00 | 1090 | -5212.4/102.0/4150.1 | 1090 | 0 | 0.500/0.885/1.000 | 0.0544 | 0 | 10.1430 | 0 | 0 | 0 |
| 2026-01-06 11:00 | 4449 | -3589.6/-172.0/15.7 | 230 | 0 | 0.350/0.827/1.000 | 0.0983 | 0 | 10.1961 | 0 | 0 | 0 |

---

## 2026-02

**8 sesiones anómalas**

### Sesión 2026-02-26 — inicio 2026-02-26 12:48:20
- **Mediciones:** 10.689  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/6/11  
- **Archivo detalle:** [`sesion-2026-02-26-0e888ca7.json`](./sesion-2026-02-26-0e888ca7.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-02-26 11:00 | 6370 | -33.3/0.3/27.1 | 0 | 0 | 0.200/0.843/1.000 | 0.0908 | 0 | 1018.7910 | 0 | 0 | 0 |
| 2026-02-26 12:00 | 4319 | -29.4/-0.2/18.4 | 0 | 0 | 0.160/0.846/1.000 | 0.0776 | 3 | 1016.1514 | 0 | 0 | 0 |

### Sesión 2026-02-21 — inicio 2026-02-20 23:53:10
- **Mediciones:** 3450  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 1/2/0  
- **Archivo detalle:** [`sesion-2026-02-21-4d4b7eeb.json`](./sesion-2026-02-21-4d4b7eeb.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-02-20 22:00 | 3450 | -30.4/-1.0/20.6 | 0 | 0 | 0.130/0.796/1.000 | 0.0863 | 6 | 1016.7502 | 0 | 0 | 0 |

### Sesión 2026-02-20 — inicio 2026-02-20 14:41:03
- **Mediciones:** 32.559  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/10/21  
- **Archivo detalle:** [`sesion-2026-02-20-92aa13b2.json`](./sesion-2026-02-20-92aa13b2.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-02-20 13:00 | 10710 | -32.0/-0.2/27.5 | 0 | 0 | 0.220/0.830/1.000 | 0.1053 | 0 | 1019.5212 | 0 | 0 | 0 |
| 2026-02-20 14:00 | 21849 | -30.2/2.1/30.5 | 0 | 0 | 0.240/0.809/1.000 | 0.0767 | 0 | 1014.6563 | 0 | 0 | 0 |

### Sesión 2026-02-13 — inicio 2026-02-12 23:55:03
- **Mediciones:** 2320  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/0/0  
- **Archivo detalle:** [`sesion-2026-02-13-e4477f1f.json`](./sesion-2026-02-13-e4477f1f.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-02-12 22:00 | 2320 | -28.7/-3.3/16.0 | 0 | 0 | 0.230/0.825/1.000 | 0.1316 | 0 | 10.1787 | 0 | 0 | 0 |

### Sesión 2026-02-12 — inicio 2026-02-12 22:55:03
- **Mediciones:** 2320  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/0/0  
- **Archivo detalle:** [`sesion-2026-02-12-47e4116e.json`](./sesion-2026-02-12-47e4116e.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-02-12 21:00 | 2320 | -28.7/-3.3/16.0 | 0 | 0 | 0.230/0.825/1.000 | 0.1316 | 0 | 10.1787 | 0 | 0 | 0 |

### Sesión 2026-02-11 — inicio 2026-02-11 17:39:54
- **Mediciones:** 36.129  
- **Flags:** `roll_extremo, roll_max_critico`  
- **Eventos G/M/L:** 0/1/11  
- **Archivo detalle:** [`sesion-2026-02-11-6c9f38be.json`](./sesion-2026-02-11-6c9f38be.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-02-11 17:00 | 31430 | -32.4/-1.0/27.2 | 0 | 0 | 0.340/0.879/1.000 | 0.0268 | 0 | 1008.7713 | 0 | 0 | 0 |
| 2026-02-11 18:00 | 4699 | -119089.3/-2908.4/791.9 | 116 | 116 | 0.300/0.845/1.000 | 0.0941 | 0 | 1015.5096 | 0 | 0 | 0 |

### Sesión 2026-02-11 — inicio 2026-02-11 14:01:50
- **Mediciones:** 1219  
- **Flags:** `stddev_SI_alto, roll_extremo, roll_max_critico`  
- **Eventos G/M/L:** 0/1/6  
- **Archivo detalle:** [`sesion-2026-02-11-ad514a0d.json`](./sesion-2026-02-11-ad514a0d.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-02-11 13:00 | 1219 | -606.9/21897.2/110782.3 | 258 | 252 | 0.290/0.817/1.000 | 0.1409 | 0 | 1023.1178 | 0 | 0 | 0 |

### Sesión 2026-02-08 — inicio 2026-02-08 20:03:21
- **Mediciones:** 9090  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 2/1/6  
- **Archivo detalle:** [`sesion-2026-02-08-18a931a1.json`](./sesion-2026-02-08-18a931a1.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-02-08 19:00 | 9090 | -33.6/-3.5/17.3 | 0 | 0 | 0.010/0.845/1.000 | 0.1043 | 22 | 1012.6163 | 0 | 0 | 0 |

---

## 2026-03

**1 sesiones anómalas**

### Sesión 2026-03-07 — inicio 2026-03-07 18:09:18
- **Mediciones:** 3790  
- **Flags:** `stddev_SI_alto`  
- **Eventos G/M/L:** 0/1/7  
- **Archivo detalle:** [`sesion-2026-03-07-902b8a3e.json`](./sesion-2026-03-07-902b8a3e.json)  

#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)

| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-03-07 17:00 | 3790 | -32.4/-2.9/24.1 | 0 | 0 | 0.300/0.819/1.000 | 0.1072 | 0 | 10.1759 | 0 | 0 | 0 |

---
