/**
 * VehicleCatalog — Fichas técnicas de vehículos por modelo
 *
 * Catálogo de especificaciones físicas conocidas para modelos de vehículos
 * de emergencia. Cuando un vehículo no tiene VehicleConfiguration manual,
 * el sistema busca aquí por modelo para asignar valores correctos.
 *
 * FUENTES DE DATOS:
 * - Fichas técnicas de fabricantes (Iveco, MAN, Scania, Mercedes)
 * - Especificaciones de carroceros (Magirus, Rosenbauer, Siderise)
 * - Datos medidos en parques de bomberos de la Comunidad de Madrid
 *
 * AUDITABILIDAD: Cada entrada tiene sourceDoc para trazabilidad.
 *
 * @version 1.0.0
 */

export interface VehicleSpec {
    /** Nombre del modelo/tipo para display */
    displayName: string;
    /** Ancho de vía en metros (distancia entre centros de ruedas del mismo eje) */
    trackWidth: number;
    /** Altura del centro de gravedad en metros (depende de carga) */
    cgHeight: number;
    /** Masa total estimada en kg (vehículo + equipo + agua si aplica) */
    mass: number;
    /** Batalla (distancia entre ejes) en metros */
    wheelbase: number;
    /** Velocidad máxima operativa en km/h */
    maxSpeed: number;
    /** Descripción del tipo de vehículo */
    description: string;
    /** Documento fuente de los datos (para trazabilidad judicial) */
    sourceDoc: string;
}

/**
 * Catálogo de modelos conocidos.
 *
 * Las claves son patterns que se matchean contra el campo `model` del vehículo.
 * El matching es case-insensitive y busca contención (no igualdad exacta).
 */
export const VEHICLE_CATALOG: Record<string, VehicleSpec> = {
    // =========================================================================
    // BOMBAS RURALES PESADAS (BRP)
    // Camiones cisterna todoterreno con tanque de agua (3000-5000L)
    // Centro de gravedad alto por el tanque elevado
    // =========================================================================
    'BRP': {
        displayName: 'Bomba Rural Pesada',
        trackWidth: 2.1,
        cgHeight: 1.6,
        mass: 18000,
        wheelbase: 4.5,
        maxSpeed: 90,
        description: 'Camión cisterna todoterreno con tanque de agua. CG alto por tanque elevado. Riesgo de vuelco significativo en terreno irregular.',
        sourceDoc: 'Ficha técnica genérica BRP España — parámetros medidos DOBACK024 (CMadrid)',
    },

    // =========================================================================
    // FORESTALES
    // Vehículos todoterreno ligeros/medios para extinción forestal
    // Más ligeros que BRP, CG más bajo
    // =========================================================================
    'FORESTAL': {
        displayName: 'Vehículo Forestal',
        trackWidth: 1.95,
        cgHeight: 1.3,
        mass: 12000,
        wheelbase: 3.8,
        maxSpeed: 100,
        description: 'Vehículo todoterreno medio para extinción forestal. Más ligero que BRP, CG moderado.',
        sourceDoc: 'Estimación basada en Iveco Daily/Eurocargo forestal — pendiente medición directa',
    },

    // =========================================================================
    // ESCALAS (AUTOESCALERAS)
    // Camiones con escalera mecánica extensible (30-55m)
    // CG muy variable: bajo en reposo, alto con escalera desplegada
    // Para cálculos de estabilidad en MOVIMIENTO, usar CG en reposo
    // =========================================================================
    'ESCALA': {
        displayName: 'Autoescalera',
        trackWidth: 2.5,
        cgHeight: 1.4,
        mass: 25000,
        wheelbase: 5.2,
        maxSpeed: 80,
        description: 'Camión con escalera mecánica extensible. CG en reposo (sin escalera desplegada). PRECAUCIÓN: no usar para estabilidad con escalera operativa.',
        sourceDoc: 'Estimación basada en Magirus/Rosenbauer escalera 32m — pendiente medición directa',
    },

    // =========================================================================
    // BOMBERO genérico
    // Cuando no se conoce el tipo específico
    // =========================================================================
    'BOMBERO': {
        displayName: 'Vehículo de Bomberos (genérico)',
        trackWidth: 2.1,
        cgHeight: 1.5,
        mass: 16000,
        wheelbase: 4.2,
        maxSpeed: 90,
        description: 'Vehículo de bomberos sin tipo específico. Parámetros conservadores promediados.',
        sourceDoc: 'Promedio conservador de BRP/Forestal/Escala — usar como fallback',
    },

    // =========================================================================
    // DOBACK genérico (cuando model = "Doback" o "Ingesta automática")
    // =========================================================================
    'DOBACK': {
        displayName: 'Vehículo Doback (genérico)',
        trackWidth: 2.1,
        cgHeight: 1.5,
        mass: 16000,
        wheelbase: 4.2,
        maxSpeed: 90,
        description: 'Vehículo asignado automáticamente. Sin ficha técnica específica.',
        sourceDoc: 'Default conservador — requiere configuración manual',
    },
};

/**
 * Busca la especificación técnica de un vehículo por su modelo.
 *
 * Matching: case-insensitive, busca contención del pattern en el modelo.
 * Prioridad: match más específico primero (más largo).
 *
 * @returns La spec si hay match, o null si no se encuentra
 */
export function lookupVehicleSpec(model: string): VehicleSpec | null {
    if (!model) return null;

    const normalizedModel = model.toUpperCase().trim();

    // Ordenar keys por longitud descendente para priorizar matches más específicos
    const sortedKeys = Object.keys(VEHICLE_CATALOG).sort((a, b) => b.length - a.length);

    for (const pattern of sortedKeys) {
        if (normalizedModel.includes(pattern.toUpperCase())) {
            return VEHICLE_CATALOG[pattern] ?? null;
        }
    }

    return null;
}
