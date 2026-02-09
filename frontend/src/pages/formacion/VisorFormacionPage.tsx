/**
 * VisorFormacionPage - Página del visor operativo para formación
 *
 * Renderiza SessionsAndRoutesView con su propio GlobalFiltersBar integrado.
 * Misma base y espaciado que el resto del dashboard (sistema .interface-design).
 *
 * @version 4.0
 * @date 2026-01-12
 */

import React from 'react';
import { SessionsAndRoutesView } from '../../components/sessions/SessionsAndRoutesView';

export const VisorFormacionPage: React.FC = () => {
    return (
        <div className="min-h-full w-full bg-slate-50 p-6 m-0">
            <SessionsAndRoutesView />
        </div>
    );
};

export default VisorFormacionPage;
