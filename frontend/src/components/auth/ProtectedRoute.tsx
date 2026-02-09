import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { logger } from '../../utils/logger';
import { t } from "../../i18n";

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
  /** Si se define, solo estos roles pueden acceder (ej. ['ADMIN', 'MANAGER']) */
  allowedRoles?: string[];
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, requireAdmin = false, allowedRoles }) => {
  const { isAuthenticated, user, isLoading } = useAuth();
  const location = useLocation();

  useEffect(() => {
    logger.debug('ProtectedRoute - Estado actual:', {
      isAuthenticated,
      user,
      isLoading,
      currentPath: location.pathname,
      requireAdmin,
      allowedRoles
    });
  }, [isAuthenticated, user, isLoading, location.pathname, requireAdmin, allowedRoles]);

  // Si está cargando, mostrar un indicador de carga
  if (isLoading) {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        fontSize: '1.2rem',
        color: '#666'
      }}>
        {t('cargando_3')}</div>
    );
  }

  // Si no está autenticado, redirigir a login
  if (!isAuthenticated) {
    logger.debug('ProtectedRoute - No autenticado, redirigiendo a login desde:', location.pathname);
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Si requiere admin y no es admin, redirigir a dashboard
  if (requireAdmin && user?.role !== 'ADMIN') {
    logger.debug('ProtectedRoute - Usuario no es admin, redirigiendo a dashboard');
    return <Navigate to="/dashboard" replace />;
  }

  // Si hay allowedRoles y el usuario no tiene uno de esos roles, redirigir a dashboard
  if (allowedRoles?.length && user?.role && !allowedRoles.includes(user.role)) {
    logger.debug('ProtectedRoute - Rol no permitido, redirigiendo a dashboard', { role: user.role, allowedRoles });
    return <Navigate to="/dashboard" replace />;
  }

  // Si está autenticado y cumple los requisitos, mostrar el contenido
  logger.debug('ProtectedRoute - Acceso permitido a:', location.pathname);
  return <>{children}</>;
};

export default ProtectedRoute; 