import { PdfV2SessionReportDTO } from '../../types/pdfV2ReportDto';
import { renderTable } from '../widgets/table';
import { renderDeterministicMap } from '../widgets/map';
import { renderBaseLayout } from './baseLayout';

function toRows(events: PdfV2SessionReportDTO['events']) {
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

export function renderSessionReportHtml(params: {
    report: PdfV2SessionReportDTO;
    route: Array<{ lat: number; lng: number }>;
}): string {
    const { report, route } = params;
    const stabilityEvents = report.events.filter((e) => e.category === 'stability');
    const speedEvents = report.events.filter((e) => e.category === 'speed');
    const geofenceEvents = report.events.filter((e) => e.category === 'geofence');

    const body = `
      <section class="section">
        <div class="section-head">
          <h3>Resumen <span class="token">PDFV2_SESSION_REPORT</span></h3>
          <h2>Resumen de sesion</h2>
        </div>
        <p><strong>Vehiculo:</strong> ${report.vehicleLabel}</p>
        <p class="muted">Sesion ${report.sessionId}</p>
        <div class="kpi-grid">
          <div class="kpi"><div class="kpi-label">Distancia</div><div class="kpi-value">${report.metrics.distanceKm.toFixed(2)} km</div></div>
          <div class="kpi"><div class="kpi-label">Duracion</div><div class="kpi-value">${Math.round(report.metrics.durationSeconds / 60)} min</div></div>
          <div class="kpi"><div class="kpi-label">Eventos</div><div class="kpi-value">${report.metrics.totalEvents}</div></div>
          <div class="kpi"><div class="kpi-label">Estabilidad</div><div class="kpi-value">${report.metrics.totalStabilityEvents}</div></div>
          <div class="kpi"><div class="kpi-label">Velocidad</div><div class="kpi-value">${report.metrics.totalSpeedEvents}</div></div>
          <div class="kpi"><div class="kpi-label">Geocercas</div><div class="kpi-value">${report.metrics.totalGeofenceEvents}</div></div>
        </div>
        <hr class="hr" />
        <p><strong>Distancia:</strong> ${report.metrics.distanceKm.toFixed(2)} km <span class="token">DISTANCE_SOURCE_${report.metrics.distanceSource}</span></p>
        <p class="muted">${report.metrics.distanceNote || ''}</p>
        <p><strong>Rotativo:</strong> ${report.metrics.rotativo.secondsOn}s / ${report.metrics.rotativo.totalSeconds}s (${report.metrics.rotativo.source})</p>
        <p class="muted">${report.metrics.rotativo.note || ''}</p>
      </section>

      ${renderDeterministicMap(route, 'SECTION_MAP')}

      ${renderTable({
          token: 'SECTION_STABILITY',
          title: 'Tabla Estabilidad',
          headers: ['Hora', 'Tipo', 'Severidad', 'Ubicacion', 'Velocidad'],
          rows: toRows(stabilityEvents),
          emptyMessage: '0 eventos de estabilidad'
      })}

      ${renderTable({
          token: 'SECTION_SPEED',
          title: 'Tabla Velocidad',
          headers: ['Hora', 'Tipo', 'Severidad', 'Ubicacion', 'Velocidad'],
          rows: toRows(speedEvents),
          emptyMessage: '0 eventos de velocidad'
      })}

      ${renderTable({
          token: 'SECTION_GEOFENCE',
          title: 'Tabla Geocercas',
          headers: ['Hora', 'Tipo', 'Severidad', 'Ubicacion', 'Velocidad'],
          rows: toRows(geofenceEvents),
          emptyMessage: '0 eventos de geocercas'
      })}
    `;

    return renderBaseLayout({
        title: `PDFV2 Session ${report.sessionId}`,
        reportToken: 'PDFV2_SESSION_REPORT',
        reportTitle: 'Reporte de sesion',
        body
    });
}
