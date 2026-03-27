import { PdfV2ComparatorReportDTO, PdfV2EventDTO } from '../../types/pdfV2ReportDto';
import { renderTable } from '../widgets/table';
import { renderBaseLayout } from './baseLayout';
import { renderDeterministicMap } from '../widgets/map';

function toRows(events: PdfV2EventDTO[]) {
    return events.map((event) => ({
        cells: [
            new Date(event.timestamp).toLocaleString('es-ES'),
            event.type,
            event.severity,
            event.location.address,
            event.metrics?.speedKmh != null ? event.metrics.speedKmh.toFixed(1) : '-'
        ]
    }));
}

function deltaClass(a: number, b: number): string {
    if (a > b) return 'kpi-delta-up';
    if (a < b) return 'kpi-delta-down';
    return 'kpi-delta-warn';
}

function renderSessionSection(label: 'A' | 'B', events: PdfV2EventDTO[]) {
    const stability = events.filter((e) => e.category === 'stability');
    const speed = events.filter((e) => e.category === 'speed');
    const geofence = events.filter((e) => e.category === 'geofence');

    return `
      ${renderTable({
          token: `SECTION_STABILITY_${label}`,
          title: `Estabilidad ${label}`,
          headers: ['Hora', 'Tipo', 'Severidad', 'Ubicacion', 'Velocidad'],
          rows: toRows(stability),
          emptyMessage: `0 eventos de estabilidad ${label}`
      })}
      ${renderTable({
          token: `SECTION_SPEED_${label}`,
          title: `Velocidad ${label}`,
          headers: ['Hora', 'Tipo', 'Severidad', 'Ubicacion', 'Velocidad'],
          rows: toRows(speed),
          emptyMessage: `0 eventos de velocidad ${label}`
      })}
      ${renderTable({
          token: `SECTION_GEOFENCE_${label}`,
          title: `Geocercas ${label}`,
          headers: ['Hora', 'Tipo', 'Severidad', 'Ubicacion', 'Velocidad'],
          rows: toRows(geofence),
          emptyMessage: `0 eventos de geocercas ${label}`
      })}
    `;
}

export function renderComparatorReportHtml(params: {
    report: PdfV2ComparatorReportDTO;
    routeA: Array<{ lat: number; lng: number }>;
    routeB: Array<{ lat: number; lng: number }>;
}): string {
    const { report, routeA, routeB } = params;

    const body = `
      <section class="section">
        <div class="section-head">
          <h3>Resumen comparativo <span class="token">PDFV2_COMPARATOR_REPORT</span></h3>
          <h2>Comparador A/B</h2>
        </div>

        <div class="columns">
          <div class="card">
            <p><strong>Sesion A:</strong> ${report.sessionA.sessionId}</p>
            <p class="muted">${report.sessionA.vehicleLabel}</p>
            <p><strong>Distancia:</strong> ${report.sessionA.metrics.distanceKm.toFixed(2)} km <span class="token">DISTANCE_SOURCE_A_${report.sessionA.metrics.distanceSource}</span></p>
            <p><strong>Rotativo:</strong> ${report.sessionA.metrics.rotativo.secondsOn}s</p>
          </div>
          <div class="card">
            <p><strong>Sesion B:</strong> ${report.sessionB.sessionId}</p>
            <p class="muted">${report.sessionB.vehicleLabel}</p>
            <p><strong>Distancia:</strong> ${report.sessionB.metrics.distanceKm.toFixed(2)} km <span class="token">DISTANCE_SOURCE_B_${report.sessionB.metrics.distanceSource}</span></p>
            <p><strong>Rotativo:</strong> ${report.sessionB.metrics.rotativo.secondsOn}s</p>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi"><div class="kpi-label">Delta Distancia</div><div class="kpi-value ${deltaClass(report.sessionA.metrics.distanceKm, report.sessionB.metrics.distanceKm)}">${(report.sessionA.metrics.distanceKm - report.sessionB.metrics.distanceKm).toFixed(2)} km</div></div>
          <div class="kpi"><div class="kpi-label">Delta Eventos</div><div class="kpi-value ${deltaClass(report.sessionA.metrics.totalEvents, report.sessionB.metrics.totalEvents)}">${report.sessionA.metrics.totalEvents - report.sessionB.metrics.totalEvents}</div></div>
          <div class="kpi"><div class="kpi-label">Delta Rotativo</div><div class="kpi-value ${deltaClass(report.sessionA.metrics.rotativo.secondsOn, report.sessionB.metrics.rotativo.secondsOn)}">${report.sessionA.metrics.rotativo.secondsOn - report.sessionB.metrics.rotativo.secondsOn}s</div></div>
        </div>
      </section>

      ${renderDeterministicMap(routeA, 'SECTION_MAP_A')}
      ${renderDeterministicMap(routeB, 'SECTION_MAP_B')}
      ${renderSessionSection('A', report.sessionA.events)}
      ${renderSessionSection('B', report.sessionB.events)}
    `;

    return renderBaseLayout({
        title: `PDFV2 Comparator ${report.sessionA.sessionId} vs ${report.sessionB.sessionId}`,
        reportToken: 'PDFV2_COMPARATOR_REPORT',
        reportTitle: 'Reporte comparador',
        body
    });
}
