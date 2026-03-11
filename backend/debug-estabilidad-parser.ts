import fs
const { logger } = require('./scripts/utils/logger'); from 'fs';
import path from 'path';
import { detectarSesionesEstabilidad, parseEstabilidadRobust } from './src/services/parsers/RobustStabilityParser';

const archivoPath = path.join(__dirname, 'data', 'datosDoback', 'CMadrid', 'doback024', 'estabilidad', 'ESTABILIDAD_DOBACK024_20251008.txt');

logger.info('📖 Leyendo archivo ESTABILIDAD...\n');

const buffer = fs.readFileSync(archivoPath);
const contenido = buffer.toString('utf-8');
const lineas = contenido.split('\n');

logger.info(`Total de líneas: ${lineas.length}`);
logger.info(`\nPrimeras 20 líneas:\n`);

for (let i = 0; i < 20 && i < lineas.length; i++) {
    const linea = lineas[i];
    logger.info(`${i + 1}: [${linea.substring(0, 100)}...]`);

    // Análisis
    if (linea.startsWith('ESTABILIDAD;')) logger.info('   → CABECERA SESIÓN');
    if (linea.startsWith('ax')) logger.info('   → CABECERA COLUMNAS');
    if (linea.match(/^\d{2}:\d{2}:\d{2}$/)) logger.info('   → MARCADOR TEMPORAL');
    if (linea.includes(';') && !linea.startsWith('ESTABILIDAD') && !linea.startsWith('ax')) {
        const partes = linea.split(';');
        logger.info(`   → DATOS (${partes.length} campos)`);
    }
}

logger.info('\n' + '='.repeat(80));
logger.info('🔍 Detectando sesiones múltiples...\n');

const sesiones = detectarSesionesEstabilidad(buffer);
logger.info(`Sesiones detectadas: ${sesiones.length}`);
sesiones.forEach(s => {
    logger.info(`  - Sesión ${s.numeroSesion}: ${s.fecha} (líneas ${s.inicio}-${s.fin})`);
});

logger.info('\n' + '='.repeat(80));
logger.info('🔧 Parseando sesión 1...\n');

// Extraer solo la sesión 1
const lineasSesion1 = lineas.slice(sesiones[0].inicio, sesiones[0].fin + 1);
const bufferSesion1 = Buffer.from(lineasSesion1.join('\n'), 'utf-8');

const resultado = parseEstabilidadRobust(bufferSesion1, new Date('2025-10-08'));

logger.info(`\n📊 RESULTADO:`);
logger.info(`  Total líneas procesadas: ${resultado.estadisticas.total}`);
logger.info(`  Válidas: ${resultado.estadisticas.validas}`);
logger.info(`  Sin timestamp: ${resultado.estadisticas.sinTimestamp}`);
logger.info(`  Valores inválidos: ${resultado.estadisticas.valoresInvalidos}`);
logger.info(`  Marcadores detectados: ${resultado.estadisticas.marcadoresDetectados}`);
logger.info(`  Porcentaje válido: ${resultado.estadisticas.porcentajeValido.toFixed(2)}%`);

if (resultado.problemas.length > 0) {
    logger.info(`\n⚠️ Primeros 10 problemas:`);
    resultado.problemas.slice(0, 10).forEach(p => {
        logger.info(`  [${p.tipo}] Línea ${p.linea}: ${p.descripcion}`);
    });
}

logger.info(`\n✅ Mediciones parseadas: ${resultado.mediciones.length}`);
if (resultado.mediciones.length > 0) {
    logger.info(`  Primera: ${resultado.mediciones[0].timestamp.toISOString()} - SI=${resultado.mediciones[0].si}`);
    logger.info(`  Última: ${resultado.mediciones[resultado.mediciones.length - 1].timestamp.toISOString()} - SI=${resultado.mediciones[resultado.mediciones.length - 1].si}`);
}

