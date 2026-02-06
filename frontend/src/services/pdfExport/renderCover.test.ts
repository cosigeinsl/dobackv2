/**
 * Tests para renderizado de portada PDF (renderCover.ts).
 */

import { jsPDF } from 'jspdf';
import { renderEnhancedCover } from './renderCover';
import { pdfTheme } from './theme';

describe('renderCover', () => {
    it('debe devolver un número (yPosition) mayor que el inicial', () => {
        const pdf = new jsPDF();
        const data = {
            tabName: 'Test Tab',
            subtitle: 'Test Subtitle',
            reportId: 'test-id',
            generatedAt: new Date(),
            generatedBy: 'Test User'
        };
        const pageWidth = pdf.internal.pageSize.getWidth();
        const initialY = 20;
        const result = renderEnhancedCover(pdf, data, pageWidth, initialY, pdfTheme);
        expect(typeof result).toBe('number');
        expect(result).toBeGreaterThan(initialY);
    });

    it('debe aceptar datos mínimos (solo tabName)', () => {
        const pdf = new jsPDF();
        const data = { tabName: 'Minimal' };
        const pageWidth = pdf.internal.pageSize.getWidth();
        const result = renderEnhancedCover(pdf, data, pageWidth, 15, pdfTheme);
        expect(result).toBeGreaterThan(15);
    });
});
