/**
 * Pipeline Audit — Ingestion Status Page
 *
 * Wrapper de página que renderiza IngestionStatusDashboard.
 * Pasa el organizationId del usuario autenticado.
 */

import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import IngestionStatusDashboard from '../components/operations/IngestionStatusDashboard';

const IngestionStatusPage: React.FC = () => {
    const { user } = useAuth();
    return <IngestionStatusDashboard organizationId={user?.organizationId} />;
};

export default IngestionStatusPage;
