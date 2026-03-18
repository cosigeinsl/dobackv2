import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Box from '@mui/material/Box';
import Collapse from '@mui/material/Collapse';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import ExpandLess from '@mui/icons-material/ExpandLess';
import ExpandMore from '@mui/icons-material/ExpandMore';
import GroupIcon from '@mui/icons-material/Group';
import RouteIcon from '@mui/icons-material/Route';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import KioskIcon from '@mui/icons-material/DesktopWindows';
import AssignmentIcon from '@mui/icons-material/Assignment';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import HistoryIcon from '@mui/icons-material/History';
import QuizIcon from '@mui/icons-material/Quiz';
import SettingsIcon from '@mui/icons-material/Settings';
import { designTokens } from '../designTokens';

const SIDEBAR_LINKS = [
  { to: '/training/instructor/students', label: 'Alumnos', icon: <GroupIcon /> },
];

const ADMIN_LINKS = [
  { to: '/training/admin/routes', label: 'Rutas', icon: <RouteIcon /> },
  { to: '/training/admin/rfid', label: 'RFID', icon: <CreditCardIcon /> },
  { to: '/training/admin/kiosks', label: 'Kiosks', icon: <KioskIcon /> },
  { to: '/training/admin/sessions/unassigned', label: 'Sin asignar', icon: <AssignmentIcon /> },
  { to: '/training/admin/subida-manual', label: 'Subida manual', icon: <CloudUploadIcon /> },
  { to: '/training/admin/audit-log', label: 'Audit Log', icon: <HistoryIcon /> },
  { to: '/training/admin/exam-config', label: 'Examen', icon: <QuizIcon /> },
];

export const TrainingSidebar: React.FC<{ isAdmin: boolean }> = ({ isAdmin }) => {
  const location = useLocation();
  const [adminOpen, setAdminOpen] = useState(location.pathname.startsWith('/training/admin'));

  const isActive = (path: string) => location.pathname === path || location.pathname.startsWith(path + '/');

  return (
    <Box
      component="nav"
      sx={{
        flexShrink: 0,
        width: designTokens.sidebar.width,
        background: designTokens.sidebar.background,
        borderRight: designTokens.sidebar.borderRight,
        boxShadow: designTokens.sidebar.boxShadow,
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
      }}
    >
      <Box sx={{ py: 2, px: 2, borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
        <Typography variant="subtitle1" fontWeight={600} color="text.primary">
          Training
        </Typography>
      </Box>
      <List component="nav" dense sx={{ px: 1, py: 1 }}>
        {SIDEBAR_LINKS.map(({ to, label, icon }) => (
          <ListItemButton
            key={to}
            component={Link}
            to={to}
            selected={isActive(to)}
            sx={{
              borderRadius: 0,
              mb: 0.5,
              minHeight: 44,
              '&.Mui-selected': {
                bgcolor: 'rgba(13,71,161,0.08)',
                color: 'primary.main',
                '&:hover': { bgcolor: 'rgba(13,71,161,0.12)' },
              },
            }}
          >
            <ListItemIcon sx={{ minWidth: 36 }}>{icon}</ListItemIcon>
            <ListItemText primary={label} primaryTypographyProps={{ fontSize: '0.875rem', fontWeight: 500 }} />
          </ListItemButton>
        ))}
        {isAdmin && (
          <>
            <ListItemButton
              onClick={() => setAdminOpen(!adminOpen)}
              sx={{
                borderRadius: 0,
                mb: 0.5,
                minHeight: 44,
              }}
            >
              <ListItemIcon sx={{ minWidth: 36 }}>
                <SettingsIcon />
              </ListItemIcon>
              <ListItemText primary="Admin" primaryTypographyProps={{ fontSize: '0.875rem', fontWeight: 500 }} />
              {adminOpen ? <ExpandLess /> : <ExpandMore />}
            </ListItemButton>
            <Collapse in={adminOpen} timeout="auto" unmountOnExit>
              <List component="div" disablePadding>
                {ADMIN_LINKS.map(({ to, label, icon }) => (
                  <ListItemButton
                    key={to}
                    component={Link}
                    to={to}
                    selected={isActive(to)}
                    sx={{
                      pl: 4,
                      borderRadius: 0,
                      mb: 0.5,
                      minHeight: 44,
                      '&.Mui-selected': {
                        bgcolor: 'rgba(13,71,161,0.08)',
                        color: 'primary.main',
                        '&:hover': { bgcolor: 'rgba(13,71,161,0.12)' },
                      },
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 32 }}>{icon}</ListItemIcon>
                    <ListItemText primary={label} primaryTypographyProps={{ fontSize: '0.8125rem', fontWeight: 500 }} />
                  </ListItemButton>
                ))}
              </List>
            </Collapse>
          </>
        )}
      </List>
    </Box>
  );
};
