export interface TableRow {
    cells: string[];
}

export function renderTable(params: {
    token: string;
    title: string;
    headers: string[];
    rows: TableRow[];
    emptyMessage: string;
}): string {
    const rows = params.rows.length > 0
        ? params.rows.map((row) => `<tr>${row.cells.map((cell, idx) => `<td class="${idx === row.cells.length - 1 ? 'num' : ''}">${formatCell(cell, idx)}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${params.headers.length}">${escapeHtml(params.emptyMessage)}</td></tr>`;

    return `
      <section class="section">
        <div class="section-head">
          <h3>Seccion de datos <span class="token">${params.token}</span></h3>
          <h2>${escapeHtml(params.title)}</h2>
        </div>
        <table>
          <thead><tr>${params.headers.map((header, idx) => `<th class="${idx === params.headers.length - 1 ? 'num' : ''}">${escapeHtml(header)}</th>`).join('')}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </section>
    `;
}

function formatCell(value: string, index: number): string {
    if (index === 2) {
        const v = String(value ?? '').toLowerCase();
        const klass = v.includes('grave')
            ? 'badge-grave'
            : v.includes('moder')
                ? 'badge-moderada'
                : v.includes('leve')
                    ? 'badge-leve'
                    : 'badge-info';
        return `<span class="badge ${klass}">${escapeHtml(String(value ?? ''))}</span>`;
    }
    return escapeHtml(String(value ?? ''));
}

function escapeHtml(value: string): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
