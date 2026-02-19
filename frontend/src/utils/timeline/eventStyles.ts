export type TimelineEventType = 'stability' | 'speed' | 'geofence';

export interface TimelineEventStyle {
    bg: string;
    border: string;
    text: string;
}

export const getEventStyle = (
    type: TimelineEventType,
    severity?: string,
    geofenceType?: 'ENTER' | 'EXIT'
): TimelineEventStyle => {
    if (type === 'stability') {
        if (severity === 'GRAVE' || severity === 'grave') {
            return { bg: '#fee2e2', border: '#fecaca', text: '#991b1b' };
        }
        if (severity === 'MODERADA' || severity === 'moderada') {
            return { bg: '#fed7aa', border: '#fdba74', text: '#9a3412' };
        }
        return { bg: '#fef9c3', border: '#fde68a', text: '#92400e' };
    }

    if (type === 'speed') {
        return { bg: '#fed7aa', border: '#fdba74', text: '#9a3412' };
    }

    if (geofenceType === 'EXIT') {
        return { bg: '#dbeafe', border: '#bfdbfe', text: '#1e40af' };
    }

    return { bg: '#d1fae5', border: '#a7f3d0', text: '#065f46' };
};
