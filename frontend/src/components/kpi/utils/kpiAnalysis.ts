/**
 * Utilidades para análisis de KPIs
 * Extraídas de NewExecutiveKPIDashboard.tsx para modularidad
 */
import { getVehicleDisplayName } from '../../../utils/displayNames';

/**
 * Genera comentario automático para análisis de KPIs del Panel de Control
 */
export function generateKPIAnalysisComment(
    drivingHours: number,
    totalKm: number,
    avgSpeed: number,
    rotativoPercentage: number,
    totalIncidents: number,
    criticalIncidents: number
): string {
    const sections: string[] = [];

    sections.push(
        `**Análisis del Panel de Control**: La flota ha registrado **${(drivingHours / 3600).toFixed(1)} horas** de conducción ` +
        `con **${totalKm.toFixed(1)} km** recorridos. ` +
        `La velocidad promedio fue de **${avgSpeed.toFixed(1)} km/h**. ` +
        `El **${rotativoPercentage.toFixed(1)}%** del tiempo operativo fue en emergencias con rotativo activo.\n\n`
    );

    sections.push(
        `**Eventos de Estabilidad**: Se detectaron **${totalIncidents} evento(s)** de inestabilidad, ` +
        `de los cuales **${criticalIncidents} fueron clasificados como graves** y requieren seguimiento inmediato.\n\n`
    );

    if (rotativoPercentage > 40) {
        sections.push(
            `**Interpretación**: El alto porcentaje de tiempo con rotativo activo (${rotativoPercentage.toFixed(1)}%) indica ` +
            `una operación intensiva en emergencias. Esto es esperado en servicios de bomberos y requiere ` +
            `monitoreo continuo de la seguridad operacional.\n\n`
        );
    } else if (rotativoPercentage > 20) {
        sections.push(
            `**Interpretación**: El porcentaje de tiempo con rotativo activo (${rotativoPercentage.toFixed(1)}%) indica ` +
            `una operación balanceada entre emergencias y servicios regulares. La flota muestra un uso adecuado ` +
            `de la señalización de emergencia.\n\n`
        );
    } else {
        sections.push(
            `**Interpretación**: El bajo porcentaje de tiempo con rotativo activo (${rotativoPercentage.toFixed(1)}%) indica ` +
            `que la mayoría de la operación se realiza en servicios regulares. Esto puede indicar una flota ` +
            `bien gestionada con buena planificación de recursos.\n\n`
        );
    }

    if (criticalIncidents > 10) {
        sections.push(
            `**Atención**: El número de eventos críticos (${criticalIncidents}) es elevado. Se recomienda ` +
            `revisar las condiciones de los vehículos, formación de conductores y rutas utilizadas.\n\n`
        );
    } else if (criticalIncidents > 0) {
        sections.push(
            `**Atención**: Se registraron ${criticalIncidents} evento(s) crítico(s). Se recomienda ` +
            `revisar cada caso individualmente para identificar causas y medidas preventivas.\n\n`
        );
    }

    if (avgSpeed > 80) {
        sections.push(
            `**Velocidad**: La velocidad promedio (${avgSpeed.toFixed(1)} km/h) es elevada. Esto puede ser ` +
            `normal en emergencias, pero se recomienda verificar que se respeten los límites de velocidad ` +
            `establecidos según normativa.\n\n`
        );
    }

    sections.push(
        `**Recomendaciones**:\n` +
        `- Mantener monitoreo continuo de eventos de estabilidad críticos\n` +
        `- Revisar patrones de conducción en zonas con alta concentración de incidentes\n` +
        `- Optimizar rutas para mejorar eficiencia operacional\n` +
        `- Formar a conductores sobre técnicas de conducción segura en emergencias\n` +
        `- Revisar mantenimiento preventivo de vehículos para reducir eventos de inestabilidad\n`
    );

    return sections.join('');
}

/**
 * Formatea la etiqueta de vehículos seleccionados.
 * Si anonymize es true (modo feria), usa nombres genéricos (DEMO1, DEMO2, etc.).
 */
export function formatSelectedVehicleLabel(
    selectedIds: string[] | undefined,
    vehiclesList: { id: string; identifier?: string; dobackId?: string; name?: string; vehicleName?: string; licensePlate?: string; plate?: string }[] | undefined,
    anonymize?: boolean
): string {
    if (!selectedIds || selectedIds.length === 0) {
        return 'Todos los vehículos';
    }

    const labels = selectedIds
        .map(id => {
            const vehicle = vehiclesList?.find(v => v.id === id || v.identifier === id || v.dobackId === id);
            if (!vehicle) {
                return id;
            }
            if (anonymize) {
                return getVehicleDisplayName(vehicle, true);
            }
            const name = vehicle.name || vehicle.vehicleName || vehicle.identifier;
            const plate = vehicle.licensePlate || vehicle.plate;
            if (name && plate) {
                return `${name} (${plate})`;
            }
            return name || plate || id;
        })
        .filter(Boolean);

    return labels.length > 0 ? labels.join(', ') : 'Vehículos seleccionados';
}
