export const generateSecureId = (prefix: string = 'id'): string => {
    const array = new Uint32Array(4);
    crypto.getRandomValues(array);
    return `${prefix}-${Date.now()}-${array[0].toString(36)}${array[1].toString(36)}`;
};

export const generateEventKey = (event: { id?: string }, index: number): string => {
    if (event.id) {
        return `event-${event.id}`;
    }
    return `event-temp-${Date.now()}-${index}-${Math.random().toString(36).substr(2, 5)}`;
};