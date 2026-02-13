/**
 * CertificatePDF - Generador de Certificados de Formación
 * 
 * Genera certificados digitales profesionales para conductores
 * que completan programas de formación exitosamente.
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import CertificateIcon from '@mui/icons-material/EmojiEvents';
import PrintIcon from '@mui/icons-material/Print';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useState } from 'react';
import { useAppMode } from '../../contexts/AppModeContext';
import { Conductor, ConductorProgress } from '../../services/conductores';
import { getDriverDisplayName } from '../../utils/displayNames';

interface CertificatePDFProps {
    open: boolean;
    onClose: () => void;
    conductor: Conductor | null;
    progress: ConductorProgress | null;
    programName?: string;
    certificateNumber?: string;
}

export const CertificatePDF: React.FC<CertificatePDFProps> = ({
    open,
    onClose,
    conductor,
    progress,
    programName = 'Formación en Conducción de Vehículos de Emergencia',
    certificateNumber
}) => {
    const { anonymize } = useAppMode();
    const [generating, setGenerating] = useState(false);
    const [customProgramName, setCustomProgramName] = useState(programName);
    const [instructorName, setInstructorName] = useState('');

    // Generar número de certificado automático
    const certNumber = certificateNumber || `CERT-${Date.now().toString(36).toUpperCase()}`;
    const currentDate = new Date().toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });

    const handleGeneratePDF = () => {
        if (!conductor) return;

        setGenerating(true);

        // Crear contenido HTML del certificado
        const certificateHTML = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Certificado - ${getDriverDisplayName(conductor, anonymize)}</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;700&family=Montserrat:wght@300;400;600&display=swap');
        
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: 'Montserrat', sans-serif;
            background: #f5f5f5;
        }
        
        .certificate {
            width: 297mm;
            height: 210mm;
            background: white;
            margin: 0 auto;
            position: relative;
            overflow: hidden;
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
        }
        
        /* Borde decorativo */
        .border-outer {
            position: absolute;
            inset: 10mm;
            border: 3px solid #c9a227;
            pointer-events: none;
        }
        
        .border-inner {
            position: absolute;
            inset: 14mm;
            border: 1px solid #c9a227;
            pointer-events: none;
        }
        
        /* Esquinas decorativas */
        .corner {
            position: absolute;
            width: 30mm;
            height: 30mm;
            border: 2px solid #c9a227;
        }
        
        .corner-tl { top: 6mm; left: 6mm; border-right: none; border-bottom: none; }
        .corner-tr { top: 6mm; right: 6mm; border-left: none; border-bottom: none; }
        .corner-bl { bottom: 6mm; left: 6mm; border-right: none; border-top: none; }
        .corner-br { bottom: 6mm; right: 6mm; border-left: none; border-top: none; }
        
        /* Contenido */
        .content {
            position: absolute;
            inset: 20mm;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: space-between;
            text-align: center;
        }
        
        /* Logo y header */
        .header {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 8px;
        }
        
        .logo {
            font-size: 42px;
            margin-bottom: 5px;
        }
        
        .company {
            font-size: 14px;
            letter-spacing: 4px;
            color: #2c3e50;
            text-transform: uppercase;
            font-weight: 600;
        }
        
        .title {
            font-family: 'Playfair Display', serif;
            font-size: 48px;
            color: #1e3a5f;
            font-weight: 700;
            margin: 15px 0;
            letter-spacing: 3px;
        }
        
        /* Cuerpo */
        .body {
            flex-grow: 1;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 20px 40px;
        }
        
        .subtitle {
            font-size: 14px;
            color: #666;
            margin-bottom: 15px;
            letter-spacing: 2px;
            text-transform: uppercase;
        }
        
        .recipient-name {
            font-family: 'Playfair Display', serif;
            font-size: 36px;
            color: #c9a227;
            font-weight: 700;
            margin: 10px 0;
            padding: 10px 40px;
            border-bottom: 2px solid #c9a227;
        }
        
        .description {
            font-size: 14px;
            color: #444;
            line-height: 1.8;
            max-width: 80%;
            margin-top: 15px;
        }
        
        .program-name {
            font-size: 18px;
            color: #1e3a5f;
            font-weight: 600;
            margin: 15px 0;
        }
        
        /* Estadísticas */
        .stats {
            display: flex;
            justify-content: center;
            gap: 40px;
            margin: 20px 0;
            padding: 15px 30px;
            background: #f8f9fa;
            border-radius: 8px;
        }
        
        .stat {
            text-align: center;
        }
        
        .stat-value {
            font-size: 24px;
            font-weight: 700;
            color: #c9a227;
        }
        
        .stat-label {
            font-size: 10px;
            color: #666;
            text-transform: uppercase;
            letter-spacing: 1px;
        }
        
        /* Footer */
        .footer {
            display: flex;
            justify-content: space-between;
            width: 100%;
            padding: 0 30px;
        }
        
        .signature-block {
            text-align: center;
            min-width: 150px;
        }
        
        .signature-line {
            width: 150px;
            border-bottom: 1px solid #333;
            margin-bottom: 5px;
        }
        
        .signature-name {
            font-size: 12px;
            font-weight: 600;
            color: #333;
        }
        
        .signature-title {
            font-size: 10px;
            color: #666;
        }
        
        /* Info del certificado */
        .cert-info {
            position: absolute;
            bottom: 8mm;
            left: 50%;
            transform: translateX(-50%);
            text-align: center;
        }
        
        .cert-number {
            font-size: 10px;
            color: #999;
            letter-spacing: 1px;
        }
        
        .cert-date {
            font-size: 10px;
            color: #666;
            margin-top: 2px;
        }
        
        /* Sello */
        .seal {
            position: absolute;
            right: 40mm;
            bottom: 35mm;
            width: 60px;
            height: 60px;
            border: 3px solid #c9a227;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            background: white;
        }
        
        .seal-inner {
            width: 50px;
            height: 50px;
            border: 1px solid #c9a227;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 8px;
            color: #c9a227;
            text-align: center;
            line-height: 1.2;
            font-weight: 600;
        }
        
        @media print {
            body {
                background: white;
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
            }
            .certificate {
                box-shadow: none;
            }
        }
    </style>
</head>
<body>
    <div class="certificate">
        <!-- Bordes decorativos -->
        <div class="border-outer"></div>
        <div class="border-inner"></div>
        <div class="corner corner-tl"></div>
        <div class="corner corner-tr"></div>
        <div class="corner corner-bl"></div>
        <div class="corner corner-br"></div>
        
        <div class="content">
            <!-- Header -->
            <div class="header">
                <div class="logo">🚒</div>
                <div class="company">DobackSoft Training Academy</div>
                <div class="title">CERTIFICADO</div>
            </div>
            
            <!-- Body -->
            <div class="body">
                <div class="subtitle">Se certifica que</div>
                <div class="recipient-name">${getDriverDisplayName(conductor, anonymize)}</div>
                <div class="description">
                    Ha completado satisfactoriamente el programa de formación
                </div>
                <div class="program-name">"${customProgramName}"</div>
                
                ${progress ? `
                <div class="stats">
                    <div class="stat">
                        <div class="stat-value">${progress.totalSessions}</div>
                        <div class="stat-label">Sesiones</div>
                    </div>
                    <div class="stat">
                        <div class="stat-value">${progress.totalHours.toFixed(1)}h</div>
                        <div class="stat-label">Horas</div>
                    </div>
                    <div class="stat">
                        <div class="stat-value">${progress.totalKm.toFixed(0)} km</div>
                        <div class="stat-label">Distancia</div>
                    </div>
                    <div class="stat">
                        <div class="stat-value">${progress.averageScore?.toFixed(0) || '-'}</div>
                        <div class="stat-label">Puntuación</div>
                    </div>
                </div>
                ` : ''}
            </div>
            
            <!-- Footer -->
            <div class="footer">
                <div class="signature-block">
                    <div class="signature-line"></div>
                    <div class="signature-name">${instructorName || 'Instructor'}</div>
                    <div class="signature-title">Instructor Certificado</div>
                </div>
                
                <div class="signature-block">
                    <div class="signature-line"></div>
                    <div class="signature-name">Director de Formación</div>
                    <div class="signature-title">DobackSoft Academy</div>
                </div>
            </div>
        </div>
        
        <!-- Sello -->
        <div class="seal">
            <div class="seal-inner">
                DOBACK<br/>CERTIFIED
            </div>
        </div>
        
        <!-- Info del certificado -->
        <div class="cert-info">
            <div class="cert-number">Nº ${certNumber}</div>
            <div class="cert-date">Expedido en ${currentDate}</div>
        </div>
    </div>
</body>
</html>
        `;

        // Abrir ventana de impresión
        const printWindow = window.open('', '_blank');
        if (printWindow) {
            printWindow.document.write(certificateHTML);
            printWindow.document.close();
            printWindow.focus();

            // Dar tiempo para cargar fuentes
            setTimeout(() => {
                printWindow.print();
                setGenerating(false);
            }, 500);
        } else {
            setGenerating(false);
        }
    };

    if (!conductor) return null;

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="sm"
            fullWidth
        >
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <CertificateIcon color="warning" />
                Generar Certificado
            </DialogTitle>
            <DialogContent>
                <Alert severity="info" sx={{ mb: 2 }}>
                    Se generará un certificado PDF para <strong>{getDriverDisplayName(conductor, anonymize)}</strong>
                </Alert>

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
                    <TextField
                        label="Nombre del Programa"
                        fullWidth
                        value={customProgramName}
                        onChange={(e) => setCustomProgramName(e.target.value)}
                        placeholder="Ej: Formación Avanzada en Conducción de Emergencias"
                    />

                    <TextField
                        label="Nombre del Instructor"
                        fullWidth
                        value={instructorName}
                        onChange={(e) => setInstructorName(e.target.value)}
                        placeholder="Nombre del instructor que firma"
                    />

                    <Typography variant="body2" color="text.secondary">
                        <strong>Número de certificado:</strong> {certNumber}
                    </Typography>

                    {progress && (
                        <Box sx={{ bgcolor: 'background.default', p: 2, borderRadius: 1 }}>
                            <Typography variant="subtitle2" gutterBottom>
                                Estadísticas incluidas:
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                • {progress.totalSessions} sesiones completadas<br />
                                • {progress.totalHours.toFixed(1)} horas de formación<br />
                                • {progress.totalKm.toFixed(0)} km recorridos<br />
                                • Puntuación media: {progress.averageScore?.toFixed(0) || 'N/A'}
                            </Typography>
                        </Box>
                    )}
                </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button onClick={onClose}>
                    Cancelar
                </Button>
                <Button
                    onClick={handleGeneratePDF}
                    variant="contained"
                    color="warning"
                    disabled={generating || !customProgramName.trim()}
                    startIcon={generating ? <CircularProgress size={20} /> : <PrintIcon />}
                >
                    {generating ? 'Generando...' : 'Generar e Imprimir'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default CertificatePDF;
