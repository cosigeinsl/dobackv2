/**
 * 🚒 LoginFormacion - Página de login para la aplicación de formación
 * 
 * Login con branding específico para servicios de emergencias.
 * Reutiliza el sistema de autenticación existente (AuthContext).
 * 
 * @version 1.0
 * @date 2026-01-12
 */

import React, { useEffect, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    CircularProgress,
    Container,
    FormControlLabel,
    IconButton,
    InputAdornment,
    Paper,
    TextField,
    Typography
} from '@mui/material';
import {
    Email as EmailIcon,
    Lock as LockIcon,
    Visibility as VisibilityIcon,
    VisibilityOff as VisibilityOffIcon,
    LocalFireDepartment as FireIcon,
    School as SchoolIcon
} from '@mui/icons-material';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { logger } from '../../utils/logger';

export const LoginFormacion: React.FC = () => {
    const { login, isAuthenticated, isLoading: authLoading } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Redirigir si ya está autenticado
    useEffect(() => {
        if (isAuthenticated) {
            const from = (location.state as any)?.from?.pathname || '/formacion/visor';
            navigate(from, { replace: true });
        }
    }, [isAuthenticated, navigate, location]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setLoading(true);

        try {
            logger.info('Iniciando login de formación', { email });
            await login(email, password);
            logger.info('Login exitoso, redirigiendo a formación');
            navigate('/formacion/visor', { replace: true });
        } catch (err: any) {
            logger.error('Error en login de formación', { error: err });
            setError(err.message || 'Error al iniciar sesión. Verifica tus credenciales.');
        } finally {
            setLoading(false);
        }
    };

    if (authLoading) {
        return (
            <Box
                sx={{
                    minHeight: '100vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)'
                }}
            >
                <CircularProgress sx={{ color: '#ff6b35' }} size={60} />
            </Box>
        );
    }

    return (
        <Box
            sx={{
                minHeight: '100vh',
                width: '100vw',
                background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                overflow: 'hidden'
            }}
        >
            {/* Efectos de fondo */}
            <Box
                sx={{
                    position: 'absolute',
                    top: -100,
                    right: -100,
                    width: 400,
                    height: 400,
                    borderRadius: '50%',
                    background: 'radial-gradient(circle, rgba(255,107,53,0.15) 0%, transparent 70%)',
                    pointerEvents: 'none'
                }}
            />
            <Box
                sx={{
                    position: 'absolute',
                    bottom: -150,
                    left: -150,
                    width: 500,
                    height: 500,
                    borderRadius: '50%',
                    background: 'radial-gradient(circle, rgba(255,193,7,0.1) 0%, transparent 70%)',
                    pointerEvents: 'none'
                }}
            />

            <Container maxWidth="sm">
                <Paper
                    elevation={24}
                    sx={{
                        p: 4,
                        borderRadius: 4,
                        background: 'rgba(255, 255, 255, 0.95)',
                        backdropFilter: 'blur(20px)',
                        border: '1px solid rgba(255, 107, 53, 0.2)'
                    }}
                >
                    {/* Header con logo */}
                    <Box sx={{ textAlign: 'center', mb: 4 }}>
                        <Box
                            sx={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: 80,
                                height: 80,
                                borderRadius: '50%',
                                background: 'linear-gradient(135deg, #ff6b35 0%, #f7931e 100%)',
                                mb: 2,
                                boxShadow: '0 8px 32px rgba(255, 107, 53, 0.3)'
                            }}
                        >
                            <FireIcon sx={{ fontSize: 40, color: 'white' }} />
                        </Box>
                        <Typography
                            variant="h4"
                            sx={{
                                fontWeight: 700,
                                color: '#1a1a2e',
                                mb: 0.5
                            }}
                        >
                            Doback Training
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
                            <SchoolIcon sx={{ color: '#ff6b35', fontSize: 20 }} />
                            <Typography
                                variant="subtitle1"
                                sx={{ color: '#666', fontWeight: 500 }}
                            >
                                Plataforma de Formación
                            </Typography>
                        </Box>
                        <Typography
                            variant="body2"
                            sx={{ color: '#888', mt: 1 }}
                        >
                            Análisis y reproducción de jornadas operativas
                        </Typography>
                    </Box>

                    {/* Formulario */}
                    <form onSubmit={handleSubmit}>
                        {error && (
                            <Alert 
                                severity="error" 
                                sx={{ mb: 3, borderRadius: 2 }}
                                onClose={() => setError(null)}
                            >
                                {error}
                            </Alert>
                        )}

                        <TextField
                            fullWidth
                            label="Correo electrónico"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            sx={{ mb: 2 }}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <EmailIcon sx={{ color: '#ff6b35' }} />
                                    </InputAdornment>
                                )
                            }}
                        />

                        <TextField
                            fullWidth
                            label="Contraseña"
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            sx={{ mb: 2 }}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <LockIcon sx={{ color: '#ff6b35' }} />
                                    </InputAdornment>
                                ),
                                endAdornment: (
                                    <InputAdornment position="end">
                                        <IconButton
                                            onClick={() => setShowPassword(!showPassword)}
                                            edge="end"
                                        >
                                            {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                                        </IconButton>
                                    </InputAdornment>
                                )
                            }}
                        />

                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={rememberMe}
                                    onChange={(e) => setRememberMe(e.target.checked)}
                                    sx={{
                                        color: '#ff6b35',
                                        '&.Mui-checked': { color: '#ff6b35' }
                                    }}
                                />
                            }
                            label={
                                <Typography variant="body2" color="text.secondary">
                                    Recordar sesión
                                </Typography>
                            }
                            sx={{ mb: 3 }}
                        />

                        <Button
                            type="submit"
                            fullWidth
                            variant="contained"
                            size="large"
                            disabled={loading || !email || !password}
                            sx={{
                                py: 1.5,
                                borderRadius: 2,
                                background: 'linear-gradient(135deg, #ff6b35 0%, #f7931e 100%)',
                                fontWeight: 600,
                                fontSize: '1rem',
                                textTransform: 'none',
                                boxShadow: '0 4px 20px rgba(255, 107, 53, 0.3)',
                                '&:hover': {
                                    background: 'linear-gradient(135deg, #e55a2b 0%, #e8841a 100%)',
                                    boxShadow: '0 6px 24px rgba(255, 107, 53, 0.4)'
                                },
                                '&:disabled': {
                                    background: '#ccc'
                                }
                            }}
                        >
                            {loading ? (
                                <CircularProgress size={24} sx={{ color: 'white' }} />
                            ) : (
                                'Acceder a Formación'
                            )}
                        </Button>
                    </form>

                    {/* Footer */}
                    <Box sx={{ mt: 4, textAlign: 'center' }}>
                        <Typography variant="caption" color="text.secondary">
                            Servicios de Emergencias · Formación Profesional
                        </Typography>
                        <Typography
                            variant="caption"
                            sx={{ display: 'block', mt: 0.5, color: '#aaa' }}
                        >
                            Powered by DobackSoft
                        </Typography>
                    </Box>
                </Paper>
            </Container>
        </Box>
    );
};

export default LoginFormacion;
