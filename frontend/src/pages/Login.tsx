import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import EmailIcon from '@mui/icons-material/Email';
import InfoIcon from '@mui/icons-material/Info';
import LocalFireDepartmentIcon from '@mui/icons-material/LocalFireDepartment';
import LockIcon from '@mui/icons-material/Lock';
import StarIcon from '@mui/icons-material/Star';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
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
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (isAuthenticated) {
            const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/dashboard';
            navigate(from, { replace: true });
        }
    }, [isAuthenticated, navigate, location]);

    // Mostrar loading mientras las traducciones se cargan
    // Timeout: si después de 3s no carga, mostrar login igual (fix: i18n blocking)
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
                    justifyContent: 'center',
                    flexDirection: 'column',
                    gap: 2
                }}
            >
                <CircularProgress size={60} sx={{ color: '#2563eb' }} />
                <Typography variant="h6" sx={{ color: '#333' }}>
                    Cargando...
                </Typography>
            </Box>
        );
    }

    return (
        <Box
            sx={{
                width: '100vw',
                height: '100vh',
                background: '#f8fafc',
                position: 'fixed',
                top: 0,
                left: 0,
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center'
            }}
        >
            <Container
                maxWidth={false}
                sx={{
                    p: 0,
                    m: 0,
                    pt: 4,
                    width: '100%',
                    height: '100%',
                    position: 'relative',
                    zIndex: 1,
                    display: 'flex',
                    alignItems: 'flex-start',
                    paddingTop: '60px'
                }}
            >
                <Grid
                    container
                    spacing={0}
                    sx={{
                        height: '100%',
                        m: 0,
                        width: '100%',
                        maxWidth: '100%'
                    }}
                >
                    {/* Panel de Información - Columna Izquierda */}
                    <Grid
                        item
                        xs={12}
                        md={6}
                        sx={{
                            display: { xs: 'none', md: 'flex' },
                            flexDirection: 'column',
                            justifyContent: 'flex-start',
                            alignItems: 'flex-start',
                            height: '100%',
                            px: 4,
                            py: 3,
                            pt: 4,
                            width: '50%',
                            flex: '0 0 50%',
                            maxWidth: '50%',
                            position: 'relative',
                            '&::after': {
                                content: '""',
                                position: 'absolute',
                                right: 0,
                                top: '10%',
                                bottom: '10%',
                                width: '1px',
                                background: 'linear-gradient(to bottom, transparent, rgba(37, 99, 235, 0.2), transparent)'
                            },
                            opacity: mounted ? 1 : 0,
                            transform: mounted ? 'translateX(0)' : 'translateX(-30px)',
                            transition: 'opacity 0.6s ease, transform 0.6s ease'
                        }}
                    >
                        <Box sx={{ color: '#1a1a1a', width: '100%', mt: 2 }}>
                            {/* Título */}
                            <Typography
                                component="h1"
                                sx={{
                                    fontSize: '2.8rem',
                                    fontWeight: 900,
                                    mb: 2,
                                    lineHeight: 1.1,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '12px',
                                    flexWrap: 'nowrap',
                                    background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                                    backgroundClip: 'text',
                                    WebkitBackgroundClip: 'text',
                                    WebkitTextFillColor: 'transparent',
                                    textShadow: '0 4px 8px rgba(239, 68, 68, 0.15)',
                                    filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.1))'
                                }}
                            >
                                <LocalFireDepartmentIcon
                                    sx={{
                                        fontSize: '3rem',
                                        color: '#ef4444',
                                        filter: 'drop-shadow(0 2px 4px rgba(239, 68, 68, 0.3))',
                                        animation: 'moveLeft 2s ease-in-out infinite',
                                        '@keyframes moveLeft': {
                                            '0%, 100%': {
                                                transform: 'translateX(0)'
                                            },
                                            '50%': {
                                                transform: 'translateX(-8px)'
                                            }
                                        }
                                    }}
                                />
                                <span>Doback Soft V2</span>
                                <LocalFireDepartmentIcon
                                    sx={{
                                        fontSize: '3rem',
                                        color: '#ef4444',
                                        filter: 'drop-shadow(0 2px 4px rgba(239, 68, 68, 0.3))',
                                        animation: 'moveRight 2s ease-in-out infinite',
                                        '@keyframes moveRight': {
                                            '0%, 100%': {
                                                transform: 'translateX(0)'
                                            },
                                            '50%': {
                                                transform: 'translateX(8px)'
                                            }
                                        }
                                    }}
                                />
                            </Typography>

                            {/* Descripción */}
                            <Typography
                                sx={{
                                    fontSize: '1.05rem',
                                    mb: 3,
                                    color: '#4a5568',
                                    lineHeight: 1.6,
                                    fontWeight: 900,
                                    textAlign: 'center'
                                }}
                            >
                                Sistema de análisis y gestión de flotas.
                            </Typography>

                            {/* Características */}
                            <Box sx={{ mb: 2 }}>
                                <Typography
                                    sx={{
                                        fontSize: '1.4rem',
                                        fontWeight: 900,
                                        mb: 2,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '10px',
                                        color: '#ef4444',
                                        letterSpacing: '-0.5px'
                                    }}
                                >
                                    <InfoIcon sx={{ fontSize: '1.5rem', color: '#ef4444' }} />
                                    <span style={{ fontWeight: 900 }}>Características Principales</span>
                                </Typography>
                                <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
                                    {[
                                        { icon: '📊', text: 'Panel de control: Métricas de rendimiento y disponibilidad.', boldPrefix: 'Panel de control:' },
                                        { icon: '📍', text: 'Puntos Negros: Identificación automática de zonas críticas.', boldPrefix: 'Puntos Negros:' },
                                        { icon: '⚡', text: 'Control de Velocidad: Análisis de velocidades y patrones.', boldPrefix: 'Control de Velocidad:' },
                                        { icon: '🚗', text: 'Visor Operativo: Gestión de vehículos y rutas.', boldPrefix: 'Visor Operativo:' },
                                        { icon: '🔐', text: 'Acceso seguro con control de roles y permisos.' }
                                    ].map((item, index) => {
                                        const text = String(item.text);
                                        const hasBoldPrefix = item.boldPrefix && text.startsWith(item.boldPrefix);
                                        const restOfText = hasBoldPrefix ? text.substring(item.boldPrefix.length).trim() : text;

                                        return (
                                            <Box
                                                key={index}
                                                component="li"
                                                sx={{
                                                    mb: 1.2,
                                                    fontSize: '0.95rem',
                                                    lineHeight: 1.6,
                                                    display: 'flex',
                                                    alignItems: 'flex-start',
                                                    gap: '10px',
                                                    color: '#2d3748',
                                                    padding: '10px 14px',
                                                    borderRadius: '10px',
                                                    background: 'rgba(37, 99, 235, 0.04)',
                                                    borderLeft: '3px solid #2563eb',
                                                    transition: 'all 0.2s ease',
                                                    opacity: mounted ? 1 : 0,
                                                    transform: mounted ? 'translateX(0)' : 'translateX(-20px)',
                                                    animation: mounted ? `fadeInSlide 0.5s ease ${index * 0.1}s both` : 'none',
                                                    '&:hover': {
                                                        background: 'rgba(37, 99, 235, 0.08)',
                                                        transform: 'translateX(4px)',
                                                        boxShadow: '0 2px 8px rgba(37, 99, 235, 0.1)'
                                                    },
                                                    '@keyframes fadeInSlide': {
                                                        '0%': {
                                                            opacity: 0,
                                                            transform: 'translateX(-20px)'
                                                        },
                                                        '100%': {
                                                            opacity: 1,
                                                            transform: 'translateX(0)'
                                                        }
                                                    }
                                                }}
                                            >
                                                <span style={{ flexShrink: 0, fontSize: '1.2rem', lineHeight: 1.2 }}>{item.icon}</span>
                                                <span style={{ fontWeight: 500 }}>
                                                    {hasBoldPrefix ? (
                                                        <>
                                                            <span style={{ fontWeight: 900 }}>{item.boldPrefix}</span> {restOfText}
                                                        </>
                                                    ) : (
                                                        text
                                                    )}
                                                </span>
                                            </Box>
                                        );
                                    })}
                                </Box>
                            </Box>
                        </Box>
                    </Grid>

                    {/* Panel de Login - Columna Derecha */}
                    <Grid
                        item
                        xs={12}
                        md={6}
                        sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'flex-start',
                            alignItems: 'flex-start',
                            height: '100%',
                            px: 4,
                            py: 3,
                            pt: 4,
                            width: '50%',
                            flex: '0 0 50%',
                            maxWidth: '50%',
                            opacity: mounted ? 1 : 0,
                            transform: mounted ? 'translateX(0)' : 'translateX(30px)',
                            transition: 'opacity 0.6s ease 0.2s, transform 0.6s ease 0.2s'
                        }}
                    >
                        <Paper
                            elevation={0}
                            sx={{
                                width: '100%',
                                mt: 2,
                                p: 3,
                                borderRadius: 2,
                                border: '1px solid #f1f5f9',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                                bgcolor: '#ffffff'
                            }}
                        >
                            {sessionExpired && (
                                <Alert severity="info" sx={{ mb: 2 }}>
                                    Tu sesión ha expirado. Inicia sesión de nuevo.
                                </Alert>
                            )}
                            <LoginForm mounted={mounted} />

                            {/* Beneficios */}
                            <Box sx={{
                                mt: 1,
                                color: '#1a1a1a',
                                width: '100%',
                                opacity: mounted ? 1 : 0,
                                transform: mounted ? 'translateY(0)' : 'translateY(20px)',
                                transition: 'opacity 0.6s ease 0.4s, transform 0.6s ease 0.4s'
                            }}>
                                <Typography
                                    sx={{
                                        fontSize: '1.4rem',
                                        fontWeight: 900,
                                        mb: 2,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '10px',
                                        color: '#ef4444',
                                        letterSpacing: '-0.5px'
                                    }}
                                >
                                    <StarIcon sx={{ fontSize: '1.5rem', color: '#ef4444' }} />
                                    <span style={{ fontWeight: 900 }}>Beneficios</span>
                                </Typography>
                                <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
                                    {[
                                        { icon: '📈', text: 'Optimización operativa con análisis de KPIs' },
                                        { icon: '💰', text: 'Reducción de costos optimizando rutas' },
                                        { icon: '🛡️', text: 'Mayor seguridad con detección proactiva' }
                                    ].map((item, index) => (
                                        <Box
                                            key={index}
                                            component="li"
                                            sx={{
                                                mb: 1.2,
                                                fontSize: '0.95rem',
                                                lineHeight: 1.6,
                                                display: 'flex',
                                                alignItems: 'flex-start',
                                                gap: '10px',
                                                color: '#2d3748',
                                                padding: '10px 14px',
                                                borderRadius: '10px',
                                                background: 'rgba(16, 185, 129, 0.04)',
                                                borderLeft: '3px solid #10b981',
                                                transition: 'all 0.2s ease',
                                                opacity: mounted ? 1 : 0,
                                                transform: mounted ? 'translateX(0)' : 'translateX(-20px)',
                                                animation: mounted ? `fadeInSlide 0.5s ease ${(index + 5) * 0.1}s both` : 'none',
                                                '&:hover': {
                                                    background: 'rgba(16, 185, 129, 0.08)',
                                                    transform: 'translateX(4px)',
                                                    boxShadow: '0 2px 8px rgba(16, 185, 129, 0.1)'
                                                },
                                                '@keyframes fadeInSlide': {
                                                    '0%': {
                                                        opacity: 0,
                                                        transform: 'translateX(-20px)'
                                                    },
                                                    '100%': {
                                                        opacity: 1,
                                                        transform: 'translateX(0)'
                                                    }
                                                }
                                            }}
                                        >
                                            <span style={{ flexShrink: 0, fontSize: '1.2rem', lineHeight: 1.2 }}>{item.icon}</span>
                                            <span style={{ fontWeight: 500 }}>{String(item.text)}</span>
                                        </Box>
                                    ))}
                                </Box>
                            </Box>
                        </Paper>
                    </Grid>
                </Grid>
            </Container>
        </Box>
    );
};

// Componente interno de Login mejorado
interface LoginFormProps {
    mounted: boolean;
}

const LoginForm: React.FC<LoginFormProps> = ({ mounted }) => {
    const [error, setError] = useState<string | null>(null);
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [emailError, setEmailError] = useState<string | null>(null);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const { login, isLoading } = useAuth();
    const [loginData, setLoginData] = useState({
        email: '',
        password: ''
    });

    // Validación de email en tiempo real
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

    const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setLoginData({ ...loginData, password: value });

        if (value && value.length < 6) {
            setPasswordError('Mínimo 6 caracteres');
        } else {
            setPasswordError(null);
        }
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setEmailError(null);
        setPasswordError(null);

        // Validaciones
        if (!loginData.email) {
            setEmailError('Email requerido');
            return;
        }
        if (!validateEmail(loginData.email)) {
            setEmailError('Email inválido');
            return;
        }
        if (!loginData.password) {
            setPasswordError('Contraseña requerida');
            return;
        }
        if (loginData.password.length < 6) {
            setPasswordError('Mínimo 6 caracteres');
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

    // Cargar email recordado
    useEffect(() => {
        const rememberedEmail = localStorage.getItem('rememberedEmail');
        if (rememberedEmail) {
            setLoginData(prev => ({ ...prev, email: rememberedEmail }));
            setRememberMe(true);
        }
    }, []);

    return (
        <Box
            sx={{
                width: '100%',
                opacity: mounted ? 1 : 0,
                transform: mounted ? 'translateY(0)' : 'translateY(20px)',
                transition: 'opacity 0.6s ease 0.3s, transform 0.6s ease 0.3s'
            }}
        >
            <Typography
                component="h2"
                sx={{
                    fontWeight: 900,
                    mb: 3,
                    textAlign: 'center',
                    fontSize: '2.2rem',
                    letterSpacing: '-0.02em',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '12px',
                    flexWrap: 'nowrap',
                    whiteSpace: 'nowrap'
                }}
            >
                <Box
                    component="span"
                    sx={{
                        fontSize: '2.5rem',
                        lineHeight: 1,
                        display: 'inline-block',
                        transform: 'scaleX(-1)',
                        color: '#ef4444',
                        filter: 'drop-shadow(0 2px 4px rgba(239, 68, 68, 0.3))',
                        animation: 'moveLeft 2s ease-in-out infinite',
                        '@keyframes moveLeft': {
                            '0%, 100%': {
                                transform: 'scaleX(-1) translateX(0)'
                            },
                            '50%': {
                                transform: 'scaleX(-1) translateX(-8px)'
                            }
                        }
                    }}
                >
                    🚒
                </Box>
                <Box
                    component="span"
                    sx={{
                        fontWeight: 900,
                        background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                        backgroundClip: 'text',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                        fontSize: '2.2rem',
                        letterSpacing: '-0.02em',
                        filter: 'drop-shadow(0 2px 4px rgba(239, 68, 68, 0.2))',
                        lineHeight: 1.2
                    }}
                >
                    Iniciar Sesión
                </Box>
                <Box
                    component="span"
                    sx={{
                        fontSize: '2.5rem',
                        lineHeight: 1,
                        display: 'inline-block',
                        color: '#ef4444',
                        filter: 'drop-shadow(0 2px 4px rgba(239, 68, 68, 0.3))',
                        animation: 'moveRight 2s ease-in-out infinite',
                        '@keyframes moveRight': {
                            '0%, 100%': {
                                transform: 'translateX(0)'
                            },
                            '50%': {
                                transform: 'translateX(8px)'
                            }
                        }
                    }}
                >
                    🚒
                </Box>
            </Typography>

            {error && (
                <Alert
                    severity="error"
                    sx={{
                        mb: 2,
                        fontSize: '0.9rem',
                        borderRadius: '10px',
                        animation: 'shake 0.5s ease',
                        '@keyframes shake': {
                            '0%, 100%': { transform: 'translateX(0)' },
                            '10%, 30%, 50%, 70%, 90%': { transform: 'translateX(-5px)' },
                            '20%, 40%, 60%, 80%': { transform: 'translateX(5px)' }
                        }
                    }}
                    role="alert"
                    aria-live="assertive"
                >
                    {error}
                </Alert>
            )}

            <Box component="form" onSubmit={handleLogin} noValidate autoComplete="new-password">
                <TextField
                    margin="none"
                    required
                    fullWidth
                    label="Correo electrónico *"
                    autoComplete="off"
                    autoFocus
                    placeholder="Introduce su correo"
                    value={loginData.email}
                    onChange={handleEmailChange}
                    error={!!emailError}
                    helperText={emailError}
                    disabled={isLoading}
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <EmailIcon sx={{ fontSize: 22, color: emailError ? '#ef4444' : '#2563eb' }} />
                            </InputAdornment>
                        ),
                        endAdornment: loginData.email && validateEmail(loginData.email) && !emailError ? (
                            <InputAdornment position="end">
                                <CheckCircleIcon sx={{ fontSize: 20, color: '#10b981' }} />
                            </InputAdornment>
                        ) : null
                    }}
                    sx={{
                        mb: emailError ? 1 : 2.5,
                        '& .MuiInputBase-root': {
                            background: '#f8f9fa',
                            fontSize: '1rem',
                            borderRadius: '12px',
                            transition: 'all 0.3s ease',
                            '&:hover': {
                                background: '#ffffff',
                                boxShadow: '0 2px 8px rgba(37, 99, 235, 0.1)'
                            },
                            '&.Mui-focused': {
                                background: '#ffffff',
                                boxShadow: '0 4px 12px rgba(37, 99, 235, 0.15)'
                            }
                        },
                        '& .MuiInputLabel-root': {
                            fontSize: '0.95rem',
                            fontWeight: 500,
                            color: '#4a5568'
                        },
                        '& .MuiOutlinedInput-root': {
                            '& fieldset': {
                                borderColor: emailError ? '#ef4444' : '#e2e8f0',
                                borderWidth: '2px'
                            },
                            '&:hover fieldset': {
                                borderColor: emailError ? '#ef4444' : '#2563eb'
                            },
                            '&.Mui-focused fieldset': {
                                borderColor: emailError ? '#ef4444' : '#2563eb',
                                borderWidth: '2px'
                            }
                        },
                        '& .MuiFormHelperText-root': {
                            marginLeft: '4px',
                            fontSize: '0.85rem'
                        }
                    }}
                    aria-label="Campo de email"
                    aria-describedby={emailError ? 'email-error' : undefined}
                    aria-invalid={!!emailError}
                />
                <TextField
                    margin="normal"
                    required
                    fullWidth
                    label="Contraseña *"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder="Introduce su contraseña"
                    value={loginData.password}
                    onChange={handlePasswordChange}
                    error={!!passwordError}
                    helperText={passwordError}
                    disabled={isLoading}
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <LockIcon sx={{ fontSize: 22, color: passwordError ? '#ef4444' : '#2563eb' }} />
                            </InputAdornment>
                        ),
                        endAdornment: (
                            <InputAdornment position="end">
                                <IconButton
                                    aria-label="toggle password visibility"
                                    onClick={() => setShowPassword(!showPassword)}
                                    edge="end"
                                    sx={{ color: '#4a5568' }}
                                >
                                    {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                                </IconButton>
                            </InputAdornment>
                        )
                    }}
                    sx={{
                        mb: passwordError ? 1 : 2,
                        '& .MuiInputBase-root': {
                            background: '#f8f9fa',
                            fontSize: '1rem',
                            borderRadius: '12px',
                            transition: 'all 0.3s ease',
                            '&:hover': {
                                background: '#ffffff',
                                boxShadow: '0 2px 8px rgba(37, 99, 235, 0.1)'
                            },
                            '&.Mui-focused': {
                                background: '#ffffff',
                                boxShadow: '0 4px 12px rgba(37, 99, 235, 0.15)'
                            }
                        },
                        '& .MuiInputLabel-root': {
                            fontSize: '0.95rem',
                            fontWeight: 500,
                            color: '#4a5568'
                        },
                        '& .MuiOutlinedInput-root': {
                            '& fieldset': {
                                borderColor: passwordError ? '#ef4444' : '#e2e8f0',
                                borderWidth: '2px'
                            },
                            '&:hover fieldset': {
                                borderColor: passwordError ? '#ef4444' : '#2563eb'
                            },
                            '&.Mui-focused fieldset': {
                                borderColor: passwordError ? '#ef4444' : '#2563eb',
                                borderWidth: '2px'
                            }
                        },
                        '& .MuiFormHelperText-root': {
                            marginLeft: '4px',
                            fontSize: '0.85rem'
                        }
                    }}
                    aria-label="Campo de contraseña"
                    aria-describedby={passwordError ? 'password-error' : undefined}
                    aria-invalid={!!passwordError}
                />

                <Grid container spacing={2} sx={{ mt: 2, mb: 0, alignItems: 'center' }}>
                    <Grid item xs>
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={rememberMe}
                                    onChange={(e) => setRememberMe(e.target.checked)}
                                    sx={{
                                        color: '#2563eb',
                                        '&.Mui-checked': {
                                            color: '#2563eb'
                                        }
                                    }}
                                />
                            }
                            label={
                                <Typography sx={{ fontSize: '0.9rem', color: '#4a5568', whiteSpace: 'nowrap' }}>
                                    Recordar
                                </Typography>
                            }
                            sx={{ m: 0 }}
                        />
                    </Grid>
                    <Grid item xs="auto">
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={isLoading || !!emailError || !!passwordError}
                            sx={{
                                py: 1.75,
                                px: 4,
                                fontSize: '1.05rem',
                                fontWeight: 700,
                                borderRadius: '12px',
                                background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%) !important',
                                color: 'white !important',
                                textTransform: 'none',
                                letterSpacing: '0.5px',
                                boxShadow: '0 6px 20px rgba(37, 99, 235, 0.3), 0 2px 6px rgba(0, 0, 0, 0.1)',
                                transition: 'all 0.3s ease',
                                position: 'relative',
                                overflow: 'hidden',
                                minWidth: '140px',
                                '&::before': {
                                    content: '""',
                                    position: 'absolute',
                                    top: 0,
                                    left: '-100%',
                                    width: '100%',
                                    height: '100%',
                                    background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent)',
                                    transition: 'left 0.5s ease'
                                },
                                '&:hover': {
                                    background: 'linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%) !important',
                                    transform: 'translateY(-2px)',
                                    boxShadow: '0 8px 25px rgba(37, 99, 235, 0.4), 0 4px 8px rgba(0, 0, 0, 0.12)',
                                    '&::before': {
                                        left: '100%'
                                    }
                                },
                                '&:active': {
                                    transform: 'translateY(0)'
                                },
                                '&.Mui-disabled': {
                                    background: '#e2e8f0 !important',
                                    color: '#94a3b8 !important',
                                    boxShadow: 'none',
                                    cursor: 'not-allowed'
                                }
                            }}
                            aria-label="Iniciar sesión"
                        >
                            {isLoading ? (
                                <CircularProgress size={24} sx={{ color: 'white' }} />
                            ) : (
                                'Iniciar Sesión'
                            )}
                        </Button>
                    </Grid>
                </Grid>
            </Box>
        </Box>
    );
};

export default Login;
