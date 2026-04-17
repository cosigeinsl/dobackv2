import React, { useState, useCallback } from 'react';

interface TestEvent {
  id: number;
  horaReal: string;
  tipo: string;
  descripcion: string;
  horaHums: string;
  deltaMs: string;
  ok: boolean;
}

interface RotativoEntry {
  id: number;
  accion: string;
  horaReal: string;
  horaHums: string;
  deltaMs: string;
  ok: boolean;
}

interface GnssIncident {
  id: number;
  horaPerdida: string;
  horaRecuperacion: string;
  duracion: string;
  causa: string;
  prevista: boolean;
}

interface PostTestCheck {
  label: string;
  checked: boolean;
  observaciones: string;
}

interface CotejoRow {
  verificacion: string;
  umbral: string;
  valorObtenido: string;
  resultado: 'PASS' | 'FAIL' | '';
}

interface TestChecklist {
  // Section 1: Identification
  idTrayecto: string;
  casoPrueba: string;
  fecha: string;
  vehiculo: string;
  fwDoback: string;
  fwHums: string;
  ingeniero: string;
  conductor: string;
  rutaPrevista: string;
  meteorologia: string;
  // Section 2: Pre-test
  preTestChecks: { label: string; checked: boolean; observaciones: string }[];
  horaUtcHums: string;
  horaUtcReal: string;
  desviacion: string;
  // Section 3: Times
  arranqueReal: string;
  arranqueHums: string;
  paradaReal: string;
  paradaHums: string;
  duracionReal: string;
  duracionHums: string;
  deltaDuracion: string;
  // Section 4: Events
  eventos: TestEvent[];
  // Section 5: Rotativos
  rotativos: RotativoEntry[];
  espurios: string;
  // Section 6: GNSS
  gnssIncidents: GnssIncident[];
  // Section 7: Special scenarios
  arranqueFrio: boolean;
  arranqueFrioData: string;
  reinicioMarcha: boolean;
  reinicioMarchaData: string;
  cruceMedianoche: boolean;
  cruceMedianocheData: string;
  cambioDst: boolean;
  cambioDstData: string;
  // Section 8: Post-test
  postTestChecks: PostTestCheck[];
  // Section 9: Cotejo
  cotejo: CotejoRow[];
  // Section 10: Observations
  observaciones: string;
  // Section 11: Verdict
  veredicto: 'PASS' | 'FAIL' | 'PARCIAL' | '';
}

const DEFAULT_PRE_TEST_CHECKS = [
  'Firmware verificado y coincide con el registrado',
  'Almacenamiento Hums con espacio suficiente (>= 2x estimación)',
  'Logger externo encendido y sincronizado con GNSS/NTP',
  'Cámara de vídeo con hora GNSS visible y grabando',
  'Herramienta CAN conectada y recibiendo datos (si aplica)',
  'Señal de rotativos funcional (test rápido ON/OFF)',
  'Fix GNSS del Hums obtenido (o documentado como cold start)',
];

const DEFAULT_POST_TEST_CHECKS = [
  'Archivo de datos Hums presente y no vacío',
  'Nombre sigue convención: YYYYMMDD_HHMMSS_TRIP-XXX_TC-YYY.ext',
  'Datos de logger externo exportados y nombrados',
  'Vídeo detenido y guardado correctamente',
  'Log CANalyzer exportado (si aplica)',
  'Verificación rápida: metadatos contienen start_ts y end_ts',
  'Nº de eventos en vistazo rápido ≈ nº de eventos provocados',
  'Todos los archivos copiados a soporte de backup',
];

const DEFAULT_COTEJO: CotejoRow[] = [
  { verificacion: 'Δ hora arranque (real vs Hums)', umbral: '<= 2 s', valorObtenido: '', resultado: '' },
  { verificacion: 'Δ hora fin (real vs Hums)', umbral: '<= 2 s', valorObtenido: '', resultado: '' },
  { verificacion: 'Δ duración (real vs metadatos)', umbral: '<= 3 s', valorObtenido: '', resultado: '' },
  { verificacion: 'Coherencia primer/último ts vs trip markers', umbral: '<= 5 s', valorObtenido: '', resultado: '' },
  { verificacion: 'Monotonicidad de timestamps', umbral: '0 inversiones', valorObtenido: '', resultado: '' },
  { verificacion: 'Gap máximo individual', umbral: '<= 5 s', valorObtenido: '', resultado: '' },
  { verificacion: 'Gap acumulado vs duración total', umbral: '<= 2%', valorObtenido: '', resultado: '' },
  { verificacion: 'Eventos estabilidad: detectados vs provocados', umbral: '100%', valorObtenido: '', resultado: '' },
  { verificacion: 'Eventos estabilidad: duplicados', umbral: '0', valorObtenido: '', resultado: '' },
  { verificacion: 'Latencia media eventos (ts Hums vs real)', umbral: '<= 500 ms', valorObtenido: '', resultado: '' },
  { verificacion: 'Rotativos: transiciones correctas', umbral: '100%', valorObtenido: '', resultado: '' },
  { verificacion: 'Rotativos: eventos espurios', umbral: '0', valorObtenido: '', resultado: '' },
  { verificacion: 'GPS: precisión CEP50 (si aplica)', umbral: '<= 2.5 m', valorObtenido: '', resultado: '' },
  { verificacion: 'CAN: IDs presentes vs esperados', umbral: '100%', valorObtenido: '', resultado: '' },
  { verificacion: 'CAN: pérdida de frames', umbral: '<= 0.1%', valorObtenido: '', resultado: '' },
  { verificacion: 'TIME_SYNC presente (si cold start)', umbral: 'Obligatorio', valorObtenido: '', resultado: '' },
];

function createEmptyChecklist(): TestChecklist {
  return {
    idTrayecto: '', casoPrueba: '', fecha: new Date().toISOString().split('T')[0],
    vehiculo: '', fwDoback: '', fwHums: '', ingeniero: '', conductor: '',
    rutaPrevista: '', meteorologia: '',
    preTestChecks: DEFAULT_PRE_TEST_CHECKS.map(l => ({ label: l, checked: false, observaciones: '' })),
    horaUtcHums: '', horaUtcReal: '', desviacion: '',
    arranqueReal: '', arranqueHums: '', paradaReal: '', paradaHums: '',
    duracionReal: '', duracionHums: '', deltaDuracion: '',
    eventos: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, horaReal: '', tipo: '', descripcion: '', horaHums: '', deltaMs: '', ok: false })),
    rotativos: Array.from({ length: 6 }, (_, i) => ({ id: i + 1, accion: 'ON / OFF', horaReal: '', horaHums: '', deltaMs: '', ok: false })),
    espurios: '',
    gnssIncidents: Array.from({ length: 3 }, (_, i) => ({ id: i + 1, horaPerdida: '', horaRecuperacion: '', duracion: '', causa: '', prevista: false })),
    arranqueFrio: false, arranqueFrioData: '',
    reinicioMarcha: false, reinicioMarchaData: '',
    cruceMedianoche: false, cruceMedianocheData: '',
    cambioDst: false, cambioDstData: '',
    postTestChecks: DEFAULT_POST_TEST_CHECKS.map(l => ({ label: l, checked: false, observaciones: '' })),
    cotejo: DEFAULT_COTEJO.map(r => ({ ...r })),
    observaciones: '',
    veredicto: '',
  };
}

const STORAGE_KEY = 'doback-test-checklists';

function loadChecklists(): { id: string; name: string; data: TestChecklist; createdAt: string }[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch { return []; }
}

function saveChecklists(list: { id: string; name: string; data: TestChecklist; createdAt: string }[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

const sectionStyle: React.CSSProperties = { marginBottom: 24, background: '#fff', borderRadius: 8, padding: 16, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' };
const headerStyle: React.CSSProperties = { background: '#1a3a5c', color: '#fff', padding: '6px 12px', borderRadius: 4, fontSize: 14, fontWeight: 'bold', marginBottom: 12 };
const inputStyle: React.CSSProperties = { border: '1px solid #ccc', padding: '4px 8px', borderRadius: 4, fontSize: 13, width: '100%', boxSizing: 'border-box' };
const labelStyle: React.CSSProperties = { fontWeight: 'bold', fontSize: 12, color: '#1a3a5c', background: '#f5f7fa', padding: '4px 8px' };

export default function TestChecklistPage() {
  const [checklists, setChecklists] = useState(loadChecklists);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [data, setData] = useState<TestChecklist>(createEmptyChecklist());

  const active = checklists.find(c => c.id === activeId);

  const update = useCallback((partial: Partial<TestChecklist>) => {
    setData(prev => {
      const next = { ...prev, ...partial };
      if (activeId) {
        const updated = checklists.map(c => c.id === activeId ? { ...c, data: next } : c);
        setChecklists(updated);
        saveChecklists(updated);
      }
      return next;
    });
  }, [activeId, checklists]);

  const createNew = () => {
    const id = crypto.randomUUID();
    const name = `TRIP-${String(checklists.length + 1).padStart(3, '0')}`;
    const newChecklist = { id, name, data: createEmptyChecklist(), createdAt: new Date().toISOString() };
    const updated = [newChecklist, ...checklists];
    setChecklists(updated);
    saveChecklists(updated);
    setActiveId(id);
    setData(newChecklist.data);
  };

  const openChecklist = (id: string) => {
    const found = checklists.find(c => c.id === id);
    if (found) { setActiveId(id); setData(found.data); }
  };

  const exportPdf = () => { window.print(); };

  // List view
  if (!activeId) {
    return (
      <div style={{ maxWidth: 900, margin: '0 auto', padding: 20 }}>
        <h1 style={{ color: '#1a3a5c', marginBottom: 8 }}>Checklist de Recorrido — DOBACK HUMS</h1>
        <p style={{ color: '#666', fontSize: 13, marginBottom: 20 }}>Ref: TP-DBHM-2026-001</p>
        <button onClick={createNew} style={{ background: '#1a3a5c', color: '#fff', border: 'none', borderRadius: 6, padding: '10px 24px', fontSize: 14, cursor: 'pointer', marginBottom: 24 }}>
          + Nuevo checklist de prueba
        </button>
        {checklists.length === 0 && <p style={{ color: '#999' }}>No hay checklists creados. Crea uno nuevo para empezar.</p>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {checklists.map(c => {
            const passCount = c.data.cotejo.filter(r => r.resultado === 'PASS').length;
            const failCount = c.data.cotejo.filter(r => r.resultado === 'FAIL').length;
            return (
              <div key={c.id} onClick={() => openChecklist(c.id)} style={{ cursor: 'pointer', padding: 12, background: '#fff', borderRadius: 8, boxShadow: '0 1px 3px rgba(0,0,0,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>{c.name}</strong> — {c.data.vehiculo || 'Sin vehículo'} — {c.data.fecha || 'Sin fecha'}
                  <div style={{ fontSize: 11, color: '#888' }}>Creado: {new Date(c.createdAt).toLocaleString('es-ES')}</div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  {passCount > 0 && <span style={{ background: '#4caf50', color: '#fff', padding: '2px 8px', borderRadius: 4, fontSize: 11 }}>{passCount} PASS</span>}
                  {failCount > 0 && <span style={{ background: '#f44336', color: '#fff', padding: '2px 8px', borderRadius: 4, fontSize: 11 }}>{failCount} FAIL</span>}
                  <span style={{ background: c.data.veredicto === 'PASS' ? '#4caf50' : c.data.veredicto === 'FAIL' ? '#f44336' : c.data.veredicto === 'PARCIAL' ? '#ff9800' : '#ccc', color: '#fff', padding: '4px 12px', borderRadius: 4, fontSize: 12, fontWeight: 'bold' }}>
                    {c.data.veredicto || 'PENDIENTE'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Detail view
  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: 20, fontSize: 13 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <button onClick={() => setActiveId(null)} style={{ background: '#eee', border: 'none', borderRadius: 4, padding: '6px 16px', cursor: 'pointer' }}>← Volver</button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={exportPdf} style={{ background: '#1a3a5c', color: '#fff', border: 'none', borderRadius: 4, padding: '6px 16px', cursor: 'pointer' }}>Imprimir / PDF</button>
        </div>
      </div>

      <h1 style={{ color: '#1a3a5c', marginBottom: 4 }}>CHECKLIST DE RECORRIDO — DOBACK HUMS</h1>
      <p style={{ color: '#666', fontSize: 11, marginBottom: 20 }}>Ref: TP-DBHM-2026-001 | {active?.name}</p>

      {/* Section 1: Identification */}
      <div style={sectionStyle}>
        <div style={headerStyle}>1. IDENTIFICACION DEL ENSAYO</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {[
            ['ID Trayecto', 'idTrayecto'], ['Caso de prueba', 'casoPrueba'],
            ['Fecha', 'fecha'], ['Vehiculo (matricula)', 'vehiculo'],
            ['FW Doback', 'fwDoback'], ['FW Hums', 'fwHums'],
            ['Ingeniero de prueba', 'ingeniero'], ['Conductor', 'conductor'],
          ].map(([label, key]) => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ ...labelStyle, minWidth: 140, flexShrink: 0 }}>{label}</span>
              <input style={inputStyle} value={(data as Record<string, string>)[key] || ''} onChange={e => update({ [key]: e.target.value })} />
            </div>
          ))}
          <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ ...labelStyle, minWidth: 140, flexShrink: 0 }}>Ruta prevista</span>
            <input style={inputStyle} value={data.rutaPrevista} onChange={e => update({ rutaPrevista: e.target.value })} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ ...labelStyle, minWidth: 140, flexShrink: 0 }}>Meteorologia</span>
            <input style={inputStyle} value={data.meteorologia} onChange={e => update({ meteorologia: e.target.value })} />
          </div>
        </div>
      </div>

      {/* Section 2: Pre-test */}
      <div style={sectionStyle}>
        <div style={headerStyle}>2. VERIFICACIONES PRE-TEST</div>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={{ width: 30, textAlign: 'center' }}>OK</th><th>Verificacion</th><th style={{ width: '30%' }}>Observaciones</th></tr></thead>
          <tbody>
            {data.preTestChecks.map((check, i) => (
              <tr key={i} style={{ borderBottom: '1px solid #eee' }}>
                <td style={{ textAlign: 'center' }}>
                  <input type="checkbox" checked={check.checked} onChange={e => {
                    const updated = [...data.preTestChecks];
                    updated[i] = { ...updated[i], checked: e.target.checked };
                    update({ preTestChecks: updated });
                  }} />
                </td>
                <td style={{ padding: 4, fontSize: 12 }}>{check.label}</td>
                <td><input style={inputStyle} value={check.observaciones} onChange={e => {
                  const updated = [...data.preTestChecks];
                  updated[i] = { ...updated[i], observaciones: e.target.value };
                  update({ preTestChecks: updated });
                }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Section 4: Events */}
      <div style={sectionStyle}>
        <div style={headerStyle}>4. REGISTRO DE EVENTOS PROVOCADOS</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead><tr><th>#</th><th>Hora UTC real</th><th>Tipo</th><th>Descripcion / Ubicacion</th><th>Hora Hums</th><th>Δ ms</th><th>OK</th></tr></thead>
          <tbody>
            {data.eventos.map((evt, i) => (
              <tr key={i} style={{ borderBottom: '1px solid #eee' }}>
                <td style={{ textAlign: 'center', width: 24 }}>{evt.id}</td>
                <td><input style={{ ...inputStyle, width: 90 }} value={evt.horaReal} onChange={e => {
                  const updated = [...data.eventos]; updated[i] = { ...updated[i], horaReal: e.target.value }; update({ eventos: updated });
                }} /></td>
                <td>
                  <select style={{ ...inputStyle, width: 90 }} value={evt.tipo} onChange={e => {
                    const updated = [...data.eventos]; updated[i] = { ...updated[i], tipo: e.target.value }; update({ eventos: updated });
                  }}>
                    <option value="">-</option>
                    <option value="EST">EST</option>
                    <option value="ROT-ON">ROT-ON</option>
                    <option value="ROT-OFF">ROT-OFF</option>
                    <option value="GPS-LOSS">GPS-LOSS</option>
                    <option value="GPS-REC">GPS-REC</option>
                    <option value="RESET">RESET</option>
                    <option value="OTRO">OTRO</option>
                  </select>
                </td>
                <td><input style={inputStyle} value={evt.descripcion} onChange={e => {
                  const updated = [...data.eventos]; updated[i] = { ...updated[i], descripcion: e.target.value }; update({ eventos: updated });
                }} /></td>
                <td><input style={{ ...inputStyle, width: 90 }} value={evt.horaHums} onChange={e => {
                  const updated = [...data.eventos]; updated[i] = { ...updated[i], horaHums: e.target.value }; update({ eventos: updated });
                }} /></td>
                <td><input style={{ ...inputStyle, width: 60 }} value={evt.deltaMs} onChange={e => {
                  const updated = [...data.eventos]; updated[i] = { ...updated[i], deltaMs: e.target.value }; update({ eventos: updated });
                }} /></td>
                <td style={{ textAlign: 'center' }}>
                  <input type="checkbox" checked={evt.ok} onChange={e => {
                    const updated = [...data.eventos]; updated[i] = { ...updated[i], ok: e.target.checked }; update({ eventos: updated });
                  }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Section 9: Cotejo */}
      <div style={sectionStyle}>
        <div style={headerStyle}>9. RESUMEN DE COTEJO CON DATOS</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead><tr><th>Verificacion</th><th style={{ width: 80, textAlign: 'center' }}>Umbral</th><th style={{ width: 120 }}>Valor obtenido</th><th style={{ width: 80 }}>Resultado</th></tr></thead>
          <tbody>
            {data.cotejo.map((row, i) => (
              <tr key={i} style={{ borderBottom: '1px solid #eee' }}>
                <td style={{ padding: 4 }}>{row.verificacion}</td>
                <td style={{ textAlign: 'center', fontWeight: 'bold', fontSize: 11 }}>{row.umbral}</td>
                <td><input style={inputStyle} value={row.valorObtenido} onChange={e => {
                  const updated = [...data.cotejo]; updated[i] = { ...updated[i], valorObtenido: e.target.value }; update({ cotejo: updated });
                }} /></td>
                <td>
                  <select style={{ ...inputStyle, background: row.resultado === 'PASS' ? '#e8f5e9' : row.resultado === 'FAIL' ? '#fce4ec' : '#fff' }}
                    value={row.resultado} onChange={e => {
                    const updated = [...data.cotejo]; updated[i] = { ...updated[i], resultado: e.target.value as 'PASS' | 'FAIL' | '' }; update({ cotejo: updated });
                  }}>
                    <option value="">-</option>
                    <option value="PASS">PASS</option>
                    <option value="FAIL">FAIL</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Section 10: Observations */}
      <div style={sectionStyle}>
        <div style={headerStyle}>10. OBSERVACIONES E INCIDENCIAS</div>
        <textarea style={{ ...inputStyle, minHeight: 100, resize: 'vertical' }} value={data.observaciones} onChange={e => update({ observaciones: e.target.value })} />
      </div>

      {/* Section 11: Verdict */}
      <div style={sectionStyle}>
        <div style={headerStyle}>11. VEREDICTO DEL RECORRIDO</div>
        <div style={{ display: 'flex', gap: 16, justifyContent: 'center', padding: 16 }}>
          {(['PASS', 'FAIL', 'PARCIAL'] as const).map(v => (
            <button key={v} onClick={() => update({ veredicto: v })} style={{
              padding: '12px 32px', fontSize: 16, fontWeight: 'bold', cursor: 'pointer', borderRadius: 8,
              border: data.veredicto === v ? '3px solid #1a3a5c' : '2px solid #ccc',
              background: v === 'PASS' ? '#4caf50' : v === 'FAIL' ? '#f44336' : '#ff9800',
              color: '#fff', opacity: data.veredicto === v ? 1 : 0.5,
            }}>
              {v}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
