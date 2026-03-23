import RefreshIcon from '@mui/icons-material/Refresh';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControl from '@mui/material/FormControl';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import ListItemText from '@mui/material/ListItemText';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Switch from '@mui/material/Switch';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import React from 'react';
import { t } from "../i18n";

const SPEED_FILTER_VALUES = ['all', '40', '60', '80', '100', '120', '140'] as const;
type SpeedFilterValue = (typeof SPEED_FILTER_VALUES)[number];

const RPM_FILTER_VALUES = ['all', '1500', '2000', '2500'] as const;
type RpmFilterValue = (typeof RPM_FILTER_VALUES)[number];

function isSpeedFilterValue(s: string): s is SpeedFilterValue {
    return (SPEED_FILTER_VALUES as readonly string[]).includes(s);
}

function isRpmFilterValue(s: string): s is RpmFilterValue {
    return (RPM_FILTER_VALUES as readonly string[]).includes(s);
}

function parseSpeedSelectValue(raw: unknown): SpeedFilterValue {
    if (typeof raw !== 'string' || !isSpeedFilterValue(raw)) return 'all';
    return raw;
}

function parseRpmSelectValue(raw: unknown): RpmFilterValue {
    if (typeof raw !== 'string' || !isRpmFilterValue(raw)) return 'all';
    return raw;
}

function parseMultiSelectStringArray(raw: unknown): string[] {
    if (Array.isArray(raw) && raw.every((x): x is string => typeof x === 'string')) {
        return raw;
    }
    return [];
}

interface EventFilterToolbarProps {
    maxSpeed?: number;
    speedFilter: SpeedFilterValue;
    onSpeedFilterChange: (v: SpeedFilterValue) => void;
    rotativoOnly: boolean;
    onRotativoToggle: (v: boolean) => void;
    rpmFilter: RpmFilterValue;
    onRpmFilterChange: (v: RpmFilterValue) => void;
    eventTypes: string[];
    selectedTypes: string[];
    onTypesChange: (types: string[]) => void;
    onRefresh: () => void;
    sessionId?: string | null;
}

const EventFilterToolbar: React.FC<EventFilterToolbarProps> = ({
    maxSpeed: _maxSpeed,
    speedFilter,
    onSpeedFilterChange,
    rotativoOnly,
    onRotativoToggle,
    rpmFilter,
    onRpmFilterChange,
    eventTypes,
    selectedTypes,
    onTypesChange,
    onRefresh,
    sessionId: _sessionId,
}) => {
    return (
        <Toolbar variant="dense" sx={{ width: '100%', minHeight: '40px !important', px: 0, py: 0, gap: 1, overflowX: 'auto', background: 'none' }}>
            {/* Velocidad */}
            <FormControl size="small" sx={{ minWidth: 100 }}>
                <InputLabel>Velocidad</InputLabel>
                <Select
                    label="Velocidad"
                    value={speedFilter}
                    onChange={(e) => onSpeedFilterChange(parseSpeedSelectValue(e.target.value))}
                >
                    <MenuItem value="all">{t('todos')}</MenuItem>
                    {[40, 60, 80, 100, 120, 140].map((v) => (
                        <MenuItem key={v} value={String(v)}>&gt; {v} km/h</MenuItem>
                    ))}
                </Select>
            </FormControl>

            {/* RPM */}
            <FormControl size="small" sx={{ minWidth: 90 }}>
                <InputLabel>RPM</InputLabel>
                <Select label="RPM" value={rpmFilter} onChange={(e) => onRpmFilterChange(parseRpmSelectValue(e.target.value))}>
                    <MenuItem value="all">Todas</MenuItem>
                    {[1500, 2000, 2500].map((v) => (
                        <MenuItem key={v} value={String(v)}>&gt; {v}</MenuItem>
                    ))}
                </Select>
            </FormControl>

            {/* Rotativo */}
            <FormControl size="small" sx={{ minWidth: 80 }}>
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                    <Switch checked={rotativoOnly} onChange={(e) => onRotativoToggle(e.target.checked)} size="small" />
                    <Typography variant="body2">Rotativo</Typography>
                </Box>
            </FormControl>

            {/* Tipos de evento */}
            <FormControl size="small" sx={{ minWidth: 140 }}>
                <InputLabel>Tipos</InputLabel>
                <Select
                    multiple
                    value={selectedTypes}
                    onChange={(e) => onTypesChange(parseMultiSelectStringArray(e.target.value))}
                    renderValue={(sel) => parseMultiSelectStringArray(sel).map((s) => t(s)).join(', ')}
                >
                    {eventTypes.map((tipo) => (
                        <MenuItem key={tipo} value={tipo}>
                            <Checkbox checked={selectedTypes.includes(tipo)} />
                            <ListItemText primary={t(tipo)} />
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>

            <IconButton size="small" onClick={onRefresh} sx={{ ml: 1 }}>
                <RefreshIcon />
            </IconButton>
        </Toolbar>
    );
};

export default EventFilterToolbar; 