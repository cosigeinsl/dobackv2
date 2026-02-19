export function renderBaseLayout(params: { title: string; body: string; reportToken: string; reportTitle?: string }): string {
    return `
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>${params.title}</title>
        <style>
          :root {
            --ink: #0f172a;
            --muted: #64748b;
            --line: #dbe3ee;
            --line-strong: #cbd5e1;
            --surface: #f8fafc;
            --surface-strong: #eef2f7;
            --brand: #1d4ed8;
            --good: #166534;
            --warn: #9a3412;
            --bad: #991b1b;
          }

          * { box-sizing: border-box; }

          body {
            font-family: Inter, "Segoe UI", Roboto, Arial, sans-serif;
            color: var(--ink);
            margin: 0;
            padding: 24px;
            line-height: 1.4;
            font-size: 11px;
          }

          h1 {
            color: var(--brand);
            margin: 0;
            font-size: 28px;
            letter-spacing: 0.2px;
            line-height: 1.1;
          }

          h2 {
            margin: 6px 0 0;
            font-size: 16px;
            color: var(--ink);
          }

          h3 {
            margin: 0;
            font-size: 10px;
            color: var(--muted);
            text-transform: uppercase;
            letter-spacing: 0.4px;
          }

          p { margin: 6px 0; }

          .token {
            font-size: 1px;
            color: transparent;
            height: 0;
            line-height: 0;
            overflow: hidden;
            display: inline-block;
            max-width: 1px;
          }

          .page-header {
            border-bottom: 2px solid var(--line);
            padding-bottom: 10px;
            margin-bottom: 14px;
          }

          .page-subtitle {
            color: var(--muted);
            margin-top: 3px;
            font-size: 11px;
          }

          .section {
            margin: 0 0 14px;
            padding: 11px;
            border: 1px solid var(--line);
            border-radius: 8px;
            background: #fff;
            break-inside: avoid;
            page-break-inside: avoid;
          }

          .section-head {
            border-bottom: 1px solid var(--line);
            padding-bottom: 7px;
            margin-bottom: 8px;
          }

          .kpi-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 8px;
            margin: 8px 0 2px;
          }

          .kpi {
            border: 1px solid var(--line-strong);
            background: linear-gradient(180deg, #fff 0%, var(--surface) 100%);
            border-radius: 8px;
            padding: 8px;
          }

          .kpi-label {
            font-size: 9.5px;
            color: var(--muted);
            text-transform: uppercase;
            letter-spacing: 0.3px;
            margin-bottom: 2px;
          }

          .kpi-value {
            font-size: 16px;
            font-weight: 700;
            color: var(--ink);
            line-height: 1.15;
          }

          .kpi-delta-up { color: var(--good); }
          .kpi-delta-down { color: var(--bad); }
          .kpi-delta-warn { color: var(--warn); }

          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10.5px;
            page-break-inside: auto;
            table-layout: fixed;
          }

          thead { display: table-header-group; }
          tfoot { display: table-footer-group; }

          tr { break-inside: avoid; page-break-inside: avoid; }

          th, td {
            border: 1px solid var(--line-strong);
            padding: 5px 7px;
            text-align: left;
            vertical-align: top;
            overflow-wrap: anywhere;
          }

          th {
            background: var(--surface-strong);
            font-weight: 700;
          }

          tbody tr:nth-child(even) { background: var(--surface); }
          td.num, th.num { text-align: right; white-space: nowrap; }

          .badge {
            display: inline-block;
            padding: 2px 6px;
            border-radius: 999px;
            font-size: 9px;
            font-weight: 700;
            border: 1px solid transparent;
          }

          .badge-grave { background: #fee2e2; color: #7f1d1d; border-color: #fecaca; }
          .badge-moderada { background: #ffedd5; color: #9a3412; border-color: #fdba74; }
          .badge-leve { background: #fef9c3; color: #854d0e; border-color: #fde047; }
          .badge-info { background: #e0f2fe; color: #0c4a6e; border-color: #7dd3fc; }


          .muted { color: var(--muted); font-size: 10px; }
          .columns { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
          .card { border: 1px solid var(--line); border-radius: 8px; padding: 9px; background: #fff; }
          .hr { margin: 10px 0; border: none; border-top: 1px solid var(--line); }
        </style>
      </head>
      <body>
        <header class="page-header">
          <h1>${params.reportTitle || 'Reporte PDFV2'}</h1>
          <span class="token">${params.reportToken}</span>
          <p class="page-subtitle">DobackSoft StabilSafe V3 - PDFV2</p>
        </header>
        ${params.body}
        <script>window.__PDFV2_READY__ = true;</script>
      </body>
      </html>
    `;
}
