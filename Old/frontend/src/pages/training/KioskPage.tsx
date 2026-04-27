import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import BadgeIcon from '@mui/icons-material/Badge';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import InputAdornment from '@mui/material/InputAdornment';
import { useTrainingAuth } from '../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, API_CONFIG, trainingFetch } from '../../config/api';
import { designTokens } from './designTokens';

const DEV_LOGIN_ENABLED = import.meta.env.VITE_TRAINING_DEV_LOGIN === 'true';
const KIOSK_CODE = import.meta.env.VITE_TRAINING_KIOSK_CODE?.trim() || '';

export const KioskPage: React.FC = () => {
    const { loginRfid, loginDev, setKioskInfo, isAuthenticated, user, kioskCode } = useTrainingAuth();
    const navigate = useNavigate();
    const [uid, setUid] = useState('');
    const [devIdentifier, setDevIdentifier] = useState('');
    const [showDevMode, setShowDevMode] = useState(false);
    const [error, setError] = useState('');
    const [kioskError, setKioskError] = useState<string | null>(null);
    const [kioskReady, setKioskReady] = useState(!KIOSK_CODE);
    const inputRef = useRef<HTMLInputElement>(null);
    const submittingRef = useRef(false);

    useEffect(() => {
        if (!KIOSK_CODE) {
            setKioskReady(true);
            return;
        }
        let cancelled = false;
        let retryCount = 0;
        const maxRetries = 5;
        const baseDelay = 5000; // 5 segundos
        
        const connectKiosk = async () => {
            try {
                const res = await trainingFetch(TRAINING_ENDPOINTS.AUTH_START, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ kioskCode: KIOSK_CODE }),
                    timeout: API_CONFIG.TIMEOUTS.AUTH,
                });
                
                if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`);
                }
                
                const data = await res.json();
                if (cancelled) return;
                
                if (data.vehicleId && data.kioskCode) {
                    setKioskInfo(data.vehicleId, data.kioskCode);
                }
                setKioskReady(true);
                setKioskError(null);
                retryCount = 0; // Reset retry count on success
            } catch (err) {
                if (cancelled) return;
                
                retryCount++;
                if (retryCount >= maxRetries) {
                    setKioskError(`No se pudo conectar después de ${maxRetries} intentos. Verificá la conexión del kiosk.`);
                    setKioskReady(true);
                    return;
                }
                
                // Backoff exponencial: 5s, 10s, 20s, 40s, 80s
                const delay = baseDelay * Math.pow(2, retryCount - 1);
                setKioskError(`Error de conexión. Reintentando en ${delay / 1000}s... (${retryCount}/${maxRetries})`);
                
                setTimeout(() => {
                    if (!cancelled) {
                        connectKiosk();
                    }
                }, delay);
            }
        };
        
        connectKiosk();
        
        return () => {
            cancelled = true;
        };
    }, [setKioskInfo]);

    useEffect(() => {
        if (isAuthenticated && user) {
            if (user.role === 'ALUMNO') {
                navigate('/training/student');
            } else if (user.role === 'INSTRUCTOR' || user.role === 'ADMIN_TRAINING') {
                navigate('/training/instructor/students');
            } else {
                navigate('/training/student');
            }
        }
    }, [isAuthenticated, user, navigate]);

    const handleUidSubmit = useCallback(async () => {
        const cleanUid = uid.trim();
        if (!cleanUid) return;
        if (submittingRef.current) return;
        submittingRef.current = true;
        setError('');
        setKioskError(null);
        const kioskCodeToSend = KIOSK_CODE || kioskCode || undefined;
        const result = await loginRfid(cleanUid, kioskCodeToSend);
        submittingRef.current = false;
        if (result.ok) {
            setUid('');
        } else {
            setError(result.error === 'UID demasiado corto' ? 'UID inválido. Vuelva a pasar la tarjeta.' : (result.error || 'Tarjeta no reconocida'));
        }
    }, [uid, loginRfid, kioskCode]);

    useEffect(() => {
        let cancelled = false;
        if (uid.includes('\n') && uid.replace(/\n/g, '').trim().length >= 4) {
            const clean = uid.replace(/\n/g, '').trim();
            if (clean && !submittingRef.current) {
                submittingRef.current = true;
                setUid(clean);
                setKioskError(null);
                const kioskCodeToSend = KIOSK_CODE || kioskCode || undefined;
                loginRfid(clean, kioskCodeToSend).then((r) => {
                    if (cancelled) return;
                    submittingRef.current = false;
                    if (!r.ok) setError(r.error || 'Error');
                    setUid('');
                });
            }
        }
        return () => { cancelled = true; };
    }, [uid, loginRfid, kioskCode]);

    const handleDevSubmit = useCallback(async () => {
        if (!devIdentifier.trim()) return;
        const kioskCodeToSend = KIOSK_CODE || kioskCode || undefined;
        if (!kioskCodeToSend?.trim()) {
            setError('Configure el kiosk primero (VITE_TRAINING_KIOSK_CODE o escanee en el kiosk)');
            return;
        }
        setError('');
        setKioskError(null);
        const result = await loginDev(devIdentifier.trim(), kioskCodeToSend);
        if (result.ok) {
            setDevIdentifier('');
        } else {
            setError(result.error || 'Error');
        }
    }, [devIdentifier, loginDev, kioskCode]);

    if (!kioskReady && KIOSK_CODE) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <Typography color="text.secondary">Verificando kiosk...</Typography>
            </Box>
        );
    }

    return (
        <Box className="training-content-area" sx={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'auto', overflowX: 'hidden', p: 2 }}>
        <Paper
            elevation={0}
            sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '50vh',
                maxWidth: { xs: '92vw', sm: 440 },
                width: '100%',
                mx: 'auto',
                p: { xs: 2, sm: 4 },
                borderRadius: 0,
                boxShadow: designTokens.shadows.lg,
                border: '1px solid rgba(13,71,161,0.12)',
                background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
            }}
        >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                <BadgeIcon sx={{ fontSize: 32, color: 'primary.main' }} />
                <Typography variant="h5" fontWeight={600}>
                    Identificación
                </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                Pase la tarjeta RFID o use el modo pruebas
            </Typography>

            {kioskError && (
                <Alert severity="warning" sx={{ width: '100%', mb: 2 }}>
                    {kioskError}
                </Alert>
            )}

            <TextField
                inputRef={inputRef}
                type="text"
                autoComplete="off"
                value={uid}
                onChange={(e) => setUid(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        handleUidSubmit();
                    }
                }}
                placeholder="Pase la tarjeta o introduzca UID"
                InputProps={{
                    startAdornment: (
                        <InputAdornment position="start">
                            <CreditCardIcon sx={{ color: 'action.active' }} />
                        </InputAdornment>
                    ),
                }}
                sx={{
                    width: '100%',
                    mb: 2,
                    '& .MuiOutlinedInput-root': {
                        bgcolor: 'background.paper',
                        borderRadius: 0,
                        '&:hover fieldset': { borderColor: '#0d47a1' },
                        '&.Mui-focused fieldset': { borderWidth: 2, borderColor: '#0d47a1' },
                    },
                    '& input': { textAlign: 'center', fontSize: '1.1rem', py: 1.5 },
                }}
                inputProps={{
                    'aria-label': 'UID de tarjeta RFID',
                    style: { minHeight: 48 },
                }}
            />

            {error && (
                <Alert severity="error" sx={{ width: '100%', mb: 2 }}>
                    {error}
                </Alert>
            )}

            {DEV_LOGIN_ENABLED && (
                <Box sx={{ mt: 2, width: '100%' }}>
                    <Button
                        variant="outlined"
                        color="inherit"
                        onClick={() => setShowDevMode(!showDevMode)}
                        sx={{ mb: 1, minHeight: 44, borderRadius: 0, textTransform: 'none', fontWeight: 500, color: 'text.secondary' }}
                    >
                        Modo pruebas
                    </Button>
                    {showDevMode && (
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mt: 1 }}>
                            <TextField
                                size="small"
                                placeholder="Identifier (ej. 167)"
                                value={devIdentifier}
                                onChange={(e) => setDevIdentifier(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleDevSubmit()}
                                sx={{ flex: 1 }}
                                inputProps={{ style: { minHeight: 44 } }}
                            />
                            <Button
                                variant="contained"
                                onClick={handleDevSubmit}
                                sx={{ minHeight: 44, fontWeight: 600, ...designTokens.btnPrimary, borderRadius: 0 }}
                            >
                                Entrar
                            </Button>
                        </Box>
                    )}
                </Box>
            )}
        </Paper>
        </Box>
    );
};
