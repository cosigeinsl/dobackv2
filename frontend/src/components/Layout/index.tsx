import Box from '@mui/material/Box';
import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Header from '../Header';
import Sidebar from '../Sidebar';

const Layout: React.FC = () => {
    const [sidebarOpen, setSidebarOpen] = useState(true);
    return (
        <Box sx={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
            <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
            <Box sx={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
                <Header />
                <Box component="main" sx={{ p: 3, flex: 1 }}>
                    <Outlet />
                </Box>
            </Box>
        </Box>
    );
};

export default Layout; 