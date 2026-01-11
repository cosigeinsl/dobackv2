/**
 * 💀 TimelineSkeleton - Loading skeleton para el Timeline Player
 * 
 * Muestra un placeholder mientras se cargan los datos del timeline
 * Mejora la UX al dar feedback visual inmediato
 * 
 * @version 1.0
 * @date 2026-01-08
 */

import React from 'react';
import { Box, Skeleton, Grid } from '@mui/material';

export const TimelineSkeleton: React.FC = () => {
    return (
        <Box sx={{ width: '100%', height: '100%', p: '4px' }}>
            <Grid container spacing={1} sx={{ height: '100%' }}>
                {/* Columna Izquierda */}
                <Grid item xs={12} md={6} sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {/* Timeline Scrubber Skeleton */}
                    <Skeleton 
                        variant="rectangular" 
                        height={80} 
                        sx={{ borderRadius: '4px' }}
                        animation="wave"
                    />
                    
                    {/* Current State Skeleton */}
                    <Skeleton 
                        variant="rectangular" 
                        height={50} 
                        sx={{ borderRadius: '4px' }}
                        animation="wave"
                    />
                    
                    {/* Stats Skeleton */}
                    <Skeleton 
                        variant="rectangular" 
                        height={30} 
                        sx={{ borderRadius: '4px' }}
                        animation="wave"
                    />
                    
                    {/* Upcoming Events Skeleton */}
                    <Skeleton 
                        variant="rectangular" 
                        height={30} 
                        sx={{ borderRadius: '4px' }}
                        animation="wave"
                    />
                </Grid>

                {/* Columna Derecha */}
                <Grid item xs={12} md={6} sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {/* HUD Skeleton */}
                    <Skeleton 
                        variant="rectangular" 
                        height={40} 
                        sx={{ borderRadius: '4px' }}
                        animation="wave"
                    />
                    
                    {/* Mapa Skeleton */}
                    <Skeleton 
                        variant="rectangular" 
                        sx={{ 
                            flex: 1, 
                            minHeight: 250,
                            borderRadius: '4px' 
                        }}
                        animation="wave"
                    />
                </Grid>
            </Grid>
        </Box>
    );
};
