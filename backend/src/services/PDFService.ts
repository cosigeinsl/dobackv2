import { logger } from '../utils/logger';
import puppeteer, { type Browser } from 'puppeteer';
import { ReportData } from './AutomatedReportsService';
import jsPDF from 'jspdf';

interface ReportKpis {
  states?: { total_duration_formatted?: string };
  vehicles_count?: number;
  total_distance_km?: number;
  driving_hours?: number;
  disponibilidad?: number;
  tiempo_respuesta?: number;
  eficiencia?: number;
  [key: string]: unknown;
}

interface ReportStability {
  total_incidents?: number;
  critical?: number;
  moderate?: number;
  light?: number;
  [key: string]: unknown;
}

interface ReportActivity {
  km_total?: number;
  driving_hours?: number;
  driving_hours_formatted?: string;
  rotativo_on_formatted?: string;
  average_speed?: number;
  emergency_departures?: number;
  [key: string]: unknown;
}

export class PDFService {
  private browser: Browser | null = null;

  constructor() {
    this.initializeBrowser().catch((err) => {
      logger.warn('⚠️ Puppeteer no disponible al arranque; PDFs con navegador deshabilitados. Usar jsPDF si está disponible.', {
        error: err instanceof Error ? err.message : String(err)
      });
    });
  }

  /**
   * Inicializar navegador Puppeteer.
   * En Docker usa Chromium del sistema (PUPPETEER_EXECUTABLE_PATH).
   * Si falla, el servidor sigue; la generación con navegador fallará al usarse.
   */
  private async initializeBrowser(): Promise<void> {
    try {
      const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || undefined;
      this.browser = await puppeteer.launch({
        headless: true,
        executablePath: executablePath || undefined,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--single-process',
          '--disable-gpu',
          '--disable-software-rasterizer'
        ]
      });
      logger.info('✅ Navegador Puppeteer inicializado para generación de PDFs');
    } catch (error) {
      logger.warn('⚠️ Puppeteer/Chromium no disponible; generación de PDFs con navegador deshabilitada', {
        error: error instanceof Error ? error.message : String(error)
      });
      this.browser = null;
    }
  }

  /**
   * Generar PDF de reporte ejecutivo usando jsPDF (fallback confiable)
   */
  async generateExecutiveReportPDFSimple(reportData: ReportData): Promise<Buffer> {
    try {
      logger.info('🔄 Generando PDF simple con jsPDF', {
        organizationId: reportData.organizationId,
        periodType: reportData.period.type
      });

      const doc = new jsPDF();
      const kpisData = reportData.kpis as ReportKpis | undefined;
      const stabilityData = reportData.stability as ReportStability | undefined;
      const activityData = reportData.activity as ReportActivity | undefined;

      // Configuración del documento
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      let yPosition = 20;

      // Título
      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      const periodType = reportData.period.type === 'weekly' ? 'Semanal' : 'Mensual';
      const title = `Reporte Ejecutivo ${periodType}`;
      doc.text(title, pageWidth / 2, yPosition, { align: 'center' });
      yPosition += 15;

      // Período
      doc.setFontSize(12);
      doc.setFont('helvetica', 'normal');
      const startDate = reportData.period.start.toLocaleDateString('es-ES');
      const endDate = reportData.period.end.toLocaleDateString('es-ES');
      const periodText = `Periodo: ${startDate} - ${endDate}`;
      doc.text(periodText, pageWidth / 2, yPosition, { align: 'center' });
      yPosition += 10;

      // Fecha de generación
      const generatedAt = `Generado: ${new Date().toLocaleString('es-ES')}`;
      doc.text(generatedAt, pageWidth / 2, yPosition, { align: 'center' });
      yPosition += 20;

      // KPIs principales
      if (kpisData) {
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('KPIs Principales', 20, yPosition);
        yPosition += 10;

        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');

        // Agregar datos de KPIs si están disponibles
        if (kpisData.states) {
          const states = kpisData.states;
          doc.text(`Estados operativos: ${states.total_duration_formatted || 'N/A'}`, 30, yPosition);
          yPosition += 8;
        }

        if (kpisData.vehicles_count !== undefined) {
          doc.text(`Vehículos activos: ${kpisData.vehicles_count}`, 30, yPosition);
          yPosition += 8;
        }

        if (kpisData.total_distance_km) {
          doc.text(`Distancia total: ${kpisData.total_distance_km.toFixed(1)} km`, 30, yPosition);
          yPosition += 8;
        }

        yPosition += 10;
      }

      // Estabilidad
      if (stabilityData && yPosition < pageHeight - 60) {
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('Estabilidad', 20, yPosition);
        yPosition += 10;

        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');

        if (stabilityData.total_incidents !== undefined) {
          doc.text(`Total incidentes: ${stabilityData.total_incidents}`, 30, yPosition);
          yPosition += 8;
        }

        if (stabilityData.critical !== undefined) {
          doc.text(`Críticos: ${stabilityData.critical}`, 30, yPosition);
          yPosition += 8;
        }

        if (stabilityData.moderate !== undefined) {
          doc.text(`Moderados: ${stabilityData.moderate}`, 30, yPosition);
          yPosition += 8;
        }

        if (stabilityData.light !== undefined) {
          doc.text(`Leves: ${stabilityData.light}`, 30, yPosition);
          yPosition += 8;
        }

        yPosition += 10;
      }

      // Actividad
      if (activityData && yPosition < pageHeight - 60) {
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('Actividad', 20, yPosition);
        yPosition += 10;

        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');

        if (activityData.km_total !== undefined) {
          doc.text(`Kilómetros totales: ${activityData.km_total.toFixed(1)} km`, 30, yPosition);
          yPosition += 8;
        }

        if (activityData.driving_hours_formatted) {
          doc.text(`Horas de conducción: ${activityData.driving_hours_formatted}`, 30, yPosition);
          yPosition += 8;
        }

        if (activityData.rotativo_on_formatted) {
          doc.text(`Tiempo con rotativo: ${activityData.rotativo_on_formatted}`, 30, yPosition);
          yPosition += 8;
        }

        yPosition += 10;
      }

      // Insights y recomendaciones
      if ((reportData.insights || reportData.recommendations) && yPosition < pageHeight - 40) {
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.text('Insights y Recomendaciones', 20, yPosition);
        yPosition += 10;

        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');

        if (reportData.insights) {
          reportData.insights.slice(0, 3).forEach((insight) => {
            const lines = doc.splitTextToSize(`• ${insight}`, pageWidth - 40);
            doc.text(lines, 30, yPosition);
            yPosition += lines.length * 5;
          });
        }

        if (reportData.recommendations && yPosition < pageHeight - 20) {
          yPosition += 5;
          reportData.recommendations.slice(0, 3).forEach((rec) => {
            const lines = doc.splitTextToSize(`• ${rec}`, pageWidth - 40);
            doc.text(lines, 30, yPosition);
            yPosition += lines.length * 5;
          });
        }
      }

      // Footer
      const footerY = pageHeight - 20;
      doc.setFontSize(8);
      doc.setFont('helvetica', 'italic');
      doc.text('Sistema de Monitoreo Vehicular DobackSoft | Reporte generado automáticamente', pageWidth / 2, footerY, { align: 'center' });

      // Convertir a buffer
      const pdfBuffer = Buffer.from(doc.output('arraybuffer'));

      logger.info('✅ PDF simple generado exitosamente con jsPDF', {
        organizationId: reportData.organizationId,
        size: pdfBuffer.length
      });

      return pdfBuffer;

    } catch (error) {
      logger.error('❌ Error generando PDF simple', {
        error: error instanceof Error ? error.message : String(error),
        organizationId: reportData.organizationId
      });
      throw error;
    }
  }

  /**
   * Generar PDF de reporte ejecutivo (intenta Puppeteer primero, fallback a jsPDF)
   */
  async generateExecutiveReportPDF(reportData: ReportData): Promise<Buffer> {
    if (!this.browser) {
      await this.initializeBrowser();
    }

    if (!this.browser) {
      throw new Error('No se pudo inicializar el navegador para generar PDF');
    }

    const page = await this.browser.newPage();

    let pdfBuffer: Buffer | undefined;

    try {
      logger.info('🔄 Generando PDF de reporte ejecutivo', {
        organizationId: reportData.organizationId,
        periodType: reportData.period.type
      });

      // Configurar página con timeouts más largos
      await page.setViewport({ width: 1200, height: 800 });
      await page.setDefaultTimeout(45000); // 45 segundos para Windows
      await page.setDefaultNavigationTimeout(45000);

      // Generar HTML del reporte
      const htmlContent = this.generateExecutiveReportHTML(reportData);
      logger.info('📝 HTML generado para PDF', {
        htmlLength: htmlContent.length,
        organizationId: reportData.organizationId
      });

      // Cargar contenido HTML con timeout específico
      logger.info('📄 Cargando contenido HTML en página Puppeteer...');
      await page.setContent(htmlContent, {
        waitUntil: 'domcontentloaded',
        timeout: 20000
      });

      // Esperar un poco para que se renderice completamente
      logger.info('⏳ Esperando renderizado completo...');
      await new Promise((r) => setTimeout(r, 3000));

      // Verificar que la página está lista (expresión ejecutada en el contexto del navegador)
      const isReady = await page.evaluate('document.readyState === "complete"') as boolean;

      if (!isReady) {
        logger.warn('⚠️ Página no completamente cargada, continuando de todos modos');
      }

      logger.info('📄 Generando PDF desde página renderizada');

      // Generar PDF
      const pdfResult = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: {
          top: '1cm',
          right: '1cm',
          bottom: '1cm',
          left: '1cm'
        },
        displayHeaderFooter: true,
        headerTemplate: this.getHeaderTemplate(),
        footerTemplate: this.getFooterTemplate(),
        timeout: 30000
      });
      pdfBuffer = Buffer.from(pdfResult);

      logger.info('✅ PDF de reporte ejecutivo generado exitosamente', {
        organizationId: reportData.organizationId,
        size: pdfBuffer.length
      });

      return pdfBuffer;

    } catch (error) {
      logger.error('❌ Error generando PDF de reporte ejecutivo', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        organizationId: reportData.organizationId
      });
      throw error;
    } finally {
      // Solo cerrar la página si no hemos tenido éxito
      if (!pdfBuffer) {
        try {
          await page.close();
        } catch (closeError) {
          logger.warn('⚠️ Error cerrando página', { closeError });
        }
      } else {
        // Si tuvimos éxito, cerrar la página en background
        page.close().catch(closeError =>
          logger.warn('⚠️ Error cerrando página exitosamente', { closeError })
        );
      }
    }
  }

  /**
   * Generar HTML para reporte ejecutivo
   */
  private generateExecutiveReportHTML(reportData: ReportData): string {
    const periodType = reportData.period.type === 'weekly' ? 'Semanal' : 'Mensual';
    const startDate = reportData.period.start.toLocaleDateString('es-ES');
    const endDate = reportData.period.end.toLocaleDateString('es-ES');
    const generatedAt = new Date().toLocaleString('es-ES');

    return `
      <!DOCTYPE html>
      <html lang="es">
      <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Reporte Ejecutivo ${periodType} - ${startDate} a ${endDate}</title>
          <style>
              ${this.getPDFStyles()}
          </style>
      </head>
      <body>
          <!-- Portada -->
          <div class="cover-page">
              <div class="cover-header">
                  <h1 class="cover-title">REPORTE EJECUTIVO</h1>
                  <h2 class="cover-subtitle">${periodType.toUpperCase()}</h2>
              </div>

              <div class="cover-content">
                  <div class="period-info">
                      <h3>Período de Análisis</h3>
                      <p class="period-dates">${startDate} - ${endDate}</p>
                  </div>

                  <div class="generation-info">
                      <p><strong>Generado el:</strong> ${generatedAt}</p>
                      <p><strong>Organización:</strong> ${reportData.organizationId}</p>
                  </div>
              </div>

              <div class="cover-footer">
                  <h3>DobackSoft - Sistema de Monitoreo Vehicular</h3>
              </div>
          </div>

          <!-- Página de separación -->
          <div class="page-break"></div>

          <!-- Contenido del reporte -->
          <div class="content">
              <!-- Índice -->
              <div class="section">
                  <h2 class="section-title">Índice</h2>
                  <ol class="index-list">
                      <li><a href="#executive-summary">Resumen Ejecutivo</a></li>
                      <li><a href="#kpi-summary">Resumen de KPIs</a></li>
                      <li><a href="#stability-analysis">Análisis de Estabilidad</a></li>
                      <li><a href="#activity-analysis">Análisis de Actividad</a></li>
                      <li><a href="#insights">Insights y Observaciones</a></li>
                      <li><a href="#recommendations">Recomendaciones</a></li>
                  </ol>
              </div>

              <div class="page-break"></div>

              <!-- Resumen Ejecutivo -->
              <div id="executive-summary" class="section">
                  <h2 class="section-title">Resumen Ejecutivo</h2>
                  <div class="summary-grid">
                      ${this.generateKPISummaryHTML(reportData)}
                      ${this.generateStabilitySummaryHTML(reportData)}
                      ${this.generateActivitySummaryHTML(reportData)}
                  </div>
              </div>

              <div class="page-break"></div>

              <!-- KPIs Detallados -->
              <div id="kpi-summary" class="section">
                  <h2 class="section-title">Resumen de KPIs</h2>
                  ${this.generateKPIDetailsHTML(reportData)}
              </div>

              <div class="page-break"></div>

              <!-- Análisis de Estabilidad -->
              <div id="stability-analysis" class="section">
                  <h2 class="section-title">Análisis de Estabilidad</h2>
                  ${this.generateStabilityDetailsHTML(reportData)}
              </div>

              <div class="page-break"></div>

              <!-- Análisis de Actividad -->
              <div id="activity-analysis" class="section">
                  <h2 class="section-title">Análisis de Actividad</h2>
                  ${this.generateActivityDetailsHTML(reportData)}
              </div>

              <div class="page-break"></div>

              <!-- Insights -->
              <div id="insights" class="section">
                  <h2 class="section-title">Insights y Observaciones</h2>
                  <div class="insights-list">
                      ${reportData.insights.map(insight => `<div class="insight-item">${insight}</div>`).join('')}
                  </div>
              </div>

              <div class="page-break"></div>

              <!-- Recomendaciones -->
              <div id="recommendations" class="section">
                  <h2 class="section-title">Recomendaciones</h2>
                  <div class="recommendations-list">
                      ${reportData.recommendations.map(rec => `<div class="recommendation-item">${rec}</div>`).join('')}
                  </div>
              </div>
          </div>
      </body>
      </html>
    `;
  }

  /**
   * Generar estilos CSS para PDF
   */
  private getPDFStyles(): string {
    return `
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            font-size: 11px;
            line-height: 1.4;
            color: #1f2937;
        }

        .page-break {
            page-break-before: always;
        }

        /* Portada */
        .cover-page {
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            min-height: 100vh;
            padding: 2cm;
            text-align: center;
            background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%);
            color: white;
        }

        .cover-header {
            margin-top: 3cm;
        }

        .cover-title {
            font-size: 32px;
            font-weight: bold;
            margin-bottom: 10px;
        }

        .cover-subtitle {
            font-size: 24px;
            opacity: 0.9;
        }

        .cover-content {
            flex: 1;
            display: flex;
            flex-direction: column;
            justify-content: center;
        }

        .period-info h3 {
            font-size: 18px;
            margin-bottom: 10px;
        }

        .period-dates {
            font-size: 16px;
            font-weight: bold;
        }

        .generation-info {
            margin-top: 2cm;
            font-size: 12px;
        }

        .cover-footer {
            margin-bottom: 2cm;
        }

        .cover-footer h3 {
            font-size: 14px;
            opacity: 0.8;
        }

        /* Contenido */
        .content {
            padding: 0 2cm;
        }

        .section {
            margin-bottom: 2cm;
        }

        .section-title {
            font-size: 18px;
            color: #1e40af;
            border-bottom: 2px solid #1e40af;
            padding-bottom: 5px;
            margin-bottom: 15px;
        }

        /* Índice */
        .index-list {
            padding-left: 20px;
        }

        .index-list li {
            margin-bottom: 5px;
        }

        .index-list a {
            color: #3b82f6;
            text-decoration: none;
        }

        /* Resumen Ejecutivo */
        .summary-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 20px;
            margin-bottom: 20px;
        }

        .summary-card {
            border: 1px solid #e5e7eb;
            border-radius: 8px;
            padding: 15px;
            background: white;
        }

        .summary-card h3 {
            font-size: 14px;
            color: #374151;
            margin-bottom: 10px;
            border-bottom: 1px solid #e5e7eb;
            padding-bottom: 5px;
        }

        .metric-item {
            display: flex;
            justify-content: space-between;
            margin-bottom: 8px;
            padding: 5px 0;
        }

        .metric-label {
            font-weight: 500;
            color: #6b7280;
        }

        .metric-value {
            font-weight: bold;
            color: #1f2937;
        }

        .metric-value.positive {
            color: #059669;
        }

        .metric-value.warning {
            color: #d97706;
        }

        .metric-value.danger {
            color: #dc2626;
        }

        /* KPIs Detallados */
        .kpi-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 15px;
        }

        .kpi-table th,
        .kpi-table td {
            border: 1px solid #e5e7eb;
            padding: 8px;
            text-align: left;
        }

        .kpi-table th {
            background-color: #f9fafb;
            font-weight: bold;
            color: #374151;
        }

        /* Insights y Recomendaciones */
        .insights-list,
        .recommendations-list {
            margin-top: 15px;
        }

        .insight-item,
        .recommendation-item {
            background: #f0f9ff;
            border-left: 4px solid #3b82f6;
            padding: 12px;
            margin-bottom: 10px;
            border-radius: 0 4px 4px 0;
        }

        .recommendation-item {
            background: #fef3c7;
            border-left-color: #f59e0b;
        }

        /* Header y Footer para PDF */
        @page {
            margin: 1cm;
            size: A4;
        }

        .header-template {
            font-size: 9px;
            color: #6b7280;
            text-align: center;
            border-bottom: 1px solid #e5e7eb;
            padding-bottom: 5px;
            margin-bottom: 10px;
        }

        .footer-template {
            font-size: 9px;
            color: #6b7280;
            text-align: center;
            border-top: 1px solid #e5e7eb;
            padding-top: 5px;
            margin-top: 10px;
        }
    `;
  }

  /**
   * Generar template de header para PDF
   */
  private getHeaderTemplate(): string {
    return `
      <div class="header-template">
        <span>Reporte Ejecutivo DobackSoft</span>
      </div>
    `;
  }

  /**
   * Generar template de footer para PDF
   */
  private getFooterTemplate(): string {
    return `
      <div class="footer-template">
        <span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>
      </div>
    `;
  }

  /**
   * Generar HTML para resumen de KPIs
   */
  private generateKPISummaryHTML(reportData: ReportData): string {
    const kpis = reportData.kpis as ReportKpis | undefined;
    if (!kpis) return '<div class="summary-card"><h3>KPIs</h3><p>No hay datos disponibles</p></div>';

    return `
      <div class="summary-card">
        <h3>Indicadores Clave de Rendimiento</h3>
        <div class="metric-item">
          <span class="metric-label">Disponibilidad General</span>
          <span class="metric-value">${kpis.disponibilidad || 'N/A'}%</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">Tiempo de Respuesta</span>
          <span class="metric-value">${kpis.tiempo_respuesta || 'N/A'}ms</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">Eficiencia Operativa</span>
          <span class="metric-value positive">${kpis.eficiencia || 'N/A'}%</span>
        </div>
      </div>
    `;
  }

  /**
   * Generar HTML para resumen de estabilidad
   */
  private generateStabilitySummaryHTML(reportData: ReportData): string {
    const stability = reportData.stability as ReportStability | undefined;
    if (!stability) return '<div class="summary-card"><h3>Estabilidad</h3><p>No hay datos disponibles</p></div>';

    const criticalEvents = stability.critical || 0;
    const totalEvents = stability.total_incidents || 0;

    return `
      <div class="summary-card">
        <h3>Análisis de Estabilidad</h3>
        <div class="metric-item">
          <span class="metric-label">Eventos Totales</span>
          <span class="metric-value ${totalEvents > 50 ? 'danger' : totalEvents > 20 ? 'warning' : 'positive'}">${totalEvents}</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">Eventos Críticos</span>
          <span class="metric-value ${criticalEvents > 10 ? 'danger' : criticalEvents > 5 ? 'warning' : 'positive'}">${criticalEvents}</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">Tasa de Estabilidad</span>
          <span class="metric-value positive">${totalEvents === 0 ? '100%' : ((1 - criticalEvents/totalEvents) * 100).toFixed(1) + '%'}</span>
        </div>
      </div>
    `;
  }

  /**
   * Generar HTML para resumen de actividad
   */
  private generateActivitySummaryHTML(reportData: ReportData): string {
    const activity = reportData.activity as ReportActivity | undefined;
    if (!activity) return '<div class="summary-card"><h3>Actividad</h3><p>No hay datos disponibles</p></div>';

    return `
      <div class="summary-card">
        <h3>Actividad Operativa</h3>
        <div class="metric-item">
          <span class="metric-label">Kilómetros Recorridos</span>
          <span class="metric-value positive">${activity.km_total || 0} km</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">Horas de Conducción</span>
          <span class="metric-value">${activity.driving_hours || 0} h</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">Velocidad Promedio</span>
          <span class="metric-value">${activity.average_speed || 0} km/h</span>
        </div>
      </div>
    `;
  }

  /**
   * Generar HTML detallado de KPIs
   */
  private generateKPIDetailsHTML(reportData: ReportData): string {
    const kpis = reportData.kpis as ReportKpis | undefined;
    if (!kpis) return '<p>No hay datos detallados de KPIs disponibles.</p>';

    return `
      <table class="kpi-table">
        <thead>
          <tr>
            <th>Métrica</th>
            <th>Valor</th>
            <th>Estado</th>
            <th>Observaciones</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Disponibilidad del Sistema</td>
            <td>${kpis.disponibilidad || 'N/A'}%</td>
            <td>${(kpis.disponibilidad || 0) >= 99 ? 'Excelente' : (kpis.disponibilidad || 0) >= 95 ? 'Bueno' : 'Requiere Atención'}</td>
            <td>${(kpis.disponibilidad || 0) >= 99 ? 'Sistema funcionando correctamente' : 'Revisar posibles fallos'}</td>
          </tr>
          <tr>
            <td>Tiempo de Respuesta</td>
            <td>${kpis.tiempo_respuesta || 'N/A'}ms</td>
            <td>${(kpis.tiempo_respuesta || 0) <= 100 ? 'Excelente' : (kpis.tiempo_respuesta || 0) <= 500 ? 'Bueno' : 'Requiere Optimización'}</td>
            <td>${(kpis.tiempo_respuesta || 0) <= 100 ? 'Respuesta muy rápida' : 'Considerar optimizaciones'}</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  /**
   * Generar HTML detallado de estabilidad
   */
  private generateStabilityDetailsHTML(reportData: ReportData): string {
    const stability = reportData.stability as ReportStability | undefined;
    if (!stability) return '<p>No hay datos detallados de estabilidad disponibles.</p>';

    return `
      <table class="kpi-table">
        <thead>
          <tr>
            <th>Categoría</th>
            <th>Cantidad</th>
            <th>Porcentaje</th>
            <th>Evaluación</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Eventos Críticos</td>
            <td>${stability.critical || 0}</td>
            <td>${stability.total_incidents ? ((stability.critical || 0) / stability.total_incidents * 100).toFixed(1) : 0}%</td>
            <td>${(stability.critical || 0) > 10 ? 'Alto riesgo - Acción requerida' : 'Manejable'}</td>
          </tr>
          <tr>
            <td>Eventos Moderados</td>
            <td>${stability.moderate || 0}</td>
            <td>${stability.total_incidents ? ((stability.moderate || 0) / stability.total_incidents * 100).toFixed(1) : 0}%</td>
            <td>${(stability.moderate || 0) > 20 ? 'Requiere atención' : 'Aceptable'}</td>
          </tr>
          <tr>
            <td>Eventos Leves</td>
            <td>${stability.light || 0}</td>
            <td>${stability.total_incidents ? ((stability.light || 0) / stability.total_incidents * 100).toFixed(1) : 0}%</td>
            <td>Eventos menores - Monitoreo continuo</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  /**
   * Generar HTML detallado de actividad
   */
  private generateActivityDetailsHTML(reportData: ReportData): string {
    const activity = reportData.activity as ReportActivity | undefined;
    if (!activity) return '<p>No hay datos detallados de actividad disponibles.</p>';

    return `
      <table class="kpi-table">
        <thead>
          <tr>
            <th>Métrica</th>
            <th>Valor</th>
            <th>Evaluación</th>
            <th>Observaciones</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Distancia Total</td>
            <td>${activity.km_total || 0} km</td>
            <td>${(activity.km_total || 0) > 1000 ? 'Alta actividad' : 'Actividad normal'}</td>
            <td>Distancia recorrida en el período</td>
          </tr>
          <tr>
            <td>Horas de Conducción</td>
            <td>${activity.driving_hours || 0} horas</td>
            <td>${(activity.driving_hours || 0) > 40 ? 'Alta utilización' : 'Utilización normal'}</td>
            <td>Tiempo total de operación</td>
          </tr>
          <tr>
            <td>Velocidad Promedio</td>
            <td>${activity.average_speed || 0} km/h</td>
            <td>Referencia operativa</td>
            <td>Velocidad media de desplazamiento</td>
          </tr>
          <tr>
            <td>Salidas de Emergencia</td>
            <td>${activity.emergency_departures || 0}</td>
            <td>${(activity.emergency_departures || 0) > 3 ? 'Requiere revisión' : 'Normal'}</td>
            <td>Activaciones de protocolo de emergencia</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  /**
   * Cerrar navegador al destruir la instancia
   */
  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      logger.info('✅ Navegador Puppeteer cerrado');
    }
  }
}

// Exportar instancia singleton
export const pdfService = new PDFService();