/**
 * Forensic Manual Upload — checklist TP-DBHM-2026-001 asistido por datos raw.
 *
 * El usuario sube GPS + ESTABILIDAD (+ opcional CAN / ROTATIVO) de una prueba
 * de campo, selecciona una sesión y completa el checklist oficial del plan
 * de pruebas. Los campos que se pueden derivar de los archivos se pre-rellenan
 * automáticamente; el usuario rellena solo lo del cuaderno (ground truth).
 *
 * El cotejo PASS/FAIL de los umbrales se calcula en vivo combinando ambas
 * fuentes. Imprimible como PDF oficial TP-DBHM-2026-001.
 */

import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { apiService } from '../../services/api';
import { FORENSICS_ENDPOINTS } from '../../config/api';
import { logger } from '../../utils/logger';

// ── Tipos del backend ────────────────────────────────────────────────────────
interface StabilityStats {
    firstIso: string;
    lastIso: string;
    samples: number;
    durationSec: number;
    gapMaxSec: number;
    gapCumulativeSec: number;
    monotonicityInversions: number;
    duplicateTimestamps: number;
    siMean: number;
    siMin: number;
    siMax: number;
}

interface GpsStats {
    firstIso: string;
    lastIso: string;
    samples: number;
    fixedSamples: number;
    fixRatioPct: number;
    firstFixIso: string | null;
    ttfSec: number | null;
    coldStart: boolean;
    outages: Array<{ startIso: string; endIso: string; durationSec: number }>;
    cep50m: number | null;
    maxSpeedKmh: number | null;
}

interface AutoCheck {
    id: string;
    label: string;
    threshold: string;
    value: string | number | null;
    passed: 'pass' | 'fail' | 'na' | 'manual';
    section: string;
}

interface RotativoStats {
    firstIso: string;
    lastIso: string;
    samples: number;
    transitions: Array<{ iso: string; from: string; to: string }>;
    transitionsCount: number;
    onPeriods: Array<{ startIso: string; endIso: string; durationSec: number }>;
    onTotalSec: number;
    spuriousCount: number;
    finalState: string;
}

interface DetectedEvent {
    timestampIso: string;
    types: string[];
    severity: 'GRAVE' | 'MODERADA' | 'LEVE';
    siPeak: number;
    sifPeak: number | null;
    rollPeak: number;
    pitchPeak: number;
    durationMs: number;
    sampleCount: number;
}

interface SessionReport {
    sessionNum: number;
    headerIso: string;
    stability: StabilityStats | null;
    gps: GpsStats | null;
    rotativo: RotativoStats | null;
    detectedEvents: DetectedEvent[];
    autoChecks: AutoCheck[];
    artifacts: { coldStart: boolean; reset: boolean; crossMidnight: boolean; dstChange: boolean };
}

interface ManualAnalyzeResponse {
    success: boolean;
    files: Record<'estabilidad' | 'gps' | 'rotativo' | 'can', { name: string; bytes: number } | null>;
    sessions: SessionReport[];
    thresholds: Record<string, number>;
    planRef: string;
}

// ── Ground truth (lo que rellena el usuario del cuaderno) ────────────────────
interface GroundTruth {
    identification: {
        tripId: string; tcCase: string; plate: string;
        fwDoback: string; fwHums: string;
        engineer: string; driver: string;
        plannedRoute: string; weather: string;
    };
    preTest: {
        firmware: boolean; storage: boolean; logger: boolean;
        camera: boolean; can: boolean; rotativo: boolean; gnssFix: boolean;
        realUtc: string; // HH:MM:SS
    };
    times: {
        ignitionOnUtc: string; // HH:MM:SS
        ignitionOffUtc: string;
    };
    // Respuestas del cuaderno por cada evento detectado por Hums (key = timestampIso)
    eventsHumsResponses: Record<string, { realUtc: string; realType: string; note: string }>;
    // Eventos que el conductor hizo pero Hums no detectó (falsos negativos del pipeline)
    events: Array<{
        realUtc: string;
        type: string;
        description: string;
        humsUtc: string;
    }>;
    rotativos: Array<{ action: 'ON' | 'OFF'; realUtc: string; humsUtc: string }>;
    observations: string;
    verdict: 'PASS' | 'FAIL' | 'PARCIAL' | '';
}

const EMPTY_GT: GroundTruth = {
    identification: { tripId: '', tcCase: '', plate: '', fwDoback: '', fwHums: '', engineer: '', driver: '', plannedRoute: '', weather: '' },
    preTest: { firmware: false, storage: false, logger: false, camera: false, can: false, rotativo: false, gnssFix: false, realUtc: '' },
    times: { ignitionOnUtc: '', ignitionOffUtc: '' },
    eventsHumsResponses: {},
    events: [],
    rotativos: [],
    observations: '',
    verdict: '',
};

// ── Helpers ──────────────────────────────────────────────────────────────────
function isoToHms(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}`;
}
function isoToDateStr(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
}
function parseHmsToSeconds(hms: string): number | null {
    const m = hms.match(/^(\d{1,2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/);
    if (!m) return null;
    return parseInt(m[1]) * 3600 + parseInt(m[2]) * 60 + parseInt(m[3]) + (m[4] ? parseFloat('0.' + m[4]) : 0);
}
function isoToSeconds(iso: string | null | undefined): number | null {
    if (!iso) return null;
    const d = new Date(iso);
    return d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds() + d.getUTCMilliseconds() / 1000;
}
function fmtSec(n: number | null): string {
    if (n === null || !Number.isFinite(n)) return '—';
    if (Math.abs(n) < 60) return `${n.toFixed(2)} s`;
    const mins = Math.floor(Math.abs(n) / 60);
    const secs = Math.abs(n) - mins * 60;
    const sign = n < 0 ? '-' : '';
    return `${sign}${mins} min ${secs.toFixed(1)} s`;
}
function bytesToHuman(n: number): string {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

// ── Componente principal ─────────────────────────────────────────────────────
const ForensicManualUpload: React.FC = () => {
    const [stabFile, setStabFile] = useState<File | null>(null);
    const [gpsFile, setGpsFile] = useState<File | null>(null);
    const [rotFile, setRotFile] = useState<File | null>(null);
    const [canFile, setCanFile] = useState<File | null>(null);

    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<ManualAnalyzeResponse | null>(null);
    const [selectedSession, setSelectedSession] = useState<number | null>(null);
    const [gt, setGt] = useState<GroundTruth>(EMPTY_GT);

    const [exportingPdf, setExportingPdf] = useState(false);
    const [saveModalOpen, setSaveModalOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [testId, setTestId] = useState<string | null>(null);
    const [testMeta, setTestMeta] = useState<{ id: string; verdict: string | null; updatedAt: string } | null>(null);
    const [gtSaveStatus, setGtSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const stabInputRef = useRef<HTMLInputElement | null>(null);
    const gpsInputRef = useRef<HTMLInputElement | null>(null);
    const rotInputRef = useRef<HTMLInputElement | null>(null);
    const canInputRef = useRef<HTMLInputElement | null>(null);
    const checklistRef = useRef<HTMLDivElement | null>(null);

    const [searchParams, setSearchParams] = useSearchParams();
    const urlTestId = searchParams.get('testId');

    // Al montar o cuando cambia ?testId=, cargar la prueba persistida desde BD
    useEffect(() => {
        if (!urlTestId) {
            setTestId(null);
            setTestMeta(null);
            return;
        }
        let cancelled = false;
        (async () => {
            try {
                const res = await apiService.get(FORENSICS_ENDPOINTS.MANUAL_TEST_BY_ID(urlTestId));
                const payload = res as unknown as { success: boolean; test?: Record<string, unknown> };
                if (cancelled || !payload?.success || !payload.test) return;
                const t = payload.test;
                const analysis = t.analysisResultJson as ManualAnalyzeResponse | null;
                if (analysis?.sessions) {
                    setResult(analysis);
                    setSelectedSession(analysis.sessions[0]?.sessionNum ?? null);
                }
                const savedGt = t.groundTruthJson as GroundTruth | null;
                if (savedGt) setGt({ ...EMPTY_GT, ...savedGt });
                setTestId(urlTestId);
                setTestMeta({
                    id: urlTestId,
                    verdict: (t.verdict as string | null) ?? null,
                    updatedAt: String(t.updatedAt ?? ''),
                });
            } catch (err) {
                const msg = err instanceof Error ? err.message : 'Error cargando prueba';
                setError(msg);
                logger.error('[ForensicManualUpload] load test failed', { error: msg });
            }
        })();
        return () => { cancelled = true; };
    }, [urlTestId]);

    // Autoguardado del GT con debounce cuando estamos en modo test cargado
    useEffect(() => {
        if (!testId) return;
        setGtSaveStatus('saving');
        const handle = setTimeout(async () => {
            try {
                await apiService.patch(
                    FORENSICS_ENDPOINTS.MANUAL_TEST_GT(testId),
                    {
                        groundTruthJson: gt,
                        verdict: gt.verdict || undefined,
                        observations: gt.observations || undefined,
                    },
                );
                setGtSaveStatus('saved');
            } catch (err) {
                setGtSaveStatus('error');
                logger.error('[ForensicManualUpload] autosave GT failed', { error: String(err) });
            }
        }, 1500);
        return () => clearTimeout(handle);
    }, [gt, testId]);

    const saveAsTest = useCallback(async () => {
        if (!stabFile && !gpsFile) {
            setError('Subí al menos un archivo GPS o ESTABILIDAD antes de guardar.');
            return;
        }
        setSaving(true);
        setError(null);
        try {
            const formData = new FormData();
            if (stabFile) formData.append('estabilidad', stabFile);
            if (gpsFile) formData.append('gps', gpsFile);
            if (rotFile) formData.append('rotativo', rotFile);
            if (canFile) formData.append('can', canFile);
            const id = gt.identification;
            if (id.tripId) formData.append('tripId', id.tripId);
            if (id.tcCase) formData.append('tcCase', id.tcCase);
            if (id.plate) formData.append('plate', id.plate);
            if (id.fwDoback) formData.append('fwDoback', id.fwDoback);
            if (id.fwHums) formData.append('fwHums', id.fwHums);
            if (id.engineer) formData.append('engineer', id.engineer);
            if (id.driver) formData.append('driver', id.driver);
            if (id.plannedRoute) formData.append('plannedRoute', id.plannedRoute);
            if (id.weather) formData.append('weather', id.weather);
            if (gt.observations) formData.append('observations', gt.observations);

            const res = await apiService.post(
                FORENSICS_ENDPOINTS.MANUAL_SAVE,
                formData,
                { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 300000 }
            );
            const payload = res as unknown as { success: boolean; test: { id: string } };
            if (!payload?.success || !payload.test) throw new Error('Respuesta inválida al guardar');

            // Persistir GT completo inmediatamente (el POST /save guarda metadata en columnas, no el blob entero)
            await apiService.patch(
                FORENSICS_ENDPOINTS.MANUAL_TEST_GT(payload.test.id),
                { groundTruthJson: gt },
            );

            // Cambiar URL a modo "test cargado" para que autosave tome relevo
            const next = new URLSearchParams(searchParams);
            next.set('testId', payload.test.id);
            setSearchParams(next, { replace: true });
            setSaveModalOpen(false);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error al guardar la prueba';
            setError(msg);
            logger.error('[ForensicManualUpload] saveAsTest failed', { error: msg });
        } finally {
            setSaving(false);
        }
    }, [stabFile, gpsFile, rotFile, canFile, gt, searchParams, setSearchParams]);

    const runAnalysis = useCallback(async () => {
        setError(null);
        if (!stabFile && !gpsFile) {
            setError('Subí al menos un archivo (GPS o ESTABILIDAD).');
            return;
        }
        const formData = new FormData();
        if (stabFile) formData.append('estabilidad', stabFile);
        if (gpsFile) formData.append('gps', gpsFile);
        if (rotFile) formData.append('rotativo', rotFile);
        if (canFile) formData.append('can', canFile);

        setUploading(true);
        setResult(null);
        setSelectedSession(null);
        try {
            const res = await apiService.post(
                FORENSICS_ENDPOINTS.MANUAL_ANALYZE,
                formData,
                { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 300000 }
            );
            const payload = res as unknown as ManualAnalyzeResponse;
            if (!payload || !payload.success) {
                setError('El análisis falló (respuesta inválida).');
                return;
            }
            setResult(payload);
            if (payload.sessions.length > 0) {
                setSelectedSession(payload.sessions[0].sessionNum);
            }
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error en la subida';
            setError(msg);
            logger.error('[ForensicManualUpload] analyze failed', { error: msg });
        } finally {
            setUploading(false);
        }
    }, [stabFile, gpsFile, rotFile, canFile]);

    const currentSession = useMemo(() => {
        if (!result || selectedSession === null) return null;
        return result.sessions.find(s => s.sessionNum === selectedSession) ?? null;
    }, [result, selectedSession]);

    /**
     * Exporta el checklist a PDF A4 sin cortar filas a la mitad.
     *
     * Estrategia: itera por los top-level children del tp-wrap (cabecera, cada
     * h2+tabla, etc). Cada bloque se captura por separado con html2canvas y se
     * añade al PDF respetando el espacio disponible. Si no cabe → salto limpio.
     * Si un solo bloque excede la página, se parte por altura de píxeles.
     */
    const exportPdf = useCallback(async () => {
        if (!checklistRef.current || !currentSession) return;
        setExportingPdf(true);
        try {
            const container = checklistRef.current;
            const printableEls = (Array.from(container.children) as HTMLElement[])
                .filter(el => !el.classList.contains('no-print'));

            const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
            const pageWidthMm = 210;
            const pageHeightMm = 297;
            const marginMm = 8;
            const contentWidthMm = pageWidthMm - 2 * marginMm;
            const contentHeightMm = pageHeightMm - 2 * marginMm;
            let cursorY = marginMm;

            for (const el of printableEls) {
                const canvas = await html2canvas(el, {
                    scale: 2,
                    backgroundColor: '#ffffff',
                    useCORS: true,
                    logging: false,
                    ignoreElements: (node) => node instanceof HTMLElement && node.classList.contains('no-print'),
                });
                const blockHeightMm = (canvas.height * contentWidthMm) / canvas.width;

                if (blockHeightMm <= contentHeightMm) {
                    const remaining = pageHeightMm - marginMm - cursorY;
                    if (blockHeightMm > remaining && cursorY > marginMm) {
                        pdf.addPage();
                        cursorY = marginMm;
                    }
                    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', marginMm, cursorY, contentWidthMm, blockHeightMm);
                    cursorY += blockHeightMm + 2;
                    continue;
                }

                // Bloque más alto que una página: partir por altura de píxeles
                const pxPerMm = canvas.width / contentWidthMm;
                let yPx = 0;
                while (yPx < canvas.height) {
                    const remaining = pageHeightMm - marginMm - cursorY;
                    if (remaining < 10) {
                        pdf.addPage();
                        cursorY = marginMm;
                    }
                    const availableMm = pageHeightMm - marginMm - cursorY;
                    const chunkHeightPx = Math.min(Math.floor(availableMm * pxPerMm), canvas.height - yPx);
                    const chunkHeightMm = chunkHeightPx / pxPerMm;

                    const chunkCanvas = document.createElement('canvas');
                    chunkCanvas.width = canvas.width;
                    chunkCanvas.height = chunkHeightPx;
                    const ctx = chunkCanvas.getContext('2d');
                    if (!ctx) break;
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, chunkCanvas.width, chunkCanvas.height);
                    ctx.drawImage(canvas, 0, yPx, canvas.width, chunkHeightPx, 0, 0, canvas.width, chunkHeightPx);
                    pdf.addImage(chunkCanvas.toDataURL('image/jpeg', 0.92), 'JPEG', marginMm, cursorY, contentWidthMm, chunkHeightMm);

                    yPx += chunkHeightPx;
                    cursorY += chunkHeightMm + 2;
                    if (yPx < canvas.height) {
                        pdf.addPage();
                        cursorY = marginMm;
                    }
                }
            }

            const date = isoToDateStr(currentSession.headerIso).replace(/\//g, '-');
            pdf.save(`TP-DBHM_sesion_${currentSession.sessionNum}_${date}.pdf`);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error generando PDF';
            logger.error('[ForensicManualUpload] exportPdf failed', { error: msg });
            setError(msg);
        } finally {
            setExportingPdf(false);
        }
    }, [currentSession]);

    // ── Derivados del cotejo (recalcula en vivo con GT + session) ───────────
    const derived = useMemo(() => {
        if (!currentSession) return null;
        const stab = currentSession.stability;
        const gps = currentSession.gps;
        const humsStartIso = stab?.firstIso ?? currentSession.headerIso;
        const humsEndIso = stab?.lastIso ?? null;
        const humsStartSec = isoToSeconds(humsStartIso);
        const humsEndSec = isoToSeconds(humsEndIso);
        const humsDurationSec = stab?.durationSec ?? null;

        const realStartSec = parseHmsToSeconds(gt.times.ignitionOnUtc);
        const realEndSec = parseHmsToSeconds(gt.times.ignitionOffUtc);
        const realDurationSec = (realStartSec !== null && realEndSec !== null) ? realEndSec - realStartSec : null;

        const deltaStart = (realStartSec !== null && humsStartSec !== null) ? humsStartSec - realStartSec : null;
        const deltaEnd = (realEndSec !== null && humsEndSec !== null) ? humsEndSec - realEndSec : null;
        const deltaDuration = (realDurationSec !== null && humsDurationSec !== null) ? humsDurationSec - realDurationSec : null;

        const humsInitialHms = humsStartIso ? isoToHms(humsStartIso) : '—';
        const realInitialSec = parseHmsToSeconds(gt.preTest.realUtc);
        const humsInitialSec = humsStartSec;
        const clockDrift = (realInitialSec !== null && humsInitialSec !== null) ? humsInitialSec - realInitialSec : null;

        return {
            humsStartIso, humsEndIso,
            humsStartHms: humsStartIso ? isoToHms(humsStartIso) : '—',
            humsEndHms: humsEndIso ? isoToHms(humsEndIso) : '—',
            humsDurationSec,
            realDurationSec,
            deltaStart, deltaEnd, deltaDuration,
            humsInitialHms,
            clockDrift,
            hasFix: gps ? gps.fixedSamples > 0 : false,
            ttfSec: gps?.ttfSec ?? null,
            coldStart: gps?.coldStart ?? false,
            gpsOutages: gps?.outages ?? [],
            cep50: gps?.cep50m ?? null,
        };
    }, [currentSession, gt]);

    // ── Render ──────────────────────────────────────────────────────────────
    return (
        <div style={{ padding: 20, fontFamily: 'Arial, sans-serif', fontSize: 12, color: '#1a1a1a', lineHeight: 1.5, maxWidth: 1100, margin: '0 auto' }}>
            <style>{`
                .tp-wrap h2 { font-size: 13px; color: #fff; background: #1a3a5c; padding: 5px 10px; margin: 16px 0 8px; border-radius: 2px; }
                .tp-wrap table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
                .tp-wrap th { border: 1px solid #aaa; padding: 4px 6px; background: #e8eef4; font-size: 11px; color: #1a3a5c; text-align: left; }
                .tp-wrap td { border: 1px solid #aaa; padding: 4px 6px; font-size: 11px; vertical-align: middle; }
                .tp-wrap .lbl { font-weight: bold; background: #f5f7fa; width: 30%; }
                .tp-wrap .wr { background: #fffff5; min-height: 20px; }
                .tp-wrap .wr input:not([type="checkbox"]):not([type="radio"]), .tp-wrap .wr textarea, .tp-wrap .wr select { width: 100%; border: none; background: transparent; font-family: inherit; font-size: 11px; outline: none; }
                .tp-wrap .wr input[type="checkbox"], .tp-wrap .wr input[type="radio"] { width: 16px; height: 16px; margin: 0; cursor: pointer; }
                .tp-wrap .wr textarea { min-height: 60px; resize: vertical; }
                .tp-wrap .auto { background: #e8f5e9; font-weight: 500; color: #1b5e20; }
                .tp-wrap .derived { background: #e3f2fd; font-weight: 500; color: #0d47a1; }
                .tp-wrap .ctr { text-align: center; }
                .tp-wrap .note { font-size: 10px; color: #666; font-style: italic; margin-bottom: 6px; }
                .tp-wrap .warn { background: #fff3e0; border-left: 3px solid #e65100; padding: 5px 8px; font-size: 11px; margin-bottom: 8px; }
                .tp-wrap .pass { background: #c8e6c9; color: #1b5e20; font-weight: bold; }
                .tp-wrap .fail { background: #ffcdd2; color: #b71c1c; font-weight: bold; }
                .tp-wrap .na { background: #eceff1; color: #546e7a; }
                .tp-wrap .manual { background: #fff9c4; color: #827717; }
                .tp-wrap .chk { width: 16px; height: 16px; }
                .tp-wrap h1 { font-size: 17px; color: #1a3a5c; margin-bottom: 2px; }
                .tp-wrap .btn { display: inline-block; padding: 8px 18px; background: #1a3a5c; color: #fff; border: none; border-radius: 4px; font-size: 12px; cursor: pointer; font-weight: bold; margin-right: 8px; }
                .tp-wrap .btn:hover { background: #2a5a8c; }
                .tp-wrap .btn:disabled { background: #999; cursor: not-allowed; }
                .tp-wrap .legend { display: inline-block; padding: 2px 8px; border-radius: 2px; font-size: 10px; margin-right: 6px; }
                @media print {
                    .no-print { display: none !important; }
                    .tp-wrap { padding: 10px; }
                    .tp-wrap .wr input, .tp-wrap .wr textarea { border: none; }
                }
            `}</style>

            <div className="tp-wrap" ref={checklistRef}>
                {/* Cabecera oficial del plan */}
                <div style={{ borderBottom: '3px solid #1a3a5c', paddingBottom: 6, marginBottom: 12, display: 'flex', justifyContent: 'space-between' }}>
                    <div>
                        <h1>CHECKLIST DE RECORRIDO — DOBACK HUMS</h1>
                        <span style={{ fontSize: 10, color: '#666' }}>Hoja de campo · Ref: TP-DBHM-2026-001 · Modo subida manual</span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                        <b style={{ fontSize: 13, color: '#1a3a5c' }}>CHK-REC-{gt.identification.tripId || '____'}</b><br />
                        <span style={{ fontSize: 10, color: '#666' }}>Pre-rellenado automáticamente</span>
                    </div>
                </div>

                {/* Leyenda de colores */}
                <div className="no-print" style={{ marginBottom: 8 }}>
                    <span className="legend auto">AUTO — del archivo</span>
                    <span className="legend manual">MANUAL — del cuaderno</span>
                    <span className="legend derived">DERIVADO — cálculo</span>
                    <span className="legend pass">PASS</span>
                    <span className="legend fail">FAIL</span>
                    <span className="legend na">N/A</span>
                </div>

                {/* ── Zona de subida (sólo visible en modo "nuevo análisis") ── */}
                {!testId && (
                <div className="no-print">
                    <h2>⓪ SUBIDA DE ARCHIVOS RAW</h2>
                    <table>
                        <tbody>
                            <tr>
                                <td className="lbl">ESTABILIDAD (.txt)</td>
                                <td className="wr">
                                    <input ref={stabInputRef} type="file" accept=".txt" onChange={e => setStabFile(e.target.files?.[0] ?? null)} />
                                    {stabFile && <span style={{ marginLeft: 8, color: '#1b5e20' }}>✓ {stabFile.name} ({bytesToHuman(stabFile.size)})</span>}
                                </td>
                            </tr>
                            <tr>
                                <td className="lbl">GPS (.txt)</td>
                                <td className="wr">
                                    <input ref={gpsInputRef} type="file" accept=".txt" onChange={e => setGpsFile(e.target.files?.[0] ?? null)} />
                                    {gpsFile && <span style={{ marginLeft: 8, color: '#1b5e20' }}>✓ {gpsFile.name} ({bytesToHuman(gpsFile.size)})</span>}
                                </td>
                            </tr>
                            <tr>
                                <td className="lbl">ROTATIVO (.txt) — opcional</td>
                                <td className="wr">
                                    <input ref={rotInputRef} type="file" accept=".txt" onChange={e => setRotFile(e.target.files?.[0] ?? null)} />
                                    {rotFile && <span style={{ marginLeft: 8, color: '#1b5e20' }}>✓ {rotFile.name} ({bytesToHuman(rotFile.size)})</span>}
                                </td>
                            </tr>
                            <tr>
                                <td className="lbl">CAN (.txt) — opcional</td>
                                <td className="wr">
                                    <input ref={canInputRef} type="file" accept=".txt" onChange={e => setCanFile(e.target.files?.[0] ?? null)} />
                                    {canFile && <span style={{ marginLeft: 8, color: '#1b5e20' }}>✓ {canFile.name} ({bytesToHuman(canFile.size)})</span>}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                    <button className="btn" onClick={runAnalysis} disabled={uploading || (!stabFile && !gpsFile)}>
                        {uploading ? 'Analizando…' : 'Analizar archivos'}
                    </button>
                    {error && <div className="warn" style={{ marginTop: 8 }}>❌ {error}</div>}
                </div>
                )}

                {testId && testMeta && (
                    <div className="no-print" style={{ background: '#e3f2fd', padding: 10, marginBottom: 12, borderRadius: 4, fontSize: 12 }}>
                        <b>📂 Prueba cargada desde BD</b> · ID {testMeta.id.slice(0, 8)}… · última modif.: {new Date(testMeta.updatedAt).toLocaleString()} · los cambios se autoguardan.
                        <button
                            className="btn"
                            style={{ marginLeft: 12, padding: '4px 12px', fontSize: 11, background: '#757575' }}
                            onClick={() => {
                                const next = new URLSearchParams(searchParams);
                                next.delete('testId');
                                setSearchParams(next, { replace: true });
                                setResult(null);
                                setSelectedSession(null);
                                setGt(EMPTY_GT);
                            }}
                        >
                            Cerrar y subir otra
                        </button>
                    </div>
                )}

                {/* ── Selector de sesión ─────────────────────────────────── */}
                {result && result.sessions.length > 0 && (
                    <div className="no-print">
                        <h2>SESIONES DETECTADAS ({result.sessions.length})</h2>
                        <table>
                            <thead>
                                <tr>
                                    <th className="ctr" style={{ width: 40 }}>Sel.</th>
                                    <th style={{ width: 60 }}>Sesión</th>
                                    <th style={{ width: 100 }}>Inicio</th>
                                    <th style={{ width: 80 }}>Muestras EST</th>
                                    <th style={{ width: 80 }}>Puntos GPS</th>
                                    <th style={{ width: 60 }}>% Fix</th>
                                    <th>Duración EST</th>
                                </tr>
                            </thead>
                            <tbody>
                                {result.sessions.map(s => (
                                    <tr key={s.sessionNum} style={{ cursor: 'pointer', background: s.sessionNum === selectedSession ? '#e3f2fd' : 'transparent' }} onClick={() => setSelectedSession(s.sessionNum)}>
                                        <td className="ctr"><input type="radio" checked={s.sessionNum === selectedSession} onChange={() => setSelectedSession(s.sessionNum)} /></td>
                                        <td><b>#{s.sessionNum}</b></td>
                                        <td>{isoToHms(s.headerIso)}</td>
                                        <td className="ctr">{s.stability?.samples ?? '—'}</td>
                                        <td className="ctr">{s.gps?.samples ?? '—'}</td>
                                        <td className="ctr">{s.gps && typeof s.gps.fixRatioPct === 'number' ? `${s.gps.fixRatioPct.toFixed(0)}%` : '—'}</td>
                                        <td>{s.stability ? fmtSec(s.stability.durationSec) : '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* ── Checklist TP-DBHM (solo si hay sesión seleccionada) ── */}
                {currentSession && derived && (
                    <>
                        {/* ① IDENTIFICACIÓN */}
                        <h2>① IDENTIFICACIÓN DEL ENSAYO</h2>
                        <table>
                            <tbody>
                                <tr>
                                    <td className="lbl">ID Trayecto</td>
                                    <td className="wr"><input value={gt.identification.tripId} onChange={e => setGt(g => ({ ...g, identification: { ...g.identification, tripId: e.target.value } }))} placeholder="TRIP-" /></td>
                                    <td className="lbl">Caso de prueba</td>
                                    <td className="wr"><input value={gt.identification.tcCase} onChange={e => setGt(g => ({ ...g, identification: { ...g.identification, tcCase: e.target.value } }))} placeholder="TC-" /></td>
                                </tr>
                                <tr>
                                    <td className="lbl">Fecha</td>
                                    <td className="wr auto">{isoToDateStr(currentSession.headerIso)}</td>
                                    <td className="lbl">Vehículo (matrícula)</td>
                                    <td className="wr"><input value={gt.identification.plate} onChange={e => setGt(g => ({ ...g, identification: { ...g.identification, plate: e.target.value } }))} /></td>
                                </tr>
                                <tr>
                                    <td className="lbl">FW Doback</td>
                                    <td className="wr"><input value={gt.identification.fwDoback} onChange={e => setGt(g => ({ ...g, identification: { ...g.identification, fwDoback: e.target.value } }))} placeholder="v" /></td>
                                    <td className="lbl">FW Hums</td>
                                    <td className="wr"><input value={gt.identification.fwHums} onChange={e => setGt(g => ({ ...g, identification: { ...g.identification, fwHums: e.target.value } }))} placeholder="v" /></td>
                                </tr>
                                <tr>
                                    <td className="lbl">Ingeniero de prueba</td>
                                    <td className="wr"><input value={gt.identification.engineer} onChange={e => setGt(g => ({ ...g, identification: { ...g.identification, engineer: e.target.value } }))} /></td>
                                    <td className="lbl">Conductor</td>
                                    <td className="wr"><input value={gt.identification.driver} onChange={e => setGt(g => ({ ...g, identification: { ...g.identification, driver: e.target.value } }))} /></td>
                                </tr>
                                <tr>
                                    <td className="lbl">Ruta prevista</td>
                                    <td className="wr" colSpan={3}><input value={gt.identification.plannedRoute} onChange={e => setGt(g => ({ ...g, identification: { ...g.identification, plannedRoute: e.target.value } }))} /></td>
                                </tr>
                                <tr>
                                    <td className="lbl">Meteorología</td>
                                    <td className="wr" colSpan={3}><input value={gt.identification.weather} onChange={e => setGt(g => ({ ...g, identification: { ...g.identification, weather: e.target.value } }))} /></td>
                                </tr>
                            </tbody>
                        </table>

                        {/* ② PRE-TEST */}
                        <h2>② VERIFICACIONES PRE-TEST</h2>
                        <table>
                            <thead>
                                <tr><th className="ctr" style={{ width: 30 }}>✓</th><th>Verificación</th><th style={{ width: '30%' }}>Estado</th></tr>
                            </thead>
                            <tbody>
                                {[
                                    { key: 'firmware' as const, label: 'Firmware verificado y coincide con el registrado' },
                                    { key: 'storage' as const, label: 'Almacenamiento Hums con espacio suficiente (≥ 2× estimación)' },
                                    { key: 'logger' as const, label: 'Logger externo encendido y sincronizado con GNSS/NTP' },
                                    { key: 'camera' as const, label: 'Cámara de vídeo con hora GNSS visible y grabando' },
                                    { key: 'can' as const, label: 'Herramienta CAN conectada y recibiendo datos (si aplica)' },
                                    { key: 'rotativo' as const, label: 'Señal de rotativos funcional (test rápido ON/OFF)' },
                                    { key: 'gnssFix' as const, label: 'Fix GNSS del Hums obtenido (o documentado como cold start)' },
                                ].map(item => (
                                    <tr key={item.key}>
                                        <td className="ctr wr"><input type="checkbox" className="chk" checked={gt.preTest[item.key]} onChange={e => setGt(g => ({ ...g, preTest: { ...g.preTest, [item.key]: e.target.checked } }))} /></td>
                                        <td>{item.label}</td>
                                        <td className={item.key === 'gnssFix' ? (derived.hasFix ? 'wr auto' : 'wr fail') : 'wr'}>
                                            {item.key === 'gnssFix'
                                                ? (derived.hasFix ? `AUTO: Fix obtenido (TTFF ${derived.ttfSec !== null ? derived.ttfSec.toFixed(1) : '—'} s)` : 'AUTO: Sin fix durante la sesión')
                                                : ''}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <table>
                            <tbody>
                                <tr>
                                    <td className="lbl">Hora Hums al iniciar</td>
                                    <td className="wr auto" style={{ width: '20%' }}>{derived.humsInitialHms}</td>
                                    <td className="lbl" style={{ width: '20%' }}>Hora UTC real (cuaderno)</td>
                                    <td className="wr"><input value={gt.preTest.realUtc} onChange={e => setGt(g => ({ ...g, preTest: { ...g.preTest, realUtc: e.target.value } }))} placeholder="HH:MM:SS" /></td>
                                </tr>
                                <tr>
                                    <td className="lbl">Desviación Hums vs real</td>
                                    <td className="wr derived" colSpan={3}>
                                        {derived.clockDrift === null ? '— (completá hora real)' : `${fmtSec(derived.clockDrift)} ${Math.abs(derived.clockDrift) <= 1 ? '✓ ≤ 1 s' : '⚠ > 1 s (documentar)'}`}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        {/* ③ TIEMPOS */}
                        <h2>③ TIEMPOS DE RECORRIDO (GROUND TRUTH)</h2>
                        <div className="warn">⚠ Registrar todos los tiempos en UTC. Los campos AUTO vienen directo del archivo.</div>
                        <table>
                            <thead>
                                <tr><th style={{ width: '32%' }}>Concepto</th><th style={{ width: '24%' }}>Hora UTC real (GT)</th><th style={{ width: '24%' }}>Hora registrada Hums</th><th>Δ (s)</th></tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td className="lbl">🟢 Arranque motor / ignición ON</td>
                                    <td className="wr"><input value={gt.times.ignitionOnUtc} onChange={e => setGt(g => ({ ...g, times: { ...g.times, ignitionOnUtc: e.target.value } }))} placeholder="HH:MM:SS" /></td>
                                    <td className="wr auto">{derived.humsStartHms}</td>
                                    <td className={`wr derived ${derived.deltaStart !== null ? (Math.abs(derived.deltaStart) <= 2 ? 'pass' : 'fail') : ''}`}>{derived.deltaStart !== null ? fmtSec(derived.deltaStart) : '—'}</td>
                                </tr>
                                <tr>
                                    <td className="lbl">🟢 TRIP_START detectado (Hums)</td>
                                    <td className="wr auto" colSpan={2}>{derived.humsStartIso ? isoToHms(derived.humsStartIso) : '—'}</td>
                                    <td className="wr">—</td>
                                </tr>
                                <tr>
                                    <td className="lbl">🔴 Parada motor / ignición OFF</td>
                                    <td className="wr"><input value={gt.times.ignitionOffUtc} onChange={e => setGt(g => ({ ...g, times: { ...g.times, ignitionOffUtc: e.target.value } }))} placeholder="HH:MM:SS" /></td>
                                    <td className="wr auto">{derived.humsEndHms}</td>
                                    <td className={`wr derived ${derived.deltaEnd !== null ? (Math.abs(derived.deltaEnd) <= 2 ? 'pass' : 'fail') : ''}`}>{derived.deltaEnd !== null ? fmtSec(derived.deltaEnd) : '—'}</td>
                                </tr>
                                <tr>
                                    <td className="lbl">🔴 TRIP_END detectado (Hums)</td>
                                    <td className="wr auto" colSpan={2}>{derived.humsEndIso ? isoToHms(derived.humsEndIso) : '—'}</td>
                                    <td className="wr">—</td>
                                </tr>
                            </tbody>
                        </table>
                        <table>
                            <tbody>
                                <tr>
                                    <td className="lbl">Duración real (fin − arranque)</td>
                                    <td className="wr derived">{fmtSec(derived.realDurationSec)}</td>
                                    <td className="lbl">Duración en metadatos Hums</td>
                                    <td className="wr auto">{fmtSec(derived.humsDurationSec)}</td>
                                </tr>
                                <tr>
                                    <td className="lbl">Δ duración (real vs Hums)</td>
                                    <td className={`wr derived ${derived.deltaDuration !== null ? (Math.abs(derived.deltaDuration) <= 3 ? 'pass' : 'fail') : ''}`}>{fmtSec(derived.deltaDuration)}</td>
                                    <td colSpan={2} className="wr">{derived.deltaDuration === null ? '— (completá horas reales)' : Math.abs(derived.deltaDuration) <= 3 ? '✓ ≤ 3 s (PASS)' : '✗ > 3 s (FAIL → investigar)'}</td>
                                </tr>
                            </tbody>
                        </table>

                        {/* ④ EVENTOS PROVOCADOS */}
                        <h2>④ EVENTOS DETECTADOS POR HUMS vs CUADERNO</h2>
                        <p className="note">AUTO: lo que el pipeline de Dobacksoft detectó. MANUAL: lo que vos realmente hiciste. El match se calcula derivado (Δ ≤ 2 s y tipo afín).</p>

                        {currentSession.detectedEvents.length === 0 ? (
                            <div className="warn">El pipeline no detectó ningún evento de estabilidad en esta sesión. Si hiciste maniobras bruscas, añadilas abajo como <b>falsos negativos</b>.</div>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th className="ctr" style={{ width: 24 }}>#</th>
                                        <th style={{ width: 90 }}>Hora Hums</th>
                                        <th style={{ width: 140 }}>Tipo Hums</th>
                                        <th style={{ width: 70 }}>Severidad</th>
                                        <th style={{ width: 90 }}>SI / SIF</th>
                                        <th style={{ width: 90 }}>Hora real (GT)</th>
                                        <th style={{ width: 140 }}>Tipo real (GT)</th>
                                        <th style={{ width: 80 }}>Δ (s)</th>
                                        <th style={{ width: 60 }}>Match</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {currentSession.detectedEvents.map((ev, idx) => {
                                        const resp = gt.eventsHumsResponses[ev.timestampIso] ?? { realUtc: '', realType: '', note: '' };
                                        const humsSec = isoToSeconds(ev.timestampIso);
                                        const realSec = parseHmsToSeconds(resp.realUtc);
                                        const delta = humsSec !== null && realSec !== null ? humsSec - realSec : null;
                                        const typeMatches = resp.realType.trim() !== '' &&
                                            ev.types.some(t => t.toLowerCase().includes(resp.realType.trim().toLowerCase()) ||
                                                               resp.realType.trim().toLowerCase().includes(t.toLowerCase().split('_')[0]));
                                        const timeMatches = delta !== null && Math.abs(delta) <= 2;
                                        const match = resp.realUtc === '' ? 'pending' : (timeMatches && typeMatches ? 'yes' : 'no');
                                        const sevClass = ev.severity === 'GRAVE' ? 'fail' : ev.severity === 'MODERADA' ? 'manual' : 'auto';
                                        return (
                                            <tr key={ev.timestampIso}>
                                                <td className="ctr">{idx + 1}</td>
                                                <td className="wr auto">{isoToHms(ev.timestampIso)}</td>
                                                <td className="wr auto" style={{ fontSize: 10 }}>{ev.types.join(' + ')}</td>
                                                <td className={`ctr wr ${sevClass}`}>{ev.severity}</td>
                                                <td className="wr auto" style={{ fontSize: 10 }}>{ev.siPeak.toFixed(2)} / {ev.sifPeak !== null ? ev.sifPeak.toFixed(2) : '—'}</td>
                                                <td className="wr"><input value={resp.realUtc} placeholder="HH:MM:SS" onChange={e => setGt(g => ({
                                                    ...g,
                                                    eventsHumsResponses: {
                                                        ...g.eventsHumsResponses,
                                                        [ev.timestampIso]: { ...resp, realUtc: e.target.value },
                                                    },
                                                }))} /></td>
                                                <td className="wr"><input value={resp.realType} placeholder="curva/frenada/..." onChange={e => setGt(g => ({
                                                    ...g,
                                                    eventsHumsResponses: {
                                                        ...g.eventsHumsResponses,
                                                        [ev.timestampIso]: { ...resp, realType: e.target.value },
                                                    },
                                                }))} /></td>
                                                <td className={`ctr wr derived ${delta !== null ? (Math.abs(delta) <= 2 ? 'pass' : 'fail') : ''}`}>{delta !== null ? delta.toFixed(1) : '—'}</td>
                                                <td className={`ctr wr ${match === 'yes' ? 'pass' : match === 'no' ? 'fail' : 'manual'}`}>
                                                    {match === 'yes' ? '✓' : match === 'no' ? '✗' : '…'}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )}

                        <h2 style={{ fontSize: 11, background: '#546e7a' }}>④.b Eventos que hiciste pero Hums NO detectó (falsos negativos)</h2>
                        <p className="note">Añadí aquí las maniobras que provocaste pero no aparecen en la lista de arriba. Útil para identificar gaps del pipeline.</p>
                        <table>
                            <thead>
                                <tr>
                                    <th className="ctr" style={{ width: 24 }}>#</th>
                                    <th style={{ width: 90 }}>Hora real</th>
                                    <th style={{ width: 140 }}>Tipo real</th>
                                    <th>Descripción / PK / Ubicación</th>
                                    <th className="no-print" style={{ width: 50 }}></th>
                                </tr>
                            </thead>
                            <tbody>
                                {gt.events.length === 0 ? (
                                    <tr><td colSpan={5} className="wr ctr" style={{ color: '#999', fontStyle: 'italic' }}>Sin falsos negativos reportados</td></tr>
                                ) : gt.events.map((ev, idx) => (
                                    <tr key={idx}>
                                        <td className="ctr">{idx + 1}</td>
                                        <td className="wr"><input value={ev.realUtc} onChange={e => setGt(g => { const evs = [...g.events]; evs[idx] = { ...evs[idx], realUtc: e.target.value }; return { ...g, events: evs }; })} placeholder="HH:MM:SS" /></td>
                                        <td className="wr"><input value={ev.type} onChange={e => setGt(g => { const evs = [...g.events]; evs[idx] = { ...evs[idx], type: e.target.value }; return { ...g, events: evs }; })} placeholder="curva/frenada/..." /></td>
                                        <td className="wr"><input value={ev.description} onChange={e => setGt(g => { const evs = [...g.events]; evs[idx] = { ...evs[idx], description: e.target.value }; return { ...g, events: evs }; })} /></td>
                                        <td className="no-print ctr"><button onClick={() => setGt(g => ({ ...g, events: g.events.filter((_, i) => i !== idx) }))} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#b71c1c' }}>✕</button></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <button className="btn no-print" onClick={() => setGt(g => ({ ...g, events: [...g.events, { realUtc: '', type: '', description: '', humsUtc: '' }] }))}>+ Añadir falso negativo</button>

                        {/* ⑤ ROTATIVOS */}
                        <h2>⑤ REGISTRO DE ROTATIVOS</h2>
                        {!rotFile ? (
                            <div className="warn">Vehículo sin rotativo — sección N/A.</div>
                        ) : currentSession.rotativo ? (
                            <>
                                <table>
                                    <tbody>
                                        <tr>
                                            <td className="lbl">Transiciones ON/OFF detectadas</td>
                                            <td className="wr auto">{currentSession.rotativo.transitionsCount}</td>
                                            <td className="lbl">Tiempo total en ON</td>
                                            <td className="wr auto">{fmtSec(currentSession.rotativo.onTotalSec)}</td>
                                        </tr>
                                        <tr>
                                            <td className="lbl">Eventos espurios (pulsos ON &lt; 1 s)</td>
                                            <td className={`wr ${currentSession.rotativo.spuriousCount === 0 ? 'pass' : 'fail'}`}>{currentSession.rotativo.spuriousCount === 0 ? '0 ✓ PASS' : `${currentSession.rotativo.spuriousCount} ✗ FAIL`}</td>
                                            <td className="lbl">Estado final</td>
                                            <td className={`wr auto`}>{currentSession.rotativo.finalState === '1' ? 'ON' : 'OFF'}</td>
                                        </tr>
                                    </tbody>
                                </table>
                                {currentSession.rotativo.transitions.length > 0 && (
                                    <table>
                                        <thead>
                                            <tr><th className="ctr" style={{ width: 24 }}>#</th><th style={{ width: 120 }}>Hora (auto)</th><th style={{ width: 120 }}>Acción</th><th style={{ width: 120 }}>Hora real (manual)</th><th>Observación</th></tr>
                                        </thead>
                                        <tbody>
                                            {currentSession.rotativo.transitions.map((t, idx) => {
                                                const manualRow = gt.rotativos[idx] ?? { action: t.to === '1' ? 'ON' : 'OFF', realUtc: '', humsUtc: '' };
                                                return (
                                                    <tr key={idx}>
                                                        <td className="ctr">{idx + 1}</td>
                                                        <td className="wr auto">{isoToHms(t.iso)}</td>
                                                        <td className={`wr auto ${t.to === '1' ? 'pass' : ''}`}>{t.from}→{t.to} ({t.to === '1' ? 'ON' : 'OFF'})</td>
                                                        <td className="wr"><input value={manualRow.realUtc} placeholder="HH:MM:SS" onChange={e => setGt(g => {
                                                            const rs = [...g.rotativos];
                                                            while (rs.length <= idx) rs.push({ action: 'ON', realUtc: '', humsUtc: '' });
                                                            rs[idx] = { ...rs[idx], realUtc: e.target.value, action: t.to === '1' ? 'ON' : 'OFF', humsUtc: isoToHms(t.iso) };
                                                            return { ...g, rotativos: rs };
                                                        })} /></td>
                                                        <td className="wr"><input placeholder="nota (opcional)" /></td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                )}
                                {currentSession.rotativo.onPeriods.length > 0 && (
                                    <>
                                        <p className="note">Periodos ON detectados (auto):</p>
                                        <table>
                                            <thead>
                                                <tr><th className="ctr" style={{ width: 24 }}>#</th><th style={{ width: 120 }}>Inicio</th><th style={{ width: 120 }}>Fin</th><th style={{ width: 120 }}>Duración</th><th>Clasificación</th></tr>
                                            </thead>
                                            <tbody>
                                                {currentSession.rotativo.onPeriods.map((p, idx) => (
                                                    <tr key={idx}>
                                                        <td className="ctr">{idx + 1}</td>
                                                        <td className="wr auto">{isoToHms(p.startIso)}</td>
                                                        <td className="wr auto">{isoToHms(p.endIso)}</td>
                                                        <td className="wr auto">{fmtSec(p.durationSec)}</td>
                                                        <td className={`wr ${p.durationSec < 1 ? 'fail' : 'auto'}`}>{p.durationSec < 1 ? '⚠ ESPURIO (<1 s)' : 'operación normal'}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </>
                                )}
                            </>
                        ) : (
                            <div className="warn">Archivo ROTATIVO subido pero sin datos para esta sesión.</div>
                        )}

                        {/* ⑥ GNSS */}
                        <h2>⑥ INCIDENCIAS GNSS DURANTE EL RECORRIDO</h2>
                        {currentSession.gps ? (
                            <table>
                                <thead>
                                    <tr><th className="ctr" style={{ width: 24 }}>#</th><th style={{ width: 100 }}>Hora pérdida (auto)</th><th style={{ width: 100 }}>Hora recuper. (auto)</th><th style={{ width: 80 }}>Duración</th><th>Causa (manual)</th></tr>
                                </thead>
                                <tbody>
                                    {derived.gpsOutages.length === 0 ? (
                                        <tr><td colSpan={5} className="wr auto ctr">AUTO: sin incidencias GNSS detectadas (huecos &gt; 3 s)</td></tr>
                                    ) : (
                                        derived.gpsOutages.map((o, idx) => (
                                            <tr key={idx}>
                                                <td className="ctr">{idx + 1}</td>
                                                <td className="wr auto">{isoToHms(o.startIso)}</td>
                                                <td className="wr auto">{isoToHms(o.endIso)}</td>
                                                <td className="wr auto">{fmtSec(o.durationSec)}</td>
                                                <td className="wr"><input placeholder="túnel, parking, ..." /></td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        ) : (
                            <div className="warn">Sin archivo GPS — sección N/A.</div>
                        )}

                        {/* ⑦ ESCENARIOS ESPECIALES */}
                        <h2>⑦ ESCENARIOS TEMPORALES ESPECIALES</h2>
                        <table>
                            <thead>
                                <tr><th style={{ width: '26%' }}>Escenario</th><th className="ctr" style={{ width: 35 }}>¿?</th><th>Datos registrados</th></tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td className="lbl">Arranque en frío (sin GNSS)</td>
                                    <td className={`ctr wr ${derived.coldStart ? 'auto' : ''}`}>{derived.coldStart ? '☑' : '☐'}</td>
                                    <td className="wr auto">
                                        {currentSession.gps
                                            ? `TTFF: ${derived.ttfSec !== null ? derived.ttfSec.toFixed(1) + ' s' : 'sin fix'} · Primer fix: ${currentSession.gps.firstFixIso ? isoToHms(currentSession.gps.firstFixIso) : '—'}`
                                            : '—'}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="lbl">Reinicio Hums en marcha</td>
                                    <td className="ctr wr">☐</td>
                                    <td className="wr">(manual — completar si aplica)</td>
                                </tr>
                                <tr>
                                    <td className="lbl">Cruce de medianoche</td>
                                    <td className={`ctr wr ${currentSession.artifacts.crossMidnight ? 'auto' : ''}`}>{currentSession.artifacts.crossMidnight ? '☑' : '☐'}</td>
                                    <td className="wr auto">{currentSession.artifacts.crossMidnight ? 'AUTO: detectado cambio de fecha en la sesión' : '—'}</td>
                                </tr>
                                <tr>
                                    <td className="lbl">Cambio DST</td>
                                    <td className="ctr wr">☐</td>
                                    <td className="wr">(manual — verificar si la sesión cruza el cambio de horario)</td>
                                </tr>
                            </tbody>
                        </table>

                        {/* ⑧ POST-TEST */}
                        <h2>⑧ VERIFICACIONES POST-TEST</h2>
                        <table>
                            <thead>
                                <tr><th className="ctr" style={{ width: 30 }}>✓</th><th>Verificación</th><th style={{ width: '28%' }}>Estado</th></tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td className={`ctr wr ${currentSession.stability && currentSession.stability.samples > 0 ? 'auto' : 'fail'}`}>
                                        {currentSession.stability && currentSession.stability.samples > 0 ? '☑' : '☐'}
                                    </td>
                                    <td>Archivo de datos Hums presente y no vacío</td>
                                    <td className="wr auto">{currentSession.stability ? `${currentSession.stability.samples} muestras EST` : 'sin datos'}</td>
                                </tr>
                                <tr>
                                    <td className="ctr wr">☐</td>
                                    <td>Nombre sigue convención: YYYYMMDD_HHMMSS_TRIP-XXX_TC-YYY.ext</td>
                                    <td className="wr">(manual)</td>
                                </tr>
                                <tr>
                                    <td className={`ctr wr auto`}>☑</td>
                                    <td>Metadatos contienen start_ts y end_ts</td>
                                    <td className="wr auto">AUTO: {currentSession.stability ? `${isoToHms(currentSession.stability.firstIso)} → ${isoToHms(currentSession.stability.lastIso)}` : '—'}</td>
                                </tr>
                            </tbody>
                        </table>

                        {/* ⑨ COTEJO POSTPROCESO */}
                        <h2>⑨ RESUMEN DE COTEJO CON DATOS</h2>
                        <table>
                            <thead>
                                <tr><th style={{ width: '42%' }}>Verificación</th><th className="ctr" style={{ width: '12%' }}>Umbral</th><th style={{ width: '30%' }}>Valor obtenido</th><th style={{ width: '12%' }}>Resultado</th></tr>
                            </thead>
                            <tbody>
                                {/* Filas automáticas del backend */}
                                {currentSession.autoChecks.map(check => (
                                    <tr key={check.id}>
                                        <td>{check.label}</td>
                                        <td className="ctr"><b>{check.threshold}</b></td>
                                        <td className="wr auto">{check.value === null ? '—' : String(check.value)}</td>
                                        <td className={`ctr wr ${check.passed}`}>{check.passed === 'pass' ? '✓ PASS' : check.passed === 'fail' ? '✗ FAIL' : check.passed === 'na' ? 'N/A' : 'manual'}</td>
                                    </tr>
                                ))}
                                {/* Filas derivadas (con GT) */}
                                <tr>
                                    <td>Δ hora arranque (real vs Hums)</td>
                                    <td className="ctr"><b>≤ 2 s</b></td>
                                    <td className="wr derived">{fmtSec(derived.deltaStart)}</td>
                                    <td className={`ctr wr ${derived.deltaStart === null ? 'manual' : (Math.abs(derived.deltaStart) <= 2 ? 'pass' : 'fail')}`}>{derived.deltaStart === null ? 'falta GT' : (Math.abs(derived.deltaStart) <= 2 ? '✓ PASS' : '✗ FAIL')}</td>
                                </tr>
                                <tr>
                                    <td>Δ hora fin (real vs Hums)</td>
                                    <td className="ctr"><b>≤ 2 s</b></td>
                                    <td className="wr derived">{fmtSec(derived.deltaEnd)}</td>
                                    <td className={`ctr wr ${derived.deltaEnd === null ? 'manual' : (Math.abs(derived.deltaEnd) <= 2 ? 'pass' : 'fail')}`}>{derived.deltaEnd === null ? 'falta GT' : (Math.abs(derived.deltaEnd) <= 2 ? '✓ PASS' : '✗ FAIL')}</td>
                                </tr>
                                <tr>
                                    <td>Δ duración (real vs metadatos)</td>
                                    <td className="ctr"><b>≤ 3 s</b></td>
                                    <td className="wr derived">{fmtSec(derived.deltaDuration)}</td>
                                    <td className={`ctr wr ${derived.deltaDuration === null ? 'manual' : (Math.abs(derived.deltaDuration) <= 3 ? 'pass' : 'fail')}`}>{derived.deltaDuration === null ? 'falta GT' : (Math.abs(derived.deltaDuration) <= 3 ? '✓ PASS' : '✗ FAIL')}</td>
                                </tr>
                                {(() => {
                                    const humsTotal = currentSession.detectedEvents.length;
                                    const respondedMatches = currentSession.detectedEvents.filter(ev => {
                                        const resp = gt.eventsHumsResponses[ev.timestampIso];
                                        if (!resp || !resp.realUtc) return false;
                                        const humsSec = isoToSeconds(ev.timestampIso);
                                        const realSec = parseHmsToSeconds(resp.realUtc);
                                        if (humsSec === null || realSec === null) return false;
                                        return Math.abs(humsSec - realSec) <= 2;
                                    }).length;
                                    const falseNegatives = gt.events.filter(e => e.realUtc).length;
                                    const totalReal = respondedMatches + falseNegatives;
                                    const matchPct = humsTotal > 0 ? (respondedMatches / humsTotal) * 100 : null;
                                    const ready = totalReal > 0 || humsTotal > 0;
                                    return (
                                        <>
                                            <tr>
                                                <td>Eventos Hums detectados vs reales</td>
                                                <td className="ctr"><b>100 %</b></td>
                                                <td className="wr derived">{respondedMatches} / {humsTotal} Hums confirmados · {falseNegatives} falsos negativos</td>
                                                <td className={`ctr wr ${!ready ? 'manual' : (matchPct !== null && matchPct === 100 && falseNegatives === 0 ? 'pass' : 'fail')}`}>
                                                    {!ready ? 'falta GT' : (matchPct !== null && matchPct === 100 && falseNegatives === 0 ? '✓ PASS' : '✗ FAIL')}
                                                </td>
                                            </tr>
                                            <tr>
                                                <td>Latencia media eventos Hums vs real</td>
                                                <td className="ctr"><b>≤ 500 ms</b></td>
                                                <td className="wr derived">{(() => {
                                                    const deltas: number[] = [];
                                                    for (const ev of currentSession.detectedEvents) {
                                                        const resp = gt.eventsHumsResponses[ev.timestampIso];
                                                        if (!resp?.realUtc) continue;
                                                        const hs = isoToSeconds(ev.timestampIso);
                                                        const rs = parseHmsToSeconds(resp.realUtc);
                                                        if (hs !== null && rs !== null) deltas.push(Math.abs(hs - rs) * 1000);
                                                    }
                                                    if (deltas.length === 0) return '— (sin GT rellenado)';
                                                    const avg = deltas.reduce((s, d) => s + d, 0) / deltas.length;
                                                    return `${avg.toFixed(0)} ms (n=${deltas.length})`;
                                                })()}</td>
                                                <td className={`ctr wr manual`}>{(() => {
                                                    const deltas: number[] = [];
                                                    for (const ev of currentSession.detectedEvents) {
                                                        const resp = gt.eventsHumsResponses[ev.timestampIso];
                                                        if (!resp?.realUtc) continue;
                                                        const hs = isoToSeconds(ev.timestampIso);
                                                        const rs = parseHmsToSeconds(resp.realUtc);
                                                        if (hs !== null && rs !== null) deltas.push(Math.abs(hs - rs) * 1000);
                                                    }
                                                    if (deltas.length === 0) return 'falta GT';
                                                    const avg = deltas.reduce((s, d) => s + d, 0) / deltas.length;
                                                    return avg <= 500 ? '✓ PASS' : '✗ FAIL';
                                                })()}</td>
                                            </tr>
                                        </>
                                    );
                                })()}
                            </tbody>
                        </table>

                        {/* ⑩ OBSERVACIONES */}
                        <h2>⑩ OBSERVACIONES E INCIDENCIAS</h2>
                        <table>
                            <tbody>
                                <tr><td className="wr"><textarea value={gt.observations} onChange={e => setGt(g => ({ ...g, observations: e.target.value }))} /></td></tr>
                            </tbody>
                        </table>

                        {/* ⑪ VEREDICTO */}
                        <h2>⑪ VEREDICTO DEL RECORRIDO</h2>
                        <table>
                            <tbody>
                                <tr>
                                    <td style={{ padding: 10, textAlign: 'center', fontSize: 13 }}>
                                        {(['PASS', 'FAIL', 'PARCIAL'] as const).map(v => (
                                            <label key={v} style={{ marginRight: 20 }}>
                                                <input type="radio" name="verdict" checked={gt.verdict === v} onChange={() => setGt(g => ({ ...g, verdict: v }))} />
                                                <b style={{ marginLeft: 4 }}>{v}</b>
                                            </label>
                                        ))}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        {/* Acciones */}
                        <div className="no-print" style={{ marginTop: 16, textAlign: 'center' }}>
                            {!testId ? (
                                <button className="btn" onClick={() => setSaveModalOpen(true)} disabled={saving} style={{ background: '#1b5e20' }}>
                                    {saving ? 'Guardando…' : '💾 Guardar como prueba'}
                                </button>
                            ) : (
                                <span style={{ marginRight: 12, fontSize: 11, color: gtSaveStatus === 'saved' ? '#1b5e20' : gtSaveStatus === 'saving' ? '#827717' : gtSaveStatus === 'error' ? '#b71c1c' : '#666' }}>
                                    {gtSaveStatus === 'saving' && '💾 Guardando cambios…'}
                                    {gtSaveStatus === 'saved' && '✓ Guardado en BD'}
                                    {gtSaveStatus === 'error' && '⚠ Error al guardar'}
                                    {gtSaveStatus === 'idle' && 'Prueba cargada desde BD'}
                                </span>
                            )}
                            <button className="btn" onClick={exportPdf} disabled={exportingPdf}>
                                {exportingPdf ? 'Generando PDF…' : '📄 Exportar PDF'}
                            </button>
                            <button className="btn" onClick={() => window.print()}>🖨️ Imprimir</button>
                            <button className="btn" onClick={() => {
                                const payload = { session: currentSession, groundTruth: gt, derived };
                                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = `checklist_TP-DBHM_sesion_${currentSession.sessionNum}_${isoToDateStr(currentSession.headerIso).replace(/\//g, '-')}.json`;
                                a.click();
                                URL.revokeObjectURL(url);
                            }}>⬇ Exportar JSON</button>
                        </div>

                        {/* Footer plan */}
                        <div style={{ borderTop: '2px solid #1a3a5c', marginTop: 16, paddingTop: 6, fontSize: 9, color: '#888', display: 'flex', justifyContent: 'space-between' }}>
                            <span>TP-DBHM-2026-001 — Checklist de Recorrido · Modo subida manual</span>
                            <span>DOBACK HUMS</span>
                        </div>
                    </>
                )}
            </div>

            {saveModalOpen && (
                <div
                    className="no-print"
                    style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
                    onClick={() => !saving && setSaveModalOpen(false)}
                >
                    <div
                        style={{ background: '#fff', padding: 24, borderRadius: 4, maxWidth: 520, width: '90%', boxShadow: '0 4px 24px rgba(0,0,0,0.3)' }}
                        onClick={e => e.stopPropagation()}
                    >
                        <h3 style={{ marginTop: 0, color: '#1a3a5c', fontSize: 16 }}>💾 Guardar prueba en BD</h3>
                        <p style={{ fontSize: 12, color: '#555', marginBottom: 12 }}>
                            Los archivos raw se copian a <code>datos_doback/forensic-tests/{'{id}'}/</code>, el análisis automático
                            y los datos del cuaderno quedan persistidos. Después podés reabrir desde la tab <b>Pruebas guardadas</b>.
                        </p>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, marginBottom: 16 }}>
                            <tbody>
                                <tr><td style={{ padding: 4, background: '#f5f7fa', fontWeight: 'bold', width: '40%' }}>Archivos</td><td style={{ padding: 4 }}>{[stabFile, gpsFile, rotFile, canFile].filter(Boolean).length} archivos · {bytesToHuman([stabFile, gpsFile, rotFile, canFile].filter((f): f is File => f !== null).reduce((s, f) => s + f.size, 0))}</td></tr>
                                <tr><td style={{ padding: 4, background: '#f5f7fa', fontWeight: 'bold' }}>Sesiones detectadas</td><td style={{ padding: 4 }}>{result?.sessions.length ?? 0}</td></tr>
                                <tr><td style={{ padding: 4, background: '#f5f7fa', fontWeight: 'bold' }}>Fecha</td><td style={{ padding: 4 }}>{result?.sessions[0] ? isoToDateStr(result.sessions[0].headerIso) : '—'}</td></tr>
                                <tr><td style={{ padding: 4, background: '#f5f7fa', fontWeight: 'bold' }}>ID Trayecto</td><td style={{ padding: 4 }}>{gt.identification.tripId || <span style={{ color: '#999', fontStyle: 'italic' }}>(sin definir)</span>}</td></tr>
                                <tr><td style={{ padding: 4, background: '#f5f7fa', fontWeight: 'bold' }}>Matrícula</td><td style={{ padding: 4 }}>{gt.identification.plate || <span style={{ color: '#999', fontStyle: 'italic' }}>(sin definir)</span>}</td></tr>
                                <tr><td style={{ padding: 4, background: '#f5f7fa', fontWeight: 'bold' }}>Ingeniero</td><td style={{ padding: 4 }}>{gt.identification.engineer || <span style={{ color: '#999', fontStyle: 'italic' }}>(sin definir)</span>}</td></tr>
                            </tbody>
                        </table>
                        {error && <div className="warn">⚠ {error}</div>}
                        <div style={{ textAlign: 'right', display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                            <button className="btn" style={{ background: '#757575' }} onClick={() => setSaveModalOpen(false)} disabled={saving}>Cancelar</button>
                            <button className="btn" style={{ background: '#1b5e20' }} onClick={saveAsTest} disabled={saving}>
                                {saving ? 'Guardando…' : 'Guardar en BD'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ForensicManualUpload;
