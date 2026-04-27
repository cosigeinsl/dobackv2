import MenuIcon from '@mui/icons-material/Menu';
import MenuOpenIcon from '@mui/icons-material/MenuOpen';
import PersonIcon from '@mui/icons-material/Person';
import { Box, IconButton, Menu, MenuItem } from '@mui/material';
import React, { useState } from 'react';
import { t } from "../../i18n";

interface HeaderProps {
    collapsed?: boolean;
    onToggle?: () => void;
}

const Header: React.FC<HeaderProps> = ({ collapsed = false, onToggle }) => {
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

    const handleUserMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
    };

    const handleUserMenuClose = () => {
        setAnchorEl(null);
    };

    return (
        <Box component="header" sx={{ display: 'flex', alignItems: 'center', height: 64, padding: 0, background: '#fff' }}>
            <IconButton
                onClick={onToggle}
                sx={{ fontSize: '16px', width: 64, height: 64 }}
            >
                {collapsed ? <MenuOpenIcon /> : <MenuIcon />}
            </IconButton>
            <Box sx={{ marginLeft: 'auto', marginRight: '24px' }}>
                <IconButton onClick={handleUserMenuOpen}>
                    <PersonIcon />
                </IconButton>
                <Menu
                    anchorEl={anchorEl}
                    open={Boolean(anchorEl)}
                    onClose={handleUserMenuClose}
                >
                    <MenuItem onClick={handleUserMenuClose}>{t('perfil_1')}</MenuItem>
                    <MenuItem onClick={handleUserMenuClose}>{t('configuracion_2')}</MenuItem>
                    <MenuItem onClick={handleUserMenuClose}>{t('cerrar_sesion_6')}</MenuItem>
                </Menu>
            </Box>
        </Box>
    );
};

export default Header; 