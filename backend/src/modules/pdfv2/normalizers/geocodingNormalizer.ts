import { PDFV2_GEOCODING_FALLBACK } from '../types/pdfV2ReportDto';

export function normalizeAddress(address?: string | null): string {
    if (!address) return PDFV2_GEOCODING_FALLBACK;
    const trimmed = address.trim();
    if (!trimmed) return PDFV2_GEOCODING_FALLBACK;

    const looksLikeOnlyCoords = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(trimmed);
    if (looksLikeOnlyCoords) return PDFV2_GEOCODING_FALLBACK;

    return trimmed;
}
