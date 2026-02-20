export function renderDeterministicMap(route: Array<{ lat: number; lng: number }>, token: string): string {
    if (!route || route.length < 2) {
        return `
          <section class="section map-fallback">
            <div class="section-head">
              <h3>Mapa <span class="token">${token}</span></h3>
              <h2>Mapa de ruta</h2>
            </div>
            <p><strong>MAP_FALLBACK</strong></p>
            <p class="muted">Ruta no disponible. Mapa esquematico sin base cartografica.</p>
          </section>
        `;
    }

    const width = 640;
    const height = 240;
    const padding = 20;

    const lats = route.map((p) => p.lat);
    const lngs = route.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);

    const latRange = Math.max(maxLat - minLat, 1e-6);
    const lngRange = Math.max(maxLng - minLng, 1e-6);

    const points = route.map((p) => {
        const x = padding + ((p.lng - minLng) / lngRange) * (width - padding * 2);
        const y = height - padding - ((p.lat - minLat) / latRange) * (height - padding * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const start = points[0];
    const end = points[points.length - 1];

    return `
      <section class="section">
        <div class="section-head">
          <h3>Mapa <span class="token">${token}</span></h3>
          <h2>Mapa de ruta</h2>
        </div>
        <p><strong>MAP_AVAILABLE</strong></p>
        <p class="muted">Mapa esquematico (sin base cartografica)</p>
        <svg viewBox="0 0 ${width} ${height}" width="100%" height="240" style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;">
          <polyline fill="none" stroke="#2563eb" stroke-width="2" points="${points.join(' ')}"></polyline>
          <circle cx="${start.split(',')[0]}" cy="${start.split(',')[1]}" r="4" fill="#16a34a"></circle>
          <circle cx="${end.split(',')[0]}" cy="${end.split(',')[1]}" r="4" fill="#dc2626"></circle>
          <text x="8" y="16" font-size="12" fill="#334155">Inicio</text>
          <text x="8" y="32" font-size="12" fill="#334155">Fin</text>
        </svg>
      </section>
    `;
}
