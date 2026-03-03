# Valhalla: Instalación y configuración para map-matching

**Objetivo:** Usar Valhalla como motor de map-matching para asignar puntos GPS a vías reales y obtener `speed_limit` y `way_id` por segmento, mejorando la precisión del sistema de detección de violaciones de velocidad.

---

## 1. Requisitos

| Recurso | Mínimo |
|---------|--------|
| Docker | 20.10+ |
| RAM | 8 GB (España ~1.3 GB PBF) |
| Valhalla container | 4 GB asignados (mem_limit en docker-compose) |
| Disco | ~4–6 GB (tiles + PBF) |
| Tiempo build | 30–60 min (España) |

---

## 2. Descarga del PBF

**Fuente recomendada:** Geofabrik

- Madrid: https://download.geofabrik.de/europe/spain/madrid-latest.osm.pbf (~73 MB, 5–10 min build)
- O extractos por fecha: https://download.geofabrik.de/europe/spain.html (ej. `spain-260226.osm.pbf`)

Guarda el archivo en una carpeta accesible, por ejemplo:
```
backend/scripts/data/spain-260226.osm.pbf
```

---

## 3. Instalación con Docker

### 3.0 Con docker-compose (recomendado)

```powershell
# Dev: solo Redis (BBDD en local)
docker compose -f docker-compose.dev.yml up -d

# Dev: Redis + Valhalla (Valhalla tarda ~30–60 min la primera vez)
docker compose -f docker-compose.dev.yml --profile valhalla up -d

# Prod: stack completo
docker compose up -d
```

- **Dev:** Backend local usa `VALHALLA_URL=http://localhost:8002`
- **Prod:** Backend en contenedor usa `VALHALLA_URL=http://valhalla:8002` (ya configurado)

La primera vez Valhalla descarga ~500 MB y tarda ~30–60 min en construir tiles. El backend usa OSM hasta que Valhalla esté listo.

### 3.1 Imagen oficial (manual)

```powershell
# Crear carpeta para datos
mkdir -p valhalla_data
cd valhalla_data

# Copiar PBF (o usar ruta absoluta)
copy ..\backend\scripts\data\spain-260226.osm.pbf .\spain-latest.osm.pbf

# Iniciar contenedor (primera vez: build tiles ~30-60 min)
docker run -dt `
  --name valhalla `
  -p 8002:8002 `
  -v ${PWD}:/custom_files `
  -e tile_urls=spain-latest.osm.pbf `
  ghcr.io/valhalla/valhalla-scripted:latest
```

**Alternativa con URL remota:**

```powershell
docker run -dt `
  --name valhalla `
  -p 8002:8002 `
  -v ${PWD}:/custom_files `
  -e tile_urls=https://download.geofabrik.de/europe/spain-latest.osm.pbf `
  ghcr.io/valhalla/valhalla-scripted:latest
```

### 3.2 Seguimiento del build

```powershell
docker logs -f valhalla
```

El build termina cuando aparece algo como:
```
[INFO] Valhalla service started
```

### 3.3 Verificación

```powershell
# Health
curl http://localhost:8002/status

# Prueba trace_attributes (Madrid)
curl -X POST http://localhost:8002/trace_attributes `
  -H "Content-Type: application/json" `
  -d '{\"shape\":[{\"lat\":40.4,\"lon\":-3.7},{\"lat\":40.41,\"lon\":-3.69}],\"costing\":\"auto\",\"shape_match\":\"map_snap\"}'
```

---

## 4. Configuración en el backend

### 4.1 Variables de entorno

Añade en `.env`:

```env
# Valhalla map-matching (opcional)
VALHALLA_URL=http://localhost:8002
ENABLE_VALHALLA_MAP_MATCHING=true
```

- Si `ENABLE_VALHALLA_MAP_MATCHING=false` o no está definido: se usa solo OSM (sin Valhalla).
- Si `ENABLE_VALHALLA_MAP_MATCHING=true` y Valhalla está disponible: se usa map-matching antes de OSM.
- `DEBUG_VALHALLA=true`: loguea request/response de trace_attributes (primeros 3 puntos) para auditoría.

### 4.2 Fallback

Si Valhalla no responde o falla, el sistema usa automáticamente `road_speed_limits` (OSM) y heurística.

---

## 5. API trace_attributes

### Request

```json
POST /trace_attributes
Content-Type: application/json

{
  "shape": [
    {"lat": 40.4168, "lon": -3.7038},
    {"lat": 40.4170, "lon": -3.7035}
  ],
  "costing": "auto",
  "shape_match": "map_snap",
  "filters": {
    "attributes": ["edge.speed_limit", "edge.way_id", "edge.length", "edge.speed"]
  }
}
```

### Response (resumen)

```json
{
  "edges": [
    {
      "speed_limit": 50,
      "way_id": 123456789,
      "length": 0.05,
      "speed": 50
    }
  ],
  "matched_points": [
    {
      "edge_index": 0,
      "distance_along_edge": 0.02
    }
  ]
}
```

- `edges[i].speed_limit`: límite en km/h (o null si no hay tag).
- `edges[i].way_id`: OSM way ID para trazabilidad.
- `matched_points[i].edge_index`: índice del edge usado para el punto i.

---

## 6. Integración en el flujo

1. **MapMatchingService** llama a `trace_attributes` con el trace GPS de la sesión (o ventana).
2. Para cada punto: `matched_points[i].edge_index` → `edges[edge_index].speed_limit`.
3. Si `speed_limit` existe: se usa (source: `valhalla`).
4. Si no: fallback a `LocalSpeedLimitService` (OSM).

---

## 7. Comandos útiles

```powershell
# Reiniciar (tras cambiar PBF)
docker restart valhalla

# Parar
docker stop valhalla

# Borrar contenedor
docker rm valhalla

# Ver logs
docker logs valhalla
```

---

## 8. Limitaciones

- **Primera ejecución:** ~30–60 min para construir tiles de España.
- **Sin Valhalla:** el sistema sigue funcionando con OSM y heurística.
- **speed_limit null:** Valhalla puede devolver null si OSM no tiene `maxspeed`; en ese caso se usa fallback OSM.
