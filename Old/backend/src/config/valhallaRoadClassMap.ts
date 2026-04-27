/**
 * Mapeo de Valhalla road_class a RoadTypeCode.
 * Plan PR2: matchQuality + roadType desde road_class
 */

import type { RoadTypeCode } from './speedLimits';

const MOTORWAY_CLASSES = ['motorway', 'trunk', 'motorway_link', 'trunk_link'];
const CONVENCIONAL_CLASSES = ['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link'];
const URBANA_1_CLASSES = ['residential', 'living_street', 'service', 'pedestrian', 'footway', 'cycleway'];
const NO_PAVIMENTADA_CLASSES = ['unclassified', 'track', 'path', 'bridleway'];

/**
 * Mapea road_class de Valhalla a nuestro RoadTypeCode.
 */
export function mapValhallaRoadClassToTipoVia(roadClass: string | null | undefined): RoadTypeCode {
    if (!roadClass || typeof roadClass !== 'string') return 'URBANA_2_CARRILES';
    const rc = roadClass.toLowerCase().trim();
    if (MOTORWAY_CLASSES.some((c) => rc.includes(c))) return 'AUTOPISTA_AUTOVIA';
    if (CONVENCIONAL_CLASSES.some((c) => rc.includes(c))) return 'CONVENCIONAL_INTERURBANO';
    if (URBANA_1_CLASSES.some((c) => rc.includes(c))) return 'URBANA_1_CARRIL';
    if (NO_PAVIMENTADA_CLASSES.some((c) => rc.includes(c))) return 'NO_PAVIMENTADA';
    return 'URBANA_2_CARRILES';
}

/**
 * road_class bajo: vías urbanas/residenciales donde velocidad alta indica match a vía paralela.
 */
export function isLowRoadClass(roadClass: string | null | undefined): boolean {
    if (!roadClass || typeof roadClass !== 'string') return false;
    const rc = roadClass.toLowerCase().trim();
    return URBANA_1_CLASSES.some((c) => rc.includes(c));
}

/**
 * road_class alto: autopistas/autovías donde límite bajo indica match erróneo (rampa, vía paralela, OSM incorrecto).
 */
export function isHighRoadClass(roadClass: string | null | undefined): boolean {
    if (!roadClass || typeof roadClass !== 'string') return false;
    const rc = roadClass.toLowerCase().trim();
    return MOTORWAY_CLASSES.some((c) => rc.includes(c));
}
