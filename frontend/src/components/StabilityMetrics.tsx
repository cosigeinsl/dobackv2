import { Box, Card, CardContent, Grid, Typography } from '@mui/material';
import React from 'react';
import { StabilityMetrics as StabilityMetricsType } from '../types/stability';
import { getMetricColor } from '../utils/colors';
interface StabilityMetricsProps {
    metrics: StabilityMetricsType;
}

export const StabilityMetrics: React.FC<StabilityMetricsProps> = ({ metrics }) => {
    return (
        <Grid container spacing={2} className="mb-6">
            <Grid item xs={3}>
                <Card>
                    <CardContent>
                        <Box>
                            <Typography variant="caption">LTR</Typography>
                            <Typography variant="h6" style={{ color: getMetricColor('ltr', metrics.lateralAcceleration?.avg || 0) }}>
                                {(metrics.lateralAcceleration?.avg || 0).toFixed(3)}
                            </Typography>
                        </Box>
                    </CardContent>
                </Card>
            </Grid>
            <Grid item xs={3}>
                <Card>
                    <CardContent>
                        <Box>
                            <Typography variant="caption">SSF</Typography>
                            <Typography variant="h6" style={{ color: getMetricColor('ssf', metrics.longitudinalAcceleration?.avg || 0) }}>
                                {(metrics.longitudinalAcceleration?.avg || 0).toFixed(3)}
                            </Typography>
                        </Box>
                    </CardContent>
                </Card>
            </Grid>
            <Grid item xs={3}>
                <Card>
                    <CardContent>
                        <Box>
                            <Typography variant="caption">DRS</Typography>
                            <Typography variant="h6" style={{ color: getMetricColor('drs', metrics.verticalAcceleration?.avg || 0) }}>
                                {(metrics.verticalAcceleration?.avg || 0).toFixed(3)}
                            </Typography>
                        </Box>
                    </CardContent>
                </Card>
            </Grid>
            <Grid item xs={3}>
                <Card>
                    <CardContent>
                        <Box>
                            <Typography variant="caption">RSC</Typography>
                            <Typography variant="h6" style={{ color: getMetricColor('rsc', metrics.stabilityIndex || 0) }}>
                                {(metrics.stabilityIndex || 0).toFixed(3)}
                            </Typography>
                        </Box>
                    </CardContent>
                </Card>
            </Grid>
        </Grid>
    );
}; 