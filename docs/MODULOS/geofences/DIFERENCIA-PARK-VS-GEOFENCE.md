# 🏢 Diferencia entre Park y Geofence

## 📋 Resumen Ejecutivo

En el sistema DobackSoft existen **dos entidades diferentes** para manejar zonas geográficas:

1. **Park (Parque)** - Para parques de bomberos (estaciones físicas)
2. **Geofence (Geocerca)** - Para cualquier tipo de zona geográfica

Ambas tienen propósitos diferentes y se usan en contextos distintos.

---

## 🏢 Park (Parque de Bomberos)

### Propósito
Representa **parques de bomberos** (estaciones físicas) donde se guardan los vehículos.

### Características
- **Más simple**: Solo tiene campos básicos
- **Identifier único**: Usa códigos como "ROZAS", "ALCOBENDAS"
- **Gestión operativa**: Asignación de vehículos y zonas

### Campos Principales
```typescript
{
  id: string
  name: string                    // "Parque Rozas"
  identifier: string              // "ROZAS" (único)
  geometry: Json                  // Polígono de la zona
  organizationId: string
  geometry_postgis: string?       // Geometría PostGIS
}
```

### Relaciones
- ✅ **Vehicles** - Vehículos asignados al parque (`parkId` en Vehicle)
- ✅ **Zones** - Zonas dentro del parque (`parkId` en Zone)
- ✅ **ParkKPI** - KPIs específicos del parque
- ✅ **Sessions** - Sesiones asociadas al parque
- ✅ **Events** - Eventos relacionados con el parque
- ✅ **GeofenceRule** - Reglas de geocerca asociadas

### Uso en el Sistema
- **Dashboard**: Muestra vehículos por parque
- **KPIs**: Métricas específicas por parque (clave 2, clave 5, eventos)
- **Gestión**: Asignación de vehículos a parques
- **Operaciones**: Control de qué vehículos están en qué parque

### Ejemplo de Datos
```json
{
  "id": "p001",
  "name": "Parque Rozas",
  "identifier": "ROZAS",
  "geometry": {
    "type": "Polygon",
    "coordinates": [[[-3.8747, 40.4929], ...]]
  }
}
```

---

## 🗺️ Geofence (Geocerca)

### Propósito
Representa **cualquier tipo de zona geográfica** para detección de eventos en tiempo real.

### Características
- **Más completo**: Tiene muchos más campos y opciones
- **Genérico**: Puede ser un parque, zona de riesgo, área industrial, etc.
- **Detección en tiempo real**: Eventos de entrada/salida automáticos

### Campos Principales
```typescript
{
  id: string
  externalId: string?             // "cosigein" (único, opcional)
  name: string                    // "Cosigein"
  description: string?            // Descripción detallada
  tag: string?                    // "parque", "zona_riesgo", etc.
  type: GeofenceType              // POLYGON, CIRCLE, RECTANGLE
  mode: GeofenceMode              // CAR, FOOT, BIKE, ALL
  enabled: boolean                 // Si está activa
  live: boolean                   // Si está en tiempo real
  geometry: Json                   // Geometría completa
  geometryCenter: Json?            // Centro de la geocerca
  geometryRadius: number?          // Radio (si es círculo)
  disallowedPrecedingTagSubstrings: Json?
  ip: Json?
  organizationId: string
}
```

### Relaciones
- ✅ **GeofenceEvent** - Eventos de entrada/salida detectados
- ✅ **GeofenceVehicleState** - Estado de vehículos dentro de geocercas

### Uso en el Sistema
- **Detección automática**: Detecta cuando un vehículo entra/sale
- **Alertas**: Genera alertas en tiempo real
- **Telemetría**: Integración con datos GPS/CAN
- **Reglas**: Puede tener reglas de geocerca asociadas

### Ejemplo de Datos
```json
{
  "id": "303ca550-6471-41b1-9874-ffde1ed53d75",
  "externalId": "cosigein",
  "name": "Cosigein",
  "description": "Cosigein",
  "tag": "parque",
  "type": "POLYGON",
  "mode": "CAR",
  "enabled": true,
  "live": true,
  "geometry": {
    "type": "Polygon",
    "coordinates": [[[-4.729269210908455, 37.9080723705323], ...]]
  },
  "geometryCenter": {
    "type": "Point",
    "coordinates": [-4.729716603339304, 37.90779894912106]
  },
  "geometryRadius": 50
}
```

---

## 🔄 Comparación Directa

| Característica | Park | Geofence |
|---------------|------|----------|
| **Propósito** | Parques de bomberos | Cualquier zona geográfica |
| **Complejidad** | Simple | Completa |
| **Identifier** | `identifier` (string único) | `externalId` (opcional) |
| **Tipo de geometría** | Solo Polygon (implícito) | POLYGON, CIRCLE, RECTANGLE |
| **Modo** | No tiene | CAR, FOOT, BIKE, ALL |
| **Estado** | Siempre activo | `enabled` y `live` |
| **Tag** | No tiene | Sí (para categorización) |
| **Descripción** | No tiene | Sí |
| **Centro/R radio** | No tiene | Sí (`geometryCenter`, `geometryRadius`) |
| **Eventos** | Indirectos (vía Events) | Directos (GeofenceEvent) |
| **KPIs** | Sí (ParkKPI) | No (pero puede usarse en KPIs) |
| **Asignación vehículos** | Directa (`parkId`) | Indirecta (vía eventos) |

---

## 🎯 Cuándo Usar Cada Una

### Usa **Park** cuando:
- ✅ Es un **parque de bomberos** (estación física)
- ✅ Necesitas **asignar vehículos directamente** al parque
- ✅ Necesitas **KPIs específicos del parque**
- ✅ Es parte de la **gestión operativa** (qué vehículos están dónde)
- ✅ Tienes **zonas dentro del parque** (relación Park → Zone)

### Usa **Geofence** cuando:
- ✅ Es **cualquier tipo de zona** (parque, zona de riesgo, área industrial, etc.)
- ✅ Necesitas **detección automática** de entrada/salida
- ✅ Necesitas **alertas en tiempo real**
- ✅ Necesitas **más control** (tipo, modo, estado, tags)
- ✅ Es para **monitoreo y telemetría** en tiempo real

---

## 🔗 Relación entre Park y Geofence

### Pueden Coexistir
Un mismo lugar físico puede tener:
- Un **Park** para gestión operativa (asignación de vehículos)
- Una **Geofence** para detección en tiempo real (eventos automáticos)

### Ejemplo Real
**Parque Rozas**:
- **Park**: `id="p001"`, `identifier="ROZAS"` - Para gestión de vehículos
- **Geofence**: `externalId="68db4b4aeff6af4d34e55b39"`, `tag="parque"` - Para detección automática

Ambos representan el mismo lugar, pero con propósitos diferentes.

---

## 👥 Usuarios y Parks

### Relación con Usuarios
Los usuarios **SÍ están enlazados a Parks** de dos formas:

#### 1. Relación Directa (en backend schema)
En el schema de backend (`backend/prisma/schema.prisma`), el modelo User tiene:
```typescript
managedParks: String[]  // Array de IDs de parques que gestiona el usuario
```

Esto permite que un usuario gestione múltiples parques específicos.

#### 2. Relación Indirecta (vía Organization)
- Los usuarios tienen `organizationId` (pertenecen a una organización)
- Los parques tienen `organizationId` (pertenecen a una organización)
- Un usuario puede ver/gestionar todos los parques de su organización

#### 3. Relación a través de Sesiones
- Las sesiones tienen `userId` y `parkId`
- Un usuario está vinculado a parques a través de las sesiones que ha creado

### Relaciones Completas
```
User → Organization → Park → Vehicle
User → managedParks[] → Park
User → Session → Park
```

Un usuario puede:
- Ver/gestionar parques de su organización
- Tener parques específicos asignados (`managedParks`)
- Estar vinculado a parques a través de sesiones

---

## 📊 En el Dashboard

### Parks
- Se muestran en el **Panel de Control** como KPIs
- Muestran: vehículos en parque, vehículos fuera, entradas/salidas del día
- Se usan para **gestión operativa**

### Geofences
- Se muestran en el módulo **Geofences**
- Muestran: eventos de entrada/salida, alertas, estado de vehículos
- Se usan para **monitoreo en tiempo real**

---

## ✅ Recomendaciones

1. **Para parques de bomberos**: Usa **Park** para gestión operativa
2. **Para detección automática**: Crea también una **Geofence** con el mismo polígono
3. **Sincronización**: Mantén sincronizados los polígonos de Park y Geofence si representan el mismo lugar
4. **Tags**: Usa `tag="parque"` en Geofences que representan parques para facilitar filtrado

---

## 🔍 Verificación en Base de Datos

### Parks Actuales
```sql
SELECT id, name, identifier, organizationId 
FROM "Park";
```

### Geofences Actuales
```sql
SELECT id, externalId, name, tag, type, enabled, live, organizationId 
FROM "Geofence";
```

---

**Última actualización**: 2025-12-02

