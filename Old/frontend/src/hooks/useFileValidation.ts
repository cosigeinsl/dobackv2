import { useState } from 'react';
import { logger } from '../utils/logger';

export const useFileValidation = () => {
    const [validationErrors, setValidationErrors] = useState<string[]>([]);

    const validateFile = (file: File): boolean => {
        const fileNamePattern = /^(ESTABILIDAD|GPS|ROTATIVO)_DOBACK\d+_\d{8}\.txt$/;
        if (!fileNamePattern.test(file.name)) {
            setValidationErrors(prev => [...prev, `Formato inválido: ${file.name}`]);
            return false;
        }
        return true;
    };

    const validateFiles = (files: File[]): File[] => {
        setValidationErrors([]);
        const validFiles: File[] = [];
        const errors: string[] = [];

        files.forEach(file => {
            if (validateFile(file)) {
                validFiles.push(file);
            } else {
                errors.push(`Formato inválido: ${file.name}`);
            }
        });

        if (errors.length > 0) {
            setValidationErrors(errors);
            logger.warn('Archivos con formato inválido:', errors);
        }

        return validFiles;
    };

    const clearErrors = () => {
        setValidationErrors([]);
    };

    return {
        validationErrors,
        validateFile,
        validateFiles,
        clearErrors
    };
};
