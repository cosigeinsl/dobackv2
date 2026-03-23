import RefreshIcon from '@mui/icons-material/Refresh';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Switch from '@mui/material/Switch';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import React from 'react';

type SpeedFilterValue = 'all' | '80' | '120';

function isSpeedFilterValue(value: string): value is SpeedFilterValue {
    return value === 'all' || value === '80' || value === '120';
}

interface EventFilterBarProps {
    maxSpeed?: number;
    speedFilter: SpeedFilterValue;
    onSpeedFilterChange: (value: SpeedFilterValue) => void;
    rotativoOnly: boolean;
    onRotativoToggle: (value: boolean) => void;
    onRefresh: () => void;
}

const EventFilterBar: React.FC<EventFilterBarProps> = ({
    maxSpeed,
    speedFilter,
    onSpeedFilterChange,
    rotativoOnly,
    onRotativoToggle,
    onRefresh
}) => {
    return (
        <AppBar position="static" color="default" elevation={1} sx={{ mb: 1 }}>
            <Toolbar variant="dense" sx={{ gap: 2 }}>
                <Typography variant="h6" sx={{ flexGrow: 1 }}>
                    Filtros avanzados
                </Typography>

                {maxSpeed !== undefined && (
                    <Typography variant="body2" color="text.secondary">
                        Velocidad máx sesión: <b>{maxSpeed.toFixed(1)} km/h</b>
                    </Typography>
                )}

                <FormControl size="small" sx={{ minWidth: 120 }}>
                    <InputLabel>Velocidad</InputLabel>
                    <Select
                        label="Velocidad"
                        value={speedFilter}
                        onChange={(e) => {
                            const v = e.target.value;
                            onSpeedFilterChange(isSpeedFilterValue(v) ? v : 'all');
                        }}
                    >
                        <MenuItem value="all">Todas</MenuItem>
                        <MenuItem value="80">&gt; 80 km/h</MenuItem>
                        <MenuItem value="120">&gt; 120 km/h</MenuItem>
                    </Select>
                </FormControl>

                <FormControlLabel
                    control={<Switch checked={rotativoOnly} onChange={(e) => onRotativoToggle(e.target.checked)} />}
                    label="Solo rotativo"
                />

                <Box>
                    <IconButton size="small" onClick={onRefresh}>
                        <RefreshIcon />
                    </IconButton>
                </Box>
            </Toolbar>
        </AppBar>
    );
};

export default EventFilterBar; 