import RestartIcon from '@mui/icons-material/RestartAlt';
import RefreshIcon from '@mui/icons-material/Refresh';
import TimelineIcon from '@mui/icons-material/Timeline';
import DeleteIcon from '@mui/icons-material/DeleteForever';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React from 'react';
import BuildIcon from '@mui/icons-material/Build';

interface IngestionDialogsProps {
    scanDialogOpen: boolean;
    forceRescanDialogOpen: boolean;
    deleteDialogOpen: boolean;
    deleteVehicleConfirmOpen: boolean;
    regenerateDialogOpen: boolean;
    regenerateEventsDialogOpen: boolean;
    scanStartDate: string;
    forceStartDate: string;
    regenerateFromDate: string;
    regenerateFlow: 'server' | 'stability';
    regenerateVerbose: boolean;
    scanAllOrgs: boolean;
    ingestIntoAllOrgs: boolean;
    forceScanAllOrgs: boolean;
    forceIngestIntoAllOrgs: boolean;
    selectedOrgsToDelete: string[];
    organizations: { id: string; name: string }[];
    userRole: string | undefined;
    scanning: boolean;
    forceRescanning: boolean;
    regenerating: boolean;
    regeneratingEvents: boolean;
    deletingSessions: boolean;
    deletingVehicleData: boolean;
    vehicleToDeleteId: string;
    vehiclesList: { id: string; name: string; identifier: string }[];
    onCloseScanDialog: () => void;
    onScan: () => void;
    onScanStartDateChange: (date: string) => void;
    onScanAllOrgsChange: (checked: boolean) => void;
    onIngestIntoAllOrgsChange: (checked: boolean) => void;
    onCloseForceRescanDialog: () => void;
    onForceRescan: () => void;
    onForceStartDateChange: (date: string) => void;
    onForceScanAllOrgsChange: (checked: boolean) => void;
    onForceIngestIntoAllOrgsChange: (checked: boolean) => void;
    onCloseRegenerateDialog: () => void;
    onRegenerate: () => void;
    onRegenerateFromDateChange: (date: string) => void;
    onRegenerateVerboseChange: (checked: boolean) => void;
    onCloseRegenerateEventsDialog: () => void;
    onRegenerateEvents: () => void;
    onCloseDeleteDialog: () => void;
    onDeleteSessions: () => void;
    onOrgToggle: (orgId: string) => void;
    onCloseDeleteVehicleConfirm: () => void;
    onDeleteVehicleData: () => void;
    onVehicleToDeleteChange: (vehicleId: string) => void;
}

export const IngestionDialogs: React.FC<IngestionDialogsProps> = ({
    scanDialogOpen,
    forceRescanDialogOpen,
    deleteDialogOpen,
    deleteVehicleConfirmOpen,
    regenerateDialogOpen,
    regenerateEventsDialogOpen,
    scanStartDate,
    forceStartDate,
    regenerateFromDate,
    regenerateFlow,
    regenerateVerbose,
    scanAllOrgs,
    ingestIntoAllOrgs,
    forceScanAllOrgs,
    forceIngestIntoAllOrgs,
    selectedOrgsToDelete,
    organizations,
    userRole,
    scanning,
    forceRescanning,
    regenerating,
    regeneratingEvents,
    deletingSessions,
    deletingVehicleData,
    vehicleToDeleteId,
    vehiclesList,
    onCloseScanDialog,
    onScan,
    onScanStartDateChange,
    onScanAllOrgsChange,
    onIngestIntoAllOrgsChange,
    onCloseForceRescanDialog,
    onForceRescan,
    onForceStartDateChange,
    onForceScanAllOrgsChange,
    onForceIngestIntoAllOrgsChange,
    onCloseRegenerateDialog,
    onRegenerate,
    onRegenerateFromDateChange,
    onRegenerateVerboseChange,
    onCloseRegenerateEventsDialog,
    onRegenerateEvents,
    onCloseDeleteDialog,
    onDeleteSessions,
    onOrgToggle,
    onCloseDeleteVehicleConfirm,
    onDeleteVehicleData,
    onVehicleToDeleteChange: _onVehicleToDeleteChange,
}) => {
    const isAdmin = userRole === 'ADMIN';

    return (
        <>
            <Dialog
                open={scanDialogOpen}
                onClose={() => !scanning && onCloseScanDialog()}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>Ejecutar Escaneo Manual</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Selecciona el día a partir del cual buscar archivos al ejecutar el escaneo manual.
                    </Typography>
                    {isAdmin && (
                        <Box sx={{ mb: 1 }}>
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={scanAllOrgs}
                                        onChange={(e) => onScanAllOrgsChange(e.target.checked)}
                                    />
                                }
                                label="Escanear todas las organizaciones"
                                sx={{ display: 'block' }}
                            />
                            {scanAllOrgs && (
                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            checked={ingestIntoAllOrgs}
                                            onChange={(e) => onIngestIntoAllOrgsChange(e.target.checked)}
                                        />
                                    }
                                    label="Ingestar en todas las orgs (usar una carpeta como fuente)"
                                    sx={{ display: 'block', ml: 2 }}
                                />
                            )}
                        </Box>
                    )}
                    <TextField
                        label="Fecha de inicio"
                        type="date"
                        value={scanStartDate}
                        onChange={(e) => onScanStartDateChange(e.target.value)}
                        fullWidth
                        InputLabelProps={{ shrink: true }}
                        sx={{ mt: 1 }}
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={onCloseScanDialog} disabled={scanning}>Cancelar</Button>
                    <Button
                        onClick={onScan}
                        variant="contained"
                        disabled={scanning || (!scanStartDate && !scanAllOrgs)}
                        startIcon={scanning ? <CircularProgress size={20} /> : <RefreshIcon />}
                    >
                        {scanning ? 'Escaneando...' : 'Ejecutar Escaneo'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={forceRescanDialogOpen}
                onClose={() => !forceRescanning && onCloseForceRescanDialog()}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>Forzar Reprocesamiento</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Opcional: selecciona una fecha para procesar solo archivos desde ese día.
                    </Typography>
                    {isAdmin && (
                        <Box sx={{ mb: 1 }}>
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={forceScanAllOrgs}
                                        onChange={(e) => onForceScanAllOrgsChange(e.target.checked)}
                                    />
                                }
                                label="Todas las organizaciones"
                                sx={{ display: 'block' }}
                            />
                            {forceScanAllOrgs && (
                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            checked={forceIngestIntoAllOrgs}
                                            onChange={(e) => onForceIngestIntoAllOrgsChange(e.target.checked)}
                                        />
                                    }
                                    label="Ingestar en todas las orgs"
                                    sx={{ display: 'block', ml: 2 }}
                                />
                            )}
                        </Box>
                    )}
                    <TextField
                        label="Fecha de inicio (opcional)"
                        type="date"
                        value={forceStartDate}
                        onChange={(e) => onForceStartDateChange(e.target.value)}
                        fullWidth
                        InputLabelProps={{ shrink: true }}
                        sx={{ mt: 1 }}
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={onCloseForceRescanDialog} disabled={forceRescanning}>Cancelar</Button>
                    <Button
                        onClick={onForceRescan}
                        variant="contained"
                        color="warning"
                        disabled={forceRescanning}
                        startIcon={forceRescanning ? <CircularProgress size={20} /> : <RestartIcon />}
                    >
                        {forceRescanning ? 'Procesando...' : 'Forzar Reprocesamiento'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={regenerateDialogOpen}
                onClose={() => !regenerating && onCloseRegenerateDialog()}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>
                    {regenerateFlow === 'stability'
                        ? 'Regenerar estabilidad e incidencias'
                        : 'Regenerar todo servidor'}
                </DialogTitle>
                <DialogContent>
                    {regenerateFlow === 'stability' ? (
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Ejecuta en el servidor el mismo flujo que scripts/recalcular-incidencias-y-kpis.ps1
                        </Typography>
                    ) : (
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Regenera segmentos operacionales, eventos, violaciones y KPIs.
                        </Typography>
                    )}
                    <TextField
                        label="Desde fecha (opcional)"
                        type="date"
                        value={regenerateFromDate}
                        onChange={(e) => onRegenerateFromDateChange(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        fullWidth
                        size="small"
                        sx={{ mt: 1 }}
                    />
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={regenerateVerbose}
                                onChange={(e) => onRegenerateVerboseChange(e.target.checked)}
                                color="primary"
                            />
                        }
                        label="Log máximo (verbose)"
                        sx={{ mt: 2, display: 'block' }}
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={onCloseRegenerateDialog} disabled={regenerating}>Cancelar</Button>
                    <Button
                        variant="contained"
                        color="secondary"
                        onClick={onRegenerate}
                        disabled={regenerating}
                        startIcon={regenerating ? <CircularProgress size={20} /> : <BuildIcon />}
                    >
                        {regenerating ? 'Iniciando...' : 'Regenerar'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={regenerateEventsDialogOpen}
                onClose={() => !regeneratingEvents && onCloseRegenerateEventsDialog()}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>Regenerar eventos de estabilidad</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Elimina los eventos existentes y los regenera aplicando el filtro minSamples.
                        Los episodios con menos de 3 muestras se descartan.
                    </Typography>
                    <Alert severity="info" sx={{ mt: 1 }}>
                        Solo afecta a la organización actual.
                    </Alert>
                </DialogContent>
                <DialogActions>
                    <Button onClick={onCloseRegenerateEventsDialog} disabled={regeneratingEvents}>Cancelar</Button>
                    <Button
                        variant="contained"
                        onClick={onRegenerateEvents}
                        disabled={regeneratingEvents}
                        startIcon={regeneratingEvents ? <CircularProgress size={20} /> : <TimelineIcon />}
                    >
                        {regeneratingEvents ? 'Iniciando...' : 'Regenerar eventos'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={deleteDialogOpen}
                onClose={() => !deletingSessions && onCloseDeleteDialog()}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ color: 'error.main' }}>Confirmar Borrado de Sesiones</DialogTitle>
                <DialogContent>
                    {isAdmin && organizations.length > 0 && (
                        <Box sx={{ mb: 2 }}>
                            <Typography variant="subtitle2" fontWeight="600" gutterBottom>
                                Selecciona las organizaciones:
                            </Typography>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mt: 1 }}>
                                {organizations.map((org) => (
                                    <FormControlLabel
                                        key={org.id}
                                        control={
                                            <Checkbox
                                                checked={selectedOrgsToDelete.includes(org.id)}
                                                onChange={() => onOrgToggle(org.id)}
                                                color="error"
                                            />
                                        }
                                        label={org.name}
                                    />
                                ))}
                            </Box>
                        </Box>
                    )}
                    <Alert severity="error" sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" fontWeight="600" gutterBottom>
                            Esta acción es IRREVERSIBLE
                        </Typography>
                        <Typography variant="body2" component="div">
                            <strong>Se elimina:</strong> Todas las sesiones, mediciones (GPS, CAN, estabilidad, rotativo),
                            eventos, violaciones de velocidad, KPIs, segmentos operativos, reportes generados y logs de procesamiento.
                        </Typography>
                    </Alert>
                    <Alert severity="info">
                        <Typography variant="body2" component="div">
                            <strong>Se conserva:</strong> Vehículos, organizaciones, usuarios, geocercas, zonas y configuración.
                            Podrás subir archivos desde cero.
                        </Typography>
                    </Alert>
                </DialogContent>
                <DialogActions>
                    <Button onClick={onCloseDeleteDialog} disabled={deletingSessions}>Cancelar</Button>
                    <Button
                        onClick={() => onDeleteSessions()}
                        variant="contained"
                        color="error"
                        disabled={deletingSessions || (isAdmin && selectedOrgsToDelete.length === 0)}
                        startIcon={deletingSessions ? <CircularProgress size={20} /> : <DeleteIcon />}
                    >
                        {deletingSessions ? 'Borrando...' : 'Sí, Borrar Todo'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={deleteVehicleConfirmOpen}
                onClose={() => !deletingVehicleData && onCloseDeleteVehicleConfirm()}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ color: 'error.main' }}>
                    Eliminar todos los datos del vehículo
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        Se eliminarán de la BDD todas las sesiones, eventos, KPIs, archivos subidos y el propio vehículo.
                    </Typography>
                    {vehicleToDeleteId && (
                        <Typography variant="body2" fontWeight="600" sx={{ mb: 1 }}>
                            Vehículo: {vehiclesList.find((v) => v.id === vehicleToDeleteId)?.name}
                        </Typography>
                    )}
                    <Typography variant="body2" color="error.main" fontWeight="600">
                        Esta acción es irreversible. ¿Continuar?
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={onCloseDeleteVehicleConfirm} disabled={deletingVehicleData}>Cancelar</Button>
                    <Button
                        onClick={onDeleteVehicleData}
                        variant="contained"
                        color="error"
                        disabled={deletingVehicleData}
                        startIcon={deletingVehicleData ? <CircularProgress size={20} /> : <DeleteIcon />}
                    >
                        {deletingVehicleData ? 'Eliminando...' : 'Eliminar todo'}
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
};
