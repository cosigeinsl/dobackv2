/**
 * VisorOperativoPage - Redirige a VisorFormacionPage
 * 
 * Este componente ahora redirige a /formacion/visor que usa SessionsAndRoutesView
 * que incluye todas las características del visor operativo (HUD 3D, timeline avanzado, etc.)
 * 
 * @version 8.0 - UNIFICADO
 * @date 2026-01-23
 */

import React from 'react';
import { Navigate } from 'react-router-dom';

export const VisorOperativoPage: React.FC = () => {
    // Redirigir a /formacion/visor que usa SessionsAndRoutesView con todas las características
    return <Navigate to="/formacion/visor" replace />;
};

export default VisorOperativoPage;
