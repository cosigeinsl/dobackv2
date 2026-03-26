import { Box } from '@mui/material';
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const SIDER_WIDTH = 200;
const SIDER_COLLAPSED_WIDTH = 80;

const Sidebar: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const _navigate = useNavigate();
  const _location = useLocation();

  // --- ELIMINADO: Todo el contenido del Sidebar de navegación global ---
  // Este archivo ya no debe contener lógica de navegación global.
  // --- Fin de eliminación ---

  return (
    <Box
      component="aside"
      sx={{
        width: collapsed ? SIDER_COLLAPSED_WIDTH : SIDER_WIDTH,
        overflow: 'auto',
        height: '100vh',
        position: 'fixed',
        left: 0,
        top: 0,
        bottom: 0,
        backgroundColor: '#001529',
        transition: 'width 0.2s',
        cursor: 'pointer',
      }}
      onClick={() => setCollapsed(v => !v)}
    >
      <div style={{ height: 32, margin: 16, background: 'rgba(255, 255, 255, 0.2)' }} />
      {/* The Menu component and its items are removed as per the edit hint. */}
    </Box>
  );
};

export default Sidebar; 