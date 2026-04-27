/**
 * Branding y colores corporativos para PDFs
 * 
 * Centraliza colores, estilos y branding para todos los PDFs del backend
 */

export const PDF_BRANDING = {
    // Colores corporativos DobackSoft
    colors: {
        primary: [30, 58, 138] as [number, number, number], // Azul principal
        secondary: [71, 85, 105] as [number, number, number], // Gris secundario
        accent: [59, 130, 246] as [number, number, number], // Azul acento
        success: [34, 197, 94] as [number, number, number], // Verde
        warning: [251, 146, 60] as [number, number, number], // Naranja
        danger: [239, 68, 68] as [number, number, number], // Rojo
        text: [15, 23, 42] as [number, number, number], // Texto principal
        textSecondary: [100, 116, 139] as [number, number, number], // Texto secundario
        border: [226, 232, 240] as [number, number, number], // Bordes
        background: [248, 250, 252] as [number, number, number] // Fondo
    },

    // Tamaños de fuente
    fontSizes: {
        title: 24,
        subtitle: 18,
        heading: 16,
        body: 12,
        small: 10,
        tiny: 8
    },

    // Márgenes
    margins: {
        page: 50,
        section: 20,
        paragraph: 10
    },

    // Colores por sección (hex para evitar problemas de render en PDF)
    fichaSectionColors: {
        conduccion: { bar: '#3b82f6', bg: '#eff6ff' },
        velocidad: { bar: '#ef4444', bg: '#fef2f2' },
        estabilidad: { bar: '#f97316', bg: '#fff7ed' },
        claves: { bar: '#22c55e', bg: '#f0fdf4' },
    },

    // Información de la empresa
    company: {
        name: 'DobackSoft',
        product: 'Dobacksoft V3',
        tagline: 'Sistema de Gestión de Flotas',
        website: 'www.dobacksoft.com'
    }
} as const;

/**
 * Cabecera de página (título + número de página). Usar en todas las páginas del PDF.
 */
export function applyPageHeader(doc: PDFKit.PDFDocument, pageNumber: number, totalPages: number): void {
    const { fontSizes, margins } = PDF_BRANDING;
    const headerHeight = 22;

    doc.rect(0, 0, 595, headerHeight)
        .fillColor('#64748b')
        .fill();

    doc.fontSize(fontSizes.tiny)
        .fillColor('#ffffff')
        .font('Helvetica')
        .text('Reporte organización', margins.page, 6, { width: 200, height: 14 });

    doc.fontSize(fontSizes.tiny)
        .fillColor('#ffffff')
        .font('Helvetica')
        .text(`Página ${pageNumber} de ${totalPages}`, 595 - margins.page - 80, 6, { width: 80, align: 'right', height: 14 });

    doc.fillColor('#0f172a');
}

/**
 * Aplica branding a la portada de un PDF.
 * topOffset: espacio reservado arriba (ej. cabecera de página).
 */
export function applyCoverBranding(doc: PDFKit.PDFDocument, title: string, subtitle?: string, topOffset: number = 0): void {
    const { colors, fontSizes, margins, company } = PDF_BRANDING;
    const blockHeight = 100;

    doc.rect(0, topOffset, 595, blockHeight)
        .fillColor(`rgb(${colors.primary.join(',')})`)
        .fill();

    doc.fontSize(fontSizes.title)
        .fillColor('white')
        .font('Helvetica-Bold')
        .text(title, margins.page, topOffset + 30, {
            align: 'center',
            width: 595 - (margins.page * 2),
            height: 28
        });

    if (subtitle) {
        doc.fontSize(fontSizes.subtitle)
            .fillColor('white')
            .font('Helvetica')
            .text(subtitle, margins.page, topOffset + 60, {
                align: 'center',
                width: 595 - (margins.page * 2),
                height: 24
            });
    }

    doc.fontSize(fontSizes.small)
        .fillColor('white')
        .font('Helvetica')
        .text(company.product, margins.page, topOffset + 80, {
            align: 'center',
            width: 595 - (margins.page * 2),
            height: 16
        });

    doc.fillColor(`rgb(${colors.text.join(',')})`);
}

/**
 * Cabecera por vehículo (estilo dashboard: azul medio, texto blanco legible).
 * topOffset: espacio reservado arriba (ej. cabecera de página).
 */
export function applyVehicleFichaHeader(doc: PDFKit.PDFDocument, vehicleName: string, periodStr: string, topOffset: number = 0): number {
    const { fontSizes, margins } = PDF_BRANDING;
    const headerHeight = 80;

    doc.rect(0, topOffset, 595, headerHeight)
        .fillColor('#3b82f6')
        .fill();

    doc.fontSize(fontSizes.title)
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .text(vehicleName || 'Sin nombre', margins.page, topOffset + 22, {
            align: 'center',
            width: 595 - (margins.page * 2),
            height: 28
        });

    doc.fontSize(fontSizes.subtitle)
        .fillColor('#ffffff')
        .font('Helvetica')
        .text(`Periodo: ${periodStr}`, margins.page, topOffset + 52, {
            align: 'center',
            width: 595 - (margins.page * 2),
            height: 24
        });

    doc.fillColor('#0f172a');
    return topOffset + headerHeight + margins.paragraph;
}

/**
 * Aplica estilo de sección con título destacado
 */
export function applySectionStyle(doc: PDFKit.PDFDocument, title: string, yPosition: number): number {
    const { colors, fontSizes, margins } = PDF_BRANDING;

    // Línea decorativa superior (sutil, estilo dashboard)
    doc.moveTo(margins.page, yPosition)
        .lineTo(595 - margins.page, yPosition)
        .strokeColor(`rgb(${colors.primary.join(',')})`)
        .lineWidth(1)
        .stroke();

    yPosition += 10;

    // Título de sección
    doc.fontSize(fontSizes.heading)
        .fillColor(`rgb(${colors.primary.join(',')})`)
        .font('Helvetica-Bold')
        .text(title, margins.page, yPosition);

    yPosition += 15;

    // Resetear color
    doc.fillColor(`rgb(${colors.text.join(',')})`);

    return yPosition;
}

/**
 * Dibuja el inicio de un bloque de sección (ficha de vehículo).
 * Barra superior de color, fondo suave para cabecera, título.
 * @returns Y inicial para el contenido (con padding)
 */
export function drawSectionBlockStart(
    doc: PDFKit.PDFDocument,
    startY: number,
    title: string,
    sectionKey: keyof typeof PDF_BRANDING.fichaSectionColors,
    pageWidth: number = 595
): number {
    const { fontSizes, margins, fichaSectionColors } = PDF_BRANDING;
    const contentWidth = pageWidth - (margins.page * 2);
    const section = fichaSectionColors[sectionKey];
    const barColor = section?.bar ?? '#3b82f6';
    const bgColor = section?.bg ?? '#f8fafc';

    // Barra superior (4pt)
    doc.rect(margins.page, startY, contentWidth, 4)
        .fillColor(barColor)
        .fill();

    // Fondo cabecera (barra + título)
    const headerHeight = 28;
    doc.rect(margins.page, startY, contentWidth, headerHeight)
        .fillColor(bgColor)
        .fill();

    // Borde inferior de cabecera
    doc.moveTo(margins.page, startY + headerHeight)
        .lineTo(margins.page + contentWidth, startY + headerHeight)
        .strokeColor('#e2e8f0')
        .lineWidth(0.5)
        .stroke();

    // Título (height evita overflow)
    doc.fontSize(fontSizes.heading)
        .fillColor(barColor)
        .font('Helvetica-Bold')
        .text(title, margins.page + 12, startY + 10, { width: contentWidth - 24, height: 20 });

    const contentStartY = startY + headerHeight + 10;
    doc.fillColor('#0f172a').font('Helvetica');
    return contentStartY;
}

/**
 * Dibuja el fondo y borde del área de contenido (estilo renderChartFallback).
 * Tras dibujar, resetea fillColor a negro para que el texto sea siempre visible.
 */
export function drawSectionContentBox(
    doc: PDFKit.PDFDocument,
    contentStartY: number,
    contentHeight: number,
    sectionKey: keyof typeof PDF_BRANDING.fichaSectionColors,
    pageWidth: number = 595
): void {
    const { margins, fichaSectionColors } = PDF_BRANDING;
    const contentWidth = pageWidth - (margins.page * 2);
    const section = fichaSectionColors[sectionKey];
    const bgColor = section?.bg ?? '#f8fafc';

    doc.rect(margins.page, contentStartY, contentWidth, contentHeight)
        .fillColor(bgColor)
        .fill();

    doc.rect(margins.page, contentStartY, contentWidth, contentHeight)
        .strokeColor('#cbd5e1')
        .lineWidth(1)
        .stroke();

    doc.fillColor('#0f172a');
}

/**
 * Aplica estilo de tabla (encabezado gris, texto blanco).
 * colWidths opcional: anchos por columna (debe sumar contentWidth).
 */
export function applyTableStyle(doc: PDFKit.PDFDocument, headers: string[], startY: number, pageWidth: number = 595, colWidths?: number[]): number {
    const { fontSizes, margins } = PDF_BRANDING;
    const contentWidth = pageWidth - (margins.page * 2);
    const widths = colWidths ?? headers.map(() => contentWidth / headers.length);

    doc.rect(margins.page, startY, contentWidth, 15)
        .fillColor('#94a3b8')
        .fill();

    doc.fontSize(fontSizes.small)
        .fillColor('#ffffff')
        .font('Helvetica-Bold');

    let x = margins.page;
    headers.forEach((header, index) => {
        doc.text(header, x + 3, startY + 5, { width: widths[index] - 6, height: 14 });
        x += widths[index];
    });

    doc.fillColor('#0f172a').font('Helvetica');
    return startY + 20;
}

/**
 * Dibuja una fila de tabla con fondo alternado y bordes (incl. líneas verticales entre celdas)
 */
export function drawTableRowWithBorders(
    doc: PDFKit.PDFDocument,
    cells: string[],
    startY: number,
    colWidths: number[],
    rowIndex: number,
    options: { isBold?: boolean; useSecondaryColor?: boolean; fontSize?: number } = {},
    pageWidth: number = 595
): number {
    const { fontSizes, margins } = PDF_BRANDING;
    const contentWidth = pageWidth - (margins.page * 2);
    const rowHeight = 16;

    const bgColor = rowIndex % 2 === 0 ? '#ffffff' : '#f8fafc';
    doc.rect(margins.page, startY, contentWidth, rowHeight)
        .fillColor(bgColor)
        .fill();

    doc.strokeColor('#cbd5e1').lineWidth(0.5);
    doc.rect(margins.page, startY, contentWidth, rowHeight).stroke();
    let x = margins.page;
    for (let i = 1; i < colWidths.length; i++) {
        x += colWidths[i - 1];
        doc.moveTo(x, startY).lineTo(x, startY + rowHeight).stroke();
    }

    doc.fontSize(options.fontSize ?? fontSizes.small).font(options.isBold ? 'Helvetica-Bold' : 'Helvetica');
    doc.fillColor(options.useSecondaryColor ? '#64748b' : '#0f172a');

    x = margins.page + 3;
    cells.forEach((cell, i) => {
        doc.text(cell, x, startY + 4, { width: colWidths[i] - 6, height: 14 });
        x += colWidths[i];
    });

    doc.fillColor('#0f172a');
    return startY + rowHeight;
}

/**
 * Aplica pie de página con branding
 */
export function applyFooter(doc: PDFKit.PDFDocument, pageNumber: number, totalPages?: number): void {
    const { colors, fontSizes, company } = PDF_BRANDING;
    const pageHeight = 842; // A4 height in points
    const footerY = pageHeight - 30;

    // Línea separadora
    doc.moveTo(50, footerY - 5)
        .lineTo(545, footerY - 5)
        .strokeColor(`rgb(${colors.border.join(',')})`)
        .lineWidth(0.5)
        .stroke();

    // Texto del pie (height evita overflow y creación de páginas nuevas)
    doc.fontSize(fontSizes.tiny)
        .fillColor(`rgb(${colors.textSecondary.join(',')})`)
        .font('Helvetica')
        .text(
            `${company.product} - ${company.name} | Página ${pageNumber}${totalPages ? ` de ${totalPages}` : ''}`,
            50,
            footerY,
            {
                align: 'center',
                width: 495,
                height: 14
            }
        );
}
