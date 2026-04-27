import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import ExecutiveDashboard from '../components/executive/ExecutiveDashboard';

const ExecutiveDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const organizationId = user?.organizationId || '';

  return <ExecutiveDashboard organizationId={organizationId} />;
};

export default ExecutiveDashboardPage;
