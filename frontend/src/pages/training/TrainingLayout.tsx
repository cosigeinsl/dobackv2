import React, { useMemo, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import Box from '@mui/material/Box';
import { useTrainingAuth } from '../../contexts/TrainingAuthContext';
import { TrainingHeader } from './layout/TrainingHeader';
import { designTokens } from './designTokens';
import '../../styles/training-layout.css';

function getContextualTitle(pathname: string): string {
    if (pathname.includes('/training/kiosk')) return 'Identificación';
    if (pathname.includes('/training/instructor/students') && !pathname.match(/\/instructor\/students\/[^/]+$/)) return 'Alumnos';
    if (pathname.includes('/training/instructor/students/')) return 'Alumno';
    if (pathname.includes('/training/instructor/sessions/')) return 'Sesión';
    if (pathname.includes('/training/viewer/')) return 'Visor';
    if (pathname.includes('/training/admin/users')) return 'Usuarios';
    if (pathname.includes('/training/admin/routes')) return 'Rutas';
    if (pathname.includes('/training/admin/rfid')) return 'RFID';
    if (pathname.includes('/training/admin/kiosks')) return 'Kiosks';
    if (pathname.includes('/training/admin/sessions/unassigned')) return 'Sin asignar';
    if (pathname.includes('/training/admin/subida-manual')) return 'Subida manual';
    if (pathname.includes('/training/admin/audit-log')) return 'Audit log';
    if (pathname.includes('/training/admin/exam-config')) return 'Config. examen';
    if (pathname.includes('/training/admin/comparar')) return 'Comparador';
    if (pathname.includes('/training/admin')) return 'Admin';
    return 'Training';
}

export const TrainingLayout: React.FC = () => {
    const { user, logout } = useTrainingAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const isStudentPage = location.pathname === '/training/student';
    const isKioskFlow = location.pathname.startsWith('/training/kiosk') || location.pathname.startsWith('/training/student');
    const showSidebar = !isKioskFlow && user && (user.role === 'INSTRUCTOR' || user.role === 'ADMIN_TRAINING');
    const isAdmin = user?.role === 'ADMIN_TRAINING';

    const headerTitle = useMemo(() => {
        if (isStudentPage) return 'Selecciona una ruta pendiente para iniciar';
        return getContextualTitle(location.pathname);
    }, [isStudentPage, location.pathname]);

    const showBack = useMemo(() => {
        const p = location.pathname;
        return (
            p.match(/\/instructor\/students\/[^/]+$/) != null ||
            p.match(/\/instructor\/sessions\/[^/]+$/) != null ||
            p.startsWith('/training/admin/') ||
            p.match(/\/viewer\/[^/]+$/) != null
        );
    }, [location.pathname]);

    const onBackTarget = useMemo(() => {
        const p = location.pathname;
        if (p.match(/\/instructor\/sessions\/[^/]+$/)) return '/training/instructor/students';
        if (p.match(/\/viewer\/[^/]+$/)) return '/training/instructor/students';
        if (p.match(/\/instructor\/students\/[^/]+$/)) return '/training/instructor/students';
        if (p.startsWith('/training/admin/')) return '/training/admin/routes';
        return '/training/instructor/students';
    }, [location.pathname]);

    const handleLogout = () => {
        logout();
        navigate('/training/kiosk');
    };

    useEffect(() => {
        document.documentElement.classList.add('training-no-scroll');
        document.body.classList.add('training-no-scroll');
        return () => {
            document.documentElement.classList.remove('training-no-scroll');
            document.body.classList.remove('training-no-scroll');
        };
    }, []);

    return (
        <Box
            className="training-layout-inner"
            sx={{
                flex: 1,
                minHeight: 0,
                width: '100%',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                bgcolor: designTokens.pageBg,
                p: 0,
                px: 0,
                m: 0,
            }}
        >
            <TrainingHeader
                title={headerTitle}
                isStudentPage={isStudentPage}
                onLogout={handleLogout}
                showLogout={!!user}
                showNav={!!showSidebar}
                isAdmin={!!isAdmin}
                showBack={showBack}
                onBack={() => navigate(onBackTarget)}
            />
            <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', width: '100%', p: 0, m: 0, bgcolor: designTokens.pageBg }}>
                <Outlet />
            </Box>
        </Box>
    );
};
