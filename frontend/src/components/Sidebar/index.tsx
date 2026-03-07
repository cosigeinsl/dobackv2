import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import React from 'react';
import { FiHome, FiSettings, FiUser } from 'react-icons/fi';
import { Link, useLocation } from 'react-router-dom';
import { t as _t } from "../../i18n";

const Sidebar: React.FC = () => {
    const location = useLocation();
    const theme = useTheme();
    const isDark = theme.palette.mode === 'dark';

    const menuItems = [
        { icon: FiHome, label: 'Dashboard', path: '/' },
        { icon: FiUser, label: 'Profile', path: '/profile' },
        { icon: FiSettings, label: 'Settings', path: '/settings' },
    ];

    return (
        <Box
            sx={{
                width: 240,
                height: '100vh',
                bgcolor: isDark ? 'grey.800' : 'white',
                borderRight: 1,
                borderColor: isDark ? 'grey.700' : 'grey.200',
                py: 3,
            }}
        >
            <Stack spacing={1} alignItems="stretch">
                {menuItems.map((item) => (
                    <Link key={item.path} to={item.path} style={{ textDecoration: 'none' }}>
                        <Box
                            sx={{
                                px: 3,
                                py: 1.5,
                                bgcolor: location.pathname === item.path ? 'primary.main' : 'transparent',
                                color: location.pathname === item.path ? 'primary.contrastText' : 'text.primary',
                                '&:hover': {
                                    bgcolor: location.pathname === item.path ? 'primary.dark' : 'action.hover',
                                },
                                display: 'flex',
                                alignItems: 'center',
                            }}
                        >
                            <Box component={item.icon} sx={{ mr: 1.5, fontSize: 20 }} />
                            <Typography variant="body2">{item.label}</Typography>
                        </Box>
                    </Link>
                ))}
            </Stack>
        </Box>
    );
};

export default Sidebar;
