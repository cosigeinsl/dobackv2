/**
 * DASHBOARD DE INGESTA AUTOMÁTICA - SISTEMA FUNCIONAL
 *
 * ✅ RESTAURADO: Dashboard completo que funcionaba hace 1 semana
 *
 * Funcionalidades completas:
 * - Escaneo manual de archivos
 * - Procesamiento automático de pendientes
 * - Reprocesamiento forzado por fechas
 * - Corrección de archivos huérfanos
 * - Estadísticas en tiempo real
 * - Auto-refresh cada 30 segundos
 *
 * Sistema probado y funcional del commit be5062e
 */

import React from 'react';
import IngestionDashboard from './IngestionDashboardRefactored';

const UnifiedIngestionPage: React.FC = () => {
    return <IngestionDashboard />;
};

export default UnifiedIngestionPage;