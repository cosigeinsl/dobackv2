# Generación de Reportes Word (.docx)

## Descripción

Servicio para generar reportes en formato Word (.docx) con gráficas embebidas, basado en el GENERADOR INFORMES.

## Instalación

La librería `docx` debe estar instalada:

```bash
cd backend
npm install docx@^8.5.0
```

## Uso

### Endpoint

```
POST /api/word-export/generate
```

### Headers

```http
Authorization: Bearer <jwt-token>
Content-Type: application/json
```

### Request Body

```json
{
  "title": "Informe de Estabilidad DOBACK",
  "client": "Bomberos Madrid",
  "vehicle": "BRP ALCOBENDAS",
  "author": "Sistema DobackSoft",
  "sessionId": "uuid-de-sesion",
  "vehicleIds": ["uuid-vehiculo-1", "uuid-vehiculo-2"],
  "dateRange": {
    "from": "2026-01-01T00:00:00Z",
    "to": "2026-01-31T23:59:59Z"
  }
}
```

### Parámetros

| Campo | Tipo | Requerido | Descripción |
|-------|------|-----------|-------------|
| `title` | string | ✅ | Título del reporte |
| `client` | string | ❌ | Cliente/Proyecto |
| `vehicle` | string | ❌ | Nombre del vehículo |
| `author` | string | ❌ | Autor del reporte (default: email del usuario) |
| `sessionId` | string | ❌ | ID de sesión específica |
| `vehicleIds` | string[] | ❌ | IDs de vehículos (si no hay sessionId) |
| `dateRange` | object | ❌ | Rango de fechas (si no hay sessionId) |

### Response

El endpoint devuelve el archivo Word (.docx) directamente para descarga.

### Ejemplo de Uso

```typescript
const response = await fetch('/api/word-export/generate', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    title: 'Informe de Estabilidad - Enero 2026',
    client: 'Bomberos Madrid',
    vehicle: 'BRP ALCOBENDAS',
    sessionId: 'abc123-def456-ghi789'
  })
});

const blob = await response.blob();
const url = window.URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = 'informe.docx';
a.click();
```

## Estructura del Reporte

El reporte Word incluye:

1. **Portada**
   - Título
   - Metadatos (Cliente, Vehículo, Autor, Fecha)

2. **Resumen**
   - Total de muestras
   - Índice de estabilidad mínimo
   - Índice de estabilidad medio
   - Total de eventos
   - Eventos críticos

3. **Puntos Críticos** (si existen)
   - Tabla con los 10 puntos de menor estabilidad
   - Columnas: Rank, Timestamp, Estabilidad, Tipo, Ubicación

4. **Gráficas** (si se proporcionan)
   - Gráficas embebidas como imágenes
   - Títulos y descripciones

## Implementación

### Servicio

`backend/src/services/WordExportService.ts`

### Rutas

`backend/src/routes/wordExport.ts`

### Dependencias

- `docx`: ^8.5.0 - Generación de documentos Word
- `fs/promises`: Sistema de archivos
- `path`: Manejo de rutas

## Limitaciones Actuales

1. **Gráficas**: La implementación actual no incluye gráficas embebidas. Para añadirlas:
   - Generar gráficas como imágenes (PNG/JPEG)
   - Leer archivos de imagen
   - Usar `ImageRun` de `docx` para embebarlas

2. **Formato**: El formato es básico. Se puede extender con:
   - Más estilos de formato
   - Tablas más complejas
   - Gráficas embebidas
   - Encabezados y pies de página

## Mejoras Futuras

- [ ] Añadir soporte para gráficas embebidas
- [ ] Añadir más secciones (análisis detallado, recomendaciones)
- [ ] Soporte para múltiples sesiones en un solo reporte
- [ ] Plantillas personalizables
- [ ] Exportación a otros formatos (Excel, CSV)

## Referencias

- GENERADOR INFORMES: `backend/data/externo/GENERADOR INFORMES/GENERADOR INFORMES/app.py`
- Librería docx: https://github.com/dolanmiu/docx
