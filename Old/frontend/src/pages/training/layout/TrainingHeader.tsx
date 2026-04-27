import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import MenuIcon from '@mui/icons-material/Menu';
import GroupIcon from '@mui/icons-material/Group';
import RouteIcon from '@mui/icons-material/Route';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import DesktopWindowsIcon from '@mui/icons-material/DesktopWindows';
import AssignmentIcon from '@mui/icons-material/Assignment';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import HistoryIcon from '@mui/icons-material/History';
import QuizIcon from '@mui/icons-material/Quiz';
import PeopleIcon from '@mui/icons-material/People';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import { designTokens } from '../designTokens';

const NAV_LINKS = [
  { to: '/training/instructor/students', label: 'Alumnos', icon: <GroupIcon /> },
  { to: '/training/admin/users', label: 'Usuarios', icon: <PeopleIcon /> },
  { to: '/training/admin/routes', label: 'Rutas', icon: <RouteIcon /> },
  { to: '/training/admin/rfid', label: 'RFID', icon: <CreditCardIcon /> },
  { to: '/training/admin/kiosks', label: 'Kiosks', icon: <DesktopWindowsIcon /> },
  { to: '/training/admin/sessions/unassigned', label: 'Sin asignar', icon: <AssignmentIcon /> },
  { to: '/training/admin/subida-manual', label: 'Subida manual', icon: <CloudUploadIcon /> },
  { to: '/training/admin/audit-log', label: 'Audit Log', icon: <HistoryIcon /> },
  { to: '/training/admin/exam-config', label: 'Examen', icon: <QuizIcon /> },
  { to: '/training/admin/comparar', label: 'Comparador', icon: <CompareArrowsIcon /> },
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + '/');

  const primary = designTokens.palette.primary.main;
  const navLinks = isAdmin ? NAV_LINKS : NAV_LINKS.slice(0, 1);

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
              minHeight: 44,
              height: 44,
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

      {/* Centro: iconos del menú — solo en lg+ */}
      {showNav && (
        <Box sx={{ display: { xs: 'none', lg: 'flex' }, alignItems: 'center', justifyContent: 'center', gap: 0.25, flex: 1 }}>
          {navLinks.map(({ to, label, icon }) => (
            <Tooltip key={to} title={label} placement="bottom">
              <IconButton
                component={Link}
                to={to}
                size="small"
                sx={{
                  color: isActive(to) ? primary : 'rgba(13,71,161,0.6)',
                  bgcolor: isActive(to) ? 'rgba(13,71,161,0.12)' : 'transparent',
                  width: 44,
                  height: 44,
                  minWidth: 44,
                  minHeight: 44,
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

      {/* Hamburger — visible solo en xs..md cuando hay nav */}
      {showNav && (
        <IconButton
          onClick={() => setDrawerOpen(true)}
          size="small"
          aria-label="Abrir menú"
          sx={{
            display: { xs: 'flex', lg: 'none' },
            color: primary,
            width: 44,
            height: 44,
            flexShrink: 0,
          }}
        >
          <MenuIcon />
        </IconButton>
      )}

      {/* Drawer móvil */}
      <Drawer anchor="left" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <Box sx={{ width: 240, pt: 1 }} role="presentation" onClick={() => setDrawerOpen(false)}>
          <List disablePadding>
            {navLinks.map(({ to, label, icon }) => (
              <ListItemButton
                key={to}
                component={Link}
                to={to}
                selected={isActive(to)}
                sx={{
                  minHeight: 48,
                  color: isActive(to) ? primary : 'rgba(13,71,161,0.75)',
                  bgcolor: isActive(to) ? 'rgba(13,71,161,0.10)' : 'transparent',
                  '&:hover': { bgcolor: 'rgba(13,71,161,0.08)' },
                  '&.Mui-selected': { bgcolor: 'rgba(13,71,161,0.12)' },
                }}
              >
                <ListItemIcon sx={{ color: 'inherit', minWidth: 36 }}>{icon}</ListItemIcon>
                <ListItemText
                  primary={label}
                  primaryTypographyProps={{ fontSize: '0.875rem', fontWeight: isActive(to) ? 600 : 400 }}
                />
              </ListItemButton>
            ))}
          </List>
        </Box>
      </Drawer>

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
            minHeight: 44,
            height: 44,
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
