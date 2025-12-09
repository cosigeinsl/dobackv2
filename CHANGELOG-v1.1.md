# Changelog - Versión 1.1

## Fecha: 2025-12-03

### 🎯 Objetivo Principal
Solución exhaustiva para captura de mapas con rutas en PDF - Resolución del problema de desplazamiento de rutas en exportaciones PDF del módulo "Sesiones y Recorridos".

---

## 🚀 Nuevas Funcionalidades

### Backend

#### Nuevos Endpoints de Mapas Estáticos
- **`POST /api/map/static-route`**: Genera imágenes estáticas de mapas con rutas usando OpenStreetMap Static API o Mapbox
  - Soporta polilíneas para rutas
  - Marcadores de inicio y fin
  - Marcadores de eventos con colores según severidad
  - Archivo: `backend/src/routes/mapRoutes.ts`

- **`POST /api/map/render-route`**: Genera imágenes de mapas usando Puppeteer (navegador headless)
  - Renderiza mapas Leaflet en navegador real
  - Captura screenshots de alta calidad
  - Archivo: `backend/src/services/puppeteerMapService.ts`

### Frontend

#### Sistema de Captura Múltiple de Mapas
- **Sistema exhaustivo de captura**: Implementación de múltiples métodos de captura de mapas
  - Archivo: `frontend/src/utils/mapCaptureMethods.ts`
  - Métodos implementados:
    1. Backend Static API (OpenStreetMap/Mapbox)
    2. Backend Puppeteer (navegador headless)
    3. dom-to-image (alternativa a html2canvas) ✅ **Método que funciona**
    4. Tile-Based Capture (captura tiles y dibuja ruta manualmente)
    5. Simplified Points (convierte Polyline a CircleMarkers)
    6. html2canvas Optimized

#### Servicio de Mapas Estáticos
- **`staticMapService.ts`**: Servicio frontend para generar mapas estáticos desde el backend
  - Archivo: `frontend/src/services/staticMapService.ts`
  - Maneja conversión de blob a data URL
  - Manejo de errores robusto

#### Componente PDFMapRenderer
- **`PDFMapRenderer.tsx`**: Componente que renderiza mapas directamente en Canvas HTML5 sin usar Leaflet
  - Archivo: `frontend/src/components/maps/PDFMapRenderer.tsx`
  - Útil como fallback cuando otros métodos fallan
  - Renderizado puro en Canvas sin dependencias de DOM

---

## 🔧 Mejoras y Correcciones

### Captura de Mapas

#### RouteMapComponent.tsx
- **Canvas Renderer para Polylines**: Cambio de renderer SVG a Canvas para evitar problemas de transformaciones CSS
  - Implementado `CanvasRendererProvider` que crea renderer dentro del contexto del mapa
  - Fallback automático a SVG si Canvas Renderer no está disponible
  - Corrección de warning de React sobre `key` prop en spread

#### useRouteExportFunction.ts
- **Sistema de orquestación**: Implementación de sistema que intenta múltiples métodos de captura
  - Validación de imágenes (evita imágenes vacías o sin variación)
  - Logging detallado de qué método funcionó
  - Fallback robusto si todos los métodos fallan

### Dependencias

#### Nuevas Dependencias
- **dom-to-image**: Librería alternativa a html2canvas para captura de DOM
  - Mejor manejo de transformaciones SVG
  - Instalado en `frontend/package.json`

---

## 🐛 Correcciones de Bugs

### Problema Principal Resuelto
- **Desplazamiento de rutas en PDF**: Problema resuelto usando dom-to-image
  - El problema era que html2canvas no capturaba correctamente Polylines SVG de Leaflet con transformaciones CSS
  - Solución: dom-to-image maneja mejor las transformaciones SVG

### Correcciones Adicionales
- **Franja gris en mapas**: Ajustes para eliminar franjas grises capturando solo el área visible del mapa
- **Dimensiones 0x0**: Corrección para usar contenedor completo del mapa cuando el pane tiene dimensiones 0
- **Validación de imágenes**: Implementada validación para evitar imágenes vacías o sin contenido

---

## 📝 Archivos Modificados

### Backend
- `backend/src/routes/index.ts` - Añadida ruta `/map`
- `backend/src/routes/mapRoutes.ts` - **NUEVO** - Endpoints de mapas estáticos
- `backend/src/services/puppeteerMapService.ts` - **NUEVO** - Servicio Puppeteer

### Frontend
- `frontend/package.json` - Añadida dependencia `dom-to-image`
- `frontend/src/hooks/useRouteExportFunction.ts` - Sistema de captura múltiple
- `frontend/src/components/maps/RouteMapComponent.tsx` - Canvas Renderer para Polylines
- `frontend/src/utils/mapCaptureMethods.ts` - **NUEVO** - Sistema de múltiples métodos
- `frontend/src/services/staticMapService.ts` - **NUEVO** - Servicio de mapas estáticos
- `frontend/src/components/maps/PDFMapRenderer.tsx` - **NUEVO** - Renderer Canvas puro

---

## 🎨 Mejoras de UX

- **Logging mejorado**: Mensajes claros indicando qué método de captura funcionó
- **Fallback automático**: Si un método falla, se intenta el siguiente automáticamente
- **Validación de calidad**: Verificación de que las imágenes capturadas tienen contenido válido

---

## 📊 Métricas

- **6 métodos diferentes** de captura implementados
- **2 endpoints backend** nuevos para generación de mapas
- **3 servicios nuevos** en frontend
- **1 componente nuevo** para renderizado alternativo

---

## 🔄 Compatibilidad

- Compatible con versiones anteriores
- Los métodos del backend son opcionales (fallback si no están disponibles)
- El sistema funciona incluso si algunos métodos fallan

---

## 📚 Documentación

- Código documentado con comentarios explicativos
- Logging detallado para debugging
- Manejo de errores robusto con mensajes informativos

---

## ⚠️ Notas Importantes

- **Método principal**: dom-to-image es el método que funciona actualmente
- **Backend opcional**: Los endpoints de backend requieren configuración adicional (Puppeteer, Mapbox token)
- **Fallback**: Si todos los métodos fallan, el PDF se genera sin mapa (con mensaje informativo)

---

## 🚀 Próximos Pasos (Versión 1.2)

- Investigar y corregir errores 500 en endpoints de backend
- Optimizar rendimiento de captura de mapas
- Mejorar calidad de imágenes capturadas
- Añadir más opciones de personalización de mapas en PDF






