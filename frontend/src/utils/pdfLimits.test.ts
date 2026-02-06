/**
 * Tests para límites unificados de PDF (pdfLimits.ts).
 */

import {
    PDF_BLACKSPOT_LIMITS,
    PDF_EVENT_LIMITS,
    PDF_GENERAL_LIMITS,
    PDF_SPEED_VIOLATION_LIMITS,
    PDF_TABLE_LIMITS,
    PDF_VEHICLE_LIMITS
} from './pdfLimits';

describe('pdfLimits', () => {
    describe('PDF_EVENT_LIMITS', () => {
        it('define MAX_EVENTS_IN_TABLE como número positivo', () => {
            expect(typeof PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE).toBe('number');
            expect(PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE).toBeGreaterThan(0);
        });
        it('define MAX_SAMPLE_EVENTS como número positivo', () => {
            expect(typeof PDF_EVENT_LIMITS.MAX_SAMPLE_EVENTS).toBe('number');
            expect(PDF_EVENT_LIMITS.MAX_SAMPLE_EVENTS).toBeGreaterThan(0);
        });
    });

    describe('PDF_SPEED_VIOLATION_LIMITS', () => {
        it('define MAX_VIOLATIONS_IN_TABLE como número positivo', () => {
            expect(typeof PDF_SPEED_VIOLATION_LIMITS.MAX_VIOLATIONS_IN_TABLE).toBe('number');
            expect(PDF_SPEED_VIOLATION_LIMITS.MAX_VIOLATIONS_IN_TABLE).toBeGreaterThan(0);
        });
        it('define MAX_SAMPLE_VIOLATIONS como número positivo', () => {
            expect(typeof PDF_SPEED_VIOLATION_LIMITS.MAX_SAMPLE_VIOLATIONS).toBe('number');
            expect(PDF_SPEED_VIOLATION_LIMITS.MAX_SAMPLE_VIOLATIONS).toBeGreaterThan(0);
        });
    });

    describe('PDF_BLACKSPOT_LIMITS', () => {
        it('define MAX_BLACKSPOTS_IN_TABLE como número positivo', () => {
            expect(typeof PDF_BLACKSPOT_LIMITS.MAX_BLACKSPOTS_IN_TABLE).toBe('number');
            expect(PDF_BLACKSPOT_LIMITS.MAX_BLACKSPOTS_IN_TABLE).toBeGreaterThan(0);
        });
    });

    describe('PDF_TABLE_LIMITS', () => {
        it('define MAX_ROWS_IN_TABLE como número positivo', () => {
            expect(typeof PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE).toBe('number');
            expect(PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE).toBeGreaterThan(0);
        });
        it('define MAX_COLUMNS_IN_TABLE como número positivo', () => {
            expect(typeof PDF_TABLE_LIMITS.MAX_COLUMNS_IN_TABLE).toBe('number');
            expect(PDF_TABLE_LIMITS.MAX_COLUMNS_IN_TABLE).toBeGreaterThan(0);
        });
    });

    describe('PDF_VEHICLE_LIMITS', () => {
        it('define MAX_VEHICLES_IN_RANKING como número positivo', () => {
            expect(typeof PDF_VEHICLE_LIMITS.MAX_VEHICLES_IN_RANKING).toBe('number');
            expect(PDF_VEHICLE_LIMITS.MAX_VEHICLES_IN_RANKING).toBeGreaterThan(0);
        });
    });

    describe('PDF_GENERAL_LIMITS', () => {
        it('define MAX_TEXT_LENGTH_IN_CELL y MAX_LOCATION_LENGTH como números positivos', () => {
            expect(PDF_GENERAL_LIMITS.MAX_TEXT_LENGTH_IN_CELL).toBeGreaterThan(0);
            expect(PDF_GENERAL_LIMITS.MAX_LOCATION_LENGTH).toBeGreaterThan(0);
        });
    });
});
