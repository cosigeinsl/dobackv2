/**
 * 📊 ANÁLISIS Y MEJORAS PARA SUBCATEGORIZACIÓN DE EVENTOS
 * 
 * Identifica qué información adicional debería tener cada tipo de evento
 */

const { logger } = require('../utils/logger');

logger.info('='.repeat(80));
logger.info('📊 ANÁLISIS DE SUBCATEGORIZACIÓN DE EVENTOS');
logger.info('='.repeat(80));

interface EventoMejorado {
    tipo: string;
    camposRequeridos: string[];
    camposRecomendados: string[];
    descripcion: string;
    ejemplo: any;
}

const eventosMejorados: EventoMejorado[] = [
    {
        tipo: 'DERIVA_PELIGROSA',
        camposRequeridos: ['gx', 'angular_velocity', 'turn_direction'],
        camposRecomendados: ['lateral_accel', 'speed', 'roll', 'gy', 'gz'],
        descripcion: 'Deriva peligrosa detectada por alta velocidad angular lateral',
        ejemplo: {
            gx: 45.5, // °/s - velocidad angular lateral
            angular_velocity: 52.3, // °/s - velocidad angular total
            turn_direction: 'derecha',
            lateral_accel: 3.2, // m/s²
            speed: 65, // km/h
            roll: 8.5, // grados
            gy: 12.3, // °/s
            gz: 5.2 // °/s
        }
    },
    {
        tipo: 'RIESGO_VUELCO_FRONTAL',
        camposRequeridos: ['sif', 'si', 'turn_direction', 'longitudinal_accel'],
        camposRecomendados: ['vertical_accel', 'speed', 'ay', 'pitch'],
        descripcion: 'Riesgo de vuelco frontal detectado por SIF bajo',
        ejemplo: {
            sif: 0.15, // Índice de estabilidad frontal
            si: 0.25, // Índice de estabilidad general
            turn_direction: 'frontal',
            longitudinal_accel: -4.5, // m/s² (frenada)
            vertical_accel: 8.2, // m/s²
            speed: 80, // km/h
            ay: -4.5, // m/s²
            pitch: 5.2 // grados
        }
    },
    {
        tipo: 'VUELCO_FRONTAL_CRITICO',
        camposRequeridos: ['sif', 'si', 'longitudinal_accel', 'speed'],
        camposRecomendados: ['vertical_accel', 'pitch', 'ay', 'turn_direction'],
        descripcion: 'Vuelco frontal crítico - SIF < 0.17',
        ejemplo: {
            sif: 0.12, // < 0.17 crítico
            si: 0.20,
            longitudinal_accel: -6.0, // m/s² (frenada severa)
            speed: 90, // km/h
            vertical_accel: 7.5, // m/s²
            pitch: 8.0, // grados
            ay: -6.0, // m/s²
            turn_direction: 'frontal'
        }
    },
    {
        tipo: 'ACELERACION_SEVERA',
        camposRequeridos: ['longitudinal_accel', 'ay', 'speed', 'turn_direction'],
        camposRecomendados: ['vertical_accel', 'pitch', 'angular_velocity'],
        descripcion: 'Aceleración severa detectada (ay > 5.0 m/s²)',
        ejemplo: {
            longitudinal_accel: 6.2, // m/s²
            ay: 6.2, // m/s²
            speed: 45, // km/h
            turn_direction: 'frontal',
            vertical_accel: 10.5, // m/s²
            pitch: -3.5, // grados (inclinación hacia atrás)
            angular_velocity: 15.2 // °/s
        }
    },
    {
        tipo: 'FRENADA_SEVERA',
        camposRequeridos: ['longitudinal_accel', 'ay', 'speed', 'turn_direction'],
        camposRecomendados: ['vertical_accel', 'pitch', 'angular_velocity', 'rotativoState'],
        descripcion: 'Frenada severa detectada (ay < -5.0 m/s²)',
        ejemplo: {
            longitudinal_accel: -6.5, // m/s²
            ay: -6.5, // m/s²
            speed: 70, // km/h
            turn_direction: 'frontal',
            vertical_accel: 8.8, // m/s²
            pitch: 4.2, // grados (inclinación hacia adelante)
            angular_velocity: 18.5, // °/s
            rotativoState: 1 // Con emergencia
        }
    },
    {
        tipo: 'ZONA_INESTABLE',
        camposRequeridos: ['gz', 'angular_velocity', 'vertical_accel'],
        camposRecomendados: ['lateral_accel', 'longitudinal_accel', 'roll', 'pitch', 'turn_direction'],
        descripcion: 'Zona inestable detectada por alta variación en gz',
        ejemplo: {
            gz: 1200, // °/s - alta velocidad angular vertical
            angular_velocity: 1250, // °/s
            vertical_accel: 12.5, // m/s²
            lateral_accel: 2.5, // m/s²
            longitudinal_accel: 1.8, // m/s²
            roll: 6.5, // grados
            pitch: 3.2, // grados
            turn_direction: 'recto'
        }
    },
    {
        tipo: 'RIESGO_VUELCO',
        camposRequeridos: ['si', 'turn_direction', 'lateral_accel', 'angular_velocity'],
        camposRecomendados: ['roll', 'gx', 'gy', 'speed', 'vertical_accel'],
        descripcion: 'Riesgo de vuelco general detectado (SI < 0.30)',
        ejemplo: {
            si: 0.25, // < 0.30
            turn_direction: 'derecha',
            lateral_accel: 4.5, // m/s²
            angular_velocity: 45.2, // °/s
            roll: 12.5, // grados
            gx: 35.2, // °/s
            gy: 28.5, // °/s
            speed: 60, // km/h
            vertical_accel: 9.2 // m/s²
        }
    },
    {
        tipo: 'VUELCO_INMINENTE',
        camposRequeridos: ['si', 'roll', 'gx', 'turn_direction', 'lateral_accel'],
        camposRecomendados: ['angular_velocity', 'speed', 'vertical_accel', 'gy'],
        descripcion: 'Vuelco inminente detectado (SI < 0.10)',
        ejemplo: {
            si: 0.08, // < 0.10 crítico
            roll: 18.5, // grados - inclinación extrema
            gx: 55.2, // °/s - alta velocidad angular lateral
            turn_direction: 'izquierda',
            lateral_accel: 6.8, // m/s²
            angular_velocity: 65.5, // °/s
            speed: 75, // km/h
            vertical_accel: 8.5, // m/s²
            gy: 35.2 // °/s
        }
    }
];

logger.info('\n📊 EVENTOS Y SUS CAMPOS REQUERIDOS:');
logger.info('─'.repeat(80));

eventosMejorados.forEach((evento, idx) => {
    logger.info(`\n${idx + 1}. ${evento.tipo}`);
    logger.info(`   Descripción: ${evento.descripcion}`);
    logger.info(`   Campos requeridos: ${evento.camposRequeridos.join(', ')}`);
    logger.info(`   Campos recomendados: ${evento.camposRecomendados.join(', ')}`);
    logger.info(`   Ejemplo:`);
    logger.info(JSON.stringify(evento.ejemplo, null, 6));
});

logger.info('\n' + '='.repeat(80));
logger.info('💡 RECOMENDACIONES:');
logger.info('='.repeat(80));
logger.info(`
1. ✅ Todos los eventos deben tener:
   - turn_direction (derecha/izquierda/frontal/recto)
   - lateral_accel, longitudinal_accel, vertical_accel
   - angular_velocity
   - speed
   - rotativoState (si está disponible)

2. ✅ Eventos específicos deben tener campos adicionales:
   - DERIVA_PELIGROSA: gx, gy, gz, roll
   - RIESGO_VUELCO_FRONTAL: sif, pitch
   - ACELERACION/FRENADA: pitch, ay
   - ZONA_INESTABLE: gz, roll, pitch
   - VUELCO: roll, gx, gy

3. ✅ Mejorar detalles descriptivos:
   - Agregar "magnitud" (leve/moderada/severa) basada en valores
   - Agregar "contexto" (en curva, en recta, con emergencia)
   - Agregar "riesgo_relativo" (bajo/medio/alto/crítico)

4. ✅ Subcategorización por dirección:
   - DERIVA_PELIGROSA_DERECHA
   - DERIVA_PELIGROSA_IZQUIERDA
   - CURVA_RAPIDA_DERECHA
   - CURVA_RAPIDA_IZQUIERDA
`);
