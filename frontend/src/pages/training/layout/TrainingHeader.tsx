import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import GroupIcon from '@mui/icons-material/Group';
import RouteIcon from '@mui/icons-material/Route';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import DesktopWindowsIcon from '@mui/icons-material/DesktopWindows';
import AssignmentIcon from '@mui/icons-material/Assignment';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import HistoryIcon from '@mui/icons-material/History';
import QuizIcon from '@mui/icons-material/Quiz';
import LocalFireDepartmentIcon from '@mui/icons-material/LocalFireDepartment';
import FlipIcon from '@mui/icons-material/Flip';
import { designTokens } from '../designTokens';

const NAV_LINKS = [
  { to: '/training/instructor/students', label: 'Alumnos', icon: <GroupIcon /> },
  { to: '/training/instructor/simulator/fire-rescue', label: 'Simulador', icon: <LocalFireDepartmentIcon /> },
  { to: '/training/instructor/simulator/rollover', label: 'Vuelco', icon: <FlipIcon /> },
  { to: '/training/admin/routes', label: 'Rutas', icon: <RouteIcon /> },
  { to: '/training/admin/rfid', label: 'RFID', icon: <CreditCardIcon /> },
  { to: '/training/admin/kiosks', label: 'Kiosks', icon: <DesktopWindowsIcon /> },
  { to: '/training/admin/sessions/unassigned', label: 'Sin asignar', icon: <AssignmentIcon /> },
  { to: '/training/admin/subida-manual', label: 'Subida manual', icon: <CloudUploadIcon /> },
  { to: '/training/admin/audit-log', label: 'Audit Log', icon: <HistoryIcon /> },
  { to: '/training/admin/exam-config', label: 'Examen', icon: <QuizIcon /> },
];

interface TrainingHeaderProps {
  title: string;
  isStudentPage?: boolean;
  onLogout: () => void;
  showLogout?: boolean;
  showNav?: boolean;
  isAdmin?: boolean;
  showBack?: boolean;
  onBack?: () => void;
}

export const TrainingHeader: React.FC<TrainingHeaderProps> = ({
  title,
  isStudentPage,
  onLogout,
  showLogout = true,
  showNav = false,
  isAdmin = false,
  showBack = false,
  onBack,
}) => {
  const location = useLocation();
  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + '/');

  const primary = designTokens.palette.primary.main;
  return (
    <Box
      className="training-header-bar"
      sx={{
        py: 0,
        px: 1,
        minHeight: 44,
        height: 44,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
        gap: 0.5,
        bgcolor: designTokens.pageBg,
        borderBottom: designTokens.header.borderBottom,
      }}
    >
      {/* Izquierda: Volver + ruta actual (minWidth simétrico al logout para centrado visual) */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0, minWidth: 110 }}>
        {showBack && onBack && (
          <Button
            size="small"
            startIcon={<ArrowBackIcon sx={{ fontSize: 18 }} />}
            onClick={onBack}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: 36,
              height: 36,
              py: 0,
              px: 0.75,
              borderRadius: 0,
              fontSize: '0.75rem',
              textTransform: 'none',
              color: primary,
              flexShrink: 0,
              '&:hover': { bgcolor: 'rgba(13,71,161,0.08)' },
            }}
          >
            Volver
          </Button>
        )}
        {isStudentPage ? (
          <Typography variant="body1" fontWeight={600} sx={{ flexShrink: 0, fontFamily: designTokens.typography.fontFamily, color: primary, fontSize: '0.875rem' }}>
            {title}
          </Typography>
        ) : showBack ? (
          <Typography variant="body1" sx={{ flexShrink: 0, fontFamily: designTokens.typography.fontFamily, color: primary, fontWeight: 600, fontSize: '0.8rem' }}>
            {title}
          </Typography>
        ) : !showNav ? (
          <Typography
            variant="body1"
            component={Link}
            to={location.pathname.startsWith('/training/admin') ? '/training/admin/routes' : '/training/instructor/students'}
            sx={{
              textDecoration: 'none',
              color: primary,
              fontWeight: 600,
              fontSize: '0.8rem',
              fontFamily: designTokens.typography.fontFamily,
              '&:hover': { opacity: 0.9 },
            }}
          >
            {title}
          </Typography>
        ) : (
          <Typography variant="body1" sx={{ flexShrink: 0, fontFamily: designTokens.typography.fontFamily, color: primary, fontWeight: 600, fontSize: '0.8rem' }}>
            {title}
          </Typography>
        )}
      </Box>

      {/* Centro: iconos del menú */}
      {showNav && (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.25, flex: 1 }}>
          {(isAdmin ? NAV_LINKS : NAV_LINKS.slice(0, 2)).map(({ to, label, icon }) => (
            <Tooltip key={to} title={label} placement="bottom">
              <IconButton
                component={Link}
                to={to}
                size="small"
                sx={{
                  color: isActive(to) ? primary : 'rgba(13,71,161,0.6)',
                  bgcolor: isActive(to) ? 'rgba(13,71,161,0.12)' : 'transparent',
                  width: 36,
                  height: 36,
                  minWidth: 36,
                  minHeight: 36,
                  p: 0,
                  '& .MuiSvgIcon-root': { fontSize: 20 },
                  '&:hover': { bgcolor: 'rgba(13,71,161,0.08)', color: primary },
                }}
              >
                {icon}
              </IconButton>
            </Tooltip>
          ))}
        </Box>
      )}

      {/* Espaciador cuando no hay nav (para mantener el logout a la derecha) */}
      {!showNav && <Box sx={{ flex: 1 }} />}
      {showLogout && (
        <Button
          size="small"
          variant="outlined"
          onClick={onLogout}
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 36,
            height: 36,
            py: 0,
            px: 0.75,
            fontSize: '0.75rem',
            textTransform: 'none',
            fontWeight: 500,
            flexShrink: 0,
            borderRadius: 0,
            color: primary,
            borderColor: primary,
            boxSizing: 'border-box',
            '&:hover': { borderColor: primary, color: primary, bgcolor: 'rgba(13,71,161,0.06)' },
          }}
        >
          Cerrar sesión
        </Button>
      )}
    </Box>
  );
};
