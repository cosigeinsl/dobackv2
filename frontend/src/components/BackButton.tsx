import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import type { SxProps, Theme } from '@mui/material/styles';
import React from 'react';
import { useNavigate } from 'react-router-dom';

export type BackButtonProps = {
    sx?: SxProps<Theme>;
    label?: string;
};

const BackButton: React.FC<BackButtonProps> = ({ sx, label = 'Volver' }) => {
    const navigate = useNavigate();

    const handleBack = () => {
        if (window.history.length > 2) {
            navigate(-1);
        } else {
            navigate('/dashboard');
        }
    };

    return (
        <Tooltip title={label}>
            <IconButton onClick={handleBack} sx={sx} aria-label="Volver">
                <ArrowBackIcon />
            </IconButton>
        </Tooltip>
    );
};

export default BackButton; 