/**
 * Ejecutable Python: en Linux/Docker suele ser python3; en Windows, python.
 * Override: PYTHON_EXECUTABLE
 */
export function getPythonExecutable(): string {
    const fromEnv = process.env.PYTHON_EXECUTABLE?.trim();
    if (fromEnv) {
        return fromEnv;
    }
    return process.platform === 'win32' ? 'python' : 'python3';
}
