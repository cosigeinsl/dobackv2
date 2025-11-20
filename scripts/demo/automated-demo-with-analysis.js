/**
 * 🎬 Script de Demostración Automatizada con Análisis Completo - DobackSoft
 * 
 * Este script automatiza el recorrido por todas las pantallas, analiza cada elemento,
 * extrae información y genera explicaciones detalladas sobre:
 * - Cálculo de cada KPI
 * - Significado de cada métrica
 * - Funcionamiento de reportes
 * - Visualización de rutas
 * - Resumen diario
 * 
 * Uso:
 *   node scripts/demo/automated-demo-with-analysis.js
 */

const puppeteer = require('puppeteer');
const fs = require('fs').promises;
const path = require('path');

// Configuración
const CONFIG = {
    baseUrl: 'http://localhost:5174',
    loginEmail: 'antoniohermoso92@manager.com',
    loginPassword: 'password123',
    headless: false,
    slowMo: 1500, // Más lento para mejor análisis
    screenshotsDir: path.join(__dirname, '../../temp/demo-screenshots'),
    analysisDir: path.join(__dirname, '../../temp/demo-analysis'),
    waitTimeout: 15000,
    viewport: {
        width: 1920,
        height: 1080
    }
};

// Almacenar explicaciones generadas
const EXPLANATIONS = {
    login: [],
    kpis: [],
    puntosNegros: [],
    velocidad: [],
    sesiones: [],
    summary: []
};

// Utilidades
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const log = (message, type = 'info') => {
    const timestamp = new Date().toLocaleTimeString();
    const colors = {
        info: '\x1b[36m',
        success: '\x1b[32m',
        warning: '\x1b[33m',
        error: '\x1b[31m',
        explanation: '\x1b[35m', // Magenta para explicaciones
        reset: '\x1b[0m'
    };
    console.log(`${colors[type]}[${timestamp}] ${message}${colors.reset}`);
};

const explain = (message) => {
    EXPLANATIONS.kpis.push(message);
    log(`💡 ${message}`, 'explanation');
};

/**
 * Crear directorios necesarios
 */
async function setupDirectories() {
    try {
        await fs.mkdir(CONFIG.screenshotsDir, { recursive: true });
        await fs.mkdir(CONFIG.analysisDir, { recursive: true });
        log('✅ Directorios creados', 'success');
    } catch (error) {
        log(`Error creando directorios: ${error.message}`, 'error');
    }
}

/**
 * Extraer texto de un elemento
 */
async function getElementText(page, selector) {
    try {
        const element = await page.$(selector);
        if (!element) return null;
        const text = await page.evaluate(el => el.textContent?.trim() || '', element);
        return text;
    } catch (error) {
        return null;
    }
}

/**
 * Extraer todos los textos de elementos que coincidan
 */
async function getAllElementsText(page, selector) {
    try {
        const texts = await page.evaluate((sel) => {
            const elements = Array.from(document.querySelectorAll(sel));
            return elements.map(el => el.textContent?.trim() || '').filter(t => t);
        }, selector);
        return texts;
    } catch (error) {
        return [];
    }
}

/**
 * Analizar y explicar KPI
 */
async function analyzeAndExplainKPI(page, title, value, unit, description, calculationDetails) {
    const explanation = {
        title,
        value,
        unit,
        description,
        calculation: calculationDetails,
        timestamp: new Date().toISOString()
    };

    EXPLANATIONS.kpis.push(explanation);
    
    log(`\n📊 KPI Analizado: ${title}`, 'info');
    log(`   Valor: ${value} ${unit || ''}`, 'info');
    log(`   Descripción: ${description}`, 'explanation');
    log(`   Cálculo: ${calculationDetails}`, 'explanation');
    
    return explanation;
}

/**
 * Analizar todas las tarjetas KPI en la pantalla
 */
async function analyzeKPICards(page) {
    log('\n🔍 Analizando KPIs en pantalla...', 'info');
    
    const kpis = [];
    
    // Buscar todas las tarjetas KPI
    const kpiCards = await page.evaluate(() => {
        const cards = [];
        
        // Buscar por diferentes patrones de tarjetas KPI
        const selectors = [
            '[class*="KPICard"]',
            '[class*="kpi-card"]',
            '[class*="stat-card"]',
            'div[class*="rounded-lg"][class*="border"]'
        ];
        
        for (const selector of selectors) {
            const elements = Array.from(document.querySelectorAll(selector));
            elements.forEach((el, idx) => {
                const titleEl = el.querySelector('h3, [class*="title"], [class*="label"]');
                const valueEl = el.querySelector('[class*="value"], [class*="number"], strong, b');
                
                if (titleEl || valueEl) {
                    cards.push({
                        index: idx,
                        title: titleEl?.textContent?.trim() || 'Sin título',
                        value: valueEl?.textContent?.trim() || 'Sin valor',
                        html: el.innerHTML.substring(0, 200) // Primeros 200 caracteres
                    });
                }
            });
        }
        
        return cards;
    });

    log(`Encontradas ${kpiCards.length} tarjetas KPI`, 'info');

    // Analizar cada tarjeta
    for (const card of kpiCards) {
        const kpiInfo = await analyzeKPIByTitle(card.title, card.value);
        if (kpiInfo) {
            kpis.push(kpiInfo);
            await analyzeAndExplainKPI(
                page,
                card.title,
                card.value,
                kpiInfo.unit,
                kpiInfo.description,
                kpiInfo.calculation
            );
        }
    }

    return kpis;
}

/**
 * Analizar KPI por su título (conocimiento del sistema)
 */
function analyzeKPIByTitle(title, value) {
    const titleLower = title.toLowerCase();
    
    // MÉTRICAS GENERALES
    if (titleLower.includes('horas de conducción') || titleLower.includes('horas conducción')) {
        return {
            unit: 'horas',
            description: 'Tiempo total que los vehículos han estado en movimiento durante el período seleccionado. Incluye tiempo en emergencias y servicios regulares.',
            calculation: `Se calcula sumando todos los intervalos GPS donde la velocidad > 1 km/h y la distancia entre puntos es válida (usando fórmula Haversine). Solo se cuenta tiempo en movimiento real, no cuando el vehículo está parado.`
        };
    }
    
    if (titleLower.includes('kilómetros') || titleLower.includes('kilometros') || titleLower.includes('km')) {
        return {
            unit: 'km',
            description: 'Distancia total recorrida por la flota calculada a partir de coordenadas GPS con filtrado de anomalías.',
            calculation: `Se suma la distancia Haversine entre puntos GPS consecutivos. Se filtran saltos imposibles (>160 km/h o >10 km entre puntos consecutivos). Solo se consideran puntos GPS válidos (dentro de Madrid, con ≥4 satélites, coordenadas válidas).`
        };
    }
    
    if (titleLower.includes('velocidad promedio') || titleLower.includes('velocidad media')) {
        return {
            unit: 'km/h',
            description: 'Velocidad media de la flota calculada sobre el tiempo en movimiento.',
            calculation: `Se calcula como: km_total / horas_de_conducción. Solo se calcula si las horas de conducción > 0.1 horas para evitar divisiones por cero o valores irreales. Valor esperado: 40-70 km/h según tipo de servicio.`
        };
    }
    
    if (titleLower.includes('rotativo') || titleLower.includes('rotativo activo')) {
        return {
            unit: '%',
            description: 'Porcentaje de tiempo que el rotativo estuvo encendido. Indica la proporción de tiempo en emergencias reales vs servicios regulares.',
            calculation: `Se calcula como: (tiempo_rotativo_encendido / tiempo_fuera_parque) * 100. Considera solo el tiempo fuera del parque (claves 2, 3, 5). Cada muestra de rotativo representa 15 segundos.`
        };
    }
    
    if (titleLower.includes('índice de estabilidad') || titleLower.includes('indice de estabilidad') || titleLower.includes('estabilidad')) {
        return {
            unit: '%',
            description: 'Calificación del nivel de estabilidad de la conducción. Indica qué tan bien se están manejando los vehículos.',
            calculation: `Se calcula como el promedio del SI (Stability Index) de todas las mediciones. SI < 0.20 = GRAVE, 0.20-0.35 = MODERADA, 0.35-0.50 = LEVE. Calificación: ≥0.90 = EXCELENTE (⭐⭐⭐), ≥0.88 = BUENA (⭐⭐), ≥0.85 = ACEPTABLE (⭐), <0.85 = DEFICIENTE (⚠️).`
        };
    }
    
    // CLAVES OPERACIONALES
    if (titleLower.includes('clave 0') || titleLower.includes('taller')) {
        return {
            unit: 'horas',
            description: 'Tiempo total que los vehículos estuvieron en mantenimiento. Vehículos no disponibles para servicio.',
            calculation: `Se suma la duración de todos los segmentos operacionales con clave = 0. Los segmentos se calculan basándose en la ubicación GPS (dentro del parque de bomberos) y el estado del vehículo (parado >5 minutos = en taller).`
        };
    }
    
    if (titleLower.includes('clave 1') || titleLower.includes('parque')) {
        return {
            unit: 'horas',
            description: 'Tiempo que los vehículos permanecieron dentro del parque de bomberos. Indica disponibilidad para respuesta inmediata.',
            calculation: `Se suma la duración de todos los segmentos operacionales con clave = 1. Un vehículo está en parque si está dentro de la geocerca del parque y tiene el rotativo apagado.`
        };
    }
    
    if (titleLower.includes('clave 2') || titleLower.includes('emergencia')) {
        return {
            unit: 'horas',
            description: 'Emergencias con rotativo encendido. Situaciones prioritarias que requieren respuesta inmediata con señalización activa.',
            calculation: `Se suma la duración de todos los segmentos operacionales con clave = 2. Un vehículo está en emergencia si está fuera del parque, tiene el rotativo encendido, y velocidad > 1 km/h.`
        };
    }
    
    if (titleLower.includes('clave 3') || titleLower.includes('siniestro')) {
        return {
            unit: 'horas',
            description: 'Intervención con vehículo parado en emergencia. El vehículo llegó al lugar de la emergencia y está actuando.',
            calculation: `Se suma la duración de todos los segmentos operacionales con clave = 3. Un vehículo está en siniestro si está fuera del parque, tiene el rotativo encendido, y está parado >1 minuto (o >5 minutos = Clave 3).`
        };
    }
    
    if (titleLower.includes('clave 5') || (titleLower.includes('fuera parque') && titleLower.includes('sin rotativo'))) {
        return {
            unit: 'horas',
            description: 'Vehículo fuera del parque con rotativo apagado. Incluye servicios, traslados y patrullas sin señalización de emergencia.',
            calculation: `Se suma la duración de todos los segmentos operacionales con clave = 5. Un vehículo está en Clave 5 si está fuera del parque, tiene el rotativo apagado, y está en movimiento.`
        };
    }
    
    if (titleLower.includes('fuera parque') || titleLower.includes('servicio externo')) {
        return {
            unit: 'horas',
            description: 'Tiempo total en servicio externo fuera del parque. Incluye emergencias, servicios y otros desplazamientos oficiales.',
            calculation: `Se calcula como la suma de los tiempos en Claves 2, 3 y 5. Representa todo el tiempo que los vehículos estuvieron fuera del parque.`
        };
    }
    
    // INCIDENCIAS
    if (titleLower.includes('total incidencias') || titleLower.includes('total eventos')) {
        return {
            unit: 'eventos',
            description: 'Total de eventos de inestabilidad detectados. Incluye aceleraciones bruscas, frenazos y giros cerrados que afectan la estabilidad.',
            calculation: `Se cuenta el total de eventos en la tabla stability_events donde SI < 0.50. Solo se consideran eventos que realmente afectan la estabilidad del vehículo.`
        };
    }
    
    if (titleLower.includes('graves') && (titleLower.includes('incidencias') || titleLower.includes('eventos'))) {
        return {
            unit: 'eventos',
            description: 'Eventos con índice de estabilidad 0-20%. Requieren atención inmediata: revisar condiciones del vehículo y formación del conductor.',
            calculation: `Se cuentan los eventos donde SI < 0.20. Estos son los eventos más críticos que indican riesgo alto de accidente o problema grave de conducción.`
        };
    }
    
    if (titleLower.includes('moderadas') || titleLower.includes('moderados')) {
        return {
            unit: 'eventos',
            description: 'Eventos con índice 20-35%. Situaciones de riesgo medio que deben monitorearse para evitar escalada a gravedad.',
            calculation: `Se cuentan los eventos donde 0.20 ≤ SI < 0.35. Indican riesgo medio que requiere atención pero no es crítico.`
        };
    }
    
    if (titleLower.includes('leves') || titleLower.includes('leve')) {
        return {
            unit: 'eventos',
            description: 'Eventos con índice 35-50%. Situaciones menores que forman parte de la conducción normal en emergencias.',
            calculation: `Se cuentan los eventos donde 0.35 ≤ SI < 0.50. Son eventos menores que pueden considerarse normales en contexto de emergencias.`
        };
    }
    
    return null;
}

/**
 * Analizar tabla de eventos por tipo
 */
async function analyzeEventsTable(page) {
    log('\n🔍 Analizando tabla de eventos por tipo...', 'info');
    
    const eventsTable = await page.evaluate(() => {
        const table = document.querySelector('table');
        if (!table) return null;
        
        const rows = Array.from(table.querySelectorAll('tbody tr'));
        const events = [];
        
        rows.forEach(row => {
            const cells = Array.from(row.querySelectorAll('td'));
            if (cells.length >= 2) {
                events.push({
                    type: cells[0]?.textContent?.trim() || '',
                    quantity: cells[1]?.textContent?.trim() || '0',
                    frequency: cells[2]?.textContent?.trim() || ''
                });
            }
        });
        
        return events;
    });
    
    if (eventsTable && eventsTable.length > 0) {
        log(`Encontrados ${eventsTable.length} tipos de eventos`, 'info');
        
        eventsTable.forEach(event => {
            const explanation = `**Evento: ${event.type}**
- Cantidad: ${event.quantity} eventos
- Frecuencia: ${event.frequency}
- Descripción: Este tipo de evento se detecta cuando el sistema identifica un patrón específico de inestabilidad (frenazos bruscos, aceleraciones fuertes, giros cerrados, etc.).`;
            
            EXPLANATIONS.kpis.push(explanation);
            log(`   📋 ${event.type}: ${event.quantity} eventos (${event.frequency})`, 'info');
        });
    }
}

/**
 * Analizar filtros globales
 */
async function analyzeGlobalFilters(page) {
    log('\n🔍 Analizando filtros globales...', 'info');
    
    const filters = await page.evaluate(() => {
        const filtersInfo = {};
        
        // Buscar selector de vehículos
        const vehicleSelect = document.querySelector('[class*="vehicle"], select');
        if (vehicleSelect) {
            const selected = Array.from(vehicleSelect.selectedOptions || []);
            filtersInfo.vehicles = selected.map(opt => opt.textContent?.trim()).filter(Boolean);
        }
        
        // Buscar selectores de fecha
        const dateInputs = document.querySelectorAll('input[type="date"], input[placeholder*="fecha" i]');
        dateInputs.forEach((input, idx) => {
            if (idx === 0) filtersInfo.startDate = input.value || '';
            if (idx === 1) filtersInfo.endDate = input.value || '';
        });
        
        // Buscar botones de presets
        const presetButtons = Array.from(document.querySelectorAll('button')).filter(btn => 
            btn.textContent?.includes('HOY') || 
            btn.textContent?.includes('SEMANA') || 
            btn.textContent?.includes('MES') ||
            btn.textContent?.includes('TODO')
        );
        filtersInfo.presets = presetButtons.map(btn => btn.textContent?.trim());
        
        return filtersInfo;
    });
    
    const explanation = `**Filtros Globales Aplicados:**
- Vehículos: ${filters.vehicles?.length || 0} seleccionado(s)
- Rango de fechas: ${filters.startDate || 'No seleccionado'} a ${filters.endDate || 'No seleccionado'}
- Presets disponibles: ${filters.presets?.join(', ') || 'Ninguno'}

**Explicación:** Los filtros globales afectan a todas las pantallas del sistema. Permiten filtrar datos por vehículo(s) específico(s) y rango de fechas. Los presets son combinaciones guardadas de filtros para acceso rápido.`;
    
    EXPLANATIONS.kpis.push(explanation);
    log('Filtros analizados', 'success');
}

/**
 * Analizar mapa de puntos negros
 */
async function analyzeBlackSpotsMap(page) {
    log('\n🔍 Analizando mapa de puntos negros...', 'info');
    
    const mapData = await page.evaluate(() => {
        const stats = {};
        
        // Buscar estadísticas
        const statCards = Array.from(document.querySelectorAll('[class*="stat"], [class*="card"]'));
        statCards.forEach(card => {
            const title = card.querySelector('[class*="title"], h3, h4')?.textContent?.trim();
            const value = card.querySelector('[class*="value"], strong, [class*="number"]')?.textContent?.trim();
            if (title && value) {
                stats[title] = value;
            }
        });
        
        // Buscar ranking
        const rankingItems = Array.from(document.querySelectorAll('[class*="rank"], [class*="zone"]'));
        const ranking = rankingItems.slice(0, 5).map(item => {
            const text = item.textContent?.trim();
            return text ? text.substring(0, 100) : '';
        });
        
        return { stats, ranking: ranking.filter(r => r) };
    });
    
    const explanation = `**Mapa de Puntos Negros:**

**Estadísticas:**
${Object.entries(mapData.stats).map(([key, val]) => `- ${key}: ${val}`).join('\n')}

**Ranking de Zonas Críticas:**
${mapData.ranking.map((zone, idx) => `${idx + 1}. ${zone}`).join('\n') || 'No hay ranking disponible'}

**Explicación del Mapa:**
- **Puntos ROJOS:** Zonas con eventos graves de inestabilidad (SI < 0.20). Muy peligrosas, requieren atención inmediata.
- **Puntos NARANJAS:** Zonas con eventos moderados (0.20 ≤ SI < 0.35). Riesgo medio que debe monitorearse.
- **Puntos AMARILLOS:** Zonas con eventos leves (0.35 ≤ SI < 0.50). Riesgo bajo, parte de la conducción normal.

**Cálculo de Clusters:**
Los puntos se agrupan por proximidad geográfica (clustering) usando un radio configurable (por defecto 20-30 metros). Solo se muestran clusters con frecuencia mínima (por defecto 2 eventos). Esto permite identificar zonas con patrones recurrentes de problemas.`;
    
    EXPLANATIONS.puntosNegros.push(explanation);
    log('Mapa de puntos negros analizado', 'success');
}

/**
 * Analizar mapa de velocidad
 */
async function analyzeSpeedMap(page) {
    log('\n🔍 Analizando mapa de velocidad...', 'info');
    
    const speedData = await page.evaluate(() => {
        const stats = {};
        
        // Buscar estadísticas de velocidad
        const statCards = Array.from(document.querySelectorAll('[class*="stat"], [class*="card"]'));
        statCards.forEach(card => {
            const title = card.querySelector('[class*="title"], h3, h4')?.textContent?.trim();
            const value = card.querySelector('[class*="value"], strong, [class*="number"]')?.textContent?.trim();
            if (title && value) {
                stats[title] = value;
            }
        });
        
        // Buscar información DGT
        const dgtInfo = Array.from(document.querySelectorAll('div')).find(div => 
            div.textContent?.includes('DGT') || div.textContent?.includes('Límites')
        )?.textContent?.trim() || '';
        
        return { stats, dgtInfo: dgtInfo.substring(0, 500) };
    });
    
    const explanation = `**Análisis de Velocidad:**

**Estadísticas:**
${Object.entries(speedData.stats).map(([key, val]) => `- ${key}: ${val}`).join('\n')}

**Clasificación según Normativa DGT:**

**Límites de Velocidad:**
- **Vía Urbana:** 50 km/h (vehículos de emergencia normal), 80 km/h (con rotativo encendido durante emergencia), 20 km/h (dentro del parque - límite fijo)
- **Vía Interurbana:** 90 km/h (sin rotativo), 120 km/h (con rotativo en emergencia)
- **Autopista:** 120 km/h (sin rotativo), 140 km/h (con rotativo en emergencia)

**Clasificación de Excesos:**
- **GRAVE:** Exceso >20 km/h sobre el límite permitido. Requiere revisión inmediata y puede indicar necesidad de formación adicional.
- **MODERADO:** Exceso entre 10-20 km/h. Situaciones de riesgo medio que deben monitorearse para evitar recurrencia.
- **LEVE:** Exceso entre 1-10 km/h. Variaciones menores que pueden considerarse normales en contexto de emergencias.

**Cálculo del Exceso:**
El sistema compara la velocidad registrada por GPS con el límite de velocidad correspondiente según:
1. Tipo de vía (urbana, interurbana, autopista) - determinado por geocodificación inversa o base de datos TomTom
2. Estado del rotativo (ON/OFF)
3. Ubicación (dentro/fuera del parque)

Exceso = Velocidad_Real - Límite_Permitido`;
    
    EXPLANATIONS.velocidad.push(explanation);
    log('Mapa de velocidad analizado', 'success');
}

/**
 * Analizar resumen diario
 */
async function analyzeDailySummary(page) {
    log('\n🔍 Analizando resumen diario...', 'info');
    
    const summaryData = await page.evaluate(() => {
        const summary = {};
        
        // Buscar información del día seleccionado
        const dateElement = Array.from(document.querySelectorAll('*')).find(el => 
            el.textContent?.includes('Resumen diario') || el.textContent?.includes('Día:')
        );
        if (dateElement) {
            summary.selectedDate = dateElement.textContent?.trim() || '';
        }
        
        // Buscar estadísticas del día
        const statElements = Array.from(document.querySelectorAll('[class*="stat"], [class*="metric"]'));
        statElements.forEach(el => {
            const text = el.textContent?.trim();
            if (text.includes('GPS') || text.includes('Eventos') || text.includes('Distancia') || 
                text.includes('Duración') || text.includes('Sesiones')) {
                summary[text.split(':')[0]?.trim()] = text.split(':')[1]?.trim() || '';
            }
        });
        
        // Buscar información de sesiones
        const sessionInfo = Array.from(document.querySelectorAll('*')).find(el => 
            el.textContent?.includes('sesiones') || el.textContent?.includes('Sesiones incluidas')
        )?.textContent?.trim() || '';
        
        return { ...summary, sessionInfo };
    });
    
    const explanation = `**Resumen Diario:**

**Fecha seleccionada:** ${summaryData.selectedDate || 'No seleccionada'}

**Estadísticas del Día:**
${Object.entries(summaryData).filter(([k]) => k !== 'selectedDate' && k !== 'sessionInfo').map(([key, val]) => `- ${key}: ${val}`).join('\n')}

${summaryData.sessionInfo ? `**Sesiones:** ${summaryData.sessionInfo}` : ''}

**Explicación del Resumen Diario:**

**¿Qué es?**
El resumen diario agrupa todas las sesiones de un vehículo en un día específico y muestra un análisis consolidado de toda la jornada de trabajo.

**¿Cómo se calcula?**
1. **Distancia Total:** Se suman todos los kilómetros recorridos en todas las sesiones del día, calculados usando fórmula Haversine entre puntos GPS consecutivos.
2. **Duración Total:** Se suman todas las horas de conducción de todas las sesiones del día.
3. **Eventos Totales:** Se cuentan todos los eventos de inestabilidad de todas las sesiones del día.
4. **Velocidad Promedio:** Se calcula como distancia_total / (duración_total / 3600), considerando solo el tiempo en movimiento.
5. **Velocidad Máxima:** El valor máximo de velocidad registrado en cualquiera de las sesiones del día.
6. **Sesiones Incluidas:** Número de sesiones que se agruparon para formar este resumen diario.

**Visualización en el Mapa:**
El mapa muestra:
- Una **línea azul** que representa toda la ruta del día, combinando todas las sesiones
- **Marcadores verdes** al inicio de cada sesión (salidas)
- **Marcadores rojos** al final de cada sesión (llegadas)
- **Puntos de colores** que representan eventos de inestabilidad:
  - 🔴 Rojos: Eventos graves
  - 🟠 Naranjas: Eventos moderados
  - 🟡 Amarillos: Eventos leves

**Informe Diario:**
En la parte inferior se muestra un desglose detallado de cada trayecto del día:
- Hora de salida y llegada
- Distancia recorrida
- Duración
- Notas sobre lo que pasó en cada trayecto (si están disponibles)

**Usos Prácticos:**
- Ver el recorrido completo de un vehículo en un día
- Identificar zonas problemáticas visitadas
- Analizar eficiencia de rutas
- Generar reportes diarios para documentación
- Comparar días diferentes para ver patrones`;
    
    EXPLANATIONS.sesiones.push(explanation);
    log('Resumen diario analizado', 'success');
}

/**
 * Analizar ranking de sesiones
 */
async function analyzeSessionsRanking(page) {
    log('\n🔍 Analizando ranking de sesiones...', 'info');
    
    const rankingData = await page.evaluate(() => {
        const ranking = [];
        
        const rankingItems = Array.from(document.querySelectorAll('[class*="rank"], [class*="session"]'));
        rankingItems.slice(0, 5).forEach((item, idx) => {
            const text = item.textContent?.trim();
            const values = {};
            
            // Extraer información común
            if (text.includes('Eventos')) {
                const match = text.match(/Eventos[:\s]*(\d+)/i);
                if (match) values.events = match[1];
            }
            if (text.includes('km') || text.includes('Distancia')) {
                const match = text.match(/(\d+\.?\d*)\s*km/i);
                if (match) values.distance = match[1];
            }
            if (text.includes('Duración') || text.includes(':')) {
                const match = text.match(/(\d+:\d+)/);
                if (match) values.duration = match[1];
            }
            if (text.includes('km/h') || text.includes('Velocidad')) {
                const match = text.match(/(\d+\.?\d*)\s*km\/h/i);
                if (match) values.speed = match[1];
            }
            
            ranking.push({
                rank: idx + 1,
                text: text.substring(0, 150),
                values
            });
        });
        
        return ranking;
    });
    
    if (rankingData.length > 0) {
        const explanation = `**Ranking de Días Completos:**

El ranking ordena los días de trabajo según diferentes criterios (eventos, distancia, duración, velocidad).

**Top 5 Días:**
${rankingData.map(item => `
**#${item.rank}:**
${item.text}
${Object.entries(item.values).map(([key, val]) => `- ${key}: ${val}`).join('\n')}
`).join('\n---\n')}

**Explicación del Ranking:**

**Criterios de Ordenación:**
1. **Por Eventos:** Ordena los días con más eventos de inestabilidad primero. Útil para identificar días problemáticos.
2. **Por Distancia:** Ordena los días con más kilómetros recorridos primero. Útil para ver actividad del vehículo.
3. **Por Duración:** Ordena los días con más horas de conducción primero. Útil para ver carga de trabajo.
4. **Por Velocidad:** Ordena los días con mayor velocidad promedio primero. Útil para analizar eficiencia.

**Interpretación:**
- Un día con **muchos eventos** puede indicar problemas en rutas específicas o condiciones de conducción difíciles.
- Un día con **mucha distancia** muestra alta actividad del vehículo.
- Un día con **mucha duración** indica jornadas largas de trabajo.
- Un día con **alta velocidad promedio** puede indicar eficiencia en rutas o excesos de velocidad.`;
        
        EXPLANATIONS.sesiones.push(explanation);
        log(`Ranking analizado: ${rankingData.length} días`, 'success');
    }
}

/**
 * Guardar explicaciones en archivo
 */
async function saveExplanations() {
    try {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `analisis-completo-${timestamp}.md`;
        const filepath = path.join(CONFIG.analysisDir, filename);
        
        const content = `# 📊 Análisis Completo de DobackSoft - ${new Date().toLocaleString('es-ES')}

Este documento contiene un análisis detallado de todas las pantallas del sistema, incluyendo explicaciones de cada KPI, cómo se calcula, y qué significa cada elemento.

---

## 1. LOGIN

${EXPLANATIONS.login.join('\n\n')}

---

## 2. KPIs EJECUTIVOS

${EXPLANATIONS.kpis.map(e => {
    if (typeof e === 'object') {
        return `### ${e.title}

**Valor:** ${e.value} ${e.unit || ''}

**Descripción:** ${e.description}

**Cálculo:** ${e.calculation}

**Fecha de análisis:** ${new Date(e.timestamp).toLocaleString('es-ES')}
`;
    }
    return `\n${e}\n`;
}).join('\n---\n\n')}

---

## 3. PUNTOS NEGROS

${EXPLANATIONS.puntosNegros.join('\n\n---\n\n')}

---

## 4. VELOCIDAD

${EXPLANATIONS.velocidad.join('\n\n---\n\n')}

---

## 5. SESIONES Y RECORRIDOS

${EXPLANATIONS.sesiones.join('\n\n---\n\n')}

---

## RESUMEN GENERAL

${EXPLANATIONS.summary.join('\n\n')}

---

**Análisis generado automáticamente por:** Script de Demostración con Análisis
**Fecha:** ${new Date().toLocaleString('es-ES')}
`;
        
        await fs.writeFile(filepath, content, 'utf-8');
        log(`\n✅ Análisis guardado en: ${filepath}`, 'success');
        return filepath;
    } catch (error) {
        log(`Error guardando explicaciones: ${error.message}`, 'error');
        return null;
    }
}

// ============================================================================
// PASO 2: KPIs EJECUTIVOS (MEJORADO CON ANÁLISIS)
// ============================================================================

async function step2_KPIsEjecutivos(page) {
    log('\n📋 PASO 2: KPIs EJECUTIVOS (CON ANÁLISIS DETALLADO)', 'info');
    log('=' .repeat(60), 'info');

    try {
        // Esperar dashboard - intentar múltiples selectores
        log('Esperando a que cargue el dashboard...', 'info');
        try {
            await page.waitForSelector('[class*="dashboard"]', { timeout: 5000 });
        } catch (e) {
            // Intentar otros selectores comunes
            try {
                await page.waitForSelector('[class*="KPI"], [class*="kpi"]', { timeout: 5000 });
            } catch (e2) {
                // Esperar a que la URL cambie o aparezca contenido
                await page.waitForFunction(
                    () => document.body.textContent.includes('Horas') || 
                          document.body.textContent.includes('Kilómetros') ||
                          document.body.textContent.includes('Conducción'),
                    { timeout: 10000 }
                );
            }
        }
        await delay(3000);
        await takeScreenshot(page, '02-kpis-inicial', 'Dashboard principal');

        // Analizar filtros globales
        await analyzeGlobalFilters(page);
        await delay(1000);

        // Analizar todas las tarjetas KPI
        const kpis = await analyzeKPICards(page);
        await delay(2000);

        // Analizar tabla de eventos
        await analyzeEventsTable(page);
        await delay(2000);

        // Resaltar primera columna
        await scrollToElement(page, '[class*="grid-cols-3"]');
        await highlightElement(page, '[class*="grid-cols-3"] > div:first-child', 2000);
        await takeScreenshot(page, '02-kpis-columna-1', 'Columna 1 - Métricas Generales');

        explain(`**Columna 1 - Métricas Generales:**
Esta columna muestra las métricas principales de la flota:
- **Horas de Conducción:** Tiempo total que los vehículos estuvieron en movimiento
- **Kilómetros Recorridos:** Distancia total con cálculo preciso usando Haversine
- **Velocidad Promedio:** Calculada como km_total / horas_conducción
- **% Rotativo Activo:** Proporción de tiempo en emergencias reales
- **Índice de Estabilidad:** Calificación del nivel de conducción (⭐⭐⭐ = EXCELENTE)`);

        // Resaltar segunda columna
        await highlightElement(page, '[class*="grid-cols-3"] > div:nth-child(2)', 2000);
        await takeScreenshot(page, '02-kpis-columna-2', 'Columna 2 - Claves Operacionales');

        explain(`**Columna 2 - Claves Operacionales:**
Esta columna muestra dónde están los vehículos y qué están haciendo:
- **Clave 0 (Taller):** Mantenimiento - vehículos no disponibles
- **Clave 1 (Parque):** En base, disponibles para emergencias
- **Clave 2 (Emergencia):** Con rotativo encendido, respuesta prioritaria
- **Clave 3 (Siniestro):** Parado en emergencia actuando
- **Clave 5:** Fuera de parque sin rotativo, servicios normales
- **Tiempo Fuera Parque:** Total en servicio externo`);

        // Resaltar tercera columna
        await highlightElement(page, '[class*="grid-cols-3"] > div:nth-child(3)', 2000);
        await takeScreenshot(page, '02-kpis-columna-3', 'Columna 3 - Incidencias');

        explain(`**Columna 3 - Incidencias de Estabilidad:**
Esta columna muestra los problemas de conducción detectados:
- **Total Incidencias:** Todos los eventos de inestabilidad (SI < 0.50)
- **Graves (SI < 0.20):** Requieren atención inmediata
- **Moderadas (0.20 ≤ SI < 0.35):** Requieren monitoreo
- **Leves (0.35 ≤ SI < 0.50):** Parte de la conducción normal

**Cómo se detectan:**
El sistema analiza aceleraciones, frenazos y giros bruscos usando sensores de estabilidad. Cuando el índice SI baja de 0.50, se genera un evento.`);

        // Scroll a tabla de eventos
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight / 2, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '02-kpis-tabla-eventos', 'Tabla de eventos por tipo');

        explain(`**Tabla de Eventos por Tipo:**
Esta tabla muestra un desglose detallado de todos los tipos de eventos detectados:
- Cada fila representa un tipo de evento (frenazo brusco, aceleración fuerte, giro cerrado, etc.)
- La columna "Cantidad" muestra cuántos eventos de ese tipo hubo
- La columna "Frecuencia" indica si es Alta, Media o Baja

**Interpretación:**
- Eventos con frecuencia **Alta** (>10 eventos) requieren atención inmediata
- Eventos con frecuencia **Media** (5-10 eventos) deben monitorearse
- Eventos con frecuencia **Baja** (<5 eventos) son parte de la operación normal

**Tipos de Eventos Comunes:**
- **Frenazo Brusco:** Detección de desaceleración fuerte que afecta la estabilidad
- **Aceleración Brusca:** Detección de aceleración fuerte que puede causar inestabilidad
- **Giro Cerrado:** Detección de giros cerrados a alta velocidad
- **Inclinación Lateral:** Detección de inclinación excesiva del vehículo
- **Cambio de Dirección Brusco:** Detección de cambios de dirección bruscos`);

        // Resaltar botón de exportar
        await page.evaluate(() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        await delay(2000);
        const exportButtonSelector = await page.evaluate(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            const btn = buttons.find(btn => 
                btn.textContent?.includes('EXPORTAR') || 
                btn.textContent?.includes('PDF') ||
                btn.textContent?.includes('Exportar')
            );
            if (btn && btn.id) return `#${btn.id}`;
            if (btn && btn.className) {
                // Intentar construir selector de clase
                const classes = btn.className.split(' ').filter(c => c && !c.includes('Mui'));
                if (classes.length > 0) return `.${classes[0]}`;
            }
            return null;
        });
        if (exportButtonSelector) {
            try {
                await highlightElement(page, exportButtonSelector, 2000);
                await takeScreenshot(page, '02-kpis-boton-exportar', 'Botón de exportar PDF');
            } catch (e) {
                log('No se pudo resaltar botón de exportar', 'warning');
            }
        }

        explain(`**Botón EXPORTAR REPORTE DETALLADO:**

Este botón genera un PDF completo con toda la información de la pantalla de KPIs, incluyendo:

**Contenido del PDF:**
1. **Portada:** Información del período analizado y filtros aplicados
2. **Resumen Ejecutivo:** Métricas principales del período
3. **KPIs Detallados:** Cada KPI con su valor, descripción y explicación del cálculo
4. **Claves Operacionales:** Desglose detallado de dónde estuvieron los vehículos
5. **Análisis de Incidencias:** Eventos por tipo con frecuencias
6. **Gráficas:** Visualizaciones de las métricas principales
7. **Interpretación:** Explicación de qué significan los datos y qué acciones tomar

**Usos:**
- Reportes para reuniones de dirección
- Documentación para auditorías
- Análisis histórico de la operación
- Comparación entre períodos diferentes
- Presentaciones a superiores`);

        // Agregar resumen general
        EXPLANATIONS.summary.push(`**RESUMEN GENERAL DEL SISTEMA:**

Este sistema ofrece una visión completa de la operación de la flota de vehículos de emergencia mediante:

1. **KPIs Ejecutivos:** Vista general con todas las métricas principales
2. **Puntos Negros:** Identificación de zonas problemáticas en el mapa
3. **Velocidad:** Control de excesos según normativa DGT
4. **Sesiones y Recorridos:** Visualización detallada de cada jornada de trabajo

**Integración:**
Todos los módulos trabajan juntos usando los mismos filtros globales (vehículo, fecha) y se actualizan automáticamente cuando cambian los filtros.

**Exportación:**
Todos los módulos permiten exportar reportes en PDF con información detallada para documentación y análisis posterior.`);

        log('✅ KPIs Ejecutivos analizado completamente', 'success');
        return true;
    } catch (error) {
        log(`❌ Error en KPIs Ejecutivos: ${error.message}`, 'error');
        return false;
    }
}

/**
 * Tomar screenshot (necesario importar del otro script)
 */
async function takeScreenshot(page, name, description = '') {
    try {
        // Esperar a que la página esté completamente cargada
        await page.evaluate(() => {
            return new Promise((resolve) => {
                if (document.readyState === 'complete') {
                    resolve();
                } else {
                    window.addEventListener('load', resolve);
                }
            });
        });
        await delay(1000); // Esperar un poco más para que todo se renderice
        
        // Asegurar que el viewport sea correcto antes de capturar
        await page.evaluate(() => {
            document.body.style.width = '100%';
            document.body.style.maxWidth = '100%';
            document.body.style.overflowX = 'hidden';
        });
        await delay(500);
        
        const filename = `${Date.now()}-${name}.png`;
        const filepath = path.join(CONFIG.screenshotsDir, filename);
        await page.screenshot({ 
            path: filepath, 
            fullPage: true,
            captureBeyondViewport: false // No capturar más allá del viewport para evitar cortes
        });
        log(`📸 Screenshot: ${name}${description ? ` - ${description}` : ''}`, 'info');
        return filepath;
    } catch (error) {
        log(`Error tomando screenshot: ${error.message}`, 'error');
    }
}

/**
 * Hacer scroll suave hacia un elemento
 */
async function scrollToElement(page, selector, offset = -100) {
    try {
        await page.evaluate((sel, off) => {
            const element = document.querySelector(sel);
            if (element) {
                const elementPosition = element.getBoundingClientRect().top;
                const offsetPosition = elementPosition + window.pageYOffset + off;
                window.scrollTo({
                    top: offsetPosition,
                    behavior: 'smooth'
                });
            }
        }, selector, offset);
        await delay(500);
    } catch (error) {
        log(`Error haciendo scroll: ${error.message}`, 'warning');
    }
}

/**
 * Resaltar elemento (simular señalamiento)
 */
async function highlightElement(page, selector, duration = 2000) {
    try {
        await page.evaluate((sel, dur) => {
            const element = document.querySelector(sel);
            if (element) {
                const originalStyle = element.style.cssText;
                element.style.cssText = `
                    ${originalStyle}
                    position: relative;
                    z-index: 9999;
                    outline: 5px solid #ff0000 !important;
                    outline-offset: 5px !important;
                    box-shadow: 0 0 20px rgba(255, 0, 0, 0.8) !important;
                    transition: all 0.3s ease !important;
                `;
                setTimeout(() => {
                    element.style.cssText = originalStyle;
                }, dur);
            }
        }, selector, duration);
        await delay(duration);
    } catch (error) {
        log(`Error resaltando elemento: ${error.message}`, 'warning');
    }
}

/**
 * Buscar y hacer clic en botón por texto
 */
async function clickButtonByText(page, text, highlight = true) {
    try {
        const clicked = await page.evaluate((textToFind) => {
            const elementos = Array.from(document.querySelectorAll('button, a, div[role="button"], span[role="button"]'));
            for (const el of elementos) {
                const elText = el.textContent?.trim() || '';
                if (elText.includes(textToFind) && el.offsetParent !== null) {
                    el.click();
                    return true;
                }
            }
            return false;
        }, text);
        
        if (clicked) {
            await delay(500);
            log(`🖱️  Click en botón con texto: "${text}"`, 'info');
            return true;
        } else {
            log(`⚠️  No se encontró botón con texto: "${text}"`, 'warning');
            return false;
        }
    } catch (error) {
        log(`Error haciendo clic en botón por texto: ${error.message}`, 'error');
        return false;
    }
}

/**
 * Hacer clic en elemento
 */
async function clickElement(page, selector, highlight = true) {
    try {
        if (highlight) {
            await scrollToElement(page, selector);
            await highlightElement(page, selector, 1500);
        }
        await page.click(selector);
        await delay(500);
        log(`🖱️  Click en: ${selector}`, 'info');
    } catch (error) {
        log(`Error haciendo clic: ${error.message}`, 'error');
    }
}

/**
 * Escribir texto en campo
 */
async function typeText(page, selector, text, delayBetweenKeys = 50) {
    try {
        await page.focus(selector);
        await delay(300);
        await page.keyboard.type(text, { delay: delayBetweenKeys });
        await delay(300);
        log(`⌨️  Escribiendo: ${text}`, 'info');
    } catch (error) {
        log(`Error escribiendo texto: ${error.message}`, 'error');
    }
}

// ============================================================================
// PASO 1: LOGIN (MEJORADO)
// ============================================================================

async function step1_Login(page) {
    log('\n📋 PASO 1: LOGIN (CON ANÁLISIS)', 'info');
    log('=' .repeat(60), 'info');

    try {
        await page.goto(CONFIG.baseUrl, { waitUntil: 'networkidle0' });
        await delay(2000);
        await takeScreenshot(page, '01-login-inicial', 'Pantalla de login completa');

        EXPLANATIONS.login.push(`**Pantalla de Login:**

**¿Qué ve el usuario?**
La pantalla de inicio de sesión se divide en dos partes:

**Lado izquierdo - Información del Sistema:**
- Logo y nombre del sistema (Doback Soft V2)
- Descripción breve de lo que ofrece el sistema
- Lista de características principales del producto
- Lista de beneficios de usar el sistema

**Lado derecho - Formulario de Acceso:**
- Campo para escribir el email del usuario
- Campo para escribir la contraseña (con opción de verla u ocultarla con el icono del ojo)
- Casilla para "Recordar sesión" (guarda el email para próximas veces)
- Botón grande azul "Iniciar Sesión"

**Funcionalidad:**
El sistema valida las credenciales cuando el usuario hace clic en "Iniciar Sesión". Si son correctas, redirige automáticamente a la pantalla principal (KPIs Ejecutivos). Si son incorrectas, muestra un mensaje de error en rojo.

**Seguridad:**
- Las credenciales se envían de forma segura
- El sistema usa cookies httpOnly para mantener la sesión
- La contraseña se muestra oculta por defecto`);

        // Resaltar panel izquierdo
        await scrollToElement(page, 'body');
        await highlightElement(page, '[class*="Grid"]:first-child', 2000);
        await takeScreenshot(page, '01-login-panel-izquierdo', 'Panel informativo');

        // Resaltar formulario
        await takeScreenshot(page, '01-login-formulario', 'Formulario de acceso');

        // Método simple y robusto: buscar inputs directamente por tipo
        log('Buscando y llenando campos de login...', 'info');
        
        // Buscar campo de email
        const emailInput = await page.$('input[type="email"], input[type="text"][name*="email" i], input[name="email"]');
        if (emailInput) {
            await emailInput.click({ clickCount: 3 }); // Seleccionar todo si hay contenido
            await emailInput.type(CONFIG.loginEmail, { delay: 50 });
            log(`✅ Email escrito: ${CONFIG.loginEmail}`, 'success');
        } else {
            // Fallback: buscar por todos los inputs y encontrar el primero
            const inputs = await page.$$('input');
            if (inputs.length > 0) {
                await inputs[0].click({ clickCount: 3 });
                await inputs[0].type(CONFIG.loginEmail, { delay: 50 });
                log(`✅ Email escrito (primer input): ${CONFIG.loginEmail}`, 'success');
            }
        }
        await delay(1000);

        // Buscar campo de contraseña
        const passwordInput = await page.$('input[type="password"]');
        if (passwordInput) {
            await passwordInput.click({ clickCount: 3 }); // Seleccionar todo si hay contenido
            await passwordInput.type(CONFIG.loginPassword, { delay: 50 });
            log(`✅ Contraseña escrita`, 'success');
        }
        await delay(1000);

        // Resaltar botón
        await scrollToElement(page, 'button[type="submit"]');
        await highlightElement(page, 'button[type="submit"]', 2000);
        await takeScreenshot(page, '01-login-boton', 'Botón de inicio de sesión');

        // Login - Buscar y hacer clic en botón de submit
        log('Haciendo clic en botón de login...', 'info');
        const submitButton = await page.$('button[type="submit"]');
        if (submitButton) {
            await submitButton.click();
            log('✅ Botón de login clickeado', 'success');
        } else {
            // Fallback: buscar botón por texto
            await clickButtonByText(page, 'Iniciar', false);
        }
        
        // Esperar a que la navegación ocurra o aparezca un error
        await delay(3000);
        
        // Verificar si hay error de login
        const errorMessage = await page.evaluate(() => {
            const errorEl = document.querySelector('[role="alert"], .error, [class*="error"], [class*="Error"]');
            return errorEl?.textContent?.trim() || null;
        });
        
        if (errorMessage) {
            log(`⚠️  Mensaje en pantalla: ${errorMessage}`, 'warning');
        }
        
        await takeScreenshot(page, '01-login-completado', 'Login completado');

        log('✅ Login completado', 'success');
        return true;
    } catch (error) {
        log(`❌ Error en login: ${error.message}`, 'error');
        return false;
    }
}

// ============================================================================
// PASO 3: PUNTOS NEGROS (MEJORADO CON ANÁLISIS)
// ============================================================================

async function step3_PuntosNegros(page) {
    log('\n📋 PASO 3: PUNTOS NEGROS (CON ANÁLISIS DETALLADO)', 'info');
    log('=' .repeat(60), 'info');

    try {
        // Buscar y hacer clic en pestaña
        log('Buscando pestaña de Puntos Negros...', 'info');
        const clicked = await clickButtonByText(page, 'Puntos Negros', false);
        if (clicked) {
            await delay(3000);
            await takeScreenshot(page, '03-puntos-negros-inicial', 'Pantalla de Puntos Negros');
        } else {
            // Fallback: intentar por índice de tab
            await page.evaluate(() => {
                const tabs = Array.from(document.querySelectorAll('[class*="tab"], button'));
                if (tabs.length >= 2) tabs[1].click();
            });
            await delay(3000);
            await takeScreenshot(page, '03-puntos-negros-inicial', 'Pantalla de Puntos Negros');
        }

        // Analizar filtros
        await analyzeBlackSpotsMap(page);
        await delay(1000);

        // Resaltar filtros
        await scrollToElement(page, '[class*="filter"]');
        await highlightElement(page, '[class*="filter"]', 2000);
        await takeScreenshot(page, '03-puntos-negros-filtros', 'Filtros de Puntos Negros');

        explain(`**Filtros de Puntos Negros:**

**Gravedad:** Permite filtrar por severidad de eventos:
- **Todos:** Muestra todos los eventos sin filtrar
- **Graves:** Solo eventos con SI < 0.20 (muy peligrosos)
- **Moderadas:** Solo eventos con 0.20 ≤ SI < 0.35 (riesgo medio)
- **Leves:** Solo eventos con 0.35 ≤ SI < 0.50 (riesgo bajo)

**Rotativo:** Filtra por estado del rotativo cuando ocurrió el evento:
- **Todos:** Eventos con y sin rotativo
- **ON:** Solo eventos durante emergencias (con rotativo encendido)
- **OFF:** Solo eventos en servicios normales (sin rotativo)

**Frecuencia Mínima:** Slider que define cuántos eventos mínimo debe tener un cluster para mostrarse. Por defecto: 2 eventos.

**Radio Cluster:** Slider que define qué tan cerca deben estar los puntos para agruparse. Por defecto: 30 metros.

**Modo:**
- **Clusters:** Agrupa eventos cercanos en grupos (más fácil de visualizar)
- **Individuales:** Muestra cada evento como punto individual (más detalle)`);

        // Resaltar estadísticas
        await scrollToElement(page, '[class*="Grid"]');
        await delay(1000);
        await takeScreenshot(page, '03-puntos-negros-estadisticas', 'Tarjetas de estadísticas');

        // Interactuar con mapa
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight / 2, behavior: 'smooth' });
        });
        await delay(2000);
        
        try {
            const mapContainer = await page.$('.leaflet-container');
            if (mapContainer) {
                await page.evaluate(() => {
                    const map = window.L?.maps?.[Object.keys(window.L.maps || {})[0]];
                    if (map) map.setZoom(13);
                });
                await delay(2000);
                await takeScreenshot(page, '03-puntos-negros-mapa', 'Mapa de puntos negros');
            }
        } catch (error) {
            log('Mapa no interactuable', 'warning');
        }

        // Resaltar ranking
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '03-puntos-negros-ranking', 'Ranking de zonas críticas');

        explain(`**Ranking de Zonas Críticas:**

El ranking muestra las zonas con más eventos de inestabilidad, ordenadas por frecuencia. Cada entrada muestra:

- **Número de ranking:** 1, 2, 3, etc. (el 1 es el más problemático)
- **Ubicación:** Nombre de la calle o coordenadas
- **Total de eventos:** Cuántos eventos ocurrieron en esa zona
- **Desglose por severidad:** Cuántos graves, moderados y leves

**Interpretación:**
- Un ranking #1 con muchos eventos graves indica una zona muy peligrosa que requiere medidas inmediatas
- Zonas con eventos recurrentes (mismo lugar múltiples veces) pueden indicar:
  - Problemas de infraestructura vial (baches, curvas peligrosas)
  - Condiciones de tráfico difíciles
  - Necesidad de formación específica para esa zona

**Interacción:**
Al hacer clic en cualquier entrada del ranking, el mapa se acerca automáticamente a esa zona para visualizarla mejor.`);

        log('✅ Puntos Negros analizado completamente', 'success');
        return true;
    } catch (error) {
        log(`❌ Error en Puntos Negros: ${error.message}`, 'error');
        return false;
    }
}

// ============================================================================
// PASO 4: VELOCIDAD (MEJORADO CON ANÁLISIS)
// ============================================================================

async function step4_Velocidad(page) {
    log('\n📋 PASO 4: VELOCIDAD (CON ANÁLISIS DETALLADO)', 'info');
    log('=' .repeat(60), 'info');

    try {
        // Buscar y hacer clic en pestaña
        log('Buscando pestaña de Velocidad...', 'info');
        const clicked = await clickButtonByText(page, 'Velocidad', false);
        if (clicked) {
            await delay(3000);
            await takeScreenshot(page, '04-velocidad-inicial', 'Pantalla de Velocidad');
        } else {
            // Fallback: intentar por índice de tab
            await page.evaluate(() => {
                const tabs = Array.from(document.querySelectorAll('[class*="tab"], button'));
                if (tabs.length >= 3) tabs[2].click();
            });
            await delay(3000);
            await takeScreenshot(page, '04-velocidad-inicial', 'Pantalla de Velocidad');
        }

        // Analizar mapa de velocidad
        await analyzeSpeedMap(page);
        await delay(1000);

        // Resaltar filtros
        await scrollToElement(page, '[class*="filter"]');
        await highlightElement(page, '[class*="filter"]', 2000);
        await takeScreenshot(page, '04-velocidad-filtros', 'Filtros de velocidad');

        explain(`**Filtros de Análisis de Velocidad:**

**Rotativo:** Filtra excesos según estado del rotativo:
- **Todos:** Todos los excesos sin filtrar
- **ON:** Solo excesos durante emergencias (con rotativo)
- **OFF:** Solo excesos en servicios normales (sin rotativo)

**Clasificación:** Filtra por gravedad del exceso:
- **Todos:** Sin filtrar
- **Graves:** Solo excesos >20 km/h
- **Moderados:** Solo excesos 10-20 km/h
- **Leves:** Solo excesos 1-10 km/h

**Tipo de Vía:** Filtra según tipo de carretera donde ocurrió el exceso:
- **Todas:** Sin filtrar
- **Autopista/Autovía:** Excesos en autopistas
- **Carretera convencional:** Excesos en carreteras normales
- **Vía urbana:** Excesos en ciudad
- etc.

**Explicación de los Límites:**
Los límites de velocidad son diferentes según:
1. **Tipo de vía:** Urbana, interurbana, autopista
2. **Estado del rotativo:** ON (emergencia) permite límites más altos
3. **Ubicación:** Dentro del parque siempre es 20 km/h`);

        // Resaltar estadísticas
        await scrollToElement(page, '[class*="Grid"]');
        await delay(1000);
        await takeScreenshot(page, '04-velocidad-estadisticas', 'Estadísticas de velocidad');

        explain(`**Estadísticas de Velocidad:**

**Total:** Cantidad total de excesos de velocidad detectados en el período seleccionado.

**Graves (>20 km/h):** Excesos muy importantes que requieren revisión inmediata. Indican problemas serios de cumplimiento de límites o necesidad de formación adicional.

**Moderados (10-20 km/h):** Excesos medios que deben monitorearse para evitar recurrencia.

**Leves (1-10 km/h):** Excesos menores que pueden considerarse normales en contexto de emergencias.

**Con Rotativo:** Cuántos excesos ocurrieron durante emergencias. Durante emergencias los límites son más permisivos según normativa DGT.

**Exceso Promedio:** Promedio de cuántos km/h por encima del límite se fue en todos los excesos. Un promedio alto indica problemas sistemáticos de velocidad.`);

        // Interactuar con mapa
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight / 2, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '04-velocidad-mapa', 'Mapa de excesos de velocidad');

        explain(`**Mapa de Excesos de Velocidad:**

El mapa muestra todos los lugares donde se detectaron excesos de velocidad:

- **Puntos ROJOS:** Excesos graves (>20 km/h sobre el límite). Muy peligrosos, requieren acción inmediata.
- **Puntos NARANJAS:** Excesos moderados (10-20 km/h). Requieren monitoreo.
- **Puntos AMARILLOS:** Excesos leves (1-10 km/h). Variaciones aceptables.

**Información en cada punto:**
Al hacer clic en un punto, aparece una ventana con:
- Vehículo que cometió el exceso
- Velocidad real registrada
- Límite permitido en ese lugar
- Cuánto excedió el límite (en km/h)
- Si el rotativo estaba encendido o no
- Tipo de vía (autopista, urbana, etc.)
- Fecha y hora exacta del exceso

**Utilidad:**
- Identificar tramos problemáticos donde hay muchos excesos
- Ver si los excesos ocurren principalmente en emergencias (con rotativo) o servicios normales
- Analizar patrones geográficos de excesos de velocidad`);

        // Resaltar ranking
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '04-velocidad-ranking', 'Ranking de tramos con excesos');

        explain(`**Ranking de Tramos con Excesos:**

Muestra los tramos de carretera con más excesos de velocidad, ordenados por frecuencia. Cada entrada muestra:

- **Número de ranking**
- **Ubicación:** Nombre de la calle o tramo
- **Total de violaciones:** Cuántos excesos hubo en ese tramo
- **Exceso promedio:** Promedio de cuántos km/h por encima del límite
- **Desglose por severidad:** Cuántos graves, moderados y leves

**Interpretación:**
- Un tramo con ranking alto y muchos excesos graves indica una zona peligrosa
- Puede indicar que el límite de velocidad es demasiado bajo para las condiciones de la vía
- O que los conductores no respetan los límites en esa zona específica
- Requiere análisis detallado para determinar si se necesitan medidas correctivas`);

        log('✅ Velocidad analizado completamente', 'success');
        return true;
    } catch (error) {
        log(`❌ Error en Velocidad: ${error.message}`, 'error');
        return false;
    }
}

// ============================================================================
// PASO 5: SESIONES Y RECORRIDOS (MEJORADO CON ANÁLISIS)
// ============================================================================

async function step5_SesionesRecorridos(page) {
    log('\n📋 PASO 5: SESIONES Y RECORRIDOS (CON ANÁLISIS DETALLADO)', 'info');
    log('=' .repeat(60), 'info');

    try {
        // Buscar y hacer clic en pestaña
        log('Buscando pestaña de Sesiones & Recorridos...', 'info');
        let clicked = await clickButtonByText(page, 'Sesiones', false);
        if (!clicked) {
            clicked = await clickButtonByText(page, 'Recorridos', false);
        }
        if (clicked) {
            await delay(3000);
            await takeScreenshot(page, '05-sesiones-inicial', 'Pantalla de Sesiones y Recorridos');
        } else {
            // Fallback: intentar por índice de tab
            await page.evaluate(() => {
                const tabs = Array.from(document.querySelectorAll('[class*="tab"], button'));
                if (tabs.length >= 4) tabs[3].click();
            });
            await delay(3000);
            await takeScreenshot(page, '05-sesiones-inicial', 'Pantalla de Sesiones y Recorridos');
        }

        // Analizar resumen diario
        await analyzeDailySummary(page);
        await delay(1000);

        // Analizar ranking
        await analyzeSessionsRanking(page);
        await delay(1000);

        // Resaltar filtros
        await scrollToElement(page, '[class*="filter"]');
        await highlightElement(page, '[class*="filter"]', 2000);
        await takeScreenshot(page, '05-sesiones-filtros', 'Filtros de sesiones');

        explain(`**Filtros de Sesiones y Recorridos:**

Para ver el resumen diario, el usuario debe:
1. **Seleccionar un vehículo** en el desplegable de vehículos
2. **Seleccionar una fecha** usando el calendario de fecha inicio

El sistema carga automáticamente el recorrido completo de ese día en el mapa.

**Modo Día Completo:**
Esta pantalla siempre muestra el resumen completo del día, agrupando todas las sesiones de ese día en un solo recorrido.`);

        // Resaltar ranking
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight / 2, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '05-sesiones-ranking', 'Ranking de días completos');

        // Intentar seleccionar un día
        log('Intentando seleccionar un día del ranking...', 'info');
        try {
            await page.evaluate(() => {
                const rankingItems = Array.from(document.querySelectorAll('[class*="rank"], [class*="session"]'));
                if (rankingItems.length > 0) {
                    rankingItems[0].click();
                }
            });
            await delay(3000);
            await takeScreenshot(page, '05-sesiones-mapa-cargado', 'Mapa del recorrido cargado');
        } catch (error) {
            log('No se pudo seleccionar un día', 'warning');
        }

        // Interactuar con mapa
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight / 3, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '05-sesiones-mapa', 'Mapa del recorrido del día');

        explain(`**Visualización del Recorrido en el Mapa:**

El mapa muestra el recorrido completo del día seleccionado:

**Línea Azul:**
Representa toda la ruta que siguió el vehículo ese día, combinando todas las sesiones del día. La línea conecta todos los puntos GPS válidos del vehículo en orden cronológico.

**Marcadores:**
- **Marcador VERDE:** Indica el inicio del recorrido (primera salida del día)
- **Marcador ROJO:** Indica el final del recorrido (última llegada del día)

**Puntos de Eventos:**
- **Puntos ROJOS:** Eventos graves de inestabilidad (SI < 0.20)
- **Puntos NARANJAS:** Eventos moderados (0.20 ≤ SI < 0.35)
- **Puntos AMARILLOS:** Eventos leves (0.35 ≤ SI < 0.50)

**Interacción:**
- Se puede hacer zoom con la rueda del ratón o botones +/-
- Se puede arrastrar el mapa para explorar diferentes zonas
- Al hacer clic en un punto de evento, aparece información detallada
- Al hacer clic en la línea de ruta, muestra información del trayecto

**Información de cada punto:**
Al hacer clic en un evento, se muestra:
- Tipo de evento (frenazo brusco, aceleración, giro, etc.)
- Severidad (grave, moderada, leve)
- Hora exacta en que ocurrió
- Ubicación exacta (dirección o coordenadas)
- Velocidad en ese momento
- Datos del vehículo`);

        // Resaltar informe diario
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '05-sesiones-informe', 'Informe diario');

        explain(`**Informe Diario:**

En la parte inferior del mapa se muestra un desglose detallado de todos los trayectos del día:

**Cada trayecto muestra:**
- **Número de trayecto:** 1, 2, 3, etc.
- **Vehículo:** Nombre del vehículo
- **Hora de salida:** Hora en que empezó el trayecto
- **Hora de llegada:** Hora en que terminó el trayecto
- **Duración:** Cuánto tiempo duró el trayecto
- **Distancia:** Cuántos kilómetros recorrió

**Información adicional:**
- **Segmentos del trayecto:** Si está disponible, muestra los diferentes segmentos:
  - Salida del parque
  - Llegada a emergencia
  - Traslado a otra emergencia
  - Regreso al parque
  - Paradas
- **Direcciones:** Desde dónde y hacia dónde fue el trayecto (si está disponible)
- **Notas:** Información adicional sobre lo que pasó en el trayecto

**Estadísticas del Día:**
Al final del informe hay estadísticas consolidadas:
- Puntos GPS válidos encontrados
- Cantidad de eventos detectados
- Día y fecha
- Sesiones incluidas en el día
- Distancia total recorrida
- Duración acumulada
- Velocidad promedio y máxima del día

**Interpretación:**
- Un día con muchos trayectos indica alta actividad del vehículo
- Trayectos largos pueden indicar emergencias lejanas o servicios extensos
- Muchos eventos en el mismo trayecto pueden indicar problemas en esa ruta específica
- Distancias y tiempos largos pueden indicar jornadas intensas de trabajo`);

        // Resaltar botones de exportar
        await page.evaluate(() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '05-sesiones-botones-exportar', 'Botones de exportar');

        explain(`**Botones de Exportar:**

**EXPORTAR RECORRIDO:**
Genera un PDF detallado del recorrido del día seleccionado que incluye:
- Portada con información del vehículo y fecha
- Mapa completo del recorrido con todos los puntos GPS
- Marcadores de eventos de inestabilidad
- Tabla de eventos con detalles (tipo, severidad, hora, ubicación)
- Estadísticas del día (distancia, duración, velocidad, eventos)
- Análisis de incidencias por tipo
- Gráficas de velocidad a lo largo del recorrido
- Informe diario completo con todos los trayectos

**REPORTES MES:**
Genera automáticamente PDFs para todos los días del mes seleccionado (o rango de fechas). Útil para:
- Generar reportes mensuales de un solo clic
- Documentación completa de la operación del vehículo
- Auditorías y análisis histórico
- Comparación de días diferentes

El sistema muestra progreso mientras genera los reportes, indicando qué día está procesando.`);

        log('✅ Sesiones y Recorridos analizado completamente', 'success');
        return true;
    } catch (error) {
        log(`❌ Error en Sesiones y Recorridos: ${error.message}`, 'error');
        return false;
    }
}

// ============================================================================
// FUNCIÓN PRINCIPAL MEJORADA
// ============================================================================

async function runAutomatedDemoWithAnalysis() {
    log('🚀 Iniciando demostración automatizada CON ANÁLISIS COMPLETO', 'info');
    log('=' .repeat(60), 'info');

    let browser = null;
    let page = null;

    try {
        // Configurar directorios
        await setupDirectories();

        // Iniciar navegador
        log('Iniciando navegador...', 'info');
        browser = await puppeteer.launch({
            headless: CONFIG.headless,
            slowMo: CONFIG.slowMo,
            args: [
                '--start-maximized',
                '--disable-blink-features=AutomationControlled'
            ]
        });

        page = await browser.newPage();
        
        // Configurar viewport estándar (no muy grande para evitar cortes)
        await page.setViewport({
            width: 1280,
            height: 720,
            deviceScaleFactor: 1
        });
        
        // Asegurar que el body tenga ancho completo
        await page.evaluateOnNewDocument(() => {
            Object.defineProperty(window, 'innerWidth', {
                get: () => 1280
            });
            Object.defineProperty(window, 'innerHeight', {
                get: () => 720
            });
        });
        
        page.setDefaultTimeout(CONFIG.waitTimeout);
        page.setDefaultNavigationTimeout(CONFIG.waitTimeout * 2);

        // Ejecutar pasos
        const steps = [
            { name: 'Login', fn: step1_Login },
            { name: 'KPIs Ejecutivos', fn: step2_KPIsEjecutivos },
            { name: 'Puntos Negros', fn: step3_PuntosNegros },
            { name: 'Velocidad', fn: step4_Velocidad },
            { name: 'Sesiones y Recorridos', fn: step5_SesionesRecorridos }
        ];

        let successCount = 0;
        for (const step of steps) {
            log(`\n▶️  Ejecutando paso: ${step.name}`, 'info');
            const success = await step.fn(page);
            if (success) {
                successCount++;
                await delay(2000);
            }
        }

        // Guardar análisis completo
        log('\n💾 Guardando análisis completo...', 'info');
        const analysisFile = await saveExplanations();
        
        // Screenshot final
        await delay(2000);
        await takeScreenshot(page, '99-final', 'Demostración completada');

        // Resumen
        log('\n' + '=' .repeat(60), 'info');
        log(`✅ Demostración completada: ${successCount}/${steps.length} pasos exitosos`, 'success');
        log(`📸 Screenshots guardados en: ${CONFIG.screenshotsDir}`, 'info');
        if (analysisFile) {
            log(`📊 Análisis completo guardado en: ${analysisFile}`, 'success');
        }
        log('=' .repeat(60), 'info');

        // Mantener abierto
        log('Manteniendo navegador abierto por 5 segundos más...', 'info');
        await delay(5000);

    } catch (error) {
        log(`❌ Error fatal: ${error.message}`, 'error');
        log(error.stack, 'error');
    } finally {
        if (browser) {
            await browser.close();
            log('Navegador cerrado', 'info');
        }
    }
}

// Ejecutar
if (require.main === module) {
    runAutomatedDemoWithAnalysis().catch(console.error);
}

module.exports = { runAutomatedDemoWithAnalysis };

