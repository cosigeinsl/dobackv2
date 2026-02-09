import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import UploadIcon from '@mui/icons-material/Upload';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useEffect, useState } from 'react';
import { API_CONFIG } from '../config/api';
import { t } from "../i18n";
import { apiService } from '../services/api';

const CATEGORIES = ['Todos', 'Estabilidad', 'Seguridad', 'Mecánica'];

const KnowledgeBase: React.FC = () => {
    const [selectedCategory, setSelectedCategory] = useState('Todos');
    const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
    const [documents, setDocuments] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [file, setFile] = useState<File | null>(null);
    const [filter, setFilter] = useState('');

    const fetchDocuments = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await apiService.get<{ success: boolean; data: Array<{ id: string; name: string; type: string; createdAt: string; url: string }> }>('/api/knowledge');
            const list = (res?.data ?? []) as Array<{ id: string; name: string; type: string; createdAt: string; url: string }>;
            setDocuments(list.map(d => ({ ...d, url: d.url.startsWith('http') ? d.url : `${API_CONFIG.BASE_URL}${d.url}` })));
        } catch {
            setError('Error al cargar documentos');
            setDocuments([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDocuments();
    }, []);

    const handleUpload = async () => {
        if (!file) return;
        setError(null);
        try {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('name', file.name);
            formData.append('type', selectedCategory === 'Todos' ? 'Estabilidad' : selectedCategory);
            await apiService.post('/api/knowledge/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
            setSuccess('Documento subido exitosamente');
            setUploadDialogOpen(false);
            setFile(null);
            fetchDocuments();
        } catch {
            setError('Error al subir documento');
        }
    };

    const handleDelete = async (id: string) => {
        setError(null);
        try {
            await apiService.delete(`/api/knowledge/documents/${id}`);
            setSuccess('Documento eliminado');
            fetchDocuments();
        } catch {
            setError('Error al eliminar documento');
        }
    };

    const filteredDocuments = documents.filter(doc =>
        (selectedCategory === 'Todos' || doc.type === selectedCategory) &&
        (!filter || doc.name.toLowerCase().includes(filter.toLowerCase()))
    );

    return (
        <Container maxWidth="xl" sx={{ mt: 4 }}>
            <Snackbar open={!!error} autoHideDuration={4000} onClose={() => setError(null)}>
                <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>
            </Snackbar>
            <Snackbar open={!!success} autoHideDuration={3000} onClose={() => setSuccess(null)}>
                <Alert severity="success" onClose={() => setSuccess(null)}>{success}</Alert>
            </Snackbar>
            <Grid container spacing={3}>
                <Grid item xs={12}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                        <Typography variant="h4">
                            {t('base_de_conocimiento_1')}</Typography>
                        <Button
                            variant="contained"
                            color="primary"
                            startIcon={<AddIcon />}
                            onClick={() => setUploadDialogOpen(true)}
                        >
                            {t('subir_documento')}</Button>
                    </Box>
                </Grid>
                <Grid item xs={12}>
                    <Paper sx={{ mb: 2 }}>
                        <Tabs
                            value={selectedCategory}
                            onChange={(_, newValue) => setSelectedCategory(newValue)}
                            indicatorColor="primary"
                            textColor="primary"
                            variant="scrollable"
                            scrollButtons="auto"
                        >
                            {CATEGORIES.map((category) => (
                                <Tab key={category} label={category} value={category} />
                            ))}
                        </Tabs>
                    </Paper>
                </Grid>
                <Grid item xs={12}>
                    <Box sx={{ mb: 2, display: 'flex', justifyContent: 'flex-end' }}>
                        <TextField
                            label="Buscar documento"
                            size="small"
                            value={filter}
                            onChange={e => setFilter(e.target.value)}
                        />
                    </Box>
                    <TableContainer component={Paper}>
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableCell>{t('nombre_4')}</TableCell>
                                    <TableCell>{t('tipo_9')}</TableCell>
                                    <TableCell>{t('fecha_de_subida')}</TableCell>
                                    <TableCell>{t('acciones_4')}</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {filteredDocuments.map(doc => (
                                    <TableRow key={doc.id}>
                                        <TableCell>
                                            <a href={doc.url} target="_blank" rel="noopener noreferrer">{doc.name}</a>
                                        </TableCell>
                                        <TableCell>{doc.type}</TableCell>
                                        <TableCell>{new Date(doc.createdAt).toLocaleString()}</TableCell>
                                        <TableCell>
                                            <IconButton color="error" onClick={() => handleDelete(doc.id)}>
                                                <DeleteIcon />
                                            </IconButton>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </Grid>
            </Grid>
            <Dialog open={uploadDialogOpen} onClose={() => setUploadDialogOpen(false)}>
                <DialogTitle>{t('subir_nuevo_documento')}</DialogTitle>
                <DialogContent>
                    <Box sx={{ textAlign: 'center', py: 3 }}>
                        <UploadIcon sx={{ fontSize: 48, color: 'primary.main', mb: 2 }} />
                        <Typography variant="body1" gutterBottom>
                            {t('arrastra_y_suelta_un_archivo_pdf_aqui_o')}</Typography>
                        <Button variant="outlined" component="label">
                            {t('seleccionar_archivo_2')}<input type="file" hidden accept=".pdf" onChange={e => setFile(e.target.files?.[0] || null)} />
                        </Button>
                    </Box>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setUploadDialogOpen(false)}>{t('cancelar_10')}</Button>
                    <Button onClick={handleUpload} variant="contained" color="primary" disabled={!file}>
                        {t('subir_1')}</Button>
                </DialogActions>
            </Dialog>
        </Container>
    );
};

export default KnowledgeBase; 