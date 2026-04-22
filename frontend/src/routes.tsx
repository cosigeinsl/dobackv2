import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import React, { Suspense, lazy } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AdminTrainingRoute } from './components/AdminTrainingRoute';
import ErrorBoundary from './components/ErrorBoundary';
import { PrivateTrainingRoute } from './components/PrivateTrainingRoute';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ViewModeRoute } from './components/ViewModeRoute';
import { useAppMode } from './contexts/AppModeContext';
import { useAuth } from './contexts/AuthContext';

// Layouts
import { AuthLayout } from './components/Layout/AuthLayout';
import { MainLayout } from './components/Layout/MainLayout';
import { ManagementDashboard } from './components/ManagementDashboard';

// Auth Pages
import Register from './pages/auth/Register';
import { Login } from './pages/Login';

// Lazy load main pages for better performance
const GeofencesManager = lazy(() => import('./pages/GeofencesManager'));
const _UnifiedGeofences = lazy(() => import('./pages/UnifiedGeofences'));
const AlertsManager = lazy(() => import('./pages/AlertsManager'));
const MaintenanceManager = lazy(() => import('./pages/MaintenanceManager'));
const RouteAnalysis = lazy(() => import('./pages/RouteAnalysis'));
const UnifiedDashboard = lazy(() => import('./pages/UnifiedDashboard'));
const UnifiedEstabilidad = lazy(() => import('./pages/UnifiedEstabilidad'));
const UnifiedTelemetria = lazy(() => import('./pages/UnifiedTelemetria'));
const UnifiedVehicles = lazy(() => import('./pages/UnifiedVehicles'));
const UnifiedAI = lazy(() => import('./pages/UnifiedAI'));
const _UnifiedReports = lazy(() => import('./pages/UnifiedReports'));
const UnifiedAdmin = lazy(() => import('./pages/UnifiedAdmin'));
const UnifiedOperations = lazy(() => import('./pages/UnifiedOperations'));
const DeliverablesDashboard = lazy(() => import('./pages/DeliverablesDashboard'));
const SystemDiagnostics = lazy(() => import('./pages/SystemDiagnostics'));
const ManagerAdministration = lazy(() => import('./pages/ManagerAdministration'));
const SystemStatusPage = lazy(() => import('./pages/SystemStatusPage'));
const IngestionDashboard = lazy(() => import('./pages/IngestionDashboardRefactored'));
const IngestionStatusPage = lazy(() => import('./pages/IngestionStatusPage'));
const PipelineAuditPage = lazy(() => import('./pages/PipelineAuditPage'));
const MissionControlPage = lazy(() => import('./pages/MissionControl/MissionControlPage'));
const _UnifiedIngestionPage = lazy(() => import('./pages/UnifiedIngestionPage'));
const DataConsistencyChecker = lazy(() => import('./pages/DataConsistencyChecker'));
const TestChecklistPage = lazy(() => import('./pages/TestChecklistPage'));
const DebugDailyAnalysis = lazy(() => import('./pages/DebugDailyAnalysis'));
const ReportesUnificadosPage = lazy(() => import('./pages/ReportesUnificadosPage'));
const _AutomatedReportsPage = lazy(() => import('./pages/AutomatedReportsPage'));

// Visor para Formación (legacy)
const VisorPage = lazy(() => import('./pages/VisorPage'));

// Aplicación de Formación (rutas bajo MainLayout para mantener menú consistente)
const LoginFormacion = lazy(() => import('./pages/formacion/LoginFormacion').then(m => ({ default: m.LoginFormacion })));
const VisorFormacionPage = lazy(() => import('./pages/formacion/VisorFormacionPage').then(m => ({ default: m.VisorFormacionPage })));
const CasosEstudioPage = lazy(() => import('./pages/formacion/CasosEstudioPage').then(m => ({ default: m.CasosEstudioPage })));
const EvaluacionPage = lazy(() => import('./pages/formacion/EvaluacionPage').then(m => ({ default: m.EvaluacionPage })));
const ConductoresPage = lazy(() => import('./pages/formacion/ConductoresPage').then(m => ({ default: m.ConductoresPage })));
const VisorOperativoPage = lazy(() => import('./pages/formacion/VisorOperativoPage').then(m => ({ default: m.VisorOperativoPage })));
const ComparisonPage = lazy(() => import('./pages/formacion/ComparisonPage').then(m => ({ default: m.ComparisonPage })));
const SubidaManualPage = lazy(() => import('./pages/formacion/SubidaManualPage').then(m => ({ default: m.SubidaManualPage })));

// Training module (kiosk, student, instructor)
import { TrainingAuthProvider, type TrainingRole } from './contexts/TrainingAuthContext';

const TRAINING_ROLES_STUDENT: TrainingRole[] = ['ALUMNO'];
const TRAINING_ROLES_INSTRUCTOR: TrainingRole[] = ['INSTRUCTOR', 'ADMIN_TRAINING'];
const TrainingLayout = lazy(() => import('./pages/training/TrainingLayout').then(m => ({ default: m.TrainingLayout })));
const KioskPage = lazy(() => import('./pages/training/KioskPage').then(m => ({ default: m.KioskPage })));
const StudentPage = lazy(() => import('./pages/training/StudentPage').then(m => ({ default: m.StudentPage })));
const StudentsListPage = lazy(() => import('./pages/training/instructor/StudentsListPage').then(m => ({ default: m.StudentsListPage })));
const StudentDetailPage = lazy(() => import('./pages/training/instructor/StudentDetailPage').then(m => ({ default: m.StudentDetailPage })));
const SessionDetailPage = lazy(() => import('./pages/training/instructor/SessionDetailPage').then(m => ({ default: m.SessionDetailPage })));
const TrainingViewerPage = lazy(() => import('./pages/training/TrainingViewerPage').then(m => ({ default: m.TrainingViewerPage })));
const AdminRoutesPage = lazy(() => import('./pages/training/admin/AdminRoutesPage').then(m => ({ default: m.AdminRoutesPage })));
const AdminRfidPage = lazy(() => import('./pages/training/admin/AdminRfidPage').then(m => ({ default: m.AdminRfidPage })));
const AdminKiosksPage = lazy(() => import('./pages/training/admin/AdminKiosksPage').then(m => ({ default: m.AdminKiosksPage })));
const AdminUnassignedPage = lazy(() => import('./pages/training/admin/AdminUnassignedPage').then(m => ({ default: m.AdminUnassignedPage })));
const AdminUploadPage = lazy(() => import('./pages/training/admin/AdminUploadPage').then(m => ({ default: m.AdminUploadPage })));
const AuditLogPage = lazy(() => import('./pages/training/admin/AuditLogPage').then(m => ({ default: m.AuditLogPage })));
const AdminExamConfigPage = lazy(() => import('./pages/training/admin/AdminExamConfigPage').then(m => ({ default: m.AdminExamConfigPage })));
const AdminUsersPage = lazy(() => import('./pages/training/admin/AdminUsersPage').then(m => ({ default: m.AdminUsersPage })));
const AdminComparatorPage = lazy(() => import('./pages/training/admin/AdminComparatorPage').then(m => ({ default: m.AdminComparatorPage })));

// Directory page (admin landing)
const CommandCenterPage = lazy(() => import('./pages/CommandCenter/CommandCenterPage'));
const DirectoryPage = lazy(() => import('./pages/DirectoryPage'));

// Admin sub-pages (ingesta, test, ideas, operations)
const AdminTestPage = lazy(() => import('./pages/admin/AdminTestPage'));
const AdminIdeasPage = lazy(() => import('./pages/admin/AdminIdeasPage'));
const ForensicsIndex = lazy(() => import('./pages/admin/ForensicsIndex'));
const AdminOperationsPanel = lazy(() => import('./pages/AdminOperationsPanel'));

// Lazy: páginas secundarias (bundle-dynamic-imports)
const ObservabilityPage = lazy(() => import('./components/observability/ObservabilityPage').then(m => ({ default: m.ObservabilityPage })));
const SingleSessionUpload = lazy(() => import('./components/upload/SingleSessionUpload').then(m => ({ default: m.SingleSessionUpload })));
const Analytics = lazy(() => import('./pages/Analytics'));
const Events = lazy(() => import('./pages/Events'));
const KnowledgeBase = lazy(() => import('./pages/KnowledgeBase'));
const Perfil = lazy(() => import('./pages/Perfil'));
const NotificacionesPage = lazy(() => import('./pages/NotificacionesPage'));
const Settings = lazy(() => import('./pages/Settings'));
const UploadData = lazy(() => import('./pages/UploadData'));
const UploadPage = lazy(() => import('./pages/UploadPage'));

const SingleSessionUploadWithOrg: React.FC = () => {
    const { user } = useAuth();
    return <SingleSessionUpload organizationId={user?.organizationId ?? ''} />;
};

// Wrapper para rutas de formación: requiere formacionHabilitada o estar en org Demo/Formación (fallback).
// Evaluación y Conductores: solo org Formación (Demo tiene formación básica sin conductores).
// ViewMode: redirige si la ruta no está permitida por viewMode de la organización.
const FormacionRoutesWrapper: React.FC = () => {
    const { user } = useAuth();
    const { hasViewModeModule } = useAppMode();
    const location = useLocation();
    const orgName = (user?.organizationName ?? '').toLowerCase();
    const isDemoOrg = orgName === 'demo';
    const isFormacionOrg = orgName.includes('formación') || orgName.normalize('NFD').replace(/\p{M}/gu, '').includes('formacion');
    const isDemoOrFormacionOrg = isDemoOrg || isFormacionOrg;

    if (!user?.formacionHabilitada && !isDemoOrFormacionOrg) {
        return (
            <Box sx={{ p: 3, textAlign: 'center' }}>
                <Typography variant="h6" color="text.secondary" gutterBottom>
                    Formación no disponible
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    La formación no está habilitada para esta organización. Contacte con el administrador.
                </Typography>
            </Box>
        );
    }
    if (!hasViewModeModule(location.pathname)) {
        return (
            <Box sx={{ p: 3, textAlign: 'center' }}>
                <Typography variant="h6" color="text.secondary" gutterBottom>
                    Módulo no disponible
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Este módulo no está incluido en el modo de vista actual de la organización.
                </Typography>
            </Box>
        );
    }
    const pathFormacionSolo = location.pathname.includes('/formacion/evaluacion') || location.pathname.includes('/formacion/conductores');
    if (pathFormacionSolo && isDemoOrg) {
        return (
            <Box sx={{ p: 3, textAlign: 'center' }}>
                <Typography variant="h6" color="text.secondary" gutterBottom>
                    Solo organización Formación
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Evaluación y Conductores solo están disponibles para la organización Formación.
                </Typography>
            </Box>
        );
    }
    return <Outlet />;
};

// Loading component
const PageLoadingSpinner = () => (
    <Box
        display="flex"
        justifyContent="center"
        alignItems="center"
        minHeight="400px"
        sx={{
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            borderRadius: 2,
            m: 2
        }}
    >
        <CircularProgress
            size={60}
            thickness={4}
            sx={{
                color: 'white',
                '& .MuiCircularProgress-circle': {
                    strokeLinecap: 'round',
                }
            }}
        />
    </Box>
);

export const AppRoutes: React.FC = () => {
    const { isAuthenticated } = useAuth();

    return (
        <Routes>
            {/* Rutas públicas */}
            <Route element={<AuthLayout />}>
                <Route path="/login" element={
                    isAuthenticated ? <Navigate to="/dashboard" replace /> : <Login />
                } />
                <Route path="/login-simple" element={
                    isAuthenticated ? <Navigate to="/dashboard" replace /> : <Login />
                } />
                <Route path="/register" element={
                    isAuthenticated ? <Navigate to="/dashboard" replace /> : <Register />
                } />
                {/* 🆕 Login específico para visor (redirige a /visor en vez de /dashboard) */}
                <Route path="/login-visor" element={
                    isAuthenticated ? <Navigate to="/visor" replace /> : <Login />
                } />
            </Route>

            {/* 🆕 Ruta del Visor Operativo (sin MainLayout, solo el visor) */}
            <Route path="/visor" element={
                <ProtectedRoute>
                    <Suspense fallback={<PageLoadingSpinner />}>
                        <VisorPage />
                    </Suspense>
                </ProtectedRoute>
            } />

            {/* Training module (kiosk, student, instructor) — auth separada */}
            <Route path="/training" element={
                <Box className="training-root" sx={{
                    position: 'fixed',
                    top: 0, left: 0, right: 0, bottom: 0,
                    width: '100%',
                    height: '100dvh',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    m: 0, p: 0,
                    px: 0,
                    bgcolor: '#faf9f8',
                }}>
                    <ErrorBoundary>
                        <TrainingAuthProvider>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <TrainingLayout />
                            </Suspense>
                        </TrainingAuthProvider>
                    </ErrorBoundary>
                </Box>
            }>
                <Route index element={<Navigate to="kiosk" replace />} />
                <Route path="kiosk" element={<KioskPage />} />
                <Route path="student" element={
                    <PrivateTrainingRoute allowedRoles={TRAINING_ROLES_STUDENT}>
                        <StudentPage />
                    </PrivateTrainingRoute>
                } />
                <Route path="instructor/students" element={
                    <PrivateTrainingRoute allowedRoles={TRAINING_ROLES_INSTRUCTOR}>
                        <StudentsListPage />
                    </PrivateTrainingRoute>
                } />
                <Route path="instructor/students/:id" element={
                    <PrivateTrainingRoute allowedRoles={TRAINING_ROLES_INSTRUCTOR}>
                        <StudentDetailPage />
                    </PrivateTrainingRoute>
                } />
                <Route path="instructor/sessions/:id" element={
                    <PrivateTrainingRoute allowedRoles={TRAINING_ROLES_INSTRUCTOR}>
                        <SessionDetailPage />
                    </PrivateTrainingRoute>
                } />
                <Route path="viewer/:sessionId" element={
                    <PrivateTrainingRoute allowedRoles={TRAINING_ROLES_INSTRUCTOR}>
                        <TrainingViewerPage />
                    </PrivateTrainingRoute>
                } />
                <Route path="admin" element={
                    <AdminTrainingRoute>
                        <Navigate to="/training/admin/routes" replace />
                    </AdminTrainingRoute>
                } />
                <Route path="admin/routes" element={
                    <AdminTrainingRoute>
                        <AdminRoutesPage />
                    </AdminTrainingRoute>
                } />
                <Route path="admin/rfid" element={
                    <AdminTrainingRoute>
                        <AdminRfidPage />
                    </AdminTrainingRoute>
                } />
                <Route path="admin/kiosks" element={
                    <AdminTrainingRoute>
                        <AdminKiosksPage />
                    </AdminTrainingRoute>
                } />
                <Route path="admin/sessions/unassigned" element={
                    <AdminTrainingRoute>
                        <AdminUnassignedPage />
                    </AdminTrainingRoute>
                } />
                <Route path="admin/subida-manual" element={
                    <AdminTrainingRoute>
                        <AdminUploadPage />
                    </AdminTrainingRoute>
                } />
                <Route path="admin/audit-log" element={
                    <AdminTrainingRoute>
                        <AuditLogPage />
                    </AdminTrainingRoute>
                } />
                <Route path="admin/exam-config" element={
                    <AdminTrainingRoute>
                        <AdminExamConfigPage />
                    </AdminTrainingRoute>
                } />
                <Route path="admin/users" element={
                    <AdminTrainingRoute>
                        <AdminUsersPage />
                    </AdminTrainingRoute>
                } />
                <Route path="admin/comparar" element={
                    <AdminTrainingRoute>
                        <AdminComparatorPage />
                    </AdminTrainingRoute>
                } />
            </Route>

            {/* Rutas protegidas */}
            <Route element={<MainLayout />}>
                <Route path="/gestion-flota" element={
                    <ProtectedRoute>
                        <ManagementDashboard />
                    </ProtectedRoute>
                } />
                <Route path="/" element={
                    isAuthenticated ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />
                } />
                <Route path="/inicio" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <DirectoryPage />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/dashboard" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedDashboard />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                {/* Rutas amigables del dashboard */}
                <Route path="/dashboard/panel" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedDashboard />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/dashboard/estados-tiempos" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedDashboard />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/dashboard/puntos-negros" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedDashboard />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/dashboard/velocidad" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedDashboard />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/dashboard/sesiones" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedDashboard />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/dashboard/visor-operativo" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedDashboard />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/dashboard/tendencias" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedDashboard />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/vehicles" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <UnifiedVehicles />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/telemetry" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedTelemetria />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/telemetry/tiempo-real" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedTelemetria />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/telemetry/mapa" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedTelemetria />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/telemetry/comparador" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedTelemetria />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/telemetry/replay" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedTelemetria />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/telemetry/metricas" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedTelemetria />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                {/* <Route path="/subidas" element={
                    <ProtectedRoute>
                        <SubirSesion />
                    </ProtectedRoute>
                } /> */}
                <Route path="/ai" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedAI />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/ai/explicaciones" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedAI />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/ai/chat" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedAI />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/ai/sugerencias" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedAI />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/ai/analisis" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedAI />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/ai/diagnostico" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedAI />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/admin" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <UnifiedAdmin />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/admin/ingestion" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <IngestionDashboard />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/admin/pipeline-status" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <IngestionStatusPage />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/admin/mission-control" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <MissionControlPage />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/admin/pipeline-audit" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <PipelineAuditPage />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/admin/test" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <AdminTestPage />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/admin/ideas" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <AdminIdeasPage />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/admin/forensics" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <ForensicsIndex />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/admin/forensics/manual" element={<Navigate to="/admin/forensics?tab=manual" replace />} />
                <Route path="/admin/operations" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <AdminOperationsPanel />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/ingestion" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <IngestionDashboard />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                {/* v15 T6-08: /debug/daily expone diagnóstico del pipeline + estado del
                    sistema. El comentario del componente decía "Solo visible para ADMIN"
                    pero la ruta estaba sin allowedRoles. Ahora coincide con la intención. */}
                <Route path="/debug/daily" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <DebugDailyAnalysis />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/data-consistency" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <DataConsistencyChecker />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/test-checklist" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <TestChecklistPage />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/administration" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <ManagerAdministration />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/observability" element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'GLOBAL_ADMIN']}>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <ObservabilityPage />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/diagnostics" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <SystemDiagnostics />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/stability" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedEstabilidad />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/stability/analisis" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedEstabilidad />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/stability/comparacion" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedEstabilidad />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/stability/mapa" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedEstabilidad />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/stability/metricas" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedEstabilidad />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/stability/graficas" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedEstabilidad />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/reports" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <ReportesUnificadosPage />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/reports/generar" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <ReportesUnificadosPage />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/reports/automatico" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <ReportesUnificadosPage />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/reports/plantillas" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <ReportesUnificadosPage />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/reports/historial" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <ReportesUnificadosPage />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/settings" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <Settings />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/profile" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <Perfil />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/perfil" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <Perfil />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/notificaciones" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <NotificacionesPage />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/automated-reports" element={
                    <ProtectedRoute>
                        <Navigate to="/reports" replace />
                    </ProtectedRoute>
                } />
                <Route path="/upload-session" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <UploadData />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/upload" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UploadPage />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/upload-single" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <SingleSessionUploadWithOrg />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/geofences" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <GeofencesManager />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/geofences-legacy" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <GeofencesManager />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/emergency-modules" element={
                    <ProtectedRoute>
                        <Navigate to="/dashboard" replace />
                    </ProtectedRoute>
                } />
                <Route path="/analytics" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <Analytics />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/knowledge-base" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <KnowledgeBase />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/system-status" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <SystemStatusPage />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/events" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <Events />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/operations" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedOperations />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/operations/eventos" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedOperations />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/operations/alertas" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedOperations />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/operations/mantenimiento" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedOperations />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/operations/ingestion" element={
                    <ProtectedRoute>
                        <ViewModeRoute>
                            <Suspense fallback={<PageLoadingSpinner />}>
                                <UnifiedOperations />
                            </Suspense>
                        </ViewModeRoute>
                    </ProtectedRoute>
                } />
                <Route path="/alerts" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <AlertsManager />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/maintenance" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <MaintenanceManager />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/command-center" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <CommandCenterPage />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/entregables" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <DeliverablesDashboard />
                        </Suspense>
                    </ProtectedRoute>
                } />
                <Route path="/route-analysis" element={
                    <ProtectedRoute>
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <RouteAnalysis />
                        </Suspense>
                    </ProtectedRoute>
                } />

                {/* Rutas de formación dentro de MainLayout: mismo menú (Panel, Puntos negros, etc.) sin cambiar a menú formación */}
                <Route path="/formacion" element={
                    <ProtectedRoute>
                        <FormacionRoutesWrapper />
                    </ProtectedRoute>
                }>
                    <Route index element={<Navigate to="/formacion/visor" replace />} />
                    <Route path="visor" element={
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <VisorFormacionPage />
                        </Suspense>
                    } />
                    <Route path="casos" element={
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <CasosEstudioPage />
                        </Suspense>
                    } />
                    <Route path="evaluacion" element={
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <EvaluacionPage />
                        </Suspense>
                    } />
                    <Route path="conductores" element={
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <ConductoresPage />
                        </Suspense>
                    } />
                    <Route path="visor-operativo" element={
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <VisorOperativoPage />
                        </Suspense>
                    } />
                    <Route path="comparador" element={
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <ComparisonPage />
                        </Suspense>
                    } />
                    <Route path="subida-manual" element={
                        <Suspense fallback={<PageLoadingSpinner />}>
                            <SubidaManualPage />
                        </Suspense>
                    } />
                </Route>
            </Route>

            {/* Login de formación (ruta pública); tras login redirige a /formacion/visor con MainLayout */}
            <Route path="/login-formacion" element={
                isAuthenticated ? <Navigate to="/formacion/visor" replace /> : (
                    <Suspense fallback={<PageLoadingSpinner />}>
                        <LoginFormacion />
                    </Suspense>
                )
            } />

            {/* Ruta 404 - Redirigir según estado de autenticación */}
            <Route path="*" element={
                isAuthenticated ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />
            } />
        </Routes>
    );
}; 