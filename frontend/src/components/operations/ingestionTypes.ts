/**
 * Types, constants, and label maps for the Ingestion Status Dashboard.
 */

import React from 'react';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import WarningIcon from '@mui/icons-material/Warning';
import {
    ProcessingHealth,
    ProcessingStatus,
} from '../../api/processingTracking';

/* ─── Constants ─── */
export const DEFAULT_PAGE_SIZE = 25;

export const TH: React.CSSProperties & Record<string, unknown> = {
    background: '#0d47a1',
    fontWeight: 700,
    fontSize: '0.7rem',
    color: '#fff',
    py: 0.5,
    px: 1,
    whiteSpace: 'nowrap',
};

export const ROAD_TYPE_LABELS: Record<string, string> = {
    AUTOPISTA_AUTOVIA: 'Autovía', AUTOPISTA_URBANA: 'Autopista urbana',
    CARRETERA_ARCEN_PAVIMENTADO: 'Carretera arcén pavimentado',
    CARRETERA_ARCEN_NO_PAVIMENTADO: 'Carretera arcén no pavimentado',
    CONVENCIONAL_SIN_SEPARACION: 'Carretera convencional',
    VIA_SIN_PAVIMENTAR: 'Vía sin pavimentar',
    motorway: 'Autopista', trunk: 'Vía rápida', primary: 'Primaria',
    secondary: 'Secundaria', tertiary: 'Terciaria', residential: 'Residencial',
    service: 'Servicio', unclassified: 'Sin clasificar',
    unknown: 'Desconocida', desconocida: 'Desconocida',
};

export const PIPELINE_PHASES = ['ingestion', 'parsing', 'correlation', 'validation', 'result'] as const;
export const PHASE_LABELS: Record<string, string> = {
    ingestion: 'Ingesta', parsing: 'Parsing', correlation: 'Correlación',
    validation: 'Validación', result: 'Resultado', failed: 'Error',
    'processing.parsing': 'Parsing', 'processing.correlation': 'Correlación'
};

export const STATUS_COLORS: Record<ProcessingStatus, 'default' | 'info' | 'success' | 'error' | 'warning'> = {
    STARTED: 'warning', PROCESSING: 'info', COMPLETED: 'success', FAILED: 'error', SKIPPED: 'default'
};

export const HEALTH_COLORS: Record<ProcessingHealth['status'], 'success' | 'warning' | 'error'> = {
    HEALTHY: 'success', WARNING: 'warning', CRITICAL: 'error'
};

export const HEALTH_ICONS: Record<ProcessingHealth['status'], React.ReactNode> = {
    HEALTHY: React.createElement(CheckCircleIcon, { color: 'success' }),
    WARNING: React.createElement(WarningIcon, { color: 'warning' }),
    CRITICAL: React.createElement(ErrorIcon, { color: 'error' }),
};

export const FILE_TYPE_COLORS: Record<string, string> = {
    CAN: '#2196f3', GPS: '#4caf50', ESTABILIDAD: '#ff9800', ROTATIVO: '#9c27b0'
};

export type DatePreset = '24h' | '7d' | '30d' | '90d' | '6m' | '12m' | 'ytd' | 'custom';

export const DATE_PRESETS: Array<{ key: DatePreset; label: string }> = [
    { key: '24h', label: '24h' },
    { key: '7d', label: '7 días' },
    { key: '30d', label: '30 días' },
    { key: '90d', label: '90 días' },
    { key: '6m', label: '6 meses' },
    { key: '12m', label: '12 meses' },
    { key: 'ytd', label: 'YTD' },
    { key: 'custom', label: 'Custom' }
];

export const SEV_COLORS: Record<string, string> = { LEVE: '#4caf50', MODERADA: '#ff9800', GRAVE: '#f44336' };

export const ROTATIVO_LABELS: Record<number, string> = { 0: 'Apagado', 1: 'Encendido' };

export const PROBLEM_TYPE_LABELS: Record<string, { label: string; color: string }> = {
    INVALIDA_ESTRUCTURA: { label: 'Estructura inválida', color: '#f44336' },
    RECHAZADA_FILTRO_AUTOMATICO: { label: 'Rechazada por filtro', color: '#ff9800' }
};

// Taxonomía final (4 eventos operativos, español) + compat con tipos
// legacy (M3 y M4 intermedio) persistidos en BD. Legacy se traduce a la
// familia final más cercana.
export const EVENT_TYPE_LABELS: Record<string, string> = {
    // Taxonomía final
    MANIOBRA_BRUSCA: 'Maniobra brusca',
    MANIOBRA_BRUSCA_SEVERA: 'Maniobra brusca severa',
    CARGA_LATERAL_ELEVADA: 'Carga lateral elevada',
    CARGA_LATERAL_ELEVADA_ESTRICTA: 'Carga lateral elevada (estricta)',
    INCLINACION_LATERAL_EXCESIVA: 'Inclinación lateral excesiva',
    INCLINACION_LATERAL_EXCESIVA_CRITICA: 'Inclinación lateral crítica',
    RIESGO_COMPUESTO_DE_VUELCO: 'Riesgo compuesto de vuelco',
    ESTABILIDAD_BAJA: 'Estabilidad baja',
    // Legacy M3
    CURVA_VELOCIDAD_EXCESIVA: 'Carga lateral elevada',
    RIESGO_VUELCO: 'Inclinación lateral excesiva',
    VUELCO_FRONTAL_CRITICO: 'Maniobra brusca severa',
    VUELCO_INMINENTE: 'Inclinación lateral crítica',
    DERIVA_PELIGROSA_DERECHA: 'Maniobra brusca severa',
    DERIVA_PELIGROSA_IZQUIERDA: 'Maniobra brusca severa',
    DERIVA_PELIGROSA: 'Maniobra brusca severa',
    DERIVA_LATERAL_SIGNIFICATIVA: 'Carga lateral elevada',
    CURVA_RAPIDA_DERECHA: 'Carga lateral elevada',
    CURVA_RAPIDA_IZQUIERDA: 'Carga lateral elevada',
    ACELERACION_FUERTE: 'Maniobra brusca',
    ACELERACION_SEVERA: 'Maniobra brusca severa',
    FRENADA_BRUSCA: 'Maniobra brusca',
    FRENADA_SEVERA: 'Maniobra brusca severa',
    ZONA_INESTABLE: 'Inclinación lateral excesiva',
    CAMBIO_CARGA: 'Inclinación lateral excesiva',
    VUELCO_LATERAL: 'Inclinación lateral crítica',
    VUELCO_LATERAL_DERECHA: 'Inclinación lateral crítica',
    VUELCO_LATERAL_IZQUIERDA: 'Inclinación lateral crítica',
    VUELCO_FRONTAL: 'Maniobra brusca severa',
    VUELCO_CRITICO: 'Inclinación lateral crítica',
    // Legacy M4 intermedio
    CURVA_EXIGENTE: 'Carga lateral elevada',
    CURVA_EXIGENTE_ESTRICTA: 'Carga lateral elevada (estricta)',
    vuelco_inminente: 'Vuelco inminente',
    transferencia_carga_critica: 'Transferencia de carga crítica',
    suspension_asimetrica: 'Suspensión asimétrica',
    rebote_severo: 'Rebote severo',
    curva_peligrosa: 'Curva peligrosa',
    frenada_emergencia: 'Frenada de emergencia',
    aceleracion_brusca: 'Aceleración brusca',
    IMPACTO_BACHE_SEVERO: 'Bache severo',
    IMPACTO_BACHE_MODERADO: 'Bache moderado',
    IMPACTO_BACHE_LEVE: 'Bache leve',
    limite_superado_velocidad: 'Exceso de velocidad',
};

export const GROUP_STATUS_COLORS: Record<EventGroup['status'], 'success' | 'warning' | 'error' | 'info'> = {
    ALL_OK: 'success', PARTIAL: 'warning', ALL_FAILED: 'error', IN_PROGRESS: 'info'
};

export const GROUP_STATUS_LABELS: Record<EventGroup['status'], string> = {
    ALL_OK: 'OK', PARTIAL: 'Parcial', ALL_FAILED: 'Fallido', IN_PROGRESS: 'En proceso'
};

/* ─── Grouping type ─── */
import { ProcessingEventDTO } from '../../api/processingTracking';

export interface EventGroup {
    groupKey: string;
    events: ProcessingEventDTO[];
    status: 'ALL_OK' | 'PARTIAL' | 'ALL_FAILED' | 'IN_PROGRESS';
    totalDataPoints: number;
    totalProcessingTime: number;
    timestamp: string;
    vehicleName: string;
    fileCount: number;
    successCount: number;
}
