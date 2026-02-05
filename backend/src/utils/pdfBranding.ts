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

    // Información de la empresa
    company: {
        name: 'DobackSoft',
        product: 'StabilSafe V3',
        tagline: 'Sistema de Gestión de Flotas',
        website: 'www.dobacksoft.com'
    }
} as const;

/**
 * Aplica branding a la portada de un PDF
 */
export function applyCoverBranding(doc: any, title: string, subtitle?: string): void {
    const { colors, fontSizes, margins, company } = PDF_BRANDING;

    // Fondo con gradiente (simulado con rectángulo)
    doc.rect(0, 0, 595, 100)
        .fillColor(`rgb(${colors.primary.join(',')})`)
        .fill();

    // Título principal
    doc.fontSize(fontSizes.title)
        .fillColor('white')
        .font('Helvetica-Bold')
        .text(title, margins.page, 30, {
            align: 'center',
            width: 595 - (margins.page * 2)
        });

    // Subtítulo si existe
    if (subtitle) {
        doc.fontSize(fontSizes.subtitle)
            .fillColor('white')
            .font('Helvetica')
            .text(subtitle, margins.page, 60, {
                align: 'center',
                width: 595 - (margins.page * 2)
            });
    }

    // Logo/empresa (texto por ahora)
    doc.fontSize(fontSizes.small)
        .fillColor('white')
        .font('Helvetica')
        .text(company.product, margins.page, 80, {
            align: 'center',
            width: 595 - (margins.page * 2)
        });

    // Resetear color
    doc.fillColor(`rgb(${colors.text.join(',')})`);
}

/**
 * Aplica estilo de sección con título destacado
 */
export function applySectionStyle(doc: any, title: string, yPosition: number): number {
    const { colors, fontSizes, margins } = PDF_BRANDING;

    // Línea decorativa superior
    doc.moveTo(margins.page, yPosition)
        .lineTo(595 - margins.page, yPosition)
        .strokeColor(`rgb(${colors.primary.join(',')})`)
        .lineWidth(2)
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
 * Aplica estilo de tabla con bordes y colores
 */
export function applyTableStyle(doc: any, headers: string[], startY: number, pageWidth: number = 595): number {
    const { colors, fontSizes, margins } = PDF_BRANDING;
    const contentWidth = pageWidth - (margins.page * 2);
    const colWidth = contentWidth / headers.length;

    // Fondo de encabezado
    doc.rect(margins.page, startY, contentWidth, 15)
        .fillColor(`rgb(${colors.primary.join(',')})`)
        .fill();

    // Texto de encabezados
    doc.fontSize(fontSizes.small)
        .fillColor('white')
        .font('Helvetica-Bold');

    headers.forEach((header, index) => {
        doc.text(header, margins.page + (index * colWidth) + 3, startY + 5, {
            width: colWidth - 6
        });
    });

    // Resetear color
    doc.fillColor(`rgb(${colors.text.join(',')})`)
        .font('Helvetica');

    return startY + 20;
}

/**
 * Aplica pie de página con branding
 */
export function applyFooter(doc: any, pageNumber: number, totalPages?: number): void {
    const { colors, fontSizes, company } = PDF_BRANDING;
    const pageHeight = 842; // A4 height in points
    const footerY = pageHeight - 30;

    // Línea separadora
    doc.moveTo(50, footerY - 5)
        .lineTo(545, footerY - 5)
        .strokeColor(`rgb(${colors.border.join(',')})`)
        .lineWidth(0.5)
        .stroke();

    // Texto del pie
    doc.fontSize(fontSizes.tiny)
        .fillColor(`rgb(${colors.textSecondary.join(',')})`)
        .font('Helvetica')
        .text(
            `${company.product} - ${company.name} | Página ${pageNumber}${totalPages ? ` de ${totalPages}` : ''}`,
            50,
            footerY,
            {
                align: 'center',
                width: 495
            }
        );
}
