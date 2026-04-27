import React, { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, API_CONFIG, trainingFetch } from '../../../config/api';
import { designTokens } from '../designTokens';
import { PageHeader } from '../components/PageHeader';
import Paper from '@mui/material/Paper';


interface AuditItem {
    id: string;
    action: string;
    actorIdentifier?: string;
    actorDisplayName?: string;
    actorRole?: string;
    sessionId?: string;
    metadata: Record<string, unknown>;
    createdAt: string;
}

export const AuditLogPage: React.FC = () => {
    const { token } = useTrainingAuth();

    const [items, setItems] = useState<AuditItem[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState(false);
    const limit = 50;

    const fetchLog = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        setFetchError(false);
        try {
            const res = await trainingFetch(
                `${TRAINING_ENDPOINTS.ADMIN_AUDIT_LOG}?page=${page}&limit=${limit}`,
                { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }
            );
            if (res.ok) {
                const data = await res.json();
                setItems((data.items || []) as AuditItem[]);
                setTotal(data.total ?? 0);
            } else {
                setItems([]);
                setFetchError(true);
            }
        } catch {
            setItems([]);
            setFetchError(true);
        } finally {
            setLoading(false);
        }
    }, [token, page]);

    useEffect(() => {
        fetchLog();
    }, [fetchLog]);

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', width: '100%' }}>
            <PageHeader title="Audit Log" backTo="/training/instructor/students" hideBack />
            <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            {loading && items.length === 0 ? (
                <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CircularProgress sx={{ color: '#0d47a1' }} />
                </Box>
            ) : fetchError ? (
                <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
                    <Alert severity="error" action={<Button size="small" onClick={fetchLog} sx={{ minHeight: 36 }}>Reintentar</Button>}>
                        Error al cargar el registro de auditoría
                    </Alert>
                </Box>
            ) : (
            <>
            <TableContainer component={Paper} variant="outlined" className="training-table-container-with-page-header" sx={{ flex: 1, minHeight: 0, overflow: 'auto', width: '100%', display: { xs: 'none', md: 'block' }, ...designTokens.paper, bgcolor: '#ffffff' }}>
                <Table size="small" sx={{ width: '100%' }}>
                    <TableHead>
                        <TableRow>
                            <TableCell sx={designTokens.tableHeader}>Fecha</TableCell>
                            <TableCell sx={designTokens.tableHeader}>Acción</TableCell>
                            <TableCell sx={designTokens.tableHeader}>Actor</TableCell>
                            <TableCell sx={designTokens.tableHeader}>Sesión</TableCell>
                            <TableCell sx={designTokens.tableHeader}>Metadata</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {items.map((a) => (
                            <TableRow key={a.id} sx={{ '&:hover': { bgcolor: 'rgba(13,71,161,0.04)' } }}>
                                <TableCell sx={{ py: 0.5, px: 1 }}>
                                    {new Date(a.createdAt).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'medium' })}
                                </TableCell>
                                <TableCell sx={{ py: 0.5, px: 1 }}>{a.action}</TableCell>
                                <TableCell sx={{ py: 0.5, px: 1 }}>{a.actorDisplayName || a.actorIdentifier || '-'}</TableCell>
                                <TableCell sx={{ py: 0.5, px: 1 }}>{a.sessionId ? a.sessionId.slice(0, 8) + '...' : '-'}</TableCell>
                                <TableCell sx={{ py: 0.5, px: 1 }}>
                                    <Typography variant="caption" sx={{ maxWidth: 200, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        {JSON.stringify(a.metadata || {})}
                                    </Typography>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>

            <Box sx={{ flexShrink: 0, display: { xs: 'block', md: 'none' } }}>
                {items.map((a) => (
                    <Box key={a.id} sx={{ p: 2, mb: 1, border: '1px solid', borderColor: 'divider', borderRadius: 0 }}>
                        <Typography variant="subtitle2">{a.action}</Typography>
                        <Typography variant="caption" color="text.secondary">
                            {new Date(a.createdAt).toLocaleString('es-ES')} · {a.actorDisplayName || a.actorIdentifier || '-'}
                        </Typography>
                        {a.sessionId && (
                            <Typography variant="caption" display="block" color="text.secondary">
                                Sesión: {a.sessionId.slice(0, 8)}...
                            </Typography>
                        )}
                    </Box>
                ))}
            </Box>

            {!loading && items.length === 0 && (
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4, flexShrink: 0 }}>
                    <Typography variant="body2" color="text.secondary">
                        No hay registros de auditoría para mostrar
                    </Typography>
                </Box>
            )}

            {total > limit && (
                <Box sx={{ flexShrink: 0, mt: 2, display: 'flex', gap: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <Button
                        size="small"
                        variant="outlined"
                        disabled={page <= 1 || loading}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        sx={{ minHeight: 36, textTransform: 'none' }}
                    >
                        Anterior
                    </Button>
                    <Typography variant="body2" color="text.secondary">
                        {page} / {Math.ceil(total / limit)}
                    </Typography>
                    <Button
                        size="small"
                        variant="outlined"
                        disabled={page >= Math.ceil(total / limit) || loading}
                        onClick={() => setPage((p) => p + 1)}
                        sx={{ minHeight: 36, textTransform: 'none' }}
                    >
                        Siguiente
                    </Button>
                </Box>
            )}
            </>
            )}
            </Box>
        </Box>
    );
};
