import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders } from '../../../config/api';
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
    const { token, user } = useTrainingAuth();
    const navigate = useNavigate();

    useEffect(() => {
        if (!user) return;
        if (user.role !== 'ADMIN_TRAINING') {
            navigate('/training/instructor/students', { replace: true });
        }
    }, [user, navigate]);
    const [items, setItems] = useState<AuditItem[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const limit = 50;

    const fetchLog = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        try {
            const res = await fetch(
                `${TRAINING_ENDPOINTS.ADMIN_AUDIT_LOG}?page=${page}&limit=${limit}`,
                { headers: createTrainingAuthHeaders(token) }
            );
            if (res.ok) {
                const data = await res.json();
                setItems((data.items || []) as AuditItem[]);
                setTotal(data.total ?? 0);
            }
        } catch {
            setItems([]);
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
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2, flexShrink: 0 }}>
                    Sin registros
                </Typography>
            )}

            {total > limit && (
                <Box sx={{ flexShrink: 0, mt: 2, display: 'flex', gap: 1, justifyContent: 'center' }}>
                    <Typography variant="body2" color="text.secondary">
                        Página {page} de {Math.ceil(total / limit)}
                    </Typography>
                    <Typography
                        variant="body2"
                        component="button"
                        sx={{ cursor: 'pointer', border: 'none', background: 'none', color: 'primary.main' }}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                        Anterior
                    </Typography>
                    <Typography
                        variant="body2"
                        component="button"
                        sx={{ cursor: 'pointer', border: 'none', background: 'none', color: 'primary.main' }}
                        onClick={() => setPage((p) => p + 1)}
                    >
                        Siguiente
                    </Typography>
                </Box>
            )}
            </Box>
        </Box>
    );
};
