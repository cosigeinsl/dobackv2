/**
 * Controles de Paginación
 * Componente modularizado para paginación de sesiones
 */

import { Pagination, Typography, Box } from '@mui/material';
import React from 'react';

interface PaginationControlsProps {
    page: number;
    totalItems: number;
    itemsPerPage: number;
    hasMore?: boolean;
    onPageChange: (page: number) => void;
}

export const PaginationControls: React.FC<PaginationControlsProps> = ({
    page,
    totalItems,
    itemsPerPage,
    hasMore = false,
    onPageChange
}) => {
    const totalPages = Math.ceil(totalItems / itemsPerPage);

    if (totalItems === 0) {
        return null;
    }

    return (
        <Box sx={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center',
            p: 2,
            borderTop: '1px solid #e2e8f0'
        }}>
            <Typography variant="body2" color="text.secondary">
                Mostrando {Math.min((page - 1) * itemsPerPage + 1, totalItems)} - {Math.min(page * itemsPerPage, totalItems)} de {totalItems}
                {hasMore && ' (puede haber más)'}
            </Typography>
            
            {totalPages > 1 && (
                <Pagination
                    count={totalPages}
                    page={page}
                    onChange={(_, newPage) => onPageChange(newPage)}
                    color="primary"
                    size="small"
                    showFirstButton
                    showLastButton
                />
            )}
        </Box>
    );
};
