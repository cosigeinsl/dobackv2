/**
 * Forensics Index — wrapper con tabs para los dos modos de auditoría raw:
 *   · auto    → Validador Forense (cruza raw del servidor vs procesado)
 *   · manual  → Subida Manual TP-DBHM (sube archivos ad-hoc para checklist oficial)
 *
 * La tab activa se refleja en `?tab=` para permalink. Los demás params de la
 * URL se preservan al cambiar (el validador auto depende de `?vehicleId=&date=`).
 */

import React, { Suspense, lazy } from 'react';
import { useSearchParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import AssessmentIcon from '@mui/icons-material/Assessment';
import UploadFileIcon from '@mui/icons-material/UploadFile';

const ForensicValidator = lazy(() => import('./ForensicValidator'));
const ForensicManualUpload = lazy(() => import('./ForensicManualUpload'));

const TabFallback = () => (
    <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <CircularProgress size={32} />
    </Box>
);

type TabId = 'auto' | 'manual';

const ForensicsIndex: React.FC = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const tab: TabId = searchParams.get('tab') === 'manual' ? 'manual' : 'auto';

    const handleChange = (_e: React.SyntheticEvent, value: TabId) => {
        const next = new URLSearchParams(searchParams);
        if (value === 'auto') next.delete('tab');
        else next.set('tab', value);
        setSearchParams(next, { replace: true });
    };

    return (
        <Box>
            <Box sx={{ borderBottom: 1, borderColor: 'divider', px: { xs: 2, md: 3 }, pt: 2, bgcolor: 'background.paper' }}>
                <Tabs value={tab} onChange={handleChange} aria-label="Modos de auditoría forense">
                    <Tab
                        value="auto"
                        label="Validador automático"
                        icon={<AssessmentIcon fontSize="small" />}
                        iconPosition="start"
                    />
                    <Tab
                        value="manual"
                        label="Subida manual (TP-DBHM)"
                        icon={<UploadFileIcon fontSize="small" />}
                        iconPosition="start"
                    />
                </Tabs>
            </Box>
            <Suspense fallback={<TabFallback />}>
                {tab === 'auto' ? <ForensicValidator /> : <ForensicManualUpload />}
            </Suspense>
        </Box>
    );
};

export default ForensicsIndex;
