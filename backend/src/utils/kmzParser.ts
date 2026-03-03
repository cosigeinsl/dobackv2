/**
 * Parse KMZ buffer to GeoJSON LineString geometry.
 * KMZ is a ZIP containing doc.kml; we extract the first LineString.
 */
import JSZip from 'jszip';
import { logger } from './logger';

export interface GeoJSONLineString {
    type: 'LineString';
    coordinates: [number, number][];
}

function parseKmlCoordinates(coordStr: string): [number, number][] {
    const points: [number, number][] = [];
    const trimmed = coordStr.trim().replace(/\s+/g, ' ');
    const tuples = trimmed.split(' ');
    for (const t of tuples) {
        const parts = t.split(',');
        if (parts.length >= 2) {
            const lon = parseFloat(parts[0]);
            const lat = parseFloat(parts[1]);
            if (!Number.isNaN(lon) && !Number.isNaN(lat)) {
                points.push([lon, lat]);
            }
        }
    }
    return points;
}

function extractLineStringFromKml(kmlContent: string): [number, number][] | null {
    const lineStringMatch = kmlContent.match(/<LineString[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/LineString>/i);
    if (lineStringMatch) {
        const coords = parseKmlCoordinates(lineStringMatch[1]);
        if (coords.length > 0) return coords;
    }
    const coordMatch = kmlContent.match(/<coordinates>([\s\S]*?)<\/coordinates>/i);
    if (coordMatch) {
        const coords = parseKmlCoordinates(coordMatch[1]);
        if (coords.length > 0) return coords;
    }
    return null;
}

/**
 * Parse KMZ buffer and return GeoJSON LineString or null.
 */
export async function parseKmzToGeometry(buffer: Buffer): Promise<GeoJSONLineString | null> {
    try {
        const zip = await JSZip.loadAsync(buffer);
        const kmlFile = Object.keys(zip.files).find((f) => f.toLowerCase().endsWith('.kml'));
        if (!kmlFile) {
            logger.warn('KMZ: no .kml file found');
            return null;
        }
        const kmlContent = await zip.file(kmlFile)!.async('string');
        const coordinates = extractLineStringFromKml(kmlContent);
        if (!coordinates || coordinates.length < 2) {
            logger.warn('KMZ: no valid LineString coordinates found');
            return null;
        }
        return {
            type: 'LineString',
            coordinates,
        };
    } catch (err: unknown) {
        logger.error('KMZ parse error', { error: (err as Error)?.message });
        return null;
    }
}

/**
 * Parse KMZ from base64 string (from multipart or JSON body).
 */
export async function parseKmzBase64ToGeometry(base64: string): Promise<GeoJSONLineString | null> {
    const buffer = Buffer.from(base64, 'base64');
    return parseKmzToGeometry(buffer);
}
