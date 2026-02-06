/**
 * Tests para utilidades de texto en PDF (utils.ts).
 */

import { removeEmojis, stripAccentsForPDF } from './utils';

describe('pdfExport utils', () => {
    describe('removeEmojis', () => {
        it('elimina emojis y deja texto', () => {
            expect(removeEmojis('Hola 🔥 mundo')).toBe('Hola mundo');
            expect(removeEmojis('✅ OK')).toBe('OK');
        });
        it('devuelve string vacío o solo espacios si solo hay emojis', () => {
            expect(removeEmojis('🔥')).toBe('');
        });
    });

    describe('stripAccentsForPDF', () => {
        it('quita acentos para compatibilidad con PDF', () => {
            expect(stripAccentsForPDF('información')).toBe('informacion');
            expect(stripAccentsForPDF('España')).toBe('Espana');
        });
        it('mantiene texto sin acentos igual', () => {
            expect(stripAccentsForPDF('hola')).toBe('hola');
        });
    });
});
