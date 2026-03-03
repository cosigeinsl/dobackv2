import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { designTokens } from '../designTokens';

const NAV_LINKS = [
  { to: '/training/instructor/students', label: 'Alumnos' },
  { to: '/training/admin/routes', label: 'Rutas' },
  { to: '/training/admin/rfid', label: 'RFID' },
  { to: '/training/admin/kiosks', label: 'Kiosks' },
  { to: '/training/admin/sessions/unassigned', label: 'Sin asignar' },
  { to: '/training/admin/subida-manual', label: 'Subida manual' },
  { to: '/training/admin/audit-log', label: 'Audit Log' },
  { to: '/training/admin/exam-config', label: 'Examen' },
];

interface TrainingHeaderProps {
  title: string;
  isStudentPage?: boolean;
  onLogout: () => void;
  showLogout?: boolean;
  showNav?: boolean;
  isAdmin?: boolean;
}

export const TrainingHeader: React.FC<TrainingHeaderProps> = ({
  title,
  isStudentPage,
  onLogout,
  showLogout = true,
  showNav = false,
  isAdmin = false,
}) => {
  const location = useLocation();
  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + '/');

  const BLUE = '#0d47a1';
  return (
    <Box
      className="training-header-bar"
      sx={{
        py: 0,
        px: 1,
        minHeight: 28,
        height: 28,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
        gap: 0.5,
        bgcolor: '#faf9f8',
        borderBottom: '1px solid rgba(13,71,161,0.2)',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', minWidth: 0 }}>
        {isStudentPage ? (
          <Typography variant="body1" fontWeight={600} sx={{ flexShrink: 0, fontFamily: designTokens.typography.fontFamily, color: BLUE, fontSize: '0.875rem' }}>
            {title}
          </Typography>
        ) : showNav ? (
          <>
            <Typography variant="body1" sx={{ flexShrink: 0, fontFamily: designTokens.typography.fontFamily, color: BLUE, fontWeight: 600, fontSize: '0.8rem' }}>
              {title}
            </Typography>
            <Box sx={{ display: 'flex', gap: 0.25, flexWrap: 'wrap', alignItems: 'center' }}>
              {(isAdmin ? NAV_LINKS : NAV_LINKS.slice(0, 1)).map(({ to, label }) => (
                <Button
                  key={to}
                  component={Link}
                  to={to}
                  disableElevation
                  size="small"
                  sx={{
                    minWidth: 0,
                    px: 0.75,
                    py: 0.25,
                    fontSize: '0.75rem',
                    textTransform: 'none',
                    borderRadius: 0,
                    color: '#0d47a1 !important',
                    fontWeight: isActive(to) ? 600 : 500,
                    bgcolor: isActive(to) ? 'rgba(13,71,161,0.12)' : 'transparent',
                    borderLeft: isActive(to) ? '2px solid #0d47a1' : '2px solid transparent',
                    opacity: isActive(to) ? 1 : 0.9,
                    minHeight: 22,
                    '&:hover': { color: `${BLUE} !important`, bgcolor: 'rgba(13,71,161,0.08)', opacity: 1 },
                  }}
                >
                  {label}
                </Button>
              ))}
            </Box>
          </>
        ) : (
          <Typography
            variant="body1"
            component={Link}
            to={location.pathname.startsWith('/training/admin') ? '/training/admin/routes' : '/training/instructor/students'}
            sx={{
              textDecoration: 'none',
              color: BLUE,
              fontWeight: 600,
              fontSize: '0.8rem',
              fontFamily: designTokens.typography.fontFamily,
              '&:hover': { opacity: 0.9 },
            }}
          >
            {title}
          </Typography>
        )}
      </Box>
      {showLogout && (
        <Button
          size="small"
          variant="outlined"
          onClick={onLogout}
          sx={{
            minHeight: 22,
            py: 0.125,
            px: 0.75,
            fontSize: '0.7rem',
            textTransform: 'none',
            fontWeight: 500,
            flexShrink: 0,
            borderRadius: 0,
            color: BLUE,
            borderColor: BLUE,
            '&:hover': { borderColor: BLUE, color: BLUE, bgcolor: 'rgba(13,71,161,0.06)' },
          }}
        >
          Cerrar sesión
        </Button>
      )}
    </Box>
  );
};
