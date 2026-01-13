/**
 * FASE 0: Script de Validación Coherencia Firmware-Backend
 * 
 * Valida en 1000 eventos aleatorios que:
 * - SI ranges correctos (negativos, ceros, >1 manejados)
 * - Ejes coherentes (roll vs atan(ax/az))
 * - Unidades correctas (no mezclar mg/m/s²/Gs)
 * - Clasificación correcta de SI=0 y SI<0
 * 
 * CRITERIO DE ÉXITO:
 * - 0 errores críticos
 * - 100% de SI=0/negativo clasificados como GRAVE
 * - >95% ejes coherentes
 */

import { prisma } from '../lib/prisma';
import { validateAndNormalizeSI } from '../utils/siValidator';
import { validateAxesCoherence } from '../utils/imuAxesMapping';
import { classifySeverityFromSI } from '../utils/severity';

interface CoherenceStats {
    total: number;
    siNegative: number;
    siZero: number;
    siOutOfRange: number;
    siWarnings: number;
    siNegativeClassifiedCorrect: number;
    siZeroClassifiedCorrect: number;
    axesIncoherent: number;
    axesWarnings: number;
    unitsErrors: number;
}

async function validateCoherence() {
    console.log('=== VALIDACIÓN COHERENCIA FIRMWARE-BACKEND ===\n');
    console.log('Fecha:', new Date().toISOString());
    console.log('Muestra: 1000 eventos aleatorios\n');
    
    // 1. Obtener muestra aleatoria de eventos
    const events = await prisma.$queryRaw<Array<any>>`
        SELECT id, session_id, timestamp, type, severity, details
        FROM stability_events
        WHERE details IS NOT NULL
        ORDER BY RANDOM()
        LIMIT 1000
    `;
    
    console.log(`Total eventos obtenidos: ${events.length}\n`);
    
    if (events.length === 0) {
        console.error('❌ No hay eventos para validar. Insertar datos primero.');
        process.exit(1);
    }
    
    // 2. Inicializar stats
    const stats: CoherenceStats = {
        total: 0,
        siNegative: 0,
        siZero: 0,
        siOutOfRange: 0,
        siWarnings: 0,
        siNegativeClassifiedCorrect: 0,
        siZeroClassifiedCorrect: 0,
        axesIncoherent: 0,
        axesWarnings: 0,
        unitsErrors: 0
    };
    
    const criticalErrors: string[] = [];
    
    // 3. Validar cada evento
    for (const event of events) {
        stats.total++;
        const details = event.details as any;
        
        // ===== VALIDACIÓN SI =====
        const siValidation = validateAndNormalizeSI(details.si);
        
        if (!siValidation.is_valid) {
            criticalErrors.push(`Evento ${event.id}: SI inválido (${details.si})`);
        }
        
        // Contar SI anómalos
        if (siValidation.warnings.some(w => w.includes('negativo'))) {
            stats.siNegative++;
            
            // Verificar clasificación correcta
            const severity = classifySeverityFromSI(siValidation.si_clamped);
            if (severity === 'GRAVE') {
                stats.siNegativeClassifiedCorrect++;
            } else {
                criticalErrors.push(
                    `Evento ${event.id}: SI negativo NO clasificado como GRAVE ` +
                    `(si_clamped=${siValidation.si_clamped}, severity=${severity})`
                );
            }
        }
        
        // ✅ CORREGIDO: Incrementar siZero
        if (details.si === 0 || siValidation.si_raw === 0) {
            stats.siZero++;
            
            // Verificar clasificación correcta
            const severity = classifySeverityFromSI(siValidation.si_clamped);
            if (severity === 'GRAVE') {
                stats.siZeroClassifiedCorrect++;
            } else {
                criticalErrors.push(
                    `Evento ${event.id}: SI=0 NO clasificado como GRAVE (severity=${severity})`
                );
            }
        }
        
        if (siValidation.warnings.length > 0) {
            stats.siWarnings++;
        }
        
        // ===== VALIDACIÓN EJES =====
        if (details.ax !== undefined && details.az !== undefined && details.roll !== undefined) {
            const axesValidation = validateAxesCoherence({
                ax: details.ax || 0,
                ay: details.ay || 0,
                az: details.az || 0,
                roll: details.roll || 0,
                pitch: details.pitch || 0
            });
            
            if (!axesValidation.isValid) {
                stats.axesIncoherent++;
                if (stats.axesIncoherent <= 10) {  // Mostrar primeros 10
                    console.warn(`Evento ${event.id}: ${axesValidation.errors.join(', ')}`);
                }
            }
            
            if (axesValidation.warnings.length > 0) {
                stats.axesWarnings++;
            }
        }
        
        // ===== VALIDACIÓN UNIDADES =====
        // Detectar umbrales mal aplicados (comparando con g cuando debería ser m/s²)
        if (details.az !== undefined) {
            const azAbs = Math.abs(details.az);
            
            // Si az está entre 1.5 y 3.0, podría ser confusión g vs m/s²
            if (azAbs > 1.5 && azAbs < 3.0) {
                // Esto está en rango sospechoso (¿es g o m/s²?)
                // En m/s² sería trivial, en g sería impacto severo
                // No es error por sí solo, pero advertir si es común
                stats.unitsErrors++;
            }
        }
    }
    
    // 4. Reporte final
    console.log('\n=== RESUMEN ===\n');
    console.log(`Total eventos validados: ${stats.total}`);
    console.log(`\nSI Validation:`);
    console.log(`  SI negativos: ${stats.siNegative} (${(stats.siNegative/stats.total*100).toFixed(2)}%)`);
    console.log(`  SI = 0: ${stats.siZero} (${(stats.siZero/stats.total*100).toFixed(2)}%)`);
    console.log(`  SI con warnings: ${stats.siWarnings}`);
    
    // ✅ CORREGIDO: Validar clasificación correcta, no ratio
    if (stats.siNegative > 0) {
        const pctCorrect = (stats.siNegativeClassifiedCorrect / stats.siNegative * 100).toFixed(1);
        console.log(`  SI negativos clasificados GRAVE: ${stats.siNegativeClassifiedCorrect}/${stats.siNegative} (${pctCorrect}%)`);
    }
    
    if (stats.siZero > 0) {
        const pctCorrect = (stats.siZeroClassifiedCorrect / stats.siZero * 100).toFixed(1);
        console.log(`  SI=0 clasificados GRAVE: ${stats.siZeroClassifiedCorrect}/${stats.siZero} (${pctCorrect}%)`);
    }
    
    console.log(`\nEjes Validation:`);
    console.log(`  Ejes incoherentes: ${stats.axesIncoherent} (${(stats.axesIncoherent/stats.total*100).toFixed(2)}%)`);
    console.log(`  Ejes con warnings: ${stats.axesWarnings} (${(stats.axesWarnings/stats.total*100).toFixed(2)}%)`);
    
    console.log(`\nUnidades:`);
    console.log(`  Valores sospechosos az (1.5-3.0): ${stats.unitsErrors}`);
    
    console.log(`\nErrores Críticos: ${criticalErrors.length}`);
    if (criticalErrors.length > 0 && criticalErrors.length <= 20) {
        console.log('\nDetalles errores críticos:');
        criticalErrors.forEach(err => console.error(`  - ${err}`));
    } else if (criticalErrors.length > 20) {
        console.log(`\nPrimeros 20 errores críticos:`);
        criticalErrors.slice(0, 20).forEach(err => console.error(`  - ${err}`));
        console.log(`... y ${criticalErrors.length - 20} más`);
    }
    
    // 5. Criterios de éxito
    console.log('\n=== CRITERIOS DE ÉXITO ===\n');
    
    let passed = true;
    
    // ✅ CORREGIDO: Validar clasificación correcta (100%), no ratio
    if (stats.siNegative > 0 && stats.siNegativeClassifiedCorrect < stats.siNegative) {
        console.error(`❌ SI negativos NO clasificados correctamente: ${stats.siNegativeClassifiedCorrect}/${stats.siNegative}`);
        passed = false;
    } else if (stats.siNegative > 0) {
        console.log(`✅ SI negativos clasificados GRAVE: 100%`);
    }
    
    if (stats.siZero > 0 && stats.siZeroClassifiedCorrect < stats.siZero) {
        console.error(`❌ SI=0 NO clasificados correctamente: ${stats.siZeroClassifiedCorrect}/${stats.siZero}`);
        passed = false;
    } else if (stats.siZero > 0) {
        console.log(`✅ SI=0 clasificados GRAVE: 100%`);
    }
    
    if (criticalErrors.length > 0) {
        console.error(`❌ ${criticalErrors.length} errores críticos encontrados`);
        passed = false;
    } else {
        console.log(`✅ 0 errores críticos`);
    }
    
    const pctCoherent = ((stats.total - stats.axesIncoherent) / stats.total * 100);
    if (pctCoherent < 95) {
        console.error(`❌ Ejes coherentes: ${pctCoherent.toFixed(1)}% (esperado >95%)`);
        passed = false;
    } else {
        console.log(`✅ Ejes coherentes: ${pctCoherent.toFixed(1)}% (>95%)`);
    }
    
    // Informativo: ratio de SI anómalos
    if (stats.siNegative + stats.siZero > 0) {
        const pctAnomalous = ((stats.siNegative + stats.siZero) / stats.total * 100);
        console.log(`\nℹ️  Ratio SI anómalos (0 o negativo): ${pctAnomalous.toFixed(2)}%`);
        if (pctAnomalous > 1) {
            console.log(`   Esto puede ser normal en conducción agresiva. Validar clasificación, no ratio.`);
        }
    }
    
    // 6. Resultado final
    console.log('\n' + '='.repeat(50));
    if (passed) {
        console.log('✅ VALIDACIÓN EXITOSA: Firmware-Backend coherentes');
        console.log('='.repeat(50) + '\n');
        process.exit(0);
    } else {
        console.log('❌ VALIDACIÓN FALLIDA: Corregir errores antes de continuar');
        console.log('='.repeat(50) + '\n');
        process.exit(1);
    }
}

// Ejecutar
validateCoherence().catch(err => {
    console.error('Error fatal en validación:', err);
    process.exit(1);
});
