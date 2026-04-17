import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import EmailIcon from '@mui/icons-material/Email';
import LockIcon from '@mui/icons-material/Lock';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSafeTranslation } from '../hooks/useTranslationReady';
import { logger } from '../utils/logger';

export const Login: React.FC = () => {
    const { isAuthenticated } = useAuth();
    const { isReady, isLoading: translationsLoading } = useSafeTranslation();
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const sessionExpired = searchParams.get('sessionExpired') === '1';

    useEffect(() => {
        if (isAuthenticated) {
            const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/dashboard';
            navigate(from, { replace: true });
        }
    }, [isAuthenticated, navigate, location]);

    const [timedOut, setTimedOut] = React.useState(false);
    React.useEffect(() => {
        const timer = setTimeout(() => setTimedOut(true), 3000);
        return () => clearTimeout(timer);
    }, []);

    if ((translationsLoading || !isReady) && !timedOut) {
        return (
            <Box
                sx={{
                    minHeight: '100vh',
                    background: '#f8fafc',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                }}
            >
                <CircularProgress size={48} sx={{ color: '#1e3a8a' }} />
            </Box>
        );
    }

    return (
        <Box
            sx={{
                width: '100vw',
                height: '100vh',
                background: '#f1f5f9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                p: 2
            }}
        >
            <Container maxWidth="sm">
                <Paper
                    elevation={0}
                    sx={{
                        p: 4,
                        borderRadius: 3,
                        border: '1px solid #e2e8f0',
                        bgcolor: '#ffffff',
                        boxShadow: '0 4px 24px rgba(0,0,0,0.08)'
                    }}
                >
                    <Box sx={{ textAlign: 'center', mb: 4 }}>
                        <Typography
                            sx={{
                                fontSize: '2rem',
                                fontWeight: 800,
                                color: '#0f172a',
                                letterSpacing: '-0.02em',
                                mb: 1
                            }}
                        >
                            DobackSoft
                        </Typography>
                        <Typography
                            sx={{
                                fontSize: '0.9rem',
                                color: '#64748b',
                                fontWeight: 500
                            }}
                        >
                            Plataforma de análisis y gestión de flotas
                        </Typography>
                    </Box>

                    {sessionExpired && (
                        <Alert severity="info" sx={{ mb: 3 }}>
                            Tu sesión ha expirado. Inicia sesión de nuevo.
                        </Alert>
                    )}

                    <LoginForm />

                    <Box sx={{ mt: 4, pt: 3, borderTop: '1px solid #e2e8f0', textAlign: 'center' }}>
                        <Typography sx={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                            Acceso seguro • Control de roles
                        </Typography>
                    </Box>
                </Paper>
            </Container>
        </Box>
    );
};

const LoginForm: React.FC = () => {
    const [error, setError] = useState<string | null>(null);
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [emailError, setEmailError] = useState<string | null>(null);
    const { login, isLoading } = useAuth();
    const [loginData, setLoginData] = useState({
        email: '',
        password: ''
    });

    const validateEmail = (email: string): boolean => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    };

    const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setLoginData({ ...loginData, email: value });
        if (value && !validateEmail(value)) {
            setEmailError('Email inválido');
        } else {
            setEmailError(null);
        }
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!loginData.email) {
            setEmailError('Email requerido');
            return;
        }
        if (!validateEmail(loginData.email)) {
            setEmailError('Email inválido');
            return;
        }
        if (!loginData.password) {
            setError('Contraseña requerida');
            return;
        }

        try {
            await login(loginData.email, loginData.password);
            logger.info('Login exitoso');

            if (rememberMe) {
                localStorage.setItem('rememberedEmail', loginData.email);
            } else {
                localStorage.removeItem('rememberedEmail');
            }
        } catch (err: unknown) {
            logger.error('Error en login:', err);
            setError('Credenciales incorrectas');
        }
    };

    useEffect(() => {
        const rememberedEmail = localStorage.getItem('rememberedEmail');
        if (rememberedEmail) {
            setLoginData(prev => ({ ...prev, email: rememberedEmail }));
            setRememberMe(true);
        }
    }, []);

    return (
        <Box component="form" onSubmit={handleLogin} noValidate>
            {error && (
                <Alert severity="error" sx={{ mb: 3 }}>
                    {error}
                </Alert>
            )}

            <TextField
                fullWidth
                label="Correo electrónico"
                type="email"
                inputProps={{ 'data-testid': 'login-email', inputMode: 'email' }}
                autoComplete="email"
                autoFocus
                value={loginData.email}
                onChange={handleEmailChange}
                error={!!emailError}
                helperText={emailError}
                disabled={isLoading}
                InputProps={{
                    startAdornment: (
                        <InputAdornment position="start">
                            <EmailIcon sx={{ fontSize: 20, color: '#64748b' }} />
                        </InputAdornment>
                    ),
                    endAdornment: loginData.email && validateEmail(loginData.email) && !emailError ? (
                        <InputAdornment position="end">
                            <CheckCircleIcon sx={{ fontSize: 18, color: '#10b981' }} />
                        </InputAdornment>
                    ) : null
                }}
                sx={{ mb: 2.5 }}
            />
            {/* v15 T11-01: type="email" agregado + data-testid para desbloquear los 16/19 tests
                E2E de Playwright que fallaban con selector input[type="email"]. El MUI TextField
                por defecto generaba type="text" si no se especifaba. */}

            <TextField
                fullWidth
                label="Contraseña"
                type={showPassword ? 'text' : 'password'}
                autoComplete="off"
                value={loginData.password}
                onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                disabled={isLoading}
                InputProps={{
                    startAdornment: (
                        <InputAdornment position="start">
                            <LockIcon sx={{ fontSize: 20, color: '#64748b' }} />
                        </InputAdornment>
                    ),
                    endAdornment: (
                        <InputAdornment position="end">
                            <IconButton
                                onClick={() => setShowPassword(!showPassword)}
                                edge="end"
                                sx={{ color: '#64748b' }}
                            >
                                {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                            </IconButton>
                        </InputAdornment>
                    )
                }}
                sx={{ mb: 3 }}
            />

            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
                <FormControlLabel
                    control={
                        <Checkbox
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            sx={{ color: '#1e3a8a', '&.Mui-checked': { color: '#1e3a8a' } }}
                        />
                    }
                    label={<Typography sx={{ fontSize: '0.875rem', color: '#475569' }}>Recordar</Typography>}
                />
            </Box>

            <Button
                type="submit"
                variant="contained"
                fullWidth
                disabled={isLoading || !!emailError}
                sx={{
                    py: 1.5,
                    fontSize: '1rem',
                    fontWeight: 600,
                    borderRadius: 2,
                    bgcolor: '#1e3a8a',
                    textTransform: 'none',
                    '&:hover': {
                        bgcolor: '#1e40af'
                    },
                    '&:disabled': {
                        bgcolor: '#e2e8f0',
                        color: '#94a3b8'
                    }
                }}
            >
                {isLoading ? <CircularProgress size={24} sx={{ color: '#fff' }} /> : 'Iniciar Sesión'}
            </Button>
        </Box>
    );
};

export default Login;