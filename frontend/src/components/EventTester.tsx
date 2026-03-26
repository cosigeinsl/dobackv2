import { Alert, Box, Button, Card, CardContent, List, ListItem, Stack, Typography } from '@mui/material';
import React, { useState } from 'react';
import { runAllTests, testEventCreation, testEventStatuses, testEventTypes, testVehicleIdFormats } from '../utils/eventTester';
import { logger } from '../utils/logger';
import { t } from "../i18n";

export const EventTester: React.FC = () => {
    const [logs, setLogs] = useState<string[]>([]);
    const [isRunning, setIsRunning] = useState(false);

    const addLog = (message: string) => {
        setLogs(prev => [...prev, `${new Date().toISOString()} - ${message}`]);
    };

    const runTest = async (testFn: () => Promise<void>, testName: string) => {
        try {
            setIsRunning(true);
            addLog(`Iniciando prueba: ${testName}`);

            // Interceptar los logs
            const originalInfo = logger.info;
            const originalError = logger.error;

            logger.info = (message: string, data?: unknown) => {
                originalInfo.call(logger, message, data);
                addLog(`INFO: ${message} ${data !== undefined ? JSON.stringify(data) : ''}`);
            };

            logger.error = (message: string, data?: unknown) => {
                originalError.call(logger, message, data);
                addLog(`ERROR: ${message} ${data !== undefined ? JSON.stringify(data) : ''}`);
            };

            await testFn();

            // Restaurar los logs originales
            logger.info = originalInfo;
            logger.error = originalError;

            addLog(`Prueba completada: ${testName}`);
        } catch (error) {
            addLog(`Error en prueba ${testName}: ${error instanceof Error ? error.message : 'Error desconocido'}`);
        } finally {
            setIsRunning(false);
        }
    };

    return (
        <Card style={{ margin: '20px' }}>
            <CardContent>
            <Stack direction="column" spacing={2} style={{ width: '100%' }}>
                <Typography variant="h6">{t('pruebas_de_eventos')}</Typography>

                <Stack direction="row" spacing={1}>
                    <Button
                        variant="contained"
                        onClick={() => runTest(runAllTests, 'Todas las pruebas')}
                        disabled={isRunning}
                    >
                        {t('ejecutar_todas_las_pruebas')}
                    </Button>

                    <Button
                        variant="outlined"
                        onClick={() => runTest(testEventCreation, 'Creación de Eventos')}
                        disabled={isRunning}
                    >
                        {t('probar_creacion')}
                    </Button>

                    <Button
                        variant="outlined"
                        onClick={() => runTest(testVehicleIdFormats, 'Formatos de VehicleId')}
                        disabled={isRunning}
                    >
                        {t('probar_vehicleids')}
                    </Button>

                    <Button
                        variant="outlined"
                        onClick={() => runTest(testEventTypes, 'Tipos de Eventos')}
                        disabled={isRunning}
                    >
                        {t('probar_tipos')}
                    </Button>

                    <Button
                        variant="outlined"
                        onClick={() => runTest(testEventStatuses, 'Estados')}
                        disabled={isRunning}
                    >
                        {t('probar_estados')}
                    </Button>
                </Stack>

                <Alert severity="info" icon={false}>
                    <Typography variant="subtitle2">Logs de Pruebas</Typography>
                    <Box sx={{ maxHeight: '400px', overflow: 'auto', border: '1px solid #e0e0e0', borderRadius: 1, mt: 1 }}>
                        <List dense>
                            {logs.map((item, index) => (
                                <ListItem key={index}>
                                    <Typography variant="body2" component="code" sx={{ fontFamily: 'monospace' }}>{item}</Typography>
                                </ListItem>
                            ))}
                        </List>
                    </Box>
                </Alert>
            </Stack>
            </CardContent>
        </Card>
    );
}; 