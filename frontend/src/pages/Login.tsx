import EmailIcon from '@mui/icons-material/Email';
import LockIcon from '@mui/icons-material/Lock';
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Container,
    Grid,
    InputAdornment,
    Paper,
    TextField,
    Typography
} from '@mui/material';
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import BackButton from '../components/BackButton';
import { useAuth } from '../contexts/AuthContext';
import { useSafeTranslation } from '../hooks/useTranslationReady';
import { logger } from '../utils/logger';

export const Login: React.FC = () => {
    const { isAuthenticated } = useAuth();
    const { t, isReady, isLoading: translationsLoading } = useSafeTranslation();
    const navigate = useNavigate();
    const location = useLocation();

    useEffect(() => {
        if (isAuthenticated) {
            const from = (location.state as any)?.from?.pathname || '/dashboard';
            navigate(from, { replace: true });
        }
    }, [isAuthenticated, navigate, location]);

    // Mostrar loading mientras las traducciones se cargan
    if (translationsLoading || !isReady) {
        return (
            <Box
                sx={{
                    minHeight: '100vh',
                    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'column',
                    gap: 2
                }}
            >
                <CircularProgress size={60} sx={{ color: 'white' }} />
                <Typography variant="h6" sx={{ color: 'white' }}>
                    Cargando traducciones...
                </Typography>
            </Box>
        );
    }

    return (
        <Box
            sx={{
                minHeight: '100vh',
                background: 'linear-gradient(135deg, #0d47a1 0%, #1976d2 100%)',
                position: 'relative',
                overflow: 'hidden'
            }}
        >
            {/* Elementos decorativos de fondo */}
            <Box
                sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.1) 0%, transparent 50%)',
                    pointerEvents: 'none'
                }}
            />
            <Box
                sx={{
                    position: 'absolute',
                    top: '50%',
                    right: '10%',
                    width: '300px',
                    height: '300px',
                    background: 'radial-gradient(circle at center, rgba(255,255,255,0.1) 0%, transparent 70%)',
                    transform: 'translateY(-50%)',
                    pointerEvents: 'none'
                }}
            />

            <Container maxWidth="xl" sx={{ py: 1 }}>
                <BackButton sx={{ mb: 0.5 }} />

                <Grid container spacing={1.5} sx={{ minHeight: 'calc(100vh - 60px)' }}>
                    {/* Panel de Información - Columna Izquierda */}
                    <Grid item xs={12} md={6} sx={{ display: { xs: 'none', md: 'block' } }}>
                        <Paper
                            elevation={6}
                            sx={{
                                height: '100%',
                                borderRadius: 3,
                                background: 'rgba(255, 255, 255, 0.95)',
                                p: 1.5,
                                position: 'relative',
                                overflow: 'hidden',
                                display: 'flex',
                                flexDirection: 'column'
                            }}
                        >
                            {/* Elemento decorativo */}
                            <Box
                                sx={{
                                    position: 'absolute',
                                    top: -50,
                                    right: -50,
                                    width: '200px',
                                    height: '200px',
                                    background: 'radial-gradient(circle at center, rgba(25, 118, 210, 0.1) 0%, transparent 70%)',
                                    borderRadius: '50%',
                                    pointerEvents: 'none'
                                }}
                            />

                            <Box sx={{
                                flex: 1,
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'flex-start',
                                overflow: 'auto',
                                '& *': { margin: 0, padding: 0 }
                            }}>
                                <Box>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px !important' }}>
                                        <span style={{ fontSize: '1.8rem' }}>🚒</span>
                                        <Typography component="h1" sx={{
                                            margin: '0 !important',
                                            padding: '0 !important',
                                            fontWeight: 700,
                                            color: '#1565c0',
                                            fontSize: '2rem',
                                            lineHeight: '1.1 !important'
                                        }}>
                                            Doback Soft V2
                                        </Typography>
                                    </Box>
                                    <Typography sx={{
                                        margin: '0 !important',
                                        padding: '0 !important',
                                        color: '#666',
                                        fontSize: '1rem',
                                        lineHeight: '1.2 !important',
                                        marginBottom: '8px !important'
                                    }}>
                                        {String(t('login_marketing_product'))}
                                    </Typography>
                                    <Box sx={{ height: '2px', bgcolor: '#e0e0e0', marginBottom: '8px !important', marginTop: '6px !important' }} />

                                    {/* Características */}
                                    <Box sx={{ marginBottom: '8px !important' }}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px !important', flexWrap: 'nowrap' }}>
                                            <span style={{ fontSize: '1.1rem', flexShrink: 0 }}>ⓘ</span>
                                            <Typography sx={{
                                                margin: '0 !important',
                                                padding: '0 !important',
                                                color: '#333',
                                                fontSize: '1.1rem',
                                                fontWeight: 600,
                                                lineHeight: '1.1 !important'
                                            }}>
                                                {String(t('login_feature_heading'))}
                                            </Typography>
                                        </Box>
                                        <Box component="ul" sx={{
                                            margin: '0 !important',
                                            padding: '0 !important',
                                            paddingLeft: '16px !important',
                                            listStyle: 'none',
                                            '& li': { margin: '0 !important', marginBottom: '4px !important', padding: '0 !important' }
                                        }}>
                                            <Box component="li" sx={{
                                                margin: '0 !important',
                                                marginBottom: '4px !important',
                                                padding: '0 !important',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '8px',
                                                flexWrap: 'nowrap'
                                            }}>
                                                <span style={{ fontSize: '1rem', flexShrink: 0 }}>📍</span>
                                                <span style={{ color: '#444', fontSize: '1rem', lineHeight: 1.2 }}>
                                                    {String(t('login_feat_monitor'))}
                                                </span>
                                            </Box>
                                            <Box component="li" sx={{
                                                margin: '0 !important',
                                                marginBottom: '4px !important',
                                                padding: '0 !important',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '8px',
                                                flexWrap: 'nowrap'
                                            }}>
                                                <span style={{ fontSize: '1rem', flexShrink: 0 }}>🔔</span>
                                                <span style={{ color: '#444', fontSize: '1rem', lineHeight: 1.2 }}>
                                                    {String(t('login_feat_alerts'))}
                                                </span>
                                            </Box>
                                            <Box component="li" sx={{
                                                margin: '0 !important',
                                                marginBottom: '4px !important',
                                                padding: '0 !important',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '8px',
                                                flexWrap: 'nowrap'
                                            }}>
                                                <span style={{ fontSize: '1rem', flexShrink: 0 }}>📊</span>
                                                <span style={{ color: '#444', fontSize: '1rem', lineHeight: 1.2 }}>
                                                    {String(t('login_feat_reports'))}
                                                </span>
                                            </Box>
                                            <Box component="li" sx={{
                                                margin: '0 !important',
                                                marginBottom: '4px !important',
                                                padding: '0 !important',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '8px',
                                                flexWrap: 'nowrap'
                                            }}>
                                                <span style={{ fontSize: '1rem', flexShrink: 0 }}>⚡</span>
                                                <span style={{ color: '#444', fontSize: '1rem', lineHeight: 1.2 }}>
                                                    {String(t('login_feat_security'))}
                                                </span>
                                            </Box>
                                            <Box component="li" sx={{
                                                margin: '0 !important',
                                                marginBottom: '4px !important',
                                                padding: '0 !important',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '8px',
                                                flexWrap: 'nowrap'
                                            }}>
                                                <span style={{ fontSize: '1rem', flexShrink: 0 }}>🔐</span>
                                                <span style={{ color: '#444', fontSize: '1rem', lineHeight: 1.2 }}>
                                                    {String(t('login_feat_access'))}
                                                </span>
                                            </Box>
                                        </Box>
                                    </Box>

                                </Box>

                                <Box sx={{ marginTop: 'auto', paddingTop: '8px !important' }}>
                                    <Typography sx={{
                                        margin: '0 !important',
                                        padding: '0 !important',
                                        color: '#666',
                                        textAlign: 'center',
                                        fontSize: '0.85rem',
                                        lineHeight: '1.2 !important',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '6px'
                                    }}>
                                        <span style={{ fontSize: '0.9rem' }}>🚗</span>
                                        <span>{String(t('login_footer_text'))}</span>
                                    </Typography>
                                </Box>
                            </Box>
                        </Paper>
                    </Grid>

                    {/* Panel de Login - Columna Derecha */}
                    <Grid item xs={12} md={6} sx={{ display: 'flex', alignItems: 'stretch' }}>
                        <Box sx={{
                            width: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 2
                        }}>
                            <LoginForm />

                            {/* Beneficios movidos aquí */}
                            <Paper
                                elevation={4}
                                sx={{
                                    width: '100%',
                                    maxWidth: '500px',
                                    borderRadius: 3,
                                    background: 'rgba(255, 255, 255, 0.95)',
                                    p: 2.5,
                                    display: 'flex',
                                    flexDirection: 'column'
                                }}
                            >
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px !important', flexWrap: 'nowrap' }}>
                                    <span style={{ fontSize: '1.1rem', flexShrink: 0 }}>✨</span>
                                    <Typography sx={{
                                        margin: '0 !important',
                                        padding: '0 !important',
                                        color: '#333',
                                        fontSize: '1.1rem',
                                        fontWeight: 600,
                                        lineHeight: '1.1 !important'
                                    }}>
                                        {String(t('login_benefit_heading'))}
                                    </Typography>
                                </Box>
                                <Box component="ul" sx={{
                                    margin: '0 !important',
                                    padding: '0 !important',
                                    paddingLeft: '16px !important',
                                    listStyle: 'none',
                                    '& li': { margin: '0 !important', marginBottom: '4px !important', padding: '0 !important' }
                                }}>
                                    <Box component="li" sx={{
                                        margin: '0 !important',
                                        marginBottom: '4px !important',
                                        padding: '0 !important',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '8px',
                                        flexWrap: 'nowrap'
                                    }}>
                                        <span style={{ fontSize: '1rem', flexShrink: 0 }}>📈</span>
                                        <span style={{ color: '#444', fontSize: '1rem', lineHeight: 1.2 }}>
                                            {String(t('login_benefit_efficiency'))}
                                        </span>
                                    </Box>
                                    <Box component="li" sx={{
                                        margin: '0 !important',
                                        marginBottom: '4px !important',
                                        padding: '0 !important',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '8px',
                                        flexWrap: 'nowrap'
                                    }}>
                                        <span style={{ fontSize: '1rem', flexShrink: 0 }}>💰</span>
                                        <span style={{ color: '#444', fontSize: '1rem', lineHeight: 1.2 }}>
                                            {String(t('login_benefit_cost'))}
                                        </span>
                                    </Box>
                                    <Box component="li" sx={{
                                        margin: '0 !important',
                                        marginBottom: '4px !important',
                                        padding: '0 !important',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '8px',
                                        flexWrap: 'nowrap'
                                    }}>
                                        <span style={{ fontSize: '1rem', flexShrink: 0 }}>🛡️</span>
                                        <span style={{ color: '#444', fontSize: '1rem', lineHeight: 1.2 }}>
                                            {String(t('login_benefit_security'))}
                                        </span>
                                    </Box>
                                </Box>
                            </Paper>
                        </Box>
                    </Grid>
                </Grid>
            </Container>
        </Box>
    );
};

// Componente interno de Login simplificado
const LoginForm: React.FC = () => {
    const [error, setError] = useState<string | null>(null);
    const { login, isLoading } = useAuth();
    const { t } = useSafeTranslation();

    // Estados para Login
    const [loginData, setLoginData] = useState({
        email: 'admin@cosigein.com',
        password: 'admin123'
    });

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        try {
            await login(loginData.email, loginData.password);
            logger.info('Login exitoso');
        } catch (err: any) {
            logger.error('Error en login:', err);
            setError('Credenciales incorrectas. Por favor, verifica tu email y contraseña.');
        }
    };

    return (
        <Paper
            elevation={6}
            sx={{
                width: '100%',
                maxWidth: '500px',
                borderRadius: 3,
                background: 'rgba(255, 255, 255, 0.95)',
                p: 3,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center'
            }}
        >
            <Typography
                variant="h5"
                sx={{
                    fontWeight: 600,
                    color: '#1565c0',
                    m: 0,
                    mb: 2,
                    textAlign: 'center',
                    lineHeight: 1.1,
                    fontSize: '1.5rem'
                }}
            >
                Iniciar Sesión
            </Typography>

            {error && (
                <Alert severity="error" sx={{ mb: 1, py: 0.5, fontSize: '0.75rem' }}>
                    {error}
                </Alert>
            )}

            <Box component="form" onSubmit={handleLogin}>
                <TextField
                    margin="none"
                    required
                    fullWidth
                    label={String(t('login_email'))}
                    autoComplete="email"
                    autoFocus
                    value={loginData.email}
                    onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <EmailIcon color="primary" sx={{ fontSize: 20 }} />
                            </InputAdornment>
                        ),
                    }}
                    disabled={isLoading}
                    sx={{
                        mb: 1.5,
                        '& .MuiInputBase-root': { fontSize: '1rem', py: 1 },
                        '& .MuiInputLabel-root': { fontSize: '1rem' }
                    }}
                />
                <TextField
                    margin="normal"
                    required
                    fullWidth
                    label={String(t('login_password'))}
                    type="password"
                    autoComplete="current-password"
                    value={loginData.password}
                    onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <LockIcon color="primary" sx={{ fontSize: 20 }} />
                            </InputAdornment>
                        ),
                    }}
                    disabled={isLoading}
                    sx={{
                        mb: 2,
                        '& .MuiInputBase-root': { fontSize: '1rem', py: 1 },
                        '& .MuiInputLabel-root': { fontSize: '1rem' }
                    }}
                />
                <Button
                    type="submit"
                    fullWidth
                    variant="contained"
                    disabled={isLoading}
                    sx={{ py: 1.5, fontSize: '1rem', fontWeight: 600, mt: 1 }}
                >
                    {isLoading ? <CircularProgress size={24} /> : String(t('login_button'))}
                </Button>
            </Box>
        </Paper>
    );
};

export default Login;
