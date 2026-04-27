# 🎬 Script de Demostración Automatizada

Este script automatiza el recorrido completo por todas las pantallas del sistema DobackSoft, generando capturas de pantalla y demostrando la funcionalidad.

## 📋 Requisitos Previos

1. **Node.js** instalado (versión 16 o superior)
2. **Backend y Frontend** corriendo:
   - Backend en: `http://localhost:9998`
   - Frontend en: `http://localhost:5174`
3. **Credenciales de acceso** válidas

## 🚀 Instalación

```bash
# Navegar al directorio del script
cd scripts/demo

# Instalar dependencias
npm install
```

## ▶️ Uso

### Script Básico (solo navegación)
```bash
# Modo Normal (con ventana visible)
node automated-demo.js

# Modo Headless (sin ventana)
node automated-demo.js --headless
```

### Script con Análisis Completo (recomendado)
```bash
# Modo Normal (con ventana visible y explicaciones)
node automated-demo-with-analysis.js

# Modo Headless (sin ventana)
node automated-demo-with-analysis.js --headless
```

**Diferencia:**
- `automated-demo.js`: Solo navega y toma screenshots
- `automated-demo-with-analysis.js`: Navega + analiza + explica TODO (cada KPI, cálculo, visualización, reporte, etc.)

## 📸 Screenshots

Los screenshots se guardan automáticamente en:
```
temp/demo-screenshots/
```

Cada screenshot tiene un nombre descriptivo con timestamp:
- `01-login-inicial.png`
- `02-kpis-filtros.png`
- `03-puntos-negros-mapa.png`
- etc.

## 📊 Análisis Completo (solo con `automated-demo-with-analysis.js`)

El script con análisis genera un archivo Markdown detallado en:
```
temp/demo-analysis/analisis-completo-YYYY-MM-DD-HH-MM-SS.md
```

Este archivo contiene:
- ✅ Explicación de cada KPI (qué es, cómo se calcula, qué significa)
- ✅ Explicación de cada visualización (mapas, gráficas, tablas)
- ✅ Explicación de reportes (qué contienen, cómo se generan)
- ✅ Explicación del resumen diario (cómo se calcula, qué muestra)
- ✅ Explicación de la visualización de rutas (cómo se muestra, qué significa cada elemento)
- ✅ Interpretación de datos (cómo entender lo que se ve)
- ✅ Guía de uso práctica de cada pantalla

## ⚙️ Configuración

Edita las constantes en `automated-demo.js`:

```javascript
const CONFIG = {
    baseUrl: 'http://localhost:5174',      // URL del frontend
    loginEmail: 'admin@cosigein.com',      // Email de login
    loginPassword: 'admin123',             // Contraseña
    headless: false,                       // true = sin ventana
    slowMo: 1000,                         // Ralentizar acciones (ms)
    screenshotsDir: 'temp/demo-screenshots',
    waitTimeout: 10000,
    viewport: {
        width: 1920,
        height: 1080
    }
};
```

## 📋 Pasos de la Demostración

El script ejecuta estos pasos automáticamente:

1. **Login** - Acceso al sistema
2. **KPIs Ejecutivos** - Pantalla principal con métricas
3. **Puntos Negros** - Mapa de zonas problemáticas
4. **Velocidad** - Análisis de excesos de velocidad
5. **Sesiones y Recorridos** - Visualización de recorridos diarios

Cada paso incluye:
- ✅ Navegación automática
- ✅ Resaltado de elementos importantes
- ✅ Capturas de pantalla
- ✅ Interacciones (clics, scrolls, zoom)
- ✅ Logs descriptivos

## 🎯 Características

### Script Básico (`automated-demo.js`)
- **Resaltado de elementos**: Simula el señalamiento visual con outline rojo
- **Scroll suave**: Navega automáticamente por la página
- **Capturas automáticas**: Genera screenshots en cada paso importante
- **Logs descriptivos**: Muestra qué está haciendo en cada momento
- **Manejo de errores**: Continúa aunque algún elemento no se encuentre
- **Pausas configurable**: Ralentiza las acciones para mejor visualización

### Script con Análisis Completo (`automated-demo-with-analysis.js`)
✅ **TODO LO ANTERIOR +:**
- **Análisis automático de KPIs**: Extrae y explica cada KPI visible
- **Explicaciones detalladas**: Genera explicaciones de cómo se calcula cada métrica
- **Análisis de visualizaciones**: Explica qué significan los mapas, gráficas y tablas
- **Documentación generada**: Crea un archivo Markdown con análisis completo
- **Explicaciones en tiempo real**: Muestra explicaciones en consola mientras navega
- **Análisis de reportes**: Explica qué contienen los PDFs exportables
- **Análisis de resumen diario**: Explica cómo se calcula y qué muestra
- **Análisis de rutas**: Explica cómo se visualizan los recorridos en el mapa

## 🔧 Solución de Problemas

### El script no encuentra elementos
- Verifica que el frontend esté corriendo en `http://localhost:5174`
- Aumenta el `waitTimeout` en la configuración
- Verifica que los selectores CSS sean correctos para tu versión del frontend

### Las capturas están vacías
- Verifica que el directorio `temp/demo-screenshots` exista
- Ejecuta el script con permisos de escritura

### El navegador no se abre
- Verifica que Puppeteer esté correctamente instalado: `npm install puppeteer`
- Prueba ejecutando en modo headless: `npm run demo:headless`

### Las credenciales no funcionan
- Edita `CONFIG.loginEmail` y `CONFIG.loginPassword` con credenciales válidas
- Verifica que el backend esté corriendo y respondiendo

## 📝 Personalización

Puedes personalizar el script editando:
- **Selectores CSS**: Actualiza los selectores si cambia la estructura del frontend
- **Tiempos de espera**: Ajusta `delay()` y `waitTimeout`
- **Acciones personalizadas**: Añade tus propias funciones de interacción

## 🎥 Crear Video de la Demostración

Para crear un video de la demostración:

1. Ejecuta el script en modo normal (con ventana visible)
2. Usa una herramienta de grabación de pantalla:
   - Windows: Game Bar (Win + G)
   - macOS: QuickTime Player
   - Linux: OBS Studio

3. O usa herramientas como:
   - `ffmpeg` con captura de pantalla
   - OBS Studio para grabación profesional

## 📚 Recursos

- [Documentación de Puppeteer](https://pptr.dev/)
- [Script de Demostración Manual](./../MODULOS/SCRIPT_DEMOSTRACION_PANTALLAS.md)
- [Guía de Pantallas para Usuario](./../MODULOS/GUIA_PANTALLAS_USUARIO.md)

