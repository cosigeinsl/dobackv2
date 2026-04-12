import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import KeyIcon from '@mui/icons-material/Key';
import KeyOffIcon from '@mui/icons-material/KeyOff';
import NetworkPingIcon from '@mui/icons-material/NetworkPing';
import RefreshIcon from '@mui/icons-material/Refresh';
import RouterIcon from '@mui/icons-material/Router';
import SendIcon from '@mui/icons-material/Send';
import WifiIcon from '@mui/icons-material/Wifi';
import WifiOffIcon from '@mui/icons-material/WifiOff';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { AdminAPI } from '../../api/admin';
import { logger } from '../../utils/logger';

interface VehicleDevice {
    id: string;
    name: string;
    identifier?: string;
    hasToken: boolean;
    expiresAt: string | null;
    isConnected: boolean;
    totalSessions: number;
    lastActivity: string | null;
    lastPosition: {
        lat: number;
        lon: number;
        speed: number;
        timestamp: string;
    } | null;
}

interface GeneratedToken {
    vehicleName: string;
    identifier: string;
    token: string;
    expiresAt: string | null;
}

const COMMANDS = [
    { value: 'PING', label: 'Ping', description: 'Verificar conectividad' },
    { value: 'DIAGNOSTIC', label: 'Diagnóstico', description: 'Obtener estado del dispositivo' },
    { value: 'CONFIG_UPDATE', label: 'Actualizar Config', description: 'Enviar nueva configuración' },
    { value: 'REBOOT', label: 'Reiniciar', description: 'Reiniciar dispositivo' },
] as const;

const DeviceManagement: React.FC = () => {
    const [vehicles, setVehicles] = useState<VehicleDevice[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    // Token dialog
    const [generatedToken, setGeneratedToken] = useState<GeneratedToken | null>(null);
    const [tokenCopied, setTokenCopied] = useState(false);

    // Command dialog
    const [commandDialog, setCommandDialog] = useState<{ vehicleId: string; vehicleName: string } | null>(null);
    const [selectedCommand, setSelectedCommand] = useState<'PING' | 'DIAGNOSTIC' | 'CONFIG_UPDATE' | 'REBOOT'>('PING');
    const [commandSending, setCommandSending] = useState(false);

    // Confirm revoke
    const [revokeTarget, setRevokeTarget] = useState<{ id: string; name: string } | null>(null);

    const loadDevices = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const devices = await AdminAPI.getDevicesStatus();

            const raw = devices as Array<Record<string, unknown>>;
            setVehicles(raw.map(d => ({
                id: d.vehicleId as string,
                name: (d.name as string) ?? (d.identifier as string) ?? 'Sin nombre',
                identifier: (d.identifier as string) ?? undefined,
                hasToken: d.hasToken as boolean,
                expiresAt: d.expiresAt as string | null,
                isConnected: d.isConnected as boolean,
                totalSessions: (d.totalSessions as number) ?? 0,
                lastActivity: (d.lastActivity as string) ?? null,
                lastPosition: d.lastPosition as VehicleDevice['lastPosition']
            })));
        } catch (err) {
            logger.error('Error cargando dispositivos:', err);
            setError('Error al cargar la lista de dispositivos');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadDevices(); }, [loadDevices]);

    const handleGenerateToken = async (vehicleId: string) => {
        try {
            const result = await AdminAPI.generateDeviceToken(vehicleId);
            setGeneratedToken({
                vehicleName: result.vehicleName,
                identifier: result.identifier,
                token: result.token,
                expiresAt: result.expiresAt
            });
            setTokenCopied(false);
            // Update local state
            setVehicles(prev => prev.map(v =>
                v.id === vehicleId
                    ? { ...v, hasToken: true, expiresAt: result.expiresAt }
                    : v
            ));
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error generando token';
            setError(msg);
        }
    };

    const handleRevokeToken = async () => {
        if (!revokeTarget) return;
        try {
            await AdminAPI.revokeDeviceToken(revokeTarget.id);
            setVehicles(prev => prev.map(v =>
                v.id === revokeTarget.id
                    ? { ...v, hasToken: false, expiresAt: null, isConnected: false }
                    : v
            ));
            setSuccess(`Token de ${revokeTarget.name} revocado`);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error revocando token';
            setError(msg);
        } finally {
            setRevokeTarget(null);
        }
    };

    const handleSendCommand = async () => {
        if (!commandDialog) return;
        setCommandSending(true);
        try {
            await AdminAPI.sendDeviceCommand(commandDialog.vehicleId, selectedCommand);
            setSuccess(`Comando ${selectedCommand} enviado a ${commandDialog.vehicleName}`);
            setCommandDialog(null);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error enviando comando';
            setError(msg);
        } finally {
            setCommandSending(false);
        }
    };

    const handleCopyToken = async (token: string) => {
        await navigator.clipboard.writeText(token);
        setTokenCopied(true);
    };

    const connectedCount = vehicles.filter(v => v.isConnected).length;
    const withTokenCount = vehicles.filter(v => v.hasToken).length;

    if (loading) {
        return (
            <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
                <CircularProgress />
            </Box>
        );
    }

    return (
        <>
            {/* Header con stats */}
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 3 }}>
                <Typography variant="h6">
                    Gestión de Dispositivos
                </Typography>
                <Stack direction="row" spacing={2} alignItems="center">
                    <Chip
                        icon={<WifiIcon />}
                        label={`${connectedCount} conectado${connectedCount !== 1 ? 's' : ''}`}
                        color={connectedCount > 0 ? 'success' : 'default'}
                        variant="outlined"
                    />
                    <Chip
                        icon={<KeyIcon />}
                        label={`${withTokenCount} con token`}
                        color={withTokenCount > 0 ? 'primary' : 'default'}
                        variant="outlined"
                    />
                    <Tooltip title="Actualizar">
                        <IconButton onClick={loadDevices} color="primary">
                            <RefreshIcon />
                        </IconButton>
                    </Tooltip>
                </Stack>
            </Stack>

            {/* Tabla de vehículos */}
            <TableContainer component={Paper} variant="outlined">
                <Table>
                    <TableHead>
                        <TableRow>
                            <TableCell>Vehículo</TableCell>
                            <TableCell align="center">Token</TableCell>
                            <TableCell align="center">Conexión</TableCell>
                            <TableCell>Última posición</TableCell>
                            <TableCell align="right">Sesiones</TableCell>
                            <TableCell>Última actividad</TableCell>
                            <TableCell align="center">Acciones</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {vehicles.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6} align="center">
                                    <Typography color="text.secondary" sx={{ py: 4 }}>
                                        No hay vehículos registrados
                                    </Typography>
                                </TableCell>
                            </TableRow>
                        ) : (
                            vehicles.map((vehicle) => (
                                <TableRow key={vehicle.id} hover>
                                    <TableCell>
                                        <Typography variant="body2" fontWeight="medium">
                                            {vehicle.name}
                                        </Typography>
                                        {vehicle.identifier && (
                                            <Typography variant="caption" color="text.secondary" fontFamily="monospace">
                                                {vehicle.identifier}
                                            </Typography>
                                        )}
                                    </TableCell>
                                    <TableCell align="center">
                                        {vehicle.hasToken ? (
                                            <Chip
                                                icon={<KeyIcon />}
                                                label="Activo"
                                                size="small"
                                                color="success"
                                            />
                                        ) : (
                                            <Chip
                                                label="Sin token"
                                                size="small"
                                                color="default"
                                                variant="outlined"
                                            />
                                        )}
                                    </TableCell>
                                    <TableCell align="center">
                                        {vehicle.isConnected ? (
                                            <Chip
                                                icon={<WifiIcon />}
                                                label="Online"
                                                size="small"
                                                color="success"
                                            />
                                        ) : (
                                            <Chip
                                                icon={<WifiOffIcon />}
                                                label="Offline"
                                                size="small"
                                                color="default"
                                                variant="outlined"
                                            />
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        {vehicle.lastPosition ? (
                                            <Stack spacing={0}>
                                                <Typography variant="body2" fontFamily="monospace" fontSize="0.8rem">
                                                    {vehicle.lastPosition.lat.toFixed(4)}, {vehicle.lastPosition.lon.toFixed(4)}
                                                </Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    {vehicle.lastPosition.speed.toFixed(0)} km/h &middot; {new Date(vehicle.lastPosition.timestamp).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                                                </Typography>
                                            </Stack>
                                        ) : (
                                            <Typography variant="body2" color="text.disabled">Sin datos</Typography>
                                        )}
                                    </TableCell>
                                    <TableCell align="right">
                                        <Typography variant="body2">
                                            {vehicle.totalSessions}
                                        </Typography>
                                    </TableCell>
                                    <TableCell>
                                        <Typography variant="body2" color="text.secondary">
                                            {vehicle.lastActivity
                                                ? new Date(vehicle.lastActivity).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
                                                : '-'}
                                        </Typography>
                                    </TableCell>
                                    <TableCell align="center">
                                        <Stack direction="row" spacing={0.5} justifyContent="center">
                                            {!vehicle.hasToken ? (
                                                <Tooltip title="Generar token">
                                                    <IconButton
                                                        size="small"
                                                        color="primary"
                                                        onClick={() => handleGenerateToken(vehicle.id)}
                                                    >
                                                        <KeyIcon />
                                                    </IconButton>
                                                </Tooltip>
                                            ) : (
                                                <>
                                                    <Tooltip title="Regenerar token">
                                                        <IconButton
                                                            size="small"
                                                            color="warning"
                                                            onClick={() => handleGenerateToken(vehicle.id)}
                                                        >
                                                            <KeyIcon />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Revocar token">
                                                        <IconButton
                                                            size="small"
                                                            color="error"
                                                            onClick={() => setRevokeTarget({ id: vehicle.id, name: vehicle.name })}
                                                        >
                                                            <KeyOffIcon />
                                                        </IconButton>
                                                    </Tooltip>
                                                </>
                                            )}
                                            {vehicle.isConnected && (
                                                <Tooltip title="Enviar comando">
                                                    <IconButton
                                                        size="small"
                                                        color="info"
                                                        onClick={() => setCommandDialog({
                                                            vehicleId: vehicle.id,
                                                            vehicleName: vehicle.name
                                                        })}
                                                    >
                                                        <SendIcon />
                                                    </IconButton>
                                                </Tooltip>
                                            )}
                                        </Stack>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Leyenda de uso */}
            <Paper variant="outlined" sx={{ mt: 3, p: 2 }}>
                <Typography variant="subtitle2" gutterBottom>
                    Conexión de dispositivos
                </Typography>
                <Grid container spacing={2}>
                    <Grid item xs={12} md={4}>
                        <Stack direction="row" spacing={1} alignItems="center">
                            <RouterIcon color="action" fontSize="small" />
                            <Typography variant="body2" color="text.secondary">
                                1. Genera un token para el vehículo
                            </Typography>
                        </Stack>
                    </Grid>
                    <Grid item xs={12} md={4}>
                        <Stack direction="row" spacing={1} alignItems="center">
                            <ContentCopyIcon color="action" fontSize="small" />
                            <Typography variant="body2" color="text.secondary">
                                2. Copia el token al dispositivo (RPi)
                            </Typography>
                        </Stack>
                    </Grid>
                    <Grid item xs={12} md={4}>
                        <Stack direction="row" spacing={1} alignItems="center">
                            <NetworkPingIcon color="action" fontSize="small" />
                            <Typography variant="body2" color="text.secondary">
                                3. El dispositivo conecta via WebSocket
                            </Typography>
                        </Stack>
                    </Grid>
                </Grid>
            </Paper>

            {/* Dialog: Token generado */}
            <Dialog
                open={!!generatedToken}
                onClose={() => setGeneratedToken(null)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>Token generado</DialogTitle>
                <DialogContent>
                    <Alert severity="warning" sx={{ mb: 2 }}>
                        Este token solo se muestra UNA vez. Copialo antes de cerrar.
                    </Alert>
                    <Stack spacing={2}>
                        <Typography variant="body2">
                            <strong>Vehículo:</strong> {generatedToken?.vehicleName}
                        </Typography>
                        <Typography variant="body2">
                            <strong>Identificador:</strong> {generatedToken?.identifier}
                        </Typography>
                        <TextField
                            label="Token"
                            value={generatedToken?.token ?? ''}
                            fullWidth
                            slotProps={{ input: { readOnly: true } }}
                            sx={{ '& input': { fontFamily: 'monospace', fontSize: '0.85rem' } }}
                        />
                        <Button
                            variant={tokenCopied ? 'outlined' : 'contained'}
                            startIcon={<ContentCopyIcon />}
                            color={tokenCopied ? 'success' : 'primary'}
                            onClick={() => generatedToken && handleCopyToken(generatedToken.token)}
                            fullWidth
                        >
                            {tokenCopied ? 'Copiado!' : 'Copiar token'}
                        </Button>
                        <TextField
                            label="Comando de prueba"
                            value={generatedToken ? `python3 scripts/test_vehicle_ws.py "${generatedToken.token}" --duration 10` : ''}
                            fullWidth
                            slotProps={{ input: { readOnly: true } }}
                            sx={{ '& input': { fontFamily: 'monospace', fontSize: '0.8rem' } }}
                        />
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setGeneratedToken(null)}>
                        Cerrar
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Dialog: Confirmar revocación */}
            <Dialog open={!!revokeTarget} onClose={() => setRevokeTarget(null)}>
                <DialogTitle>Revocar token</DialogTitle>
                <DialogContent>
                    <Typography>
                        Vas a revocar el token de <strong>{revokeTarget?.name}</strong>.
                        El dispositivo se desconectará y no podrá reconectar hasta que generes uno nuevo.
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setRevokeTarget(null)}>Cancelar</Button>
                    <Button onClick={handleRevokeToken} color="error" variant="contained">
                        Revocar
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Dialog: Enviar comando */}
            <Dialog
                open={!!commandDialog}
                onClose={() => setCommandDialog(null)}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle>Enviar comando a {commandDialog?.vehicleName}</DialogTitle>
                <DialogContent>
                    <FormControl fullWidth sx={{ mt: 1 }}>
                        <InputLabel>Comando</InputLabel>
                        <Select
                            value={selectedCommand}
                            label="Comando"
                            onChange={(e) => setSelectedCommand(e.target.value as typeof selectedCommand)}
                        >
                            {COMMANDS.map((cmd) => (
                                <MenuItem key={cmd.value} value={cmd.value}>
                                    <Stack>
                                        <Typography variant="body2">{cmd.label}</Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {cmd.description}
                                        </Typography>
                                    </Stack>
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setCommandDialog(null)} disabled={commandSending}>
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleSendCommand}
                        variant="contained"
                        disabled={commandSending}
                        startIcon={commandSending ? <CircularProgress size={16} /> : <SendIcon />}
                    >
                        {commandSending ? 'Enviando...' : 'Enviar'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Notifications */}
            <Snackbar open={!!error} autoHideDuration={6000} onClose={() => setError(null)}>
                <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>
            </Snackbar>
            <Snackbar open={!!success} autoHideDuration={3000} onClose={() => setSuccess(null)}>
                <Alert severity="success" onClose={() => setSuccess(null)}>{success}</Alert>
            </Snackbar>
        </>
    );
};

export default DeviceManagement;
