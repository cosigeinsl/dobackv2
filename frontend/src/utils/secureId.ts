export const generateSecureId = (prefix: string = 'id'): string => {
    const array = new Uint32Array(4);
    crypto.getRandomValues(array);
    return `${prefix}-${Date.now()}-${array[0].toString(36)}${array[1].toString(36)}`;
};

export const generateId = (prefix: string = 'id'): string => {
    const array = new Uint32Array(2);
    crypto.getRandomValues(array);
    return `${prefix}-${array[0].toString(36)}${array[1].toString(36)}`;
};

export const generateEventKey = (event: { id?: string }, index: number): string => {
    if (event.id) {
        return `event-${event.id}`;
    }
    const array = new Uint32Array(1);
    crypto.getRandomValues(array);
    return `event-temp-${Date.now()}-${index}-${array[0].toString(36).slice(0, 5)}`;
};