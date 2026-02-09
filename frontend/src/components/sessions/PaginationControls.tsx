import Box from '@mui/material/Box';
import Pagination from '@mui/material/Pagination';
import Typography from '@mui/material/Typography';
import React from 'react';

interface PaginationControlsProps {
    page: number;
    totalPages: number;
    totalItems: number;
    itemsPerPage: number;
    onPageChange: (newPage: number) => void;
    disabled?: boolean;
}

/**
 * Componente de controles de paginación reutilizable
 */
export const PaginationControls: React.FC<PaginationControlsProps> = ({
    page,
    totalPages,
    totalItems,
    itemsPerPage,
    onPageChange,
    disabled = false
}) => {
    const startItem = (page - 1) * itemsPerPage + 1;
    const endItem = Math.min(page * itemsPerPage, totalItems);

    const handleChange = (_event: React.ChangeEvent<unknown>, value: number) => {
        onPageChange(value);
    };

    if (totalPages <= 1) {
        return null;
    }

    return (
        <Box
            sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                mt: 3,
                mb: 2,
                flexWrap: 'wrap',
                gap: 2
            }}
        >
            <Typography variant="body2" color="text.secondary">
                Mostrando {startItem}-{endItem} de {totalItems} sesiones
            </Typography>

            <Pagination
                count={totalPages}
                page={page}
                onChange={handleChange}
                color="primary"
                showFirstButton
                showLastButton
                disabled={disabled}
                siblingCount={1}
                boundaryCount={1}
            />
        </Box>
    );
};
