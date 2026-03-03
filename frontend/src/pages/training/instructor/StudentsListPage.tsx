import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TableSortLabel from '@mui/material/TableSortLabel';
import TablePagination from '@mui/material/TablePagination';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import SearchIcon from '@mui/icons-material/Search';
import InputAdornment from '@mui/material/InputAdornment';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { useTrainingStudents, type StudentItem } from '../../../hooks/useTrainingStudents';
import { designTokens } from '../designTokens';

const BLUE = designTokens.palette.primary.main;

type StatusFilter = 'all' | 'running' | 'with_sessions' | 'completed' | 'with_errors';
type SortField = 'name' | 'sessions' | 'lastActivity';
type SortOrder = 'asc' | 'desc';

function SummaryCard({ label, value, valueColor }: { label: string; value: number; valueColor: string }) {
    return (
        <Box sx={{ display: 'inline-flex', alignItems: 'baseline', gap: 0.125 }}>
            <Typography component="span" sx={{ fontSize: '0.65rem', color: `${BLUE} !important`, fontWeight: 600 }}>{label}:</Typography>
            <Typography component="span" sx={{ fontWeight: 700, color: `${valueColor} !important`, fontSize: '0.7rem' }}>{value}</Typography>
        </Box>
    );
}

export const StudentsListPage: React.FC = () => {
    const { token } = useTrainingAuth();
    const navigate = useNavigate();
    const [filter, setFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [sortField, setSortField] = useState<SortField>('lastActivity');
    const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
    const [page, setPage] = useState(0);
    const PAGE_SIZE = 25;

    const { data: students = [], isLoading: loading, error: fetchError, refetch } = useTrainingStudents(token);

    const filtered = useMemo(() => {
        return students.filter((s) => {
            const matchesSearch =
                !filter ||
                s.identifier.toLowerCase().includes(filter.toLowerCase()) ||
                (s.displayName ?? '').toLowerCase().includes(filter.toLowerCase());
            if (!matchesSearch) return false;
            if (statusFilter === 'running') return (s.runningCount ?? 0) > 0;
            if (statusFilter === 'with_sessions') return s.sessionCount > 0;
            if (statusFilter === 'completed') return (s.completedCount ?? 0) > 0;
            if (statusFilter === 'with_errors') return (s.errorCount ?? 0) > 0;
            return true;
        });
    }, [students, filter, statusFilter]);

    const summary = useMemo(() => {
        let completadas = 0;
        let noCompletadas = 0;
        let aptas = 0;
        let suspensas = 0;
        for (const s of students) {
            completadas += s.completedCount ?? 0;
            aptas += s.aptoCount ?? 0;
            suspensas += s.suspensoCount ?? 0;
            noCompletadas += (s.sessionCount ?? 0) - (s.completedCount ?? 0) - (s.errorCount ?? 0);
        }
        return { completadas, noCompletadas, aptas, suspensas };
    }, [students]);

    const sorted = useMemo(() => {
        const arr = [...filtered];
        arr.sort((a, b) => {
            let cmp = 0;
            if (sortField === 'name') {
                cmp = (a.displayName || a.identifier).localeCompare(b.displayName || b.identifier);
            } else if (sortField === 'sessions') {
                cmp = (a.sessionCount ?? 0) - (b.sessionCount ?? 0);
            } else {
                const ta = a.lastActivityAt ? new Date(a.lastActivityAt).getTime() : 0;
                const tb = b.lastActivityAt ? new Date(b.lastActivityAt).getTime() : 0;
                cmp = ta - tb;
            }
            return sortOrder === 'asc' ? cmp : -cmp;
        });
        return arr;
    }, [filtered, sortField, sortOrder]);

    const handleSort = (field: SortField) => {
        if (sortField === field) {
            setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortField(field);
            setSortOrder(field === 'name' ? 'asc' : 'desc');
        }
        setPage(0);
    };

    const paginatedSorted = useMemo(
        () => sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
        [sorted, page]
    );

    useEffect(() => {
        if (page * PAGE_SIZE >= sorted.length && page > 0) setPage(0);
    }, [sorted.length, page]);

    if (loading) {
        return (
            <Box sx={{ flex: 1, minHeight: 0, display: 'flex', justifyContent: 'center', alignItems: 'center', bgcolor: designTokens.pageBg }}>
                <CircularProgress sx={{ color: '#0d47a1' }} />
            </Box>
        );
    }

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', bgcolor: designTokens.pageBg, width: '100%' }}>
            {/* Filtros: una línea, altura mínima */}
            <Box className="training-filters-bar" sx={{ flexShrink: 0, py: 0.5, px: 0.5, minHeight: 44, display: 'flex', alignItems: 'center', gap: 0.5, bgcolor: designTokens.pageBg, borderBottom: `1px solid ${designTokens.tableBorder}` }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0, flex: '1 1 auto' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexShrink: 0 }}>
                        <SummaryCard label="Compl." value={summary.completadas} valueColor="#16a34a" />
                        <SummaryCard label="Pend." value={summary.noCompletadas} valueColor="#0d47a1" />
                        <SummaryCard label="Aptas" value={summary.aptas} valueColor="#16a34a" />
                        <SummaryCard label="Susp." value={summary.suspensas} valueColor="#dc2626" />
                    </Box>
                    <TextField
                        size="small"
                        placeholder="Buscar..."
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start" sx={{ '& .MuiSvgIcon-root': { color: `${BLUE} !important`, fontSize: 14 } }}>
                                    <SearchIcon fontSize="small" />
                                </InputAdornment>
                            ),
                        }}
                        sx={{
                            width: 90,
                            minWidth: 64,
                            '& .MuiOutlinedInput-root': {
                                bgcolor: '#fff',
                                borderRadius: 0,
                                fontSize: '0.7rem',
                                minHeight: 44,
                                '& .MuiInputBase-input': { color: `${BLUE} !important`, py: 0.5, fontSize: '0.7rem' },
                                '& fieldset': { borderColor: `${BLUE}99` },
                            },
                        }}
                    />
                    <FormControl size="small" sx={{ minWidth: 64, flexShrink: 0, '& .MuiInputLabel-root': { fontSize: '0.65rem' }, '& .MuiSelect-select': { py: 0.5, fontSize: '0.7rem' }, '& .MuiOutlinedInput-root': { minHeight: 44 } }}>
                        <InputLabel>Estado</InputLabel>
                        <Select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                            label="Estado"
                            sx={{ borderRadius: 0, bgcolor: '#ffffff', color: `${BLUE} !important`, fontSize: '0.75rem' }}
                            MenuProps={{ PaperProps: { sx: { '& .MuiMenuItem-root': { color: `${BLUE} !important` } } } }}
                        >
                            <MenuItem value="all" sx={{ color: `${BLUE} !important` }}>Todos</MenuItem>
                            <MenuItem value="running" sx={{ color: `${BLUE} !important` }}>En curso</MenuItem>
                            <MenuItem value="with_sessions" sx={{ color: `${BLUE} !important` }}>Con sesiones</MenuItem>
                            <MenuItem value="completed" sx={{ color: `${BLUE} !important` }}>Completada</MenuItem>
                            <MenuItem value="with_errors" sx={{ color: `${BLUE} !important` }}>Con errores</MenuItem>
                        </Select>
                    </FormControl>
                </Box>
                {fetchError ? (
                    <Alert
                        severity="error"
                        sx={{ borderRadius: 0, py: 0.25, flexShrink: 0 }}
                        action={
                            <Button color="inherit" size="small" onClick={() => refetch()} sx={{ color: `${BLUE} !important` }}>
                                Reintentar
                            </Button>
                        }
                    >
                        {fetchError instanceof Error ? fetchError.message : 'Error al cargar'}
                    </Alert>
                ) : null}
            </Box>

            {/* Tabla: ocupa TODO el espacio restante (flex + calc como fallback) */}
            <TableContainer
                component={Box}
                className="training-table-container"
                sx={{
                    flex: 1,
                    minHeight: 0,
                    width: '100%',
                    overflow: 'auto',
                    bgcolor: designTokens.tableRowBg,
                    border: `1px solid ${designTokens.tableBorder}`,
                    borderRadius: 0,
                }}
            >
                {sorted.length === 0 ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 120, p: 3, bgcolor: designTokens.tableRowBg }}>
                        <Typography variant="body2" sx={{ color: `${BLUE} !important` }}>
                            {filter || statusFilter !== 'all'
                                ? 'No hay resultados con los filtros aplicados'
                                : 'No hay alumnos en esta organización. Ejecuta el seed de Training o crea alumnos desde Admin.'}
                        </Typography>
                    </Box>
                ) : (
                <Table size="small" sx={{ width: '100%', tableLayout: 'auto' }}>
                    <TableHead>
                        <TableRow>
                            <TableCell sx={designTokens.tableHeader}>
                                <TableSortLabel
                                    active={sortField === 'name'}
                                    direction={sortField === 'name' ? sortOrder : 'asc'}
                                    onClick={() => handleSort('name')}
                                    sx={{ color: 'inherit' }}
                                >
                                    Alumno
                                </TableSortLabel>
                            </TableCell>
                            <TableCell align="center" sx={designTokens.tableHeader}>
                                <TableSortLabel
                                    active={sortField === 'sessions'}
                                    direction={sortField === 'sessions' ? sortOrder : 'desc'}
                                    onClick={() => handleSort('sessions')}
                                    sx={{ color: 'inherit' }}
                                >
                                    Completadas / Apto-Suspenso
                                </TableSortLabel>
                            </TableCell>
                            <TableCell sx={designTokens.tableHeader}>
                                <TableSortLabel
                                    active={sortField === 'lastActivity'}
                                    direction={sortField === 'lastActivity' ? sortOrder : 'desc'}
                                    onClick={() => handleSort('lastActivity')}
                                    sx={{ color: 'inherit' }}
                                >
                                    Última actividad
                                </TableSortLabel>
                            </TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {paginatedSorted.map((s) => (
                            <TableRow
                                key={s.id}
                                hover
                                sx={{
                                    cursor: 'pointer',
                                    transition: designTokens.transition,
                                    '&:hover': { bgcolor: 'rgba(13,71,161,0.04)' },
                                }}
                                onClick={() => navigate(`/training/instructor/students/${s.id}`)}
                            >
                                <TableCell sx={{ py: 0.5, px: 1.5, bgcolor: designTokens.tableRowBg }}>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
                                        <Typography variant="body1" fontWeight="medium" sx={{ fontSize: '0.8rem', color: `${BLUE} !important` }}>
                                            {s.displayName || s.identifier}
                                        </Typography>
                                        <Typography variant="caption" sx={{ fontSize: '0.7rem', color: `${BLUE} !important` }}>
                                            {s.identifier}
                                        </Typography>
                                        {(s.runningCount ?? 0) > 0 && (
                                            <Chip label="En curso" size="small" color="info" sx={{ borderRadius: 0, fontSize: '0.65rem', height: 20 }} />
                                        )}
                                        {(s.errorCount ?? 0) > 0 && (
                                            <Chip
                                                label={`${s.errorCount} err`}
                                                size="small"
                                                color="error"
                                                sx={{ borderRadius: 0, fontSize: '0.65rem', height: 20 }}
                                            />
                                        )}
                                    </Box>
                                </TableCell>
                                <TableCell align="center" sx={{ py: 0.5, px: 1.5, bgcolor: designTokens.tableRowBg }}>
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25, alignItems: 'center' }}>
                                        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', justifyContent: 'center' }}>
                                            <Chip
                                                label={`${s.completedCount ?? 0} compl.`}
                                                size="small"
                                                color="success"
                                                variant="outlined"
                                                sx={{ borderRadius: 0, fontSize: '0.65rem', height: 20, color: '#16a34a !important', borderColor: '#16a34a99' }}
                                            />
                                            <Chip
                                                label={`${(s.sessionCount ?? 0) - (s.completedCount ?? 0) - (s.errorCount ?? 0)} pend.`}
                                                size="small"
                                                variant="outlined"
                                                sx={{ borderRadius: 0, fontSize: '0.65rem', height: 20, color: `${BLUE} !important`, borderColor: `${BLUE}66` }}
                                            />
                                        </Box>
                                        {(s.completedCount ?? 0) > 0 && (
                                            <Typography variant="caption" sx={{ fontSize: '0.65rem', color: `${BLUE} !important` }}>
                                                Apto: {s.aptoCount ?? 0} · Susp: {s.suspensoCount ?? 0}
                                            </Typography>
                                        )}
                                    </Box>
                                </TableCell>
                                <TableCell sx={{ py: 0.5, px: 1.5, bgcolor: designTokens.tableRowBg }}>
                                    <Typography variant="body2" sx={{ fontSize: '0.75rem', color: `${BLUE} !important` }}>
                                        {s.lastActivityAt
                                            ? new Date(s.lastActivityAt).toLocaleString('es-ES', {
                                                  day: '2-digit',
                                                  month: '2-digit',
                                                  hour: '2-digit',
                                                  minute: '2-digit',
                                              })
                                            : '-'}
                                    </Typography>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                )}
            </TableContainer>
            {sorted.length > 0 && (
                <TablePagination
                    component="div"
                    count={sorted.length}
                    page={page}
                    onPageChange={(_, p) => setPage(p)}
                    rowsPerPage={PAGE_SIZE}
                    rowsPerPageOptions={[PAGE_SIZE]}
                    labelDisplayedRows={({ from, to, count }) => `${from}-${to} de ${count}`}
                    sx={{ flexShrink: 0, borderTop: `1px solid ${designTokens.tableBorder}`, '& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows': { fontSize: '0.75rem' } }}
                />
            )}
        </Box>
    );
};
